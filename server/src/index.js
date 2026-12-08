import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { buildContainer } from './container.js';
import { isDatabaseReady, resetDatabase } from './database/setup.js';
import { createDatabase } from './repositories/db.js';

const HOUR = 60 * 60 * 1000;

// Last safety net: log and keep serving (SDS 8.5).
process.on('unhandledRejection', (reason) => {
  console.error('[process] unhandled promise rejection:', reason);
});

async function main() {
  const config = loadConfig();
  const db = await createDatabase(config);
  console.log(`[db] using ${db.kind === 'postgres' ? 'PostgreSQL (DATABASE_URL)' : `embedded PostgreSQL at ${config.pgliteDir}`}`);

  if (!(await isDatabaseReady(db))) {
    console.log('[db] empty database: creating tables and sample data');
    await resetDatabase(db, config);
  }

  const container = await buildContainer({ config, db });
  const app = createApp(container);

  // BR-06: delete try-on photos and results older than 24 hours, every hour.
  const purge = async () => {
    try {
      const count = await container.tryOnService.purgeExpiredFiles();
      if (count > 0) console.log(`[tryon] deleted files of ${count} expired session(s)`);
    } catch (error) {
      console.error('[tryon] clean-up failed:', error.message);
    }
  };
  await purge();
  const timer = setInterval(purge, HOUR);
  timer.unref();

  const server = app.listen(config.port, () => {
    console.log(`[server] Drapely API listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    clearInterval(timer);
    server.close();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('[server] failed to start:', error);
  process.exit(1);
});
