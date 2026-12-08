/**
 * Abstract ranking rule (Strategy pattern, SDS Figure 3, DD-12).
 * RecommendationEngine calls recommend() without knowing which rule it holds.
 */
export class RecommendationStrategy {
  constructor() {
    if (new.target === RecommendationStrategy) {
      throw new TypeError('RecommendationStrategy is abstract.');
    }
  }

  /** Short name returned to the client so it can label the list. Abstract. */
  get name() {
    throw new Error(`${this.constructor.name} must implement name`);
  }

  /**
   * Abstract.
   * @param {import('../../domain/Customer.js').Customer|null} customer
   * @param {import('../../domain/Product.js').Product[]} products
   * @param {number} limit
   * @returns {import('../../domain/Product.js').Product[]}
   */
  recommend(_customer, _products, _limit) {
    throw new Error(`${this.constructor.name} must implement recommend()`);
  }
}

/** Newest first, with the id as a tie-breaker. */
export function byNewest(a, b) {
  const timeA = a.createdAt?.getTime() ?? 0;
  const timeB = b.createdAt?.getTime() ?? 0;
  return timeB - timeA || b.id - a.id;
}
