const REQUIRED_FIELDS = Object.freeze([
  ['name', 'product name'],
  ['price', 'price'],
  ['currency', 'currency'],
  ['category', 'category'],
  ['image_url', 'image URL'],
  ['product_url', 'product URL'],
]);

const GENDERS = ['men', 'women', 'unisex'];

/** "imageUrl", "Image URL" and "image-url" all become "image_url". */
function normaliseKey(key) {
  return String(key)
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[\s-]+/g, '_')
    .toLowerCase();
}

function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function isUrlOrPath(value) {
  const text = String(value).trim();
  if (text.startsWith('/')) return true;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Abstract reader of brand product data (SDS Figure 3, DD-10). Each subclass
 * reads a different source in fetchProducts(); the shared validateRow() and
 * toProduct() turn any source's rows into one product shape.
 */
export class BrandAdapter {
  static REQUIRED_FIELDS = REQUIRED_FIELDS;

  constructor() {
    if (new.target === BrandAdapter) {
      throw new TypeError('BrandAdapter is abstract: use a concrete feed adapter.');
    }
  }

  /** Feed type handled by the adapter ('sample', 'json' or 'csv'). Abstract. */
  get type() {
    throw new Error(`${this.constructor.name} must implement type`);
  }

  /**
   * Reads raw rows from a source. Abstract.
   * @returns {Promise<object[]>}
   */
  async fetchProducts(_source) {
    throw new Error(`${this.constructor.name} must implement fetchProducts()`);
  }

  /** Copies a raw row with consistent snake_case keys and merged image fields. */
  normaliseRow(row) {
    const result = {};
    for (const [key, value] of Object.entries(row ?? {})) {
      result[normaliseKey(key)] = typeof value === 'string' ? value.trim() : value;
    }
    // URLs may contain commas, so image lists are separated by "|" only.
    const images = this.splitList(result.image_urls ?? result.images ?? result.image_url, /\|/);
    if (images.length > 0) result.image_url = images[0];
    result.image_urls = images;
    return result;
  }

  /**
   * Checks one row. Returns { valid: true } or { valid: false, reason } where
   * the reason is shown in the import report (FR-43, UC-09 3a).
   */
  validateRow(rawRow) {
    if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) {
      return { valid: false, reason: 'Row is not a product record' };
    }
    const row = this.normaliseRow(rawRow);
    for (const [field, label] of REQUIRED_FIELDS) {
      if (isBlank(row[field])) return { valid: false, reason: `Missing ${label}` };
    }
    const price = Number(String(row.price).replace(/,/g, ''));
    if (!Number.isFinite(price) || price < 0) return { valid: false, reason: 'Invalid price' };
    if (!/^[A-Za-z]{3}$/.test(String(row.currency))) return { valid: false, reason: 'Invalid currency code' };
    if (String(row.name).length > 200) return { valid: false, reason: 'Product name is too long' };
    if (!isUrlOrPath(row.product_url)) return { valid: false, reason: 'Invalid product URL' };
    if (row.image_urls.some((url) => !isUrlOrPath(url))) return { valid: false, reason: 'Invalid image URL' };
    if (!isBlank(row.gender) && !GENDERS.includes(String(row.gender).toLowerCase())) {
      return { valid: false, reason: 'Invalid gender' };
    }
    const original = row.original_price ?? row.compare_at_price;
    if (!isBlank(original) && !(Number(String(original).replace(/,/g, '')) >= 0)) {
      return { valid: false, reason: 'Invalid original price' };
    }
    return { valid: true };
  }

  /** The earlier price when it is higher than the current one (a discount), otherwise null. */
  #originalPrice(row, price) {
    const raw = row.original_price ?? row.compare_at_price;
    if (isBlank(raw)) return null;
    const value = Number(String(raw).replace(/,/g, ''));
    return Number.isFinite(value) && value > price ? value : null;
  }

  #date(value) {
    if (isBlank(value)) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  /** Turns a valid row into the product shape used by BrandImportService. */
  toProduct(rawRow) {
    const row = this.normaliseRow(rawRow);
    const price = Number(String(row.price).replace(/,/g, ''));
    return {
      name: String(row.name),
      description: isBlank(row.description) ? '' : String(row.description),
      price,
      originalPrice: this.#originalPrice(row, price),
      publishedAt: this.#date(row.published_at),
      sizeChart: row.size_chart && typeof row.size_chart === 'object' ? row.size_chart : null,
      currency: String(row.currency).toUpperCase(),
      categoryName: String(row.category),
      gender: isBlank(row.gender) ? 'unisex' : String(row.gender).toLowerCase(),
      colour: isBlank(row.colour ?? row.color) ? null : String(row.colour ?? row.color),
      season: isBlank(row.season) ? null : String(row.season).toLowerCase(),
      occasion: isBlank(row.occasion) ? null : String(row.occasion).toLowerCase(),
      sizes: this.splitList(row.sizes).map((s) => s.toUpperCase()),
      imageUrls: row.image_urls,
      productUrl: String(row.product_url),
    };
  }

  /** Accepts an array or a "S|M|L" / "S, M, L" string. */
  splitList(value, separator = /[|;,]/) {
    if (isBlank(value)) return [];
    const items = Array.isArray(value) ? value : String(value).split(separator);
    return items.map((item) => String(item).trim()).filter(Boolean);
  }
}
