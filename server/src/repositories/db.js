import fs from 'node:fs/promises';
import pg from 'pg';

function toResult(result) {
  return { rows: result.rows ?? [], rowCount: result.rowCount ?? result.affectedRows ?? 0 };
}

/**
 * Database connection used by the repositories (the only layer with SQL).
 * Two interchangeable implementations: a real PostgreSQL server through
 * node-postgres, or an embedded PostgreSQL (PGlite) for zero-install
 * development and tests. Both run the same parameterised SQL (NFR-06).
 */
export class Database {
  /** @returns {Promise<{rows: object[], rowCount: number}>} */
  async query(_text, _params) {
    throw new Error(`${this.constructor.name} must implement query()`);
  }

  /** Runs a script of several statements (schema, seed). */
  async exec(_sql) {
    throw new Error(`${this.constructor.name} must implement exec()`);
  }

  /** Runs fn(tx) in one transaction; tx has the same query() method. */
  async transaction(_fn) {
    throw new Error(`${this.constructor.name} must implement transaction()`);
  }

  async close() {}

  get kind() {
    return 'unknown';
  }
}

export class PostgresDatabase extends Database {
  #pool;

  constructor(connectionString) {
    super();
    this.#pool = new pg.Pool({ connectionString, max: 10 });
    // A dropped idle connection must not crash the server (SDS 8.5).
    this.#pool.on('error', (error) => console.error('[db] idle client error:', error.message));
  }

  get kind() {
    return 'postgres';
  }

  async query(text, params = []) {
    return toResult(await this.#pool.query(text, params));
  }

  async exec(sql) {
    await this.#pool.query(sql);
  }

  async transaction(fn) {
    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');
      const tx = { query: async (text, params = []) => toResult(await client.query(text, params)) };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.#pool.end();
  }
}

export class PgliteDatabase extends Database {
  #db;

  constructor(db) {
    super();
    this.#db = db;
  }

  /** @param {string|null} dataDir folder to persist to; null keeps it in memory */
  static async create(dataDir = null) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { pg_trgm: pgTrgm } = await import('@electric-sql/pglite/contrib/pg_trgm');
    if (dataDir) await fs.mkdir(dataDir, { recursive: true });
    const options = { extensions: { pg_trgm: pgTrgm } };
    if (dataDir) options.dataDir = dataDir;
    const db = new PGlite(options);
    await db.waitReady;
    return new PgliteDatabase(db);
  }

  get kind() {
    return 'pglite';
  }

  async query(text, params = []) {
    return toResult(await this.#db.query(text, params));
  }

  async exec(sql) {
    await this.#db.exec(sql);
  }

  async transaction(fn) {
    return this.#db.transaction(async (tx) =>
      fn({ query: async (text, params = []) => toResult(await tx.query(text, params)) }),
    );
  }

  async close() {
    await this.#db.close();
  }
}

/** Uses PostgreSQL when DATABASE_URL is set, otherwise the embedded database. */
export async function createDatabase(config) {
  if (config.databaseUrl) return new PostgresDatabase(config.databaseUrl);
  return PgliteDatabase.create(config.pgliteDir);
}
