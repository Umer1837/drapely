import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BrandAdapter,
  CsvFeedAdapter,
  JsonFeedAdapter,
  createBrandAdapter,
  detectFeedType,
} from '../../src/adapters/brand/index.js';
import {
  FallbackTryOnProvider,
  FashnTryOnProvider,
  FashnVtonSpaceProvider,
  GradioSpaceProvider,
  IdmVtonSpaceProvider,
  LeffaSpaceProvider,
  MockTryOnProvider,
  OotdSpaceProvider,
  TryOnProvider,
} from '../../src/adapters/tryon/index.js';
import { garmentTypeFor } from '../../src/services/TryOnService.js';
import { ExternalServiceError } from '../../src/errors/index.js';
import { NewestProductsStrategy } from '../../src/services/recommendation/NewestProductsStrategy.js';
import { PreferenceBasedStrategy } from '../../src/services/recommendation/PreferenceBasedStrategy.js';
import { RecommendationStrategy } from '../../src/services/recommendation/RecommendationStrategy.js';
import { Customer } from '../../src/domain/Customer.js';
import { Product } from '../../src/domain/Product.js';
import { UserPreference } from '../../src/domain/UserPreference.js';

const validRow = {
  name: 'Classic Tee',
  price: '1,990',
  currency: 'pkr',
  category: 'T-Shirts',
  gender: 'Men',
  sizes: 'S|M|L',
  image_urls: 'https://cdn.example/a.png|https://cdn.example/b.png',
  product_url: 'https://brand.example/tee',
};

describe('BrandAdapter hierarchy (FR-43, DD-10)', () => {
  it('is abstract', () => {
    assert.throws(() => new BrandAdapter(), TypeError);
  });

  it('returns a different adapter per feed type behind one interface', () => {
    for (const type of ['sample', 'json', 'csv']) {
      const adapter = createBrandAdapter(type);
      assert.ok(adapter instanceof BrandAdapter);
      assert.equal(adapter.type, type);
    }
    assert.equal(createBrandAdapter('xml'), null);
    assert.equal(detectFeedType('feed.CSV'), 'csv');
    assert.equal(detectFeedType('feed.json'), 'json');
    assert.equal(detectFeedType('feed.xlsx'), null);
  });

  it('validates rows with readable reasons', () => {
    const adapter = new CsvFeedAdapter();
    assert.deepEqual(adapter.validateRow(validRow), { valid: true });
    assert.equal(adapter.validateRow({ ...validRow, name: '' }).reason, 'Missing product name');
    assert.equal(adapter.validateRow({ ...validRow, price: '-500' }).reason, 'Invalid price');
    assert.equal(adapter.validateRow({ ...validRow, product_url: '' }).reason, 'Missing product URL');
    assert.equal(adapter.validateRow({ ...validRow, image_urls: '' }).reason, 'Missing image URL');
    assert.equal(adapter.validateRow({ ...validRow, currency: 'RUPEES' }).reason, 'Invalid currency code');
    assert.equal(adapter.validateRow({ ...validRow, product_url: 'javascript:alert(1)' }).reason, 'Invalid product URL');
  });

  it('normalises any source into one product shape', () => {
    const product = new JsonFeedAdapter().toProduct({ ...validRow, 'Image URLs': ['https://x.example/1.png'] });
    assert.deepEqual(product.imageUrls, ['https://x.example/1.png']);
    assert.equal(product.price, 1990);
    assert.equal(product.currency, 'PKR');
    assert.equal(product.gender, 'men');
    assert.deepEqual(product.sizes, ['S', 'M', 'L']);
  });

  it('parses CSV and JSON feeds', async () => {
    const bom = String.fromCharCode(0xfeff);
    const csv = Buffer.from(`${bom}name,price,currency,category,image_url,product_url\n"Tee, Black",990,PKR,Tops,https://x.example/a.png,https://x.example/p\n`);
    const rows = await new CsvFeedAdapter().fetchProducts({ buffer: csv });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, 'Tee, Black');

    const json = Buffer.from(JSON.stringify({ products: [validRow, validRow] }));
    assert.equal((await new JsonFeedAdapter().fetchProducts({ buffer: json })).length, 2);
    await assert.rejects(new JsonFeedAdapter().fetchProducts({ buffer: Buffer.from('{oops') }), ExternalServiceError);
  });
});

