import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import { Administrator } from '../../src/domain/Administrator.js';
import { ComparisonList } from '../../src/domain/ComparisonList.js';
import { Customer } from '../../src/domain/Customer.js';
import { PasswordPolicy } from '../../src/domain/PasswordPolicy.js';
import { Product } from '../../src/domain/Product.js';
import { SizeChart } from '../../src/domain/SizeChart.js';
import { TryOnSession } from '../../src/domain/TryOnSession.js';
import { User } from '../../src/domain/User.js';
import { UserPreference } from '../../src/domain/UserPreference.js';
import { createUser } from '../../src/domain/userFactory.js';
import { Wishlist } from '../../src/domain/Wishlist.js';
import { AppError, ConflictError, LimitExceededError, ValidationError } from '../../src/errors/index.js';

const product = (overrides = {}) =>
  new Product({
    id: 1,
    brandId: 10,
    categoryId: 20,
    gender: 'women',
    name: 'Wrap Midi Dress',
    price: 5000,
    currency: 'pkr',
    season: 'summer',
    sizes: ['S', 'M'],
    images: ['/static/a.png', '/static/b.png'],
    productUrl: 'https://brand.example/p',
    ...overrides,
  });

describe('User hierarchy (inheritance and polymorphism)', () => {
  it('cannot instantiate the abstract User', () => {
    assert.throws(() => new User({ id: 1, fullName: 'x', email: 'x@y.z', role: 'customer' }), TypeError);
  });

  it('routes each role to its own dashboard through the base type', () => {
    const users = [createUser({ id: 1, role: 'customer', fullName: 'C', email: 'c@x.io' }), createUser({ id: 2, role: 'admin', fullName: 'A', email: 'a@x.io' })];
    assert.deepEqual(users.map((u) => u.getDashboardRoute()), ['/', '/admin']);
    assert.ok(users[0] instanceof Customer && users[1] instanceof Administrator);
    assert.ok(users[1].hasPermission('admin:brands'));
    assert.ok(!users[0].hasPermission('admin:brands'));
  });

  it('keeps the password hash private and checks it with verifyPassword (NFR-04)', async () => {
    const hash = await bcrypt.hash('Secret123', 10);
    const user = new Customer({ id: 1, fullName: 'C', email: 'c@x.io', passwordHash: hash });
    assert.equal(await user.verifyPassword('Secret123'), true);
    assert.equal(await user.verifyPassword('wrong'), false);
    assert.equal(JSON.stringify(user).includes(hash), false);
    assert.equal(user.passwordHash, undefined);
  });

  it('enforces the daily try-on limit (BR-05)', () => {
    const customer = new Customer({ id: 1, fullName: 'C', email: 'c@x.io' });
    assert.equal(customer.canStartTryOn(9, 10), true);
    assert.equal(customer.canStartTryOn(10, 10), false);
  });
});

describe('PasswordPolicy (FR-03)', () => {
  it('names the rule that was broken', () => {
    assert.match(PasswordPolicy.check('short1'), /at least 8 characters/);
    assert.match(PasswordPolicy.check('12345678'), /one letter/);
    assert.match(PasswordPolicy.check('abcdefgh'), /one digit/);
    assert.equal(PasswordPolicy.check('abcdefg1'), null);
  });
});

describe('Wishlist (BR-10)', () => {
  it('refuses a duplicate with "Already in your wishlist."', () => {
    const wishlist = new Wishlist(1, [5]);
    assert.ok(wishlist.contains(5));
    assert.throws(() => wishlist.add(5), (error) => error instanceof ConflictError && error.message === 'Already in your wishlist.');
    wishlist.add(6);
    assert.equal(wishlist.size, 2);
    assert.equal(wishlist.remove(5), true);
    assert.deepEqual(wishlist.getAll(), [6]);
  });
});

describe('ComparisonList (BR-04, FR-23, FR-24)', () => {
  it('holds at most four products and ignores duplicates', () => {
    const list = new ComparisonList();
    for (let id = 1; id <= 4; id += 1) assert.equal(list.add(product({ id })), true);
    assert.equal(list.add(product({ id: 2 })), false);
    assert.ok(list.isFull());
    assert.throws(
      () => list.add(product({ id: 5 })),
      (error) => error instanceof LimitExceededError && error.message === 'You can compare up to 4 products.',
    );
    assert.equal(list.remove(3), true);
    assert.equal(list.length, 3);
  });
});

describe('Product', () => {
  it('checks sizes, budget and gender', () => {
    const p = product();
    assert.ok(p.hasSize('m'));
    assert.ok(!p.hasSize('XL'));
    assert.ok(p.isWithinBudget(5000));
    assert.ok(!p.isWithinBudget(4999));
    assert.ok(p.isWithinBudget(null));
    assert.ok(p.suitsGender('women'));
    assert.ok(!p.suitsGender('men'));
    assert.ok(product({ gender: 'unisex' }).suitsGender('men'));
    assert.equal(p.currency, 'PKR');
    assert.equal(p.getPrimaryImage(), '/static/a.png');
  });
});

