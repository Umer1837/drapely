/**
 * A fashion brand whose products Drapely lists (SDS Figures 2 and 3).
 * A brand reads its product data through a BrandAdapter, so new kinds of feed
 * can be added without changing the brand or the import service (DD-10).
 */
export class Brand {
  /** sample = offline demo data, json/csv = uploaded feed file, shopify = live store feed. */
  static FEED_TYPES = Object.freeze(['sample', 'json', 'csv', 'shopify']);
  static GENDERS = Object.freeze(['men', 'women', 'unisex']);

  #id;
  #name;
  #logoUrl;
  #websiteUrl;
  #feedType;
  #defaultGender;
  #isActive;
  #adapter = null;

  constructor({ id, name, logoUrl = null, websiteUrl, feedType = 'sample', defaultGender = null, isActive = true }) {
    this.#id = id;
    this.#name = name;
    this.#logoUrl = logoUrl;
    this.#websiteUrl = websiteUrl;
    this.#feedType = feedType;
    this.#defaultGender = defaultGender || null;
    this.#isActive = Boolean(isActive);
  }

  get id() { return this.#id; }
  get name() { return this.#name; }
  get logoUrl() { return this.#logoUrl; }
  get websiteUrl() { return this.#websiteUrl; }
  get feedType() { return this.#feedType; }
  get defaultGender() { return this.#defaultGender; }
  get isActive() { return this.#isActive; }

  /** True when the catalogue can be synced from the brand's online store. */
  hasLiveFeed() {
    return this.#feedType === 'shopify';
  }

  /** BR-07: products of an inactive brand are hidden from shoppers. */
  activate() {
    this.#isActive = true;
  }

  deactivate() {
    this.#isActive = false;
  }

  useAdapter(adapter) {
    this.#adapter = adapter;
    return this;
  }

  /** Reads raw product rows from a source through the brand's adapter. */
  async loadProducts(source) {
    if (!this.#adapter) {
      throw new Error(`No feed adapter set for brand ${this.#name}`);
    }
    return this.#adapter.fetchProducts(source);
  }

  toJSON() {
    return {
      id: this.#id,
      name: this.#name,
      logoUrl: this.#logoUrl,
      websiteUrl: this.#websiteUrl,
      feedType: this.#feedType,
      defaultGender: this.#defaultGender,
      isActive: this.#isActive,
    };
  }
}