describe('TryOnProvider hierarchy (DD-11, NFR-13)', () => {
  it('is abstract', () => {
    assert.throws(() => new TryOnProvider(), TypeError);
  });

  it('mock provider goes queued -> processing -> completed', async () => {
    const provider = new MockTryOnProvider({ queuedMs: 30, processingMs: 30 });
    const jobId = await provider.submit('data:image/png;base64,AAAA', 'data:image/png;base64,BBBB');
    assert.equal((await provider.getStatus(jobId)).status, 'queued');
    await new Promise((r) => setTimeout(r, 35));
    assert.equal((await provider.getStatus(jobId)).status, 'processing');
    await new Promise((r) => setTimeout(r, 35));
    const done = await provider.getStatus(jobId);
    assert.equal(done.status, 'completed');
    assert.match(done.resultUrl, /^data:image\/svg\+xml;base64,/);
  });

  it('mock provider can simulate a failure', async () => {
    const provider = new MockTryOnProvider({ outcome: 'fail', queuedMs: 0, processingMs: 0 });
    const jobId = await provider.submit('a', 'b');
    assert.equal((await provider.getStatus(jobId)).status, 'failed');
  });

  it('FASHN provider sends the documented request and maps statuses', async () => {
    const calls = [];
    const responses = [
      { ok: true, status: 200, json: async () => ({ id: 'abc', error: null }) },
      { ok: true, status: 200, json: async () => ({ id: 'abc', status: 'in_queue', error: null }) },
      { ok: true, status: 200, json: async () => ({ id: 'abc', status: 'completed', output: ['https://cdn.fashn.ai/abc/output_0.png'] }) },
      { ok: true, status: 200, json: async () => ({ id: 'abc', status: 'failed', error: { name: 'ImageLoadError', message: 'bad' } }) },
      { ok: false, status: 429, statusText: 'Too Many', json: async () => ({ message: 'OutOfCredits' }) },
    ];
    const fetchImpl = async (url, options) => {
      calls.push({ url, options });
      return responses.shift();
    };
    const provider = new FashnTryOnProvider({ apiKey: 'key', fetchImpl });
    assert.equal(await provider.submit('data:person', 'data:garment'), 'abc');
    const body = JSON.parse(calls[0].options.body);
    assert.equal(calls[0].url, 'https://api.fashn.ai/v1/run');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer key');
    assert.equal(body.model_name, 'tryon-max');
    assert.equal(body.inputs.model_image, 'data:person');
    assert.equal(body.inputs.product_image, 'data:garment');

    assert.deepEqual(await provider.getStatus('abc'), { status: 'queued' });
    assert.equal(calls[1].url, 'https://api.fashn.ai/v1/status/abc');
    assert.deepEqual(await provider.getStatus('abc'), { status: 'completed', resultUrl: 'https://cdn.fashn.ai/abc/output_0.png' });
    assert.equal((await provider.getStatus('abc')).status, 'failed');
    await assert.rejects(provider.getStatus('abc'), ExternalServiceError);
  });
});

/** Fake Gradio Space: records calls and answers upload/call/stream/file requests. */
function fakeSpace({ prefix = '/gradio_api', api = 'try_on', result = '[{"path":"/tmp/out.webp"}]', callStatus = 200, callBody = { event_id: 'evt-1' } } = {}) {
  const calls = [];
  let uploads = 0;
  const response = (body, status = 200) => ({
    ok: status < 400,
    status,
    json: async () => body,
    headers: { get: () => 'image/webp' },
    arrayBuffer: async () => Buffer.from('RIFFxxxxWEBP'),
    text: async () => body,
  });
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith('/config')) return response({ api_prefix: prefix === '' ? undefined : prefix });
    if (url.endsWith(`${prefix}/upload`)) return response([`/tmp/upload-${(uploads += 1)}.png`]);
    if (url.endsWith(`${prefix}/call/${api}`)) return response(callBody, callStatus);
    if (url.endsWith(`${prefix}/call/${api}/evt-1`)) return response(`event: heartbeat\ndata: null\n\nevent: complete\ndata: ${result}\n\n`);
    if (url.includes('/file=') || url.startsWith('https://cdn.')) return response('');
    throw new Error(`unexpected ${url}`);
  };
  const body = () => JSON.parse(calls.find((c) => c.url.endsWith(`/call/${api}`)).options.body).data;
  return { calls, fetchImpl, body };
}

