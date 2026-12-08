import { loadConfig } from '../src/config.js';
import { resetDatabase } from '../src/database/setup.js';
import { createDatabase } from '../src/repositories/db.js';

/** `npm run db:reset`: recreate all tables and load the seed data. */
const config = loadConfig();
const db = await createDatabase(config);
try {
  console.log(`[db] resetting ${db.kind === 'postgres' ? 'PostgreSQL database' : `embedded database at ${config.pgliteDir}`}`);
  await resetDatabase(db, config);
  console.log('[db] done');
} finally {
  await db.close();
}
