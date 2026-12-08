import { Wishlist } from '../domain/Wishlist.js';
import { NotFoundError } from '../errors/index.js';

/** Saved products (UC-05, FR-27 to FR-29). */
export class WishlistService {
  #wishlists;
  #products;

  constructor({ wishlistRepository, productRepository }) {
    this.#wishlists = wishlistRepository;
    this.#products = productRepository;
  }

  async list(customerId) {
    const entries = await this.#wishlists.findVisibleProducts(customerId);
    return entries.map(({ product, addedAt }) => ({ ...product.toCard(), addedAt }));
  }

  async productIds(customerId) {
    return this.#wishlists.findProductIds(customerId);
  }

  /** SDS 2.4: load the Wishlist; a duplicate throws ConflictError (409). */
  async addItem(customerId, productId) {
    const product = await this.#products.findVisibleById(productId);
    if (!product) throw new NotFoundError('This product is no longer available.');
    const wishlist = new Wishlist(customerId, await this.#wishlists.findProductIds(customerId));
    wishlist.add(productId); // "Already in your wishlist." (FR-28)
    await this.#wishlists.insert(customerId, productId);
    return { productId, count: wishlist.size };
  }

  async removeItem(customerId, productId) {
    const removed = await this.#wishlists.delete(customerId, productId);
    if (!removed) throw new NotFoundError('This product is not in your wishlist.');
  }
}
