import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ADMIN, bearer, createTestApp } from '../helpers.js';

describe('Wishlist and preferences API (UC-05, UC-06)', () => {
  let t;
  let token;
  let productIds;
  before(async () => {
    t = await createTestApp();
    token = await t.register('shopper@example.com');
    productIds = (await t.api().get('/api/products')).body.items.slice(0, 3).map((p) => p.id);
  });
  after(async () => t.close());

  it('FR-27: a Guest cannot use the wishlist', async () => {
    const res = await t.api().post('/api/wishlist').send({ productId: productIds[0] });
    assert.equal(res.status, 401);
  });

  it('FR-27, FR-28: adds a product once and refuses a duplicate', async () => {
    const first = await t.api().post('/api/wishlist').set(bearer(token)).send({ productId: productIds[0] });
    assert.equal(first.status, 201);
    const again = await t.api().post('/api/wishlist').set(bearer(token)).send({ productId: productIds[0] });
    assert.equal(again.status, 409);
    assert.equal(again.body.message, 'Already in your wishlist.');
  });

  it('FR-29: lists and removes items, and keeps them across sessions', async () => {
    await t.api().post('/api/wishlist').set(bearer(token)).send({ productId: productIds[1] });
    const newToken = await t.login({ email: 'shopper@example.com', password: 'Password123' });
    const list = await t.api().get('/api/wishlist').set(bearer(newToken));
    assert.equal(list.body.items.length, 2);
    assert.deepEqual(new Set(list.body.productIds), new Set(productIds.slice(0, 2)));

    const removed = await t.api().delete(`/api/wishlist/${productIds[0]}`).set(bearer(newToken));
    assert.equal(removed.status, 204);
    assert.equal((await t.api().get('/api/wishlist').set(bearer(newToken))).body.items.length, 1);
    assert.equal((await t.api().delete(`/api/wishlist/${productIds[0]}`).set(bearer(newToken))).status, 404);
  });

  it('rejects an unknown product', async () => {
    const res = await t.api().post('/api/wishlist').set(bearer(token)).send({ productId: 999999 });
    assert.equal(res.status, 404);
  });

  it('an Administrator has no wishlist', async () => {
    const adminToken = await t.login(ADMIN);
    assert.equal((await t.api().get('/api/wishlist').set(bearer(adminToken))).status, 403);
  });

  it('FR-32: a new customer without preferences gets the newest products', async () => {
    const res = await t.api().get('/api/recommendations').set(bearer(token));
    assert.equal(res.body.strategy, 'newest');
  });

  it('FR-10, FR-30: saves name and preferences, which drive recommendations (FR-31)', async () => {
    const res = await t
      .api()
      .put('/api/profile')
      .set(bearer(token))
      .send({ fullName: 'Hamza Ali', preferences: { gender: 'men', sizes: ['32', 'L'], brandIds: [], categoryIds: [], maxBudget: 5000, seasons: ['winter'] } });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.fullName, 'Hamza Ali');
    assert.deepEqual(res.body.preferences.sizes, ['32', 'L']);
    assert.equal(res.body.preferences.maxBudget, 5000);

    const recs = (await t.api().get('/api/recommendations').set(bearer(token))).body;
    assert.equal(recs.strategy, 'preferences');
    for (const card of recs.items) {
      assert.ok(card.price <= 5000);
      const detail = (await t.api().get(`/api/products/${card.id}`)).body;
      assert.ok(['men', 'unisex'].includes(detail.gender));
      assert.ok(detail.sizes.some((s) => ['32', 'L'].includes(s)));
    }
  });

  it('NFR-07: rejects invalid preferences', async () => {
    const res = await t.api().put('/api/profile').set(bearer(token)).send({ preferences: { maxBudget: -1 } });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.fields, ['maxBudget']);
  });
});
