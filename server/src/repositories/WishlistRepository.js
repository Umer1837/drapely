import { BaseRepository } from './BaseRepository.js';
import { mapProduct } from './ProductRepository.js';

/** Data access for WISHLIST_ITEMS. The composite key also blocks duplicates (BR-10). */
export class WishlistRepository extends BaseRepository {
  async findProductIds(userId) {
    const rows = await this.many(`SELECT product_id FROM wishlist_items WHERE user_id = $1`, [userId]);
    return rows.map((row) => row.product_id);
  }

  /** Saved products that shoppers may still see (FR-14), newest first. */
  async findVisibleProducts(userId) {
    const rows = await this.many(
      `SELECT p.id, p.brand_id, b.name AS brand_name, p.category_id, c.name AS category_name, c.gender,
              p.name, p.description, p.price, p.currency, p.colour, p.season, p.occasion,
              p.product_url, p.is_active, p.redirect_count, p.created_at,
              COALESCE((SELECT json_agg(pi.image_url ORDER BY pi.is_primary DESC, pi.id)
                          FROM product_images pi WHERE pi.product_id = p.id), '[]'::json) AS images,
              COALESCE((SELECT json_agg(s.label ORDER BY s.id)
                          FROM product_sizes ps JOIN sizes s ON s.id = ps.size_id
                         WHERE ps.product_id = p.id), '[]'::json) AS sizes,
              w.added_at
         FROM wishlist_items w
         JOIN products p ON p.id = w.product_id
         JOIN brands b ON b.id = p.brand_id
         JOIN categories c ON c.id = p.category_id
        WHERE w.user_id = $1 AND p.is_active = TRUE AND b.is_active = TRUE
        ORDER BY w.added_at DESC`,
      [userId],
    );
    return rows.map((row) => ({ product: mapProduct(row), addedAt: row.added_at }));
  }

  async insert(userId, productId) {
    await this.run(`INSERT INTO wishlist_items (user_id, product_id) VALUES ($1, $2)`, [userId, productId], {
      conflictMessage: 'Already in your wishlist.',
      notFoundMessage: 'This product is no longer available.',
    });
  }

  async delete(userId, productId) {
    const { rowCount } = await this.run(`DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2`, [userId, productId]);
    return rowCount > 0;
  }
}
