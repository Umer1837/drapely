import { loadConfig } from '../src/config.js';
import { BrandRepository } from '../src/repositories/BrandRepository.js';
import { CategoryRepository } from '../src/repositories/CategoryRepository.js';
import { createDatabase } from '../src/repositories/db.js';
import { ProductRepository } from '../src/repositories/ProductRepository.js';
import { SizeChartRepository } from '../src/repositories/SizeChartRepository.js';
import { BrandImportService } from '../src/services/BrandImportService.js';

/**
 * `npm run catalogue:sync`: refreshes every active live-store brand without
 * touching accounts, wishlists or try-ons. Stop the server first when using the
 * embedded database (only one process can open it); with PostgreSQL it can run
 * at any time, e.g. from a nightly scheduled task.
 */
const config = loadConfig();
const db = await createDatabase(config);
try {
  const brands = new BrandRepository(db);
  const importer = new BrandImportService({
    db,
    config,
    brandRepository: brands,
    productRepository: new ProductRepository(db),
    categoryRepository: new CategoryRepository(db),
    sizeChartRepository: new SizeChartRepository(db),
  });
  for (const brand of await brands.findByFeedType('shopify')) {
    if (!brand.isActive) continue;
    try {
      const report = await importer.syncBrand(brand.id);
      console.log(`${brand.name}: ${report.imported} new, ${report.updated} updated, ${report.deactivated} no longer in the store`);
    } catch (error) {
      console.warn(`${brand.name}: sync failed (${error.message})`);
    }
  }
} finally {
  await db.close();
}
