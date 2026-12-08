import { BaseRepository } from './BaseRepository.js';

const TABLES = [
  'tryon_sessions',
  'wishlist_items',
  'user_preferences',
  'size_charts',
  'product_sizes',
  'sizes',
  'product_images',
  'products',
  'categories',
  'brands',
  'users',
];

/** Schema creation and reset (used by `npm run db:reset` and first start-up). */
export class SchemaRepository extends BaseRepository {
  async isReady() {
    const row = await this.one(`SELECT to_regclass('public.users') IS NOT NULL AS ready`);
    return row?.ready === true;
  }

  async dropAll() {
    await this.db.exec(`DROP TABLE IF EXISTS ${TABLES.join(', ')} CASCADE;`);
  }

  /** Runs a trusted SQL file from the repository (schema.sql, seed.sql). */
  async runScript(sql) {
    await this.db.exec(sql);
  }

  /** Removes brands that never received a product (used when a live sync fails offline). */
  async deleteBrandsWithoutProducts() {
    const { rowCount } = await this.run(`DELETE FROM brands b WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id)`);
    return rowCount;
  }

  /** Spreads sample products over the last 60 days so "Newest" sorting is meaningful. */
  async spreadProductDates() {
    await this.run(
      `UPDATE products
          SET created_at = now() - ((id * 37) % 60) * interval '1 day' - (id % 24) * interval '1 hour'`,
    );
  }
}
