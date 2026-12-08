import { ValidationError } from '../errors/index.js';

const GENDERS = ['men', 'women'];
const SEASONS = ['summer', 'winter', 'spring', 'autumn', 'all-season'];

function uniqueStrings(values) {
  return [...new Set((values ?? []).map((v) => String(v).trim()).filter(Boolean))];
}

function uniqueInts(values) {
  return [...new Set((values ?? []).map(Number).filter((v) => Number.isInteger(v) && v > 0))];
}

/**
 * A customer's saved shopping preferences (FR-30). Used by the
 * PreferenceBasedStrategy to filter and rank products (FR-31).
 */
export class UserPreference {
  static GENDERS = GENDERS;
  static SEASONS = SEASONS;

  #gender;
  #sizes;
  #brandIds;
  #categoryIds;
  #maxBudget;
  #seasons;

  constructor({ gender = null, sizes = [], brandIds = [], categoryIds = [], maxBudget = null, seasons = [] } = {}) {
    this.#gender = gender || null;
    this.#sizes = uniqueStrings(sizes).map((s) => s.toUpperCase());
    this.#brandIds = uniqueInts(brandIds);
    this.#categoryIds = uniqueInts(categoryIds);
    this.#maxBudget = maxBudget === null || maxBudget === undefined || maxBudget === '' ? null : Number(maxBudget);
    this.#seasons = uniqueStrings(seasons).map((s) => s.toLowerCase());
  }

  get gender() { return this.#gender; }
  get sizes() { return [...this.#sizes]; }
  get brandIds() { return [...this.#brandIds]; }
  get categoryIds() { return [...this.#categoryIds]; }
  get maxBudget() { return this.#maxBudget; }
  get seasons() { return [...this.#seasons]; }

  isEmpty() {
    return (
      !this.#gender &&
      this.#sizes.length === 0 &&
      this.#brandIds.length === 0 &&
      this.#categoryIds.length === 0 &&
      this.#maxBudget === null &&
      this.#seasons.length === 0
    );
  }

  /**
   * FR-31 hard rules: the product must suit the saved gender, come in at least
   * one saved size and cost no more than the maximum budget. Unset preferences
   * do not restrict anything.
   */
  accepts(product) {
    if (this.#gender && !product.suitsGender(this.#gender)) return false;
    if (this.#sizes.length > 0 && !this.#sizes.some((size) => product.hasSize(size))) return false;
    return product.isWithinBudget(this.#maxBudget);
  }

  /** Number of saved preferences the product matches; used for ranking. */
  matchScore(product) {
    let score = 0;
    if (this.#gender && product.suitsGender(this.#gender)) score += 1;
    if (this.#sizes.some((size) => product.hasSize(size))) score += 1;
    if (this.#brandIds.includes(product.brandId)) score += 1;
    if (this.#categoryIds.includes(product.categoryId)) score += 1;
    if (product.season && this.#seasons.includes(product.season.toLowerCase())) score += 1;
    if (this.#maxBudget !== null && product.isWithinBudget(this.#maxBudget)) score += 1;
    return score;
  }

  toJSON() {
    return {
      gender: this.#gender,
      sizes: this.sizes,
      brandIds: this.brandIds,
      categoryIds: this.categoryIds,
      maxBudget: this.#maxBudget,
      seasons: this.seasons,
    };
  }

  /** Validates raw input from the Profile form and returns a UserPreference. */
  static fromInput(input = {}) {
    const fields = [];
    const { gender = null, sizes = [], brandIds = [], categoryIds = [], maxBudget = null, seasons = [] } = input ?? {};

    if (gender !== null && gender !== '' && !GENDERS.includes(gender)) fields.push('gender');
    for (const [name, value] of Object.entries({ sizes, brandIds, categoryIds, seasons })) {
      if (!Array.isArray(value)) fields.push(name);
    }
    if (Array.isArray(seasons) && seasons.some((s) => !SEASONS.includes(String(s).toLowerCase()))) {
      fields.push('seasons');
    }
    const budgetGiven = maxBudget !== null && maxBudget !== undefined && maxBudget !== '';
    if (budgetGiven && (!Number.isFinite(Number(maxBudget)) || Number(maxBudget) < 0)) {
      throw new ValidationError('Maximum budget must be a positive number.', ['maxBudget']);
    }
    if (fields.length > 0) {
      throw new ValidationError('Some preferences are not valid. Please check the highlighted fields.', fields);
    }
    return new UserPreference({ gender, sizes, brandIds, categoryIds, maxBudget: budgetGiven ? Number(maxBudget) : null, seasons });
  }
}
