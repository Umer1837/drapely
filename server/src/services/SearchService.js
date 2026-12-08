import { ValidationError } from '../errors/index.js';

export const PAGE_SIZE = 24;
const SORTS = ['newest', 'price_asc', 'price_desc', 'discount'];

/**
 * Keyword search and combined filters (UC-03, FR-16 to FR-22).
 * Different filter types combine with AND; values of one type with OR (FR-17).
 */
export class SearchService {
  #products;

  constructor({ productRepository }) {
    this.#products = productRepository;
  }

  /** Turns validated query values into repository criteria. */
  normalise(query) {
    const { minPrice = null, maxPrice = null } = query;
    // FR-19 is a business rule, so it is checked here even though the client checks it too (NFR-07).
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      throw new ValidationError('Minimum price cannot exceed maximum price.', ['minPrice', 'maxPrice']);
    }
    const genders = new Set(query.genders ?? []);
    // A unisex product suits both men and women.
    if (genders.has('men') || genders.has('women')) genders.add('unisex');

    return {
      q: query.q?.trim() || null,
      brandIds: query.brandIds ?? [],
      categoryIds: query.categoryIds ?? [],
      genders: [...genders],
      sizes: (query.sizes ?? []).map((s) => s.toUpperCase()),
      minPrice,
      maxPrice,
      colours: (query.colours ?? []).map((c) => c.toLowerCase()),
      seasons: (query.seasons ?? []).map((s) => s.toLowerCase()),
      occasions: (query.occasions ?? []).map((o) => o.toLowerCase()),
      onSale: Boolean(query.onSale),
      sort: SORTS.includes(query.sort) ? query.sort : 'newest',
      page: Math.max(1, query.page ?? 1),
      pageSize: PAGE_SIZE,
    };
  }

  /** FR-11: 24 products per page with pagination data. */
  async search(query) {
    const criteria = this.normalise(query);
    const { items, total } = await this.#products.search(criteria);
    return {
      items: items.map((product) => product.toCard()),
      page: criteria.page,
      pageSize: criteria.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / criteria.pageSize)),
    };
  }
}
