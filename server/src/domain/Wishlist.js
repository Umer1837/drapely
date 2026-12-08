import { ConflictError } from '../errors/index.js';

/**
 * A customer's saved products. Product IDs are kept in a Set, so a product can
 * appear at most once (BR-10, FR-28).
 */
export class Wishlist {
  #customerId;
  #productIds;

  constructor(customerId, productIds = []) {
    this.#customerId = customerId;
    this.#productIds = new Set(productIds.map(Number));
  }

  get customerId() { return this.#customerId; }

  get size() {
    return this.#productIds.size;
  }

  contains(productId) {
    return this.#productIds.has(Number(productId));
  }

  /** Adds a product; refuses a duplicate with "Already in your wishlist." */
  add(productId) {
    if (this.contains(productId)) {
      throw new ConflictError('Already in your wishlist.');
    }
    this.#productIds.add(Number(productId));
  }

  remove(productId) {
    return this.#productIds.delete(Number(productId));
  }

  getAll() {
    return [...this.#productIds];
  }
}
