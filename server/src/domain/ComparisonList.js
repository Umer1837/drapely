import { LimitExceededError } from '../errors/index.js';

/**
 * Products being compared side by side, capped at four (BR-04, FR-23, FR-24).
 * The list aggregates products: removing one does not affect the product.
 */
export class ComparisonList {
  static MAX_ITEMS = 4;

  #products = [];

  get length() {
    return this.#products.length;
  }

  isFull() {
    return this.#products.length >= ComparisonList.MAX_ITEMS;
  }

  contains(productId) {
    return this.#products.some((product) => product.id === Number(productId));
  }

  /**
   * Adds a product. A product already in the list leaves it unchanged (UC-04 2b);
   * a fifth product is refused (UC-04 2a).
   * @returns {boolean} true when the product was added
   */
  add(product) {
    if (this.contains(product.id)) return false;
    if (this.isFull()) {
      throw new LimitExceededError(`You can compare up to ${ComparisonList.MAX_ITEMS} products.`);
    }
    this.#products.push(product);
    return true;
  }

  remove(productId) {
    const before = this.#products.length;
    this.#products = this.#products.filter((product) => product.id !== Number(productId));
    return this.#products.length < before;
  }

  getAll() {
    return [...this.#products];
  }
}
