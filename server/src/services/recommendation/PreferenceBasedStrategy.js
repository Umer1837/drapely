import { RecommendationStrategy, byNewest } from './RecommendationStrategy.js';

/**
 * FR-31: keep products that suit the customer's gender, come in at least one
 * saved size and fit the budget, then rank them by the number of matching
 * preferences (map + sort, SDS 3.6).
 */
export class PreferenceBasedStrategy extends RecommendationStrategy {
  get name() {
    return 'preferences';
  }

  recommend(customer, products, limit = 12) {
    const preference = customer.preference;
    return products
      .filter((product) => preference.accepts(product))
      .map((product) => ({ product, score: preference.matchScore(product) }))
      .sort((a, b) => b.score - a.score || byNewest(a.product, b.product))
      .slice(0, limit)
      .map(({ product }) => product);
  }
}