describe('UserPreference (FR-30, FR-31)', () => {
  const preference = new UserPreference({ gender: 'women', sizes: ['m'], brandIds: [10], categoryIds: [99], maxBudget: 6000, seasons: ['summer'] });

  it('accepts only products matching gender, a saved size and the budget', () => {
    assert.ok(preference.accepts(product()));
    assert.ok(!preference.accepts(product({ gender: 'men' })));
    assert.ok(!preference.accepts(product({ sizes: ['XL'] })));
    assert.ok(!preference.accepts(product({ price: 7000 })));
  });

  it('scores the number of matching preferences', () => {
    // gender + size + brand + season + budget = 5 (category does not match)
    assert.equal(preference.matchScore(product()), 5);
    assert.equal(preference.matchScore(product({ brandId: 11, season: 'winter' })), 3);
  });

  it('knows when nothing has been saved', () => {
    assert.ok(new UserPreference().isEmpty());
    assert.ok(!preference.isEmpty());
  });

  it('validates input from the profile form', () => {
    assert.throws(() => UserPreference.fromInput({ maxBudget: -5 }), ValidationError);
    assert.throws(() => UserPreference.fromInput({ gender: 'robot' }), ValidationError);
    assert.throws(() => UserPreference.fromInput({ seasons: ['monsoon'] }), ValidationError);
    assert.deepEqual(UserPreference.fromInput({ sizes: ['s', 's', 'M'], maxBudget: '' }).toJSON().sizes, ['S', 'M']);
  });
});

describe('SizeChart (FR-15)', () => {
  const chart = new SizeChart({
    brandId: 1,
    categoryId: 2,
    chartData: { unit: 'cm', columns: ['Chest', 'Length'], rows: [{ size: 'M', values: ['94-99', '70'] }] },
  });

  it('looks up measurements by size', () => {
    assert.deepEqual(chart.getMeasurements('m'), { Chest: '94-99', Length: '70' });
    assert.equal(chart.getMeasurements('XXL'), null);
  });

  it('rejects unusable chart data', () => {
    assert.throws(() => new SizeChart({ brandId: 1, categoryId: 2, chartData: { columns: [], rows: [] } }), ValidationError);
    assert.throws(
      () => new SizeChart({ brandId: 1, categoryId: 2, chartData: { columns: ['A'], rows: [{ size: 'M' }, { size: 'm' }] } }),
      /more than once/,
    );
  });
});

describe('TryOnSession state (FR-35, FR-37)', () => {
  const provider = (result) => ({ submit: async () => 'job-1', getStatus: async () => result });

  it('moves queued -> processing -> completed', async () => {
    const session = new TryOnSession({ customerId: 1, productId: 2 });
    await session.start(provider({}), 'person', 'garment');
    assert.equal(session.providerJobId, 'job-1');
    await session.refreshStatus(provider({ status: 'processing' }));
    assert.equal(session.status, 'processing');
    await session.refreshStatus(provider({ status: 'completed', resultUrl: 'data:x' }), { saveResult: async () => 'local.png' });
    assert.equal(session.status, 'completed');
    assert.equal(session.resultUrl, 'local.png');
    assert.equal(session.toJSON().hasResult, true);
    assert.throws(() => session.markFailed('late'), /completed/);
  });

  it('fails after the time limit without asking the provider', async () => {
    const session = new TryOnSession({ customerId: 1, productId: 2, providerJobId: 'j', createdAt: new Date(Date.now() - 61_000) });
    let asked = false;
    await session.refreshStatus({ getStatus: async () => { asked = true; return { status: 'processing' }; } }, { timeoutMs: 60_000 });
    assert.equal(asked, false);
    assert.equal(session.status, 'failed');
    assert.equal(session.toJSON().message, 'Try-on could not be generated. Please try again.');
  });

  it('fails when the provider errors or the result cannot be stored', async () => {
    const a = new TryOnSession({ customerId: 1, productId: 2, providerJobId: 'j' });
    await a.refreshStatus({ getStatus: async () => { throw new Error('boom'); } });
    assert.equal(a.status, 'failed');

    const b = new TryOnSession({ customerId: 1, productId: 2, providerJobId: 'j' });
    await b.refreshStatus(provider({ status: 'completed', resultUrl: 'x' }), { saveResult: async () => { throw new Error('disk full'); } });
    assert.equal(b.status, 'failed');
    assert.match(b.errorMessage, /disk full/);
  });

  it('knows ownership and photo expiry (NFR-09, BR-06)', () => {
    const session = new TryOnSession({ customerId: 7, productId: 2, createdAt: new Date(Date.now() - 25 * 3600 * 1000) });
    assert.ok(session.isOwnedBy(7));
    assert.ok(!session.isOwnedBy(8));
    assert.ok(session.isExpired());
  });
});

describe('AppError hierarchy (SDS 3.3)', () => {
  it('builds the standard error body', () => {
    const error = new ValidationError('Minimum price cannot exceed maximum price.', ['minPrice', 'maxPrice']);
    assert.ok(error instanceof AppError && error instanceof Error);
    assert.equal(error.statusCode, 400);
    assert.deepEqual(error.toResponse(), {
      error: 'VALIDATION_FAILED',
      message: 'Minimum price cannot exceed maximum price.',
      fields: ['minPrice', 'maxPrice'],
    });
  });
});
