import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { MockTryOnProvider } from '../src/adapters/tryon/index.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { buildContainer } from '../src/container.js';
import { resetDatabase } from '../src/database/setup.js';
import { PgliteDatabase } from '../src/repositories/db.js';

process.env.NODE_ENV = 'test';

export const ADMIN = { email: 'admin@drapely.test', password: 'Admin12345' };
export const CUSTOMER = { email: 'customer@drapely.test', password: 'Customer123' };

/** Smallest valid PNG (1 x 1 pixel), for try-on uploads. */
export const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const silentLogger = { log() {}, warn() {}, error() {} };

/**
 * A complete app on a fresh in-memory PostgreSQL (PGlite) with the seed data
 * and an instant mock try-on provider.
 */
export async function createTestApp({ provider = null, tryOn = {} } = {}) {
  const uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'drapely-test-'));
  const config = loadConfig({
    env: 'test',
    databaseUrl: null,
    jwtSecret: 'test-secret-for-drapely',
    uploadDir,
    tryOn,
    seedAccounts: {
      admin: { fullName: 'Test Admin', ...ADMIN },
      customer: { fullName: 'Test Customer', ...CUSTOMER },
    },
  });
  const db = await PgliteDatabase.create(null);
  // Tests use the offline sample catalogue so they never depend on the network.
  await resetDatabase(db, config, silentLogger, { source: 'sample' });
  const container = await buildContainer({
    config,
    db,
    provider: provider ?? new MockTryOnProvider({ queuedMs: 0, processingMs: 0 }),
    logger: silentLogger,
  });
  const app = createApp(container, { logger: silentLogger });

  return {
    app,
    api: () => request(app),
    container,
    config,
    async login({ email, password }) {
      const res = await request(app).post('/api/auth/login').send({ email, password });
      if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body.token;
    },
    async register(email, password = 'Password123', fullName = 'New Shopper') {
      const res = await request(app).post('/api/auth/register').send({ fullName, email, password });
      if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body.token;
    },
    async close() {
      await db.close();
      await fs.rm(uploadDir, { recursive: true, force: true });
    },
  };
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
