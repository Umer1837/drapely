import { Product } from '../domain/Product.js';
import { sortSizes } from '../domain/sizeOrder.js';
import { BaseRepository, ParamList, escapeLike } from './BaseRepository.js';

const PRODUCT_SELECT = `
  SELECT p.id, p.brand_id, b.name AS brand_name, p.category_id, c.name AS category_name, c.gender,
         p.name, p.description, p.price, p.original_price, p.currency, p.colour, p.season, p.occasion,
         p.product_url, p.is_active, p.redirect_count, p.created_at,
         COALESCE((SELECT json_agg(pi.image_url ORDER BY pi.is_primary DESC, pi.id)
                     FROM product_images pi WHERE pi.product_id = p.id), '[]'::json) AS images,
         COALESCE((SELECT json_agg(s.label ORDER BY s.id)
                     FROM product_sizes ps JOIN sizes s ON s.id = ps.size_id
                    WHERE ps.product_id = p.id), '[]'::json) AS sizes
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    JOIN categories c ON c.id = p.category_id`;

/** Fraction off the original price; NULL when the product is not on sale. */
const DISCOUNT = `(p.original_price - p.price) / NULLIF(p.original_price, 0)`;

/** Products shown to Guests and Customers: active product of an active brand (FR-14, BR-07). */
const VISIBLE = `p.is_active = TRUE AND b.is_active = TRUE`;

const SORT_ORDERS = {
  price_asc: 'p.price ASC, p.id ASC',
  price_desc: 'p.price DESC, p.id DESC',
  newest: 'p.created_at DESC, p.id DESC',
  discount: `${DISCOUNT} DESC NULLS LAST, p.created_at DESC, p.id DESC`,
};

function parseJsonList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return JSON.parse(value);
  return [];
}

export function mapProduct(row) {
  if (!row) return null;
  return new Product({
    id: row.id,
    brandId: row.brand_id,
    brandName: row.brand_name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    gender: row.gender,
    name: row.name,
    description: row.description,
    price: row.price,
    originalPrice: row.original_price,
    currency: row.currency,
    colour: row.colour,
    season: row.season,
    occasion: row.occasion,
    sizes: parseJsonList(row.sizes),
    images: parseJsonList(row.images),
    productUrl: row.product_url,
    isActive: row.is_active,
    redirectCount: row.redirect_count,
    createdAt: row.created_at,
  });
}

