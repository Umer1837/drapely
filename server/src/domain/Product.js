import { sortSizes } from './sizeOrder.js';

/**
 * A clothing product listed by a brand (SDS Figure 2). Fields are private and
 * exposed read-only; rules such as hasSize() live with the data they use.
 */
export class Product {
  #id;
  #brandId;
  #brandName;
  #categoryId;
  #categoryName;
  #gender;
  #name;
  #description;
  #price;
  #originalPrice;
  #currency;
  #colour;
  #season;
  #occasion;
  #sizes;
  #images;
  #productUrl;
  #isActive;
  #redirectCount;
  #createdAt;

  constructor({
    id,
    brandId,
    brandName = null,
    categoryId,
    categoryName = null,
    gender = null,
    name,
    description = '',
    price,
    originalPrice = null,
    currency,
    colour = null,
    season = null,
    occasion = null,
    sizes = [],
    images = [],
    productUrl,
    isActive = true,
    redirectCount = 0,
    createdAt = null,
  }) {
    this.#id = id;
    this.#brandId = brandId;
    this.#brandName = brandName;
    this.#categoryId = categoryId;
    this.#categoryName = categoryName;
    this.#gender = gender;
    this.#name = name;
    this.#description = description;
    this.#price = Number(price);
    const original = originalPrice === null || originalPrice === undefined ? null : Number(originalPrice);
    // Only a higher earlier price is a real discount.
    this.#originalPrice = original !== null && Number.isFinite(original) && original > this.#price ? original : null;
    this.#currency = currency?.trim().toUpperCase() ?? null;
    this.#colour = colour;
    this.#season = season;
    this.#occasion = occasion;
    this.#sizes = sortSizes(sizes);
    this.#images = [...images];
    this.#productUrl = productUrl;
    this.#isActive = Boolean(isActive);
    this.#redirectCount = Number(redirectCount) || 0;
    this.#createdAt = createdAt ? new Date(createdAt) : null;
  }

  get id() { return this.#id; }
  get brandId() { return this.#brandId; }
  get brandName() { return this.#brandName; }
  get categoryId() { return this.#categoryId; }
  get categoryName() { return this.#categoryName; }
  get gender() { return this.#gender; }
  get name() { return this.#name; }
  get price() { return this.#price; }
  get originalPrice() { return this.#originalPrice; }
  get currency() { return this.#currency; }
  get colour() { return this.#colour; }
  get season() { return this.#season; }
  get occasion() { return this.#occasion; }
  get sizes() { return [...this.#sizes]; }
  get images() { return [...this.#images]; }
  get productUrl() { return this.#productUrl; }
  get isActive() { return this.#isActive; }
  get createdAt() { return this.#createdAt; }

  /** FR-18: true when the product is available in the given size. */
  hasSize(size) {
    const wanted = String(size).trim().toUpperCase();
    return this.#sizes.some((label) => label.toUpperCase() === wanted);
  }

  /** True when there is no budget, or the price is within it. */
  isWithinBudget(max) {
    if (max === null || max === undefined) return true;
    return this.#price <= Number(max);
  }

  /** Gender match where a unisex product suits everyone. */
  suitsGender(gender) {
    if (!gender) return true;
    return this.#gender === gender || this.#gender === 'unisex';
  }

  getPrimaryImage() {
    return this.#images[0] ?? null;
  }

  isOnSale() {
    return this.#originalPrice !== null;
  }

  /** Whole-number percentage off the original price, or 0 when not on sale. */
  get discountPercent() {
    if (!this.isOnSale()) return 0;
    return Math.round(((this.#originalPrice - this.#price) / this.#originalPrice) * 100);
  }

  /** Compact view for product cards (FR-12). */
  toCard() {
    return {
      id: this.#id,
      name: this.#name,
      brandId: this.#brandId,
      brandName: this.#brandName,
      price: this.#price,
      originalPrice: this.#originalPrice,
      discountPercent: this.discountPercent,
      currency: this.#currency,
      image: this.getPrimaryImage(),
    };
  }

  /** Full view for Product Detail and Compare (FR-13, FR-25). */
  toJSON() {
    return {
      id: this.#id,
      name: this.#name,
      description: this.#description,
      brandId: this.#brandId,
      brandName: this.#brandName,
      categoryId: this.#categoryId,
      categoryName: this.#categoryName,
      gender: this.#gender,
      price: this.#price,
      originalPrice: this.#originalPrice,
      discountPercent: this.discountPercent,
      currency: this.#currency,
      colour: this.#colour,
      season: this.#season,
      occasion: this.#occasion,
      sizes: this.sizes,
      images: this.images,
      productUrl: this.#productUrl,
      isActive: this.#isActive,
      redirectCount: this.#redirectCount,
      createdAt: this.#createdAt,
    };
  }
}
