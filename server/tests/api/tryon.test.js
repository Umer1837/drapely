import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { MockTryOnProvider } from '../../src/adapters/tryon/index.js';
import { PNG_BYTES, bearer, createTestApp, sleep } from '../helpers.js';

const PHOTO_RULE = 'Please upload a JPG or PNG image up to 10 MB.';
const FAILURE = 'Try-on could not be generated. Please try again.';

async function firstProductId(t) {
  return (await t.api().get('/api/products')).body.items[0].id;
}

function startTryOn(t, token, productId, file = PNG_BYTES, name = 'me.png', type = 'image/png') {
  return t.api().post('/api/tryon').set(bearer(token)).field('productId', String(productId)).attach('photo', file, { filename: name, contentType: type });
}

async function pollUntilDone(t, token, id) {
  for (let i = 0; i < 20; i += 1) {
    const res = await t.api().get(`/api/tryon/${id}`).set(bearer(token));
    if (['completed', 'failed'].includes(res.body.status)) return res.body;
    await sleep(10);
  }
  throw new Error('try-on did not finish');
}

describe('Virtual try-on API (UC-07)', () => {
  let t;
  let token;
  let productId;
  before(async () => {
    t = await createTestApp({ tryOn: { dailyLimit: 3 } });
    token = await t.register('tryer@example.com');
    productId = await firstProductId(t);
  });
  after(async () => t.close());

  it('FR-33: rejects a file that is not JPG or PNG', async () => {
    const res = await startTryOn(t, token, productId, Buffer.from('GIF89a....'), 'me.gif', 'image/gif');
    assert.equal(res.status, 400);
    assert.equal(res.body.message, PHOTO_RULE);
  });

  it('FR-33: rejects a renamed file whose bytes are not an image', async () => {
    const res = await startTryOn(t, token, productId, Buffer.from('definitely not a png'), 'fake.png', 'image/png');
    assert.equal(res.status, 400);
    assert.equal(res.body.message, PHOTO_RULE);
    const left = await fs.readdir(path.join(t.config.uploadDir, 'photos'));
    assert.equal(left.length, 0, 'rejected uploads are deleted');
  });

  it('FR-33: rejects a photo larger than 10 MB', async () => {
    const big = Buffer.concat([PNG_BYTES, Buffer.alloc(10 * 1024 * 1024)]);
    const res = await startTryOn(t, token, productId, big);
    assert.equal(res.status, 400);
    assert.equal(res.body.message, PHOTO_RULE);
  });

  it('FR-34 to FR-36: creates a queued session that completes, with an owner-only result', async () => {
    const start = await startTryOn(t, token, productId);
    assert.equal(start.status, 201);
    assert.equal(start.body.status, 'queued');
    const done = await pollUntilDone(t, token, start.body.id);
    assert.equal(done.status, 'completed');
    assert.equal(done.hasResult, true);

    const result = await t.api().get(`/api/tryon/${start.body.id}/result`).set(bearer(token));
    assert.equal(result.status, 200);
    assert.match(result.headers['content-type'], /image\/svg\+xml/);
    const photo = await t.api().get(`/api/tryon/${start.body.id}/photo`).set(bearer(token));
    assert.equal(photo.status, 200);

    // NFR-09: another customer cannot see it.
    const other = await t.register('other@example.com');
    assert.equal((await t.api().get(`/api/tryon/${start.body.id}/result`).set(bearer(other))).status, 403);
    assert.equal((await t.api().get(`/api/tryon/${start.body.id}`).set(bearer(other))).status, 403);
  });

  it('FR-39: the customer can delete their photo and result', async () => {
    const start = await startTryOn(t, token, productId);
    await pollUntilDone(t, token, start.body.id);
    const res = await t.api().delete(`/api/tryon/${start.body.id}`).set(bearer(token));
    assert.equal(res.status, 200);
    assert.equal(res.body.hasPhoto, false);
    assert.equal(res.body.hasResult, false);
    assert.equal((await t.api().get(`/api/tryon/${start.body.id}/photo`).set(bearer(token))).status, 404);
  });

  it('FR-38, BR-05: refuses sessions beyond the daily limit', async () => {
    const usage = (await t.api().get('/api/tryon/usage').set(bearer(token))).body;
    assert.equal(usage.used, 2);
    assert.equal(usage.remaining, 1);
    assert.equal((await startTryOn(t, token, productId)).status, 201);
    const refused = await startTryOn(t, token, productId);
    assert.equal(refused.status, 429);
    assert.equal(refused.body.message, 'Daily try-on limit reached.');
  });

  it('only Customers can start a try-on', async () => {
    assert.equal((await t.api().post('/api/tryon')).status, 401);
  });
});

describe('Try-on failures (FR-37, NFR-13)', () => {
  it('marks a session Failed when the provider reports an error', async () => {
    const t = await createTestApp({ provider: new MockTryOnProvider({ outcome: 'fail', queuedMs: 0, processingMs: 0 }) });
    try {
      const token = await t.register('fail@example.com');
      const start = await startTryOn(t, token, await firstProductId(t));
      const done = await pollUntilDone(t, token, start.body.id);
      assert.equal(done.status, 'failed');
      assert.equal(done.message, FAILURE);
      // NFR-13: the rest of the system keeps working.
      assert.equal((await t.api().get('/api/products')).status, 200);
    } finally {
      await t.close();
    }
  });

  it('marks a session Failed when there is no result within the time limit', async () => {
    const t = await createTestApp({ provider: new MockTryOnProvider({ outcome: 'hang', queuedMs: 0 }), tryOn: { timeoutMs: 40 } });
    try {
      const token = await t.register('slow@example.com');
      const start = await startTryOn(t, token, await firstProductId(t));
      assert.equal((await t.api().get(`/api/tryon/${start.body.id}`).set(bearer(token))).body.status, 'processing');
      await sleep(60);
      const res = await t.api().get(`/api/tryon/${start.body.id}`).set(bearer(token));
      assert.equal(res.body.status, 'failed');
      assert.equal(res.body.message, FAILURE);
    } finally {
      await t.close();
    }
  });

  it('BR-06: the clean-up job deletes photos older than 24 hours', async () => {
    const t = await createTestApp();
    try {
      const token = await t.register('old@example.com');
      const start = await startTryOn(t, token, await firstProductId(t));
      await pollUntilDone(t, token, start.body.id);
      assert.equal((await fs.readdir(path.join(t.config.uploadDir, 'photos'))).length, 1);

      const purged = await t.container.tryOnService.purgeExpiredFiles(new Date(Date.now() + 25 * 3600 * 1000));
      assert.equal(purged, 1);
      assert.equal((await fs.readdir(path.join(t.config.uploadDir, 'photos'))).length, 0);
      assert.equal((await fs.readdir(path.join(t.config.uploadDir, 'results'))).length, 0);
      const session = (await t.api().get(`/api/tryon/${start.body.id}`).set(bearer(token))).body;
      assert.equal(session.hasPhoto, false);
    } finally {
      await t.close();
    }
  });
});
