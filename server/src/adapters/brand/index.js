import { CsvFeedAdapter } from './CsvFeedAdapter.js';
import { JsonFeedAdapter } from './JsonFeedAdapter.js';
import { SampleCatalogueAdapter } from './SampleCatalogueAdapter.js';
import { ShopifyFeedAdapter } from './ShopifyFeedAdapter.js';

export { BrandAdapter } from './BrandAdapter.js';
export { CsvFeedAdapter, JsonFeedAdapter, SampleCatalogueAdapter, ShopifyFeedAdapter };

const ADAPTERS = {
  sample: () => new SampleCatalogueAdapter(),
  json: () => new JsonFeedAdapter(),
  csv: () => new CsvFeedAdapter(),
  shopify: () => new ShopifyFeedAdapter(),
};

/** Returns the adapter for a feed type, or null when the type is unsupported. */
export function createBrandAdapter(feedType) {
  const factory = ADAPTERS[feedType];
  return factory ? factory() : null;
}

/** Works out the feed type of an uploaded file from its name and MIME type. */
export function detectFeedType(fileName = '', mimeType = '') {
  const name = fileName.toLowerCase();
  if (name.endsWith('.json') || mimeType === 'application/json') return 'json';
  if (name.endsWith('.csv') || mimeType === 'text/csv') return 'csv';
  return null;
}
