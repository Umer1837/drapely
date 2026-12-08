import { Customer } from '../../domain/Customer.js';
import { NewestProductsStrategy } from './NewestProductsStrategy.js';
import { PreferenceBasedStrategy } from './PreferenceBasedStrategy.js';

export const RECOMMENDATION_LIMIT = 12;

/**
 * Picks a strategy for the user at run time and delegates the ranking to it
 * (UC-06, FR-31, FR-32, DD-12).
 */
export class RecommendationEngine {
  #products;
  #preferences;
  #preferenceStrategy = new PreferenceBasedStrategy();
  #newestStrategy = new NewestProductsStrategy();
  #strategy = this.#newestStrategy;

  constructor({ productRepository, preferenceRepository }) {
    this.#products = productRepository;
    this.#preferences = preferenceRepository;
  }

  get strategy() {
    return this.#strategy;
  }

  /** Preference-based when the customer has saved preferences, otherwise newest. */
  selectStrategy(customer) {
    this.#strategy = customer instanceof Customer && customer.hasPreferences() ? this.#preferenceStrategy : this.#newestStrategy;
    return this.#strategy;
  }

  /**
   * @param {import('../../domain/User.js').User|null} user null for a Guest
   */
  async getRecommendations(user, limit = RECOMMENDATION_LIMIT) {
    const customer = user instanceof Customer ? user : null;
    if (customer && !customer.preference) {
      customer.attachPreference(await this.#preferences.findByUserId(customer.id));
    }
    const strategy = this.selectStrategy(customer);

    let items = [];
    if (strategy === this.#preferenceStrategy) {
      const candidates = await this.#products.findRecommendationCandidates(customer.preference);
      items = strategy.recommend(customer, candidates, limit);
    }

    // No preferences, or none of the products fit them: show the newest instead.
    let strategyName = strategy.name;
    if (items.length === 0) {
      const newest = await this.#products.findNewest(limit);
      items = this.#newestStrategy.recommend(customer, newest, limit);
      strategyName = strategy === this.#preferenceStrategy ? 'newest-fallback' : this.#newestStrategy.name;
    }
    return { strategy: strategyName, items: items.map((product) => product.toCard()) };
  }
}
