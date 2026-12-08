import fs from 'node:fs/promises';
import { ExternalServiceError } from '../../errors/index.js';
import { BrandAdapter } from './BrandAdapter.js';

/**
 * Reads the seeded demonstration catalogue (SRS "sample catalogue"), used for
 * brands without a permitted feed (C-03, A-01).
 * source = { filePath, brandName }
 */
export class SampleCatalogueAdapter extends BrandAdapter {
  get type() {
    return 'sample';
  }

  async fetchProducts({ filePath, brandName }) {
    let rows;
    try {
      rows = JSON.parse(await fs.readFile(filePath, 'utf8'));
    } catch (error) {
      throw new ExternalServiceError(`The sample catalogue could not be read: ${error.message}`, 'feed');
    }
    if (!Array.isArray(rows)) {
      throw new ExternalServiceError('The sample catalogue must be a JSON array.', 'feed');
    }
    const wanted = String(brandName).toLowerCase();
    return rows.filter((row) => String(row.brand ?? '').toLowerCase() === wanted);
  }
}
