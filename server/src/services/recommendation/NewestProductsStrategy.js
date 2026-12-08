import { RecommendationStrategy, byNewest } from './RecommendationStrategy.js';

/** FR-32: Guests and Customers without preferences see the newest products. */
export class NewestProductsStrategy extends RecommendationStrategy {
  get name() {
    return 'newest';
  }

  recommend(_customer, products, limit = 12) {
    return [...products].sort(byNewest).slice(0, limit);
  }
}
