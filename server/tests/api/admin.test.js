import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { ADMIN, bearer, createTestApp } from '../helpers.js';

describe('Administrator API (UC-09, UC-10)', () => {
  let t;
  let token;
  let brands;
  before(async () => {
    t = await createTestApp();
    token = await t.login(ADMIN);
    brands = (await t.api().get('/api/admin/brands').set(bearer(token))).body.items;
  });
  after(async () => t.close());

  const admin = (method, url) => t.api()[method](url).set(bearer(token));
  const brandNamed = (name) => brands.find((b) => b.name === name);

  it('FR-46: dashboard shows products per brand, customers and try-ons today', async () => {
    const res = await admin('get', '/api/admin/dashboard');
    assert.equal(res.status, 200);
    assert.equal(res.body.customers, 1);
    assert.equal(res.body.tryOnsToday, 0);
    assert.equal(res.body.productsPerBrand.length, 6);
    assert.equal(res.body.productsPerBrand.reduce((sum, b) => sum + b.productCount, 0), res.body.activeProducts);
  });

  it('FR-42: adds, edits and deactivates a brand', async () => {
    const created = await admin('post', '/api/admin/brands').send({ name: 'Test Brand', websiteUrl: 'https://test.example', feedType: 'csv' });
    assert.equal(created.status, 201);
    const duplicate = await admin('post', '/api/admin/brands').send({ name: 'Test Brand', websiteUrl: 'https://test.example' });
    assert.equal(duplicate.status, 409);
    const badUrl = await admin('post', '/api/admin/brands').send({ name: 'Bad', websiteUrl: 'ftp://x' });
    assert.equal(badUrl.status, 400);

    const edited = await admin('put', `/api/admin/brands/${created.body.id}`).send({ name: 'Test Brand Two', websiteUrl: 'https://two.example', feedType: 'json' });
    assert.equal(edited.body.name, 'Test Brand Two');
    const off = await admin('patch', `/api/admin/brands/${created.body.id}/status`).send({ isActive: false });
    assert.equal(off.body.isActive, false);
  });

  it('FR-43: imports a CSV feed, updating matches and reporting rejected rows', async () => {
    const northline = brandNamed('Northline');
    const before = northline.productCount;
    const file = path.join(t.config.databaseDir, 'sample-feeds', 'northline-new-arrivals.csv');
    const res = await admin('post', `/api/admin/brands/${northline.id}/import`).attach('file', file);
    assert.equal(res.status, 200);
    assert.equal(res.body.imported, 2);
    assert.equal(res.body.updated, 1);
    assert.deepEqual(res.body.rejected, [
      { row: 4, reason: 'Missing product name' },
      { row: 5, reason: 'Invalid price' },
      { row: 6, reason: 'Missing product URL' },
    ]);
    const after = (await admin('get', '/api/admin/brands')).body.items.find((b) => b.id === northline.id);
    assert.equal(after.productCount, before + 2);

    // Importing the same feed again only updates (UNIQUE brand_id + product_url).
    const again = await admin('post', `/api/admin/brands/${northline.id}/import`).attach('file', file);
    assert.equal(again.body.imported, 0);
    assert.equal(again.body.updated, 3);
  });

  it('FR-43: imports a JSON feed and can deactivate products missing from it', async () => {
    const kora = brandNamed('Kora Studio');
    const file = path.join(t.config.databaseDir, 'sample-feeds', 'kora-studio-summer.json');
    const res = await admin('post', `/api/admin/brands/${kora.id}/import`).field('deactivateMissing', 'true').attach('file', file);
    assert.equal(res.status, 200);
    assert.equal(res.body.imported, 2);
    assert.deepEqual(res.body.rejected.map((r) => r.reason), ['Invalid currency code', 'Missing image URL']);
    assert.equal(res.body.deactivated, kora.productCount);
    const visible = (await t.api().get('/api/products').query({ brand: String(kora.id) })).body.total;
    assert.equal(visible, 2);
  });

  it('a brand without a live store feed cannot be synced', async () => {
    const res = await admin('post', `/api/admin/brands/${brands[0].id}/sync`);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /no live store feed/);
  });

  it('FR-44: rejects an original price that is not above the price', async () => {
    const product = (await admin('get', '/api/admin/products')).body.items[0];
    const bad = await admin('put', `/api/admin/products/${product.id}`).send({ originalPrice: product.price - 1 });
    assert.equal(bad.status, 400);
    const ok = await admin('put', `/api/admin/products/${product.id}`).send({ originalPrice: product.price + 1000 });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.originalPrice, product.price + 1000);
    assert.ok(ok.body.discountPercent > 0);
    const onSale = await t.api().get('/api/products').query({ sale: '1' });
    assert.ok(onSale.body.items.some((p) => p.id === product.id));
    assert.ok(onSale.body.items.every((p) => p.originalPrice > p.price));
  });

  it('UC-09 2a: rejects a file that is not JSON or CSV', async () => {
    const res = await admin('post', `/api/admin/brands/${brands[0].id}/import`).attach('file', Buffer.from('x'), 'feed.xlsx');
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Only JSON or CSV feeds are supported.');
  });

  it('rejects an unreadable JSON feed without crashing', async () => {
    const res = await admin('post', `/api/admin/brands/${brands[0].id}/import`).attach('file', Buffer.from('{ not json'), 'feed.json');
    assert.equal(res.status, 502);
    assert.equal(res.body.error, 'EXTERNAL_SERVICE');
    assert.equal((await t.api().get('/api/products')).status, 200);
  });

  it('FR-44: edits, reclassifies and removes a product', async () => {
    const list = (await admin('get', '/api/admin/products').query({ q: 'jeans' })).body;
    const product = list.items[0];
    const categories = (await admin('get', '/api/admin/categories')).body.items;
    const trousers = categories.find((c) => c.name === 'Trousers' && c.gender === 'men');

    const edited = await admin('put', `/api/admin/products/${product.id}`).send({ name: 'Renamed Jeans', price: 4321, categoryId: trousers.id });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.name, 'Renamed Jeans');
    assert.equal(edited.body.price, 4321);
    assert.equal(edited.body.categoryName, 'Trousers');

    const invalid = await admin('put', `/api/admin/products/${product.id}`).send({ price: -1 });
    assert.equal(invalid.status, 400);

    assert.equal((await admin('delete', `/api/admin/products/${product.id}`)).status, 204);
    assert.equal((await t.api().get(`/api/products/${product.id}`)).status, 404);
    const inactive = (await admin('get', '/api/admin/products').query({ status: 'inactive', q: 'Renamed' })).body;
    assert.equal(inactive.items[0].isActive, false);
  });

  it('UC-10: creates categories', async () => {
    const created = await admin('post', '/api/admin/categories').send({ name: 'Scarves', gender: 'unisex' });
    assert.equal(created.status, 201);
    assert.equal((await admin('post', '/api/admin/categories').send({ name: 'Scarves', gender: 'unisex' })).status, 409);
  });

  it('FR-45: creates and edits a size chart per brand and category', async () => {
    const brand = brandNamed('Kora Studio');
    const categories = (await admin('get', '/api/admin/categories')).body.items;
    const dresses = categories.find((c) => c.name === 'Dresses');
    const chartData = { unit: 'cm', columns: ['Bust', 'Waist'], rows: [{ size: 'S', values: ['82', '64'] }, { size: 'M', values: ['86', '68'] }] };

    const saved = await admin('put', '/api/admin/size-charts').send({ brandId: brand.id, categoryId: dresses.id, chartData });
    assert.equal(saved.status, 200);
    const fetched = (await admin('get', '/api/admin/size-charts').query({ brandId: brand.id, categoryId: dresses.id })).body.chart;
    assert.deepEqual(fetched.columns, ['Bust', 'Waist']);

    const updated = await admin('put', '/api/admin/size-charts').send({ brandId: brand.id, categoryId: dresses.id, chartData: { ...chartData, columns: ['Bust', 'Hip'] } });
    assert.equal(updated.body.id, saved.body.id);

    const invalid = await admin('put', '/api/admin/size-charts').send({ brandId: brand.id, categoryId: dresses.id, chartData: { columns: [], rows: [] } });
    assert.equal(invalid.status, 400);
  });

  it('keeps uploaded feeds out of the upload folder', async () => {
    const photos = await fs.readdir(path.join(t.config.uploadDir, 'photos'));
    assert.equal(photos.length, 0);
  });
});
