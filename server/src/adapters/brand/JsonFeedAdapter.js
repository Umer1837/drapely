import { ExternalServiceError } from '../../errors/index.js';
import { BrandAdapter } from './BrandAdapter.js';

/**
 * Reads a JSON brand feed uploaded by an Administrator (SI-03).
 * Accepts either an array of products or { "products": [...] }.
 * source = { buffer }
 */
export class JsonFeedAdapter extends BrandAdapter {
  get type() {
    return 'json';
  }

  async fetchProducts({ buffer }) {
    let data;
    try {
      const BOM = String.fromCharCode(0xfeff);
      const text = buffer.toString('utf8');
      data = JSON.parse(text.startsWith(BOM) ? text.slice(1) : text);
    } catch {
      throw new ExternalServiceError('The feed file could not be read. Check that it is valid JSON.', 'feed');
    }
    const rows = Array.isArray(data) ? data : data?.products;
    if (!Array.isArray(rows)) {
      throw new ExternalServiceError('The JSON feed must be a list of products or { "products": [...] }.', 'feed');
    }
    return rows;
  }
}