/** Data access for PRODUCTS, PRODUCT_IMAGES and PRODUCT_SIZES. */
export class ProductRepository extends BaseRepository {
  /** Builds the WHERE clause for search and filters (FR-16, FR-17, FR-18). */
  #buildFilters(criteria, params) {
    const where = [VISIBLE];
    if (criteria.q) {
      const pattern = params.add(`%${escapeLike(criteria.q)}%`);
      where.push(`(p.name ILIKE ${pattern} OR b.name ILIKE ${pattern} OR c.name ILIKE ${pattern})`);
    }
    if (criteria.brandIds?.length) where.push(`p.brand_id = ANY(${params.add(criteria.brandIds)}::int[])`);
    if (criteria.categoryIds?.length) where.push(`p.category_id = ANY(${params.add(criteria.categoryIds)}::int[])`);
    if (criteria.genders?.length) where.push(`c.gender = ANY(${params.add(criteria.genders)}::text[])`);
    if (criteria.sizes?.length) {
      where.push(`EXISTS (SELECT 1 FROM product_sizes ps JOIN sizes s ON s.id = ps.size_id
                           WHERE ps.product_id = p.id AND upper(s.label) = ANY(${params.add(criteria.sizes)}::text[]))`);
    }
    if (criteria.minPrice !== null && criteria.minPrice !== undefined) where.push(`p.price >= ${params.add(criteria.minPrice)}`);
    if (criteria.maxPrice !== null && criteria.maxPrice !== undefined) where.push(`p.price <= ${params.add(criteria.maxPrice)}`);
    if (criteria.colours?.length) where.push(`lower(p.colour) = ANY(${params.add(criteria.colours)}::text[])`);
    if (criteria.seasons?.length) where.push(`lower(p.season) = ANY(${params.add(criteria.seasons)}::text[])`);
    if (criteria.occasions?.length) where.push(`lower(p.occasion) = ANY(${params.add(criteria.occasions)}::text[])`);
    if (criteria.onSale) where.push('p.original_price IS NOT NULL');
    return where.join(' AND ');
  }

  /** @returns {Promise<{items: Product[], total: number}>} */
  async search(criteria) {
    const params = new ParamList();
    const where = this.#buildFilters(criteria, params);
    const countRow = await this.one(
      `SELECT count(*)::int AS total
         FROM products p JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id
        WHERE ${where}`,
      params.values,
    );
    const orderBy = SORT_ORDERS[criteria.sort] ?? SORT_ORDERS.newest;
    const limit = params.add(criteria.pageSize);
    const offset = params.add((criteria.page - 1) * criteria.pageSize);
    const rows = await this.many(`${PRODUCT_SELECT} WHERE ${where} ORDER BY ${orderBy} LIMIT ${limit} OFFSET ${offset}`, params.values);
    return { items: rows.map(mapProduct), total: countRow.total };
  }

  async findVisibleById(id) {
    return mapProduct(await this.one(`${PRODUCT_SELECT} WHERE p.id = $1 AND ${VISIBLE}`, [id]));
  }

  async findById(id) {
    return mapProduct(await this.one(`${PRODUCT_SELECT} WHERE p.id = $1`, [id]));
  }

  async findVisibleByIds(ids) {
    if (ids.length === 0) return [];
    const rows = await this.many(`${PRODUCT_SELECT} WHERE p.id = ANY($1::int[]) AND ${VISIBLE}`, [ids]);
    return rows.map(mapProduct);
  }

  async findNewest(limit) {
    const rows = await this.many(`${PRODUCT_SELECT} WHERE ${VISIBLE} ORDER BY p.created_at DESC, p.id DESC LIMIT $1`, [limit]);
    return rows.map(mapProduct);
  }

  /**
   * Narrows the catalogue in SQL before the recommendation strategy ranks it in
   * memory: gender, at least one saved size and budget (FR-31 hard rules).
   */
  async findRecommendationCandidates({ gender = null, sizes = [], maxBudget = null }, limit = 500) {
    const params = new ParamList();
    const where = [VISIBLE];
    if (gender) where.push(`c.gender IN (${params.add(gender)}, 'unisex')`);
    if (sizes.length > 0) {
      where.push(`EXISTS (SELECT 1 FROM product_sizes ps JOIN sizes s ON s.id = ps.size_id
                           WHERE ps.product_id = p.id AND upper(s.label) = ANY(${params.add(sizes)}::text[]))`);
    }
    if (maxBudget !== null) where.push(`p.price <= ${params.add(maxBudget)}`);
    const rows = await this.many(
      `${PRODUCT_SELECT} WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC, p.id DESC LIMIT ${params.add(limit)}`,
      params.values,
    );
    return rows.map(mapProduct);
  }

  /** Values for the catalogue filter sidebar, taken from visible products. */
  async filterOptions() {
    const base = `FROM products p JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id WHERE ${VISIBLE}`;
    const [categories, sizes, colours, seasons, occasions, price] = await Promise.all([
      this.many(`SELECT DISTINCT c.id, c.name, c.gender ${base} ORDER BY c.gender, c.name`),
      this.many(
        `SELECT DISTINCT s.id, s.label
           FROM products p
           JOIN brands b ON b.id = p.brand_id
           JOIN product_sizes ps ON ps.product_id = p.id
           JOIN sizes s ON s.id = ps.size_id
          WHERE ${VISIBLE}
          ORDER BY s.id`,
      ),
      this.many(`SELECT DISTINCT lower(p.colour) AS value ${base} AND p.colour IS NOT NULL ORDER BY 1`),
      this.many(`SELECT DISTINCT lower(p.season) AS value ${base} AND p.season IS NOT NULL ORDER BY 1`),
      this.many(`SELECT DISTINCT lower(p.occasion) AS value ${base} AND p.occasion IS NOT NULL ORDER BY 1`),
      this.one(`SELECT min(p.price) AS min, max(p.price) AS max ${base}`),
    ]);
    return {
      categories: categories.map((r) => ({ id: r.id, name: r.name, gender: r.gender })),
      sizes: sortSizes(sizes.map((r) => r.label)),
      colours: colours.map((r) => r.value),
      seasons: seasons.map((r) => r.value),
      occasions: occasions.map((r) => r.value),
      priceRange: { min: price?.min === null ? 0 : Number(price.min), max: price?.max === null ? 0 : Number(price.max) },
    };
  }

  /** FR-41: counts a "Buy on Brand" click and returns the brand URL. */
  async recordRedirect(id) {
    const row = await this.one(
      `UPDATE products p SET redirect_count = redirect_count + 1
         FROM brands b
        WHERE p.id = $1 AND b.id = p.brand_id AND p.is_active = TRUE AND b.is_active = TRUE
        RETURNING p.product_url`,
      [id],
    );
    return row?.product_url ?? null;
  }

  // ---------------------------------------------------------------- admin

  async adminList({ brandId = null, q = null, status = null, page = 1, pageSize = 25 }) {
    const params = new ParamList();
    const where = ['TRUE'];
    if (brandId) where.push(`p.brand_id = ${params.add(brandId)}`);
    if (q) where.push(`p.name ILIKE ${params.add(`%${escapeLike(q)}%`)}`);
    if (status === 'active') where.push('p.is_active = TRUE');
    if (status === 'inactive') where.push('p.is_active = FALSE');
    const clause = where.join(' AND ');
    const countRow = await this.one(
      `SELECT count(*)::int AS total FROM products p JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id WHERE ${clause}`,
      params.values,
    );
    const rows = await this.many(
      `${PRODUCT_SELECT} WHERE ${clause} ORDER BY p.id DESC LIMIT ${params.add(pageSize)} OFFSET ${params.add((page - 1) * pageSize)}`,
      params.values,
    );
    return { items: rows.map(mapProduct), total: countRow.total };
  }

  async update(id, fields) {
    const row = await this.one(
      `UPDATE products
          SET name = $2, description = $3, price = $4, currency = $5, category_id = $6,
              colour = $7, season = $8, occasion = $9, product_url = $10, is_active = $11,
              original_price = $12
        WHERE id = $1
        RETURNING id`,
      [id, fields.name, fields.description, fields.price, fields.currency, fields.categoryId,
        fields.colour, fields.season, fields.occasion, fields.productUrl, fields.isActive, fields.originalPrice],
      {
        conflictMessage: 'Another product of this brand already uses that product URL.',
        notFoundMessage: 'That category does not exist.',
      },
    );
    return row ? this.findById(id) : null;
  }

  async setActive(id, isActive) {
    const row = await this.one(`UPDATE products SET is_active = $2 WHERE id = $1 RETURNING id`, [id, isActive]);
    return Boolean(row);
  }

  // ----------------------------------------------------------- feed import

  /** Inserts a product or updates the one with the same brand and URL. */
  async upsertFromFeed(brandId, categoryId, product, tx) {
    const row = await this.one(
      `INSERT INTO products (brand_id, category_id, name, description, price, original_price, currency,
                             colour, season, occasion, product_url, is_active, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, TRUE, COALESCE($12, now()))
       ON CONFLICT (brand_id, product_url) DO UPDATE
          SET category_id = EXCLUDED.category_id, name = EXCLUDED.name, description = EXCLUDED.description,
              price = EXCLUDED.price, original_price = EXCLUDED.original_price, currency = EXCLUDED.currency,
              colour = EXCLUDED.colour, season = EXCLUDED.season, occasion = EXCLUDED.occasion, is_active = TRUE
       RETURNING id, (xmax = 0) AS inserted`,
      [brandId, categoryId, product.name, product.description, product.price, product.originalPrice ?? null,
        product.currency, product.colour, product.season, product.occasion, product.productUrl, product.publishedAt ?? null],
      { tx },
    );
    return { id: row.id, inserted: row.inserted === true || row.inserted === 't' };
  }

  async replaceImages(productId, imageUrls, tx) {
    await this.run(`DELETE FROM product_images WHERE product_id = $1`, [productId], { tx });
    for (const [index, url] of imageUrls.entries()) {
      await this.run(
        `INSERT INTO product_images (product_id, image_url, is_primary) VALUES ($1, $2, $3)`,
        [productId, url, index === 0],
        { tx },
      );
    }
  }

  async replaceSizes(productId, sizeIds, tx) {
    await this.run(`DELETE FROM product_sizes WHERE product_id = $1`, [productId], { tx });
    for (const sizeId of new Set(sizeIds)) {
      await this.run(`INSERT INTO product_sizes (product_id, size_id) VALUES ($1, $2)`, [productId, sizeId], { tx });
    }
  }

  /** SDS 4.6: products missing from a full feed become inactive, never deleted. */
  async deactivateMissing(brandId, keepProductIds, tx) {
    const { rowCount } = await this.run(
      `UPDATE products SET is_active = FALSE
        WHERE brand_id = $1 AND is_active = TRUE AND NOT (id = ANY($2::int[]))`,
      [brandId, keepProductIds],
      { tx },
    );
    return rowCount;
  }

  async countAll() {
    const row = await this.one(`SELECT count(*)::int AS total FROM products WHERE is_active = TRUE`);
    return row.total;
  }
}
