import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import { ADMIN, CUSTOMER, bearer, createTestApp } from '../helpers.js';

describe('Authentication API (UC-01, UC-02)', () => {
  let t;
  before(async () => {
    t = await createTestApp();
  });
  after(async () => t.close());

  it('FR-01, FR-07: registers a Customer and logs them in', async () => {
    const res = await t.api().post('/api/auth/register').send({ fullName: 'Ayesha Khan', email: 'Ayesha@Example.com', password: 'Summer2026' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'customer');
    assert.equal(res.body.user.email, 'ayesha@example.com');
    assert.equal(res.body.user.passwordHash, undefined);
    assert.ok(res.body.token);
  });

  it('FR-02: rejects a duplicate email', async () => {
    const res = await t.api().post('/api/auth/register').send({ fullName: 'Copy', email: 'ayesha@example.com', password: 'Summer2026' });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, 'An account with this email already exists.');
  });

  it('FR-03: rejects a weak password and names the rule', async () => {
    const res = await t.api().post('/api/auth/register').send({ fullName: 'Weak', email: 'weak@example.com', password: 'password' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'VALIDATION_FAILED');
    assert.equal(res.body.message, 'Password must contain at least one digit.');
    assert.deepEqual(res.body.fields, ['password']);
  });

  it('NFR-07: validates fields on the server', async () => {
    const res = await t.api().post('/api/auth/register').send({ fullName: '', email: 'not-an-email', password: 'Abcdefg1' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.fields, ['fullName']);
  });

  it('FR-04: issues a JWT that expires after 24 hours', async () => {
    const res = await t.api().post('/api/auth/login').send(CUSTOMER);
    assert.equal(res.status, 200);
    const claims = jwt.decode(res.body.token);
    assert.equal(claims.exp - claims.iat, 24 * 60 * 60);
    assert.equal(res.body.user.dashboardRoute, '/');
  });

  it('UC-02: sends an Administrator to the admin dashboard', async () => {
    const res = await t.api().post('/api/auth/login').send(ADMIN);
    assert.equal(res.body.user.role, 'admin');
    assert.equal(res.body.user.dashboardRoute, '/admin');
  });

  it('FR-05: gives the same message for a wrong email or a wrong password', async () => {
    const wrongEmail = await t.api().post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Whatever1' });
    const wrongPassword = await t.api().post('/api/auth/login').send({ email: CUSTOMER.email, password: 'Wrong1234' });
    assert.equal(wrongEmail.status, 401);
    assert.equal(wrongPassword.status, 401);
    assert.equal(wrongEmail.body.message, 'Invalid email or password.');
    assert.equal(wrongPassword.body.message, 'Invalid email or password.');
  });

  it('FR-06: locks an account for 15 minutes after 5 failed attempts', async () => {
    await t.register('locked@example.com', 'Correct123');
    const attempt = (password) => t.api().post('/api/auth/login').send({ email: 'locked@example.com', password });
    for (let i = 1; i <= 4; i += 1) assert.equal((await attempt('Wrong1234')).body.message, 'Invalid email or password.');
    const fifth = await attempt('Wrong1234');
    assert.match(fifth.body.message, /locked for 15 minutes/);
    assert.ok(fifth.body.retryAt);
    const correct = await attempt('Correct123');
    assert.equal(correct.status, 401);
    assert.match(correct.body.message, /Try again in 15 minutes/);
  });

  it('NFR-05: returns 401 for a missing, invalid or expired token', async () => {
    assert.equal((await t.api().get('/api/auth/me')).status, 401);
    assert.equal((await t.api().get('/api/wishlist').set(bearer('not-a-token'))).status, 401);
    const expired = jwt.sign({ sub: '1', role: 'customer', exp: Math.floor(Date.now() / 1000) - 10 }, t.config.jwtSecret);
    const res = await t.api().get('/api/wishlist').set(bearer(expired));
    assert.equal(res.status, 401);
    assert.equal(res.body.error, 'AUTH_REQUIRED');
  });

  it('FR-08: returns 403 "Access denied." when a Customer calls an admin endpoint', async () => {
    const token = await t.login(CUSTOMER);
    const res = await t.api().get('/api/admin/dashboard').set(bearer(token));
    assert.equal(res.status, 403);
    assert.equal(res.body.message, 'Access denied.');
  });

  it('FR-07: only an Administrator can create another Administrator', async () => {
    const customerToken = await t.login(CUSTOMER);
    const denied = await t.api().post('/api/admin/administrators').set(bearer(customerToken)).send({ fullName: 'X', email: 'x@x.io', password: 'Admin1234' });
    assert.equal(denied.status, 403);
    const adminToken = await t.login(ADMIN);
    const created = await t.api().post('/api/admin/administrators').set(bearer(adminToken)).send({ fullName: 'Second Admin', email: 'admin2@x.io', password: 'Admin1234' });
    assert.equal(created.status, 201);
    assert.equal(created.body.role, 'admin');
  });

  it('NFR-11, NFR-12: unknown routes and bad JSON get the standard error body', async () => {
    const missing = await t.api().get('/api/nothing-here');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error, 'NOT_FOUND');
    const badJson = await t.api().post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    assert.equal(badJson.status, 400);
    assert.equal(badJson.body.error, 'VALIDATION_FAILED');
    assert.equal(JSON.stringify(badJson.body).includes('at '), false);
  });
});
