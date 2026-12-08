import { Brand } from '../domain/Brand.js';
import { BaseRepository } from './BaseRepository.js';

function mapBrand(row) {
  if (!row) return null;
  return new Brand({
    id: row.id,
    name: row.name,
    logoUrl: row.logo_url,
    websiteUrl: row.website_url,
    feedType: row.feed_type,
    defaultGender: row.default_gender,
    isActive: row.is_active,
  });
}

const COLUMNS = 'id, name, logo_url, website_url, feed_type, default_gender, is_active';

/** Data access for BRANDS. Brands are deactivated rather than deleted. */
export class BrandRepository extends BaseRepository {
  async findActive() {
    return (await this.many(`SELECT ${COLUMNS} FROM brands WHERE is_active = TRUE ORDER BY name`)).map(mapBrand);
  }

  async findById(id) {
    return mapBrand(await this.one(`SELECT ${COLUMNS} FROM brands WHERE id = $1`, [id]));
  }

  async findByName(name) {
    return mapBrand(await this.one(`SELECT ${COLUMNS} FROM brands WHERE lower(name) = lower($1)`, [name]));
  }

  async findByFeedType(feedType) {
    return (await this.many(`SELECT ${COLUMNS} FROM brands WHERE feed_type = $1 ORDER BY name`, [feedType])).map(mapBrand);
  }

  /** Every brand with its product counts and redirect clicks (admin views, FR-46). */
  async findAllWithStats() {
    const rows = await this.many(
      `SELECT b.id, b.name, b.logo_url, b.website_url, b.feed_type, b.default_gender, b.is_active,
              count(p.id) FILTER (WHERE p.is_active)::int AS product_count,
              count(p.id)::int AS total_products,
              COALESCE(sum(p.redirect_count), 0)::int AS redirect_clicks
         FROM brands b
         LEFT JOIN products p ON p.brand_id = b.id
        GROUP BY b.id
        ORDER BY b.name`,
    );
    return rows.map((row) => ({
      ...mapBrand(row).toJSON(),
      productCount: row.product_count,
      totalProducts: row.total_products,
      redirectClicks: row.redirect_clicks,
    }));
  }

  async insert({ name, logoUrl = null, websiteUrl, feedType, defaultGender = null }) {
    const row = await this.one(
      `INSERT INTO brands (name, logo_url, website_url, feed_type, default_gender) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
      [name, logoUrl, websiteUrl, feedType, defaultGender],
      { conflictMessage: 'A brand with this name already exists.' },
    );
    return mapBrand(row);
  }

  async update(brand) {
    const row = await this.one(
      `UPDATE brands SET name = $2, logo_url = $3, website_url = $4, feed_type = $5, default_gender = $6, is_active = $7
        WHERE id = $1 RETURNING ${COLUMNS}`,
      [brand.id, brand.name, brand.logoUrl, brand.websiteUrl, brand.feedType, brand.defaultGender, brand.isActive],
      { conflictMessage: 'A brand with this name already exists.' },
    );
    return mapBrand(row);
  }
}
