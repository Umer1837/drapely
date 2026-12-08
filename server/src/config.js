import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..');
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

function intFromEnv(name, fallback) {
  const raw = process.env[name];
  const value = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(value) ? value : fallback;
}

function resolveFromServer(value) {
  return path.isAbsolute(value) ? value : path.join(SERVER_ROOT, value);
}

/**
 * Reads every setting from environment variables (NFR-08) and returns a frozen
 * configuration object. `overrides` lets tests run with their own settings.
 */
export function loadConfig(overrides = {}) {
  const env = process.env.NODE_ENV ?? 'development';
  let jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret === 'change-me-to-a-long-random-string') {
    if (env === 'production') {
      throw new Error('JWT_SECRET must be set in production.');
    }
    jwtSecret = crypto.randomBytes(48).toString('hex');
    if (env !== 'test' && !overrides.jwtSecret) {
      console.warn('[config] JWT_SECRET is not set; using a random secret. Logins will reset when the server restarts.');
    }
  }

  const config = {
    env,
    port: intFromEnv('PORT', 4000),
    clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    databaseUrl: process.env.DATABASE_URL || null,
    pgliteDir: resolveFromServer(process.env.PGLITE_DIR || '.data/pglite'),
    jwtSecret,
    jwtExpiresIn: '24h',
    bcryptRounds: Math.max(10, intFromEnv('BCRYPT_ROUNDS', 10)),
    uploadDir: resolveFromServer(process.env.UPLOAD_DIR || 'uploads'),
    publicDir: path.join(SERVER_ROOT, 'public'),
    clientDistDir: path.join(REPO_ROOT, 'client', 'dist'),
    databaseDir: path.join(REPO_ROOT, 'database'),
    fashn: {
      apiKey: process.env.FASHN_API_KEY || null,
      baseUrl: process.env.FASHN_BASE_URL || 'https://api.fashn.ai/v1',
      modelName: process.env.FASHN_MODEL || 'tryon-max',
      generationMode: process.env.FASHN_GENERATION_MODE || 'fast',
    },
    mockTryOnOutcome: process.env.MOCK_TRYON_OUTCOME || 'complete',
    // live = sync brands in database/brands.json from their stores; sample = offline demo data
    catalogueSource: process.env.CATALOGUE_SOURCE === 'sample' ? 'sample' : 'live',
    shopify: {
      maxProducts: intFromEnv('SHOPIFY_MAX_PRODUCTS', 200),
      maxPages: intFromEnv('SHOPIFY_MAX_PAGES', 2),
    },
    huggingFace: {
      // Address of the FASHN VTON Space (your own duplicate, if you made one).
      spaceUrl: process.env.HF_SPACE_URL || 'https://fashn-ai-fashn-vton-1-5.hf.space',
      token: process.env.HF_TOKEN || null,
      steps: intFromEnv('HF_SAMPLING_STEPS', 30),
      // Free try-on models, tried in this order until one gives a result.
      models: (process.env.HF_TRYON_MODELS || 'fashn-vton,leffa,idm-vton,ootdiffusion')
        .split(',')
        .map((name) => name.trim().toLowerCase())
        .filter(Boolean),
    },
    tryOn: {
      // auto = FASHN API when FASHN_API_KEY is set, otherwise the free Hugging Face demo
      provider: ['fashn', 'huggingface', 'mock'].includes(process.env.TRYON_PROVIDER) ? process.env.TRYON_PROVIDER : 'auto',
      dailyLimit: intFromEnv('TRYON_DAILY_LIMIT', 10),
      timeoutMs: intFromEnv('TRYON_TIMEOUT_SECONDS', 60) * 1000,
      photoRetentionMs: intFromEnv('TRYON_PHOTO_RETENTION_HOURS', 24) * 60 * 60 * 1000,
      maxPhotoBytes: 10 * 1024 * 1024,
    },
    auth: {
      maxFailedLogins: 5,
      lockMinutes: 15,
    },
    seedAccounts: {
      admin: {
        fullName: process.env.ADMIN_NAME || 'Drapely Admin',
        email: process.env.ADMIN_EMAIL || 'admin@drapely.test',
        password: process.env.ADMIN_PASSWORD || 'Admin12345',
      },
      customer: {
        fullName: process.env.DEMO_CUSTOMER_NAME || 'Demo Customer',
        email: process.env.DEMO_CUSTOMER_EMAIL || 'customer@drapely.test',
        password: process.env.DEMO_CUSTOMER_PASSWORD || 'Customer123',
      },
    },
  };

  return Object.freeze({
    ...config,
    ...overrides,
    tryOn: Object.freeze({ ...config.tryOn, ...(overrides.tryOn ?? {}) }),
    fashn: Object.freeze({ ...config.fashn, ...(overrides.fashn ?? {}) }),
    shopify: Object.freeze({ ...config.shopify, ...(overrides.shopify ?? {}) }),
    huggingFace: Object.freeze({ ...config.huggingFace, ...(overrides.huggingFace ?? {}) }),
  });
}
