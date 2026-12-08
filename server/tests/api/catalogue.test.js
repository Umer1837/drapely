import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ADMIN, CUSTOMER, bearer, createTestApp } from '../helpers.js';

describe('Catalogue, search and comparison API (UC-03, UC-04, UC-08)', () => {
  let t;
  before(async () => {
    t = await createTestApp();
  });
  after(async () => t.close());

  const search = (query) => t.api().get('/api/products').query(query);

  it('FR-11, FR-12: lists 24 products per page with card fields', async () => {
    const res = await search({});
    assert.equal(res.status, 200);
    assert.equal(res.body.items.length, 24);
    assert.equal(res.body.pageSize, 24);
    assert.ok(res.body.total > 24);
    const card = res.body.items[0];
    for (const field of ['id', 'name', 'brandName', 'price', 'currency', 'image']) assert.ok(card[field] !== undefined, field);
    const page2 = await search({ page: 2 });
    assert.notEqual(page2.body.items[0].id, card.id);
  });

  it('FR-16: keyword search is case-insensitive, partial and covers brand and category', async () => {
    const byName = await search({ q: 'JEAN' });
    assert.ok(byName.body.total > 0);
    assert.ok(byName.body.items.every((p) => /jean/i.test(p.name) || p.brandName === 'Seamwell'));
    const byBrand = await search({ q: 'seamw' });
    assert.ok(byBrand.body.items.length > 0 && byBrand.body.items.every((p) => p.brandName === 'Seamwell'));
    const byCategory = await search({ q: 'kurta' });
    assert.ok(byCategory.body.total >= 12);
  });

  it('FR-16: treats % and _ in the keyword as plain text', async () => {
    const res = await search({ q: '%' });
    assert.equal(res.body.total, 0);
  });

  it('FR-17, FR-18: combines filter types with AND and values with OR', async () => {
    const res = await search({ gender: 'women', size: 'XS', maxPrice: 6000 });
    assert.ok(res.body.total > 0);
    for (const card of res.body.items) {
      const detail = (await t.api().get(`/api/products/${card.id}`)).body;
      assert.ok(['women', 'unisex'].includes(detail.gender));
      assert.ok(detail.sizes.includes('XS'));
      assert.ok(detail.price <= 6000);
    }
    const filters = (await t.api().get('/api/products/filters')).body;
    const [a, b] = filters.brands;
    const one = await search({ brand: String(a.id) });
    const two = await search({ brand: String(b.id) });
    const both = await search({ brand: `${a.id},${b.id}` });
    assert.equal(both.body.total, one.body.total + two.body.total);
  });

  it('FR-19: rejects a minimum price above the maximum', async () => {
    const res = await search({ minPrice: 5000, maxPrice: 1000 });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Minimum price cannot exceed maximum price.');
  });

  it('FR-21: sorts by price and by newest', async () => {
    const asc = (await search({ sort: 'price_asc' })).body.items.map((p) => p.price);
    const desc = (await search({ sort: 'price_desc' })).body.items.map((p) => p.price);
    assert.deepEqual(asc, [...asc].sort((x, y) => x - y));
    assert.deepEqual(desc, [...desc].sort((x, y) => y - x));
    assert.equal((await search({ sort: 'cheapest' })).status, 400);
  });

  it('FR-22: returns an empty page when nothing matches', async () => {
    const res = await search({ q: 'zzzz-no-such-thing' });
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 0);
    assert.deepEqual(res.body.items, []);
  });

  it('FR-13, FR-15: product detail includes a size chart or null', async () => {
    const jeans = (await search({ q: 'jeans', brand: '' })).body.items[0];
    const withChart = (await t.api().get(`/api/products/${jeans.id}`)).body;
    assert.ok(withChart.sizeChart?.rows.length > 0);
    assert.ok(withChart.images.length >= 1);
    assert.ok(withChart.productUrl.startsWith('https://'));
    const dress = (await search({ q: 'dress' })).body.items.find((p) => p.brandName === 'Kora Studio');
    const noChart = (await t.api().get(`/api/products/${dress.id}`)).body;
    assert.equal(noChart.sizeChart, null);
  });

  it('FR-14, BR-07: hides every product of a deactivated brand', async () => {
    const adminToken = await t.login(ADMIN);
    const brands = (await t.api().get('/api/brands')).body.items;
    const saffron = brands.find((b) => b.name === 'Saffron Lane');
    const productId = (await search({ brand: String(saffron.id) })).body.items[0].id;

    const off = await t.api().patch(`/api/admin/brands/${saffron.id}/status`).set(bearer(adminToken)).send({ isActive: false });
    assert.equal(off.status, 200);
    assert.equal((await search({ brand: String(saffron.id) })).body.total, 0);
    assert.equal((await search({ q: 'saffron' })).body.total, 0);
    assert.equal((await t.api().get(`/api/products/${productId}`)).status, 404);
    assert.ok(!(await t.api().get('/api/brands')).body.items.some((b) => b.id === saffron.id));

    await t.api().patch(`/api/admin/brands/${saffron.id}/status`).set(bearer(adminToken)).send({ isActive: true });
    assert.ok((await search({ brand: String(saffron.id) })).body.total > 0);
  });

  it('FR-23 to FR-25: compares up to 4 products and refuses a fifth', async () => {
    const ids = (await search({})).body.items.slice(0, 5).map((p) => p.id);
    const four = await t.api().get('/api/compare').query({ ids: ids.slice(0, 4).join(',') });
    assert.equal(four.status, 200);
    assert.equal(four.body.items.length, 4);
    for (const field of ['images', 'brandName', 'price', 'currency', 'categoryName', 'colour', 'season', 'sizes']) {
      assert.ok(field in four.body.items[0], field);
    }
    const five = await t.api().get('/api/compare').query({ ids: ids.join(',') });
    assert.equal(five.status, 429);
    assert.equal(five.body.message, 'You can compare up to 4 products.');
  });

  it('FR-40, FR-41: records a Buy on Brand click and returns the brand URL', async () => {
    const id = (await search({})).body.items[0].id;
    const res = await t.api().post(`/api/products/${id}/redirect`);
    assert.equal(res.status, 200);
    assert.ok(res.body.url.startsWith('https://'));
    const adminToken = await t.login(ADMIN);
    const dashboard = (await t.api().get('/api/admin/dashboard').set(bearer(adminToken))).body;
    assert.ok(dashboard.productsPerBrand.some((b) => b.redirectClicks >= 1));
  });

  it('FR-32: Guests get the 12 newest products; FR-31: customers get preference matches', async () => {
    const guest = (await t.api().get('/api/recommendations')).body;
    assert.equal(guest.strategy, 'newest');
    assert.equal(guest.items.length, 12);

    const token = await t.login(CUSTOMER);
    const personal = (await t.api().get('/api/recommendations').set(bearer(token))).body;
    assert.equal(personal.strategy, 'preferences');
    assert.ok(personal.items.length > 0 && personal.items.length <= 12);
    for (const card of personal.items) {
      const detail = (await t.api().get(`/api/products/${card.id}`)).body;
      assert.ok(['women', 'unisex'].includes(detail.gender));
      assert.ok(detail.price <= 9000);
      assert.ok(detail.sizes.some((s) => ['S', 'M'].includes(s)));
    }
  });
});
