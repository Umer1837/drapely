import { ExternalServiceError } from '../../errors/index.js';
import { BrandAdapter } from './BrandAdapter.js';
import {
  detectCategory,
  detectColour,
  detectGender,
  detectOccasion,
  detectSeason,
  detectSizes,
  htmlToText,
  isKids,
  isNonApparel,
  sizeChartFromTags,
} from './shopify/classify.js';

const PAGE_SIZE = 250; // Shopify's maximum per request
const MAX_ATTEMPTS = 4;
const PAGE_DELAY_MS = 1000;

/**
 * Reads a brand's live catalogue from its Shopify online store, using the
 * public product feed every Shopify store publishes at /products.json
 * (SI-03 "brand feed ... API response"). Only in-stock adult clothing is kept;
 * each product becomes one feed row, so the shared validateRow()/toProduct()
 * of BrandAdapter apply unchanged (DD-10).
 *
 * source = { storeUrl, defaultGender?, maxProducts?, maxPages? }
 */
export class ShopifyFeedAdapter extends BrandAdapter {
  #fetch;
  #delayScale;
  #summary = null;

  /** delayScale 0 removes the waits (used by tests with a fake fetch). */
  constructor({ fetchImpl = globalThis.fetch, delayScale = 1 } = {}) {
    super();
    this.#fetch = fetchImpl;
    this.#delayScale = delayScale;
  }

  get type() {
    return 'shopify';
  }

  /** Counts from the last fetch: how many products were read and why some were left out. */
  get summary() {
    return this.#summary;
  }

  /** Waits between requests so the store's rate limit is respected. */
  #pause(ms) {
    return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
  }

  async #getJson(url) {
    let response;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        // Shopify rate-limits unknown crawler user agents, so the standard client headers are used.
        response = await this.#fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(30_000),
        });
      } catch (error) {
        throw new ExternalServiceError(`The brand's online store could not be reached (${error.name === 'TimeoutError' ? 'timed out' : error.message}).`, 'feed');
      }
      // 429 Too Many Requests / 503: back off and try again, honouring Retry-After.
      if ((response.status === 429 || response.status === 503) && attempt < MAX_ATTEMPTS) {
        const retryAfter = Number(response.headers?.get?.('retry-after'));
        const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 30) : 2 ** attempt;
        await this.#pause(seconds * 1000 * this.#delayScale);
        continue;
      }
      break;
    }
    if (!response.ok) {
      throw new ExternalServiceError(`The brand's online store did not return its product feed (HTTP ${response.status}).`, 'feed');
    }
    try {
      return await response.json();
    } catch {
      throw new ExternalServiceError("The brand's online store returned an unreadable product feed.", 'feed');
    }
  }

  /** Shopify publishes the store currency in /meta.json; Pakistani stores use PKR. */
  async #currency(origin) {
    try {
      const meta = await this.#getJson(`${origin}/meta.json`);
      return /^[A-Z]{3}$/.test(meta?.currency ?? '') ? meta.currency : 'PKR';
    } catch {
      return 'PKR';
    }
  }

  async fetchProducts({ storeUrl, defaultGender = null, maxProducts = 250, maxPages = 2 }) {
    let origin;
    try {
      origin = new URL(storeUrl).origin;
    } catch {
      throw new ExternalServiceError('The brand website URL is not valid.', 'feed');
    }
    const currency = await this.#currency(origin);
    const summary = { fetched: 0, kept: 0, kids: 0, nonClothing: 0, soldOut: 0, unclassified: 0 };
    const rows = [];

    for (let page = 1; page <= maxPages && rows.length < maxProducts; page += 1) {
      await this.#pause(PAGE_DELAY_MS * this.#delayScale);
      const data = await this.#getJson(`${origin}/products.json?limit=${PAGE_SIZE}&page=${page}`);
      const products = Array.isArray(data?.products) ? data.products : [];
      for (const product of products) {
        summary.fetched += 1;
        const { row, skip } = this.toFeedRow(product, { origin, currency, defaultGender });
        if (skip) {
          summary[skip] += 1;
          continue;
        }
        rows.push(row);
        if (rows.length >= maxProducts) break;
      }
      if (products.length < PAGE_SIZE) break; // last page
    }

    summary.kept = rows.length;
    this.#summary = summary;
    return rows;
  }

  /**
   * Maps one Shopify product to a Drapely feed row, or says why it is skipped:
   * 'soldOut', 'kids', 'nonClothing' or 'unclassified'.
   */
  toFeedRow(product, { origin, currency = 'PKR', defaultGender = null }) {
    const info = {
      title: product.title ?? '',
      productType: product.product_type ?? '',
      vendor: product.vendor ?? '',
      tags: Array.isArray(product.tags) ? product.tags : String(product.tags ?? '').split(','),
    };
    const inStock = (product.variants ?? []).filter((variant) => variant.available !== false);
    if (inStock.length === 0) return { skip: 'soldOut' };

    const sizes = detectSizes(product);
    if (isKids({ ...info, sizes })) return { skip: 'kids' };
    if (isNonApparel(info)) return { skip: 'nonClothing' };

    const gender = detectGender(info, defaultGender);
    const category = detectCategory(info, gender);
    if (!category) return { skip: 'unclassified' };

    // The cheapest variant in stock sets the price; its compare-at price is the original.
    const cheapest = inStock.reduce((best, variant) => (Number(variant.price) < Number(best.price) ? variant : best));
    const description = htmlToText(product.body_html);
    const images = [...new Set((product.images ?? []).map((image) => image.src).filter(Boolean))].slice(0, 6);

    return {
      row: {
        name: info.title.trim(),
        description,
        price: cheapest.price,
        original_price: cheapest.compare_at_price ?? null,
        currency,
        category,
        gender,
        colour: detectColour(product, description),
        season: detectSeason(info),
        occasion: detectOccasion(info),
        // Unstitched fabric is sold by the piece, not in clothing sizes.
        sizes: category === 'Unstitched' ? [] : sizes,
        image_urls: images,
        product_url: `${origin}/products/${product.handle}`,
        published_at: product.published_at ?? product.created_at ?? null,
        size_chart: sizeChartFromTags(product),
      },
    };
  }
}