async function waitFor(provider, jobId) {
  for (let i = 0; i < 50; i += 1) {
    const status = await provider.getStatus(jobId);
    if (status.status === 'completed' || status.status === 'failed') return status;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('job did not finish');
}

describe('Free try-on models on Hugging Face Spaces (Gradio)', () => {
  const person = 'data:image/png;base64,iVBORw0KGgo=';

  it('GradioSpaceProvider is abstract', () => {
    assert.throws(() => new GradioSpaceProvider({ spaceUrl: 'https://x.example' }), TypeError);
  });

  it('FASHN VTON: uploads both images, calls /try_on and returns the result as a data URI', async () => {
    const space = fakeSpace();
    const provider = new FashnVtonSpaceProvider({ spaceUrl: 'https://space.example', token: 'hf_test', fetchImpl: space.fetchImpl });
    assert.ok(provider instanceof GradioSpaceProvider && provider instanceof TryOnProvider);
    const jobId = await provider.submit(person, 'https://cdn.shopify.com/a.jpg', { category: 'one-pieces', photoType: 'model' });
    const data = space.body();
    assert.equal(data[0].path, '/tmp/upload-1.png');
    assert.equal(data[1].path, '/tmp/upload-2.png', 'the garment is downloaded and uploaded too');
    assert.deepEqual(data.slice(2, 4), ['one-pieces', 'model']);
    assert.equal(space.calls.at(-1).options.headers.Authorization, 'Bearer hf_test');
    const status = await waitFor(provider, jobId);
    assert.equal(status.status, 'completed');
    assert.match(status.resultUrl, /^data:image\/webp;base64,/);
  });

  it('IDM-VTON: Gradio 4 paths, image-editor input, tops only', async () => {
    const space = fakeSpace({ prefix: '', api: 'tryon' });
    const provider = new IdmVtonSpaceProvider({ spaceUrl: 'https://idm.example', fetchImpl: space.fetchImpl });
    assert.equal(provider.supports({ category: 'bottoms' }), false);
    await assert.rejects(provider.submit(person, person, { category: 'bottoms' }), ExternalServiceError);
    const jobId = await provider.submit(person, person, { category: 'tops', description: 'Black tee' });
    const data = space.body();
    assert.deepEqual(Object.keys(data[0]), ['background', 'layers', 'composite']);
    assert.equal(data[2], 'Black tee');
    assert.ok(space.calls.some((c) => c.url === 'https://idm.example/upload'));
    assert.equal((await waitFor(provider, jobId)).status, 'completed');
  });

  it('Leffa and OOTDiffusion map the garment type to their own options', () => {
    const leffa = new LeffaSpaceProvider({ apiPrefix: '/gradio_api' });
    assert.deepEqual(leffa.buildInputs('p', 'g', { category: 'tops' }).slice(6, 8), ['viton_hd', 'upper_body']);
    assert.deepEqual(leffa.buildInputs('p', 'g', { category: 'bottoms' }).slice(6, 8), ['dress_code', 'lower_body']);
    assert.deepEqual(leffa.buildInputs('p', 'g', { category: 'one-pieces' }).slice(6, 8), ['dress_code', 'dresses']);
    const ootd = new OotdSpaceProvider({ apiPrefix: '/gradio_api' });
    assert.equal(ootd.buildInputs('p', 'g', { category: 'one-pieces' })[2], 'Dress');
  });

  it('reads gallery results (OOTDiffusion returns a list of images)', async () => {
    const space = fakeSpace({ api: 'process_dc', result: '[[{"image":{"path":"/tmp/g0.png"},"caption":null}]]' });
    const provider = new OotdSpaceProvider({ spaceUrl: 'https://ootd.example', fetchImpl: space.fetchImpl });
    const status = await waitFor(provider, await provider.submit(person, person, { category: 'tops' }));
    assert.equal(status.status, 'completed');
  });

  it('a full queue is reported as busy', async () => {
    const space = fakeSpace({ callStatus: 503, callBody: { detail: 'Queue is full. Max size is 30 and size is 30.' } });
    const provider = new FashnVtonSpaceProvider({ spaceUrl: 'https://space.example', fetchImpl: space.fetchImpl });
    await assert.rejects(provider.submit(person, person), (error) => /Queue is full/.test(error.service) && /busy/.test(error.message));
  });
});

describe('FallbackTryOnProvider (automatic fallback between models)', () => {
  /** A scripted provider: 'busy' refuses jobs, 'fail' accepts then fails, 'ok' completes. */
  const scripted = (name, behaviour, supported = ['tops', 'bottoms', 'one-pieces']) => ({
    name,
    supports: ({ category = 'tops' } = {}) => supported.includes(category),
    submit: async () => {
      if (behaviour === 'busy') throw new ExternalServiceError(undefined, `${name}: Queue is full`);
      return `${name}-job`;
    },
    getStatus: async () => (behaviour === 'ok' ? { status: 'completed', resultUrl: `data:image/png;base64,${name}` } : { status: 'failed', error: `${name}: out of GPU time` }),
  });
  const silent = { log() {}, warn() {} };

  it('skips a busy model and a model that fails part-way', async () => {
    const fallback = new FallbackTryOnProvider([scripted('a', 'busy'), scripted('b', 'fail'), scripted('c', 'ok')], { logger: silent });
    assert.deepEqual(fallback.models, ['a', 'b', 'c']);
    const jobId = await fallback.submit('p', 'g', { category: 'tops' });
    assert.equal((await fallback.getStatus(jobId)).status, 'processing', 'b failed, so c was started');
    const done = await fallback.getStatus(jobId);
    assert.equal(done.status, 'completed');
    assert.equal(done.model, 'c');
  });

  it('skips models that do not support the garment', async () => {
    const fallback = new FallbackTryOnProvider([scripted('tops-only', 'ok', ['tops']), scripted('any', 'ok')], { logger: silent });
    const done = await fallback.getStatus(await fallback.submit('p', 'g', { category: 'bottoms' }));
    assert.equal(done.model, 'any');
  });

  it('reports busy only when every model fails', async () => {
    const fallback = new FallbackTryOnProvider([scripted('a', 'busy'), scripted('b', 'busy')], { logger: silent });
    await assert.rejects(fallback.submit('p', 'g'), (error) => /busy/.test(error.message) && /a: Queue is full \| b: Queue is full/.test(error.service));
    const failing = new FallbackTryOnProvider([scripted('a', 'fail')], { logger: silent });
    assert.equal((await failing.getStatus(await failing.submit('p', 'g'))).status, 'failed');
  });

  it('tells the model which part of the body the garment covers', () => {
    assert.equal(garmentTypeFor('Jeans'), 'bottoms');
    assert.equal(garmentTypeFor('Suits & Co-ords'), 'one-pieces');
    assert.equal(garmentTypeFor('Shalwar Kameez'), 'one-pieces');
    assert.equal(garmentTypeFor('Sweaters'), 'tops');
  });
});

describe('RecommendationStrategy hierarchy (FR-31, FR-32, DD-12)', () => {
  const make = (id, fields) =>
    new Product({ id, brandId: 1, categoryId: 1, gender: 'women', name: `P${id}`, price: 3000, currency: 'PKR', sizes: ['M'], productUrl: `u${id}`, createdAt: new Date(2026, 0, id), ...fields });
  const products = [
    make(1, {}),
    make(2, { season: 'summer' }),
    make(3, { gender: 'men' }),
    make(4, { price: 9000 }),
    make(5, { sizes: ['XL'] }),
    make(6, { brandId: 2, season: 'summer' }),
  ];

  it('is abstract', () => {
    assert.throws(() => new RecommendationStrategy(), TypeError);
  });

  it('ranks preference matches and drops products breaking the hard rules', () => {
    const customer = new Customer({ id: 1, fullName: 'C', email: 'c@x.io' }).attachPreference(
      new UserPreference({ gender: 'women', sizes: ['M'], maxBudget: 5000, seasons: ['summer'], brandIds: [2] }),
    );
    const ids = new PreferenceBasedStrategy().recommend(customer, products, 12).map((p) => p.id);
    assert.deepEqual(ids, [6, 2, 1]);
  });

  it('falls back to newest first', () => {
    const ids = new NewestProductsStrategy().recommend(null, products, 3).map((p) => p.id);
    assert.deepEqual(ids, [6, 5, 4]);
  });
});
