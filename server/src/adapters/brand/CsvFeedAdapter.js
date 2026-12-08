import { parse } from 'csv-parse/sync';
import { ExternalServiceError } from '../../errors/index.js';
import { BrandAdapter } from './BrandAdapter.js';

/**
 * Reads a CSV brand feed uploaded by an Administrator (SI-03). The first line
 * holds the column names; list columns (sizes, image_urls) use "|" separators.
 * source = { buffer }
 */
export class CsvFeedAdapter extends BrandAdapter {
  get type() {
    return 'csv';
  }

  async fetchProducts({ buffer }) {
    try {
      return parse(buffer, {
        columns: true,
        bom: true,
        trim: true,
        skip_empty_lines: true,
        relax_column_count: true,
      });
    } catch (error) {
      throw new ExternalServiceError(`The feed file could not be read as CSV: ${error.message}`, 'feed');
    }
  }
}
