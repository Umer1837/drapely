import { ConflictError, NotFoundError, ValidationError } from '../errors/index.js';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const CHECK_VIOLATION = '23514';

/**
 * Shared behaviour of all repositories: runs parameterised SQL and translates
 * PostgreSQL error codes into typed AppErrors (SDS 8.4 step 2).
 */
export class BaseRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  get db() {
    return this.#db;
  }

  /**
   * @param {string} text SQL with $1..$n placeholders, never concatenated values
   * @param {unknown[]} params
   * @param {{tx?: {query: Function}, conflictMessage?: string, notFoundMessage?: string, checkMessage?: string}} [options]
   */
  async run(text, params = [], { tx = null, conflictMessage, notFoundMessage, checkMessage } = {}) {
    try {
      return await (tx ?? this.#db).query(text, params);
    } catch (error) {
      if (error.code === UNIQUE_VIOLATION) {
        throw new ConflictError(conflictMessage ?? 'This item already exists.');
      }
      if (error.code === FOREIGN_KEY_VIOLATION) {
        throw new NotFoundError(notFoundMessage ?? 'A related item no longer exists.');
      }
      if (error.code === CHECK_VIOLATION) {
        throw new ValidationError(checkMessage ?? 'One of the values is not allowed.');
      }
      throw error;
    }
  }

  async one(text, params = [], options = {}) {
    const { rows } = await this.run(text, params, options);
    return rows[0] ?? null;
  }

  async many(text, params = [], options = {}) {
    const { rows } = await this.run(text, params, options);
    return rows;
  }
}

/** Escapes %, _ and \ so user text is matched literally inside ILIKE. */
export function escapeLike(text) {
  return String(text).replace(/[\\%_]/g, (match) => `\\${match}`);
}

/** Collects parameters and returns their $n placeholders while building WHERE clauses. */
export class ParamList {
  #values = [];

  add(value) {
    this.#values.push(value);
    return `$${this.#values.length}`;
  }

  get values() {
    return [...this.#values];
  }
}
