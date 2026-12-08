import { Category } from '../domain/Category.js';
import { BaseRepository } from './BaseRepository.js';

function mapCategory(row) {
  return row ? new Category({ id: row.id, name: row.name, gender: row.gender }) : null;
}

/** Data access for CATEGORIES and SIZES. */
export class CategoryRepository extends BaseRepository {
  async findAll() {
    const rows = await this.many(
      `SELECT c.id, c.name, c.gender, count(p.id)::int AS product_count
         FROM categories c LEFT JOIN products p ON p.category_id = c.id
        GROUP BY c.id ORDER BY c.gender, c.name`,
    );
    return rows.map((row) => ({ ...mapCategory(row).toJSON(), productCount: row.product_count }));
  }

  async findById(id) {
    return mapCategory(await this.one(`SELECT id, name, gender FROM categories WHERE id = $1`, [id]));
  }

  async insert({ name, gender }) {
    return mapCategory(
      await this.one(`INSERT INTO categories (name, gender) VALUES ($1, $2) RETURNING id, name, gender`, [name, gender], {
        conflictMessage: 'This category already exists for that gender.',
      }),
    );
  }

  async update(id, { name, gender }) {
    return mapCategory(
      await this.one(`UPDATE categories SET name = $2, gender = $3 WHERE id = $1 RETURNING id, name, gender`, [id, name, gender], {
        conflictMessage: 'This category already exists for that gender.',
      }),
    );
  }

  /**
   * Used by feed import: returns the category, creating it when it is new.
   * An optional Map cache avoids repeating the lookup for every product.
   */
  async findOrCreate(name, gender, tx, cache = null) {
    const key = `${name.toLowerCase()}|${gender}`;
    if (cache?.has(key)) return { category: cache.get(key), created: false };
    const result = await this.#findOrCreate(name, gender, tx);
    cache?.set(key, result.category);
    return result;
  }

  async #findOrCreate(name, gender, tx) {
    const existing = await this.one(
      `SELECT id, name, gender FROM categories WHERE lower(name) = lower($1) AND gender = $2`,
      [name, gender],
      { tx },
    );
    if (existing) return { category: mapCategory(existing), created: false };
    const row = await this.one(`INSERT INTO categories (name, gender) VALUES ($1, $2) RETURNING id, name, gender`, [name, gender], { tx });
    return { category: mapCategory(row), created: true };
  }

  async findAllSizes() {
    return (await this.many(`SELECT id, label FROM sizes ORDER BY id`)).map((row) => row.label);
  }

  /** Returns a Map of size label -> id, adding labels that do not exist yet. */
  async ensureSizes(labels, tx, cache = null) {
    const ids = new Map();
    for (const label of new Set(labels)) {
      const key = label.toUpperCase();
      if (cache?.has(key)) {
        ids.set(label, cache.get(key));
        continue;
      }
      let row = await this.one(`SELECT id FROM sizes WHERE upper(label) = $1`, [key], { tx });
      if (!row) row = await this.one(`INSERT INTO sizes (label) VALUES ($1) RETURNING id`, [label], { tx });
      ids.set(label, row.id);
      cache?.set(key, row.id);
    }
    return ids;
  }
}
