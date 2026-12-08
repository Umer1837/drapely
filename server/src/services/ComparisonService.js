import { ComparisonList } from '../domain/ComparisonList.js';

/**
 * Side-by-side comparison (UC-04, FR-23 to FR-26). The list itself is kept by
 * the browser so Guests can compare too; the server re-checks the 4-product
 * rule (BR-04) and returns the details for the Compare table.
 */
export class ComparisonService {
  #products;

  constructor({ productRepository }) {
    this.#products = productRepository;
  }

  async compare(productIds) {
    const list = new ComparisonList();
    const found = await this.#products.findVisibleByIds(productIds);
    const byId = new Map(found.map((product) => [product.id, product]));
    const missing = [];
    for (const id of productIds) {
      const product = byId.get(id);
      if (product) {
        list.add(product); // throws LimitExceededError on a fifth product
      } else {
        missing.push(id);
      }
    }
    return { items: list.getAll().map((product) => product.toJSON()), missing, maxItems: ComparisonList.MAX_ITEMS };
  }
}
