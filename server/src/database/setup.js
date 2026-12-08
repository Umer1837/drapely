import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { UserPreference } from '../domain/UserPreference.js';
import { BrandRepository } from '../repositories/BrandRepository.js';
import { CategoryRepository } from '../repositories/CategoryRepository.js';
import { PreferenceRepository } from '../repositories/PreferenceRepository.js';
import { ProductRepository } from '../repositories/ProductRepository.js';
import { SchemaRepository } from '../repositories/SchemaRepository.js';
import { SizeChartRepository } from '../repositories/SizeChartRepository.js';
import { UserRepository } from '../repositories/UserRepository.js';
import { BrandImportService } from '../services/BrandImportService.js';

export async function isDatabaseReady(db) {
  return new SchemaRepository(db).isReady();
}

function describeSkipped(skipped) {
  if (!skipped) return '';
  const parts = [
    ['kids', 'kids'],
    ['nonClothing', 'not clothing'],
    ['soldOut', 'sold out'],
    ['unclassified', 'unclassified'],
  ]
    .filter(([key]) => skipped[key] > 0)
    .map(([key, label]) => `${skipped[key]} ${label}`);
  return parts.length ? ` (left out: ${parts.join(', ')})` : '';
}

/** Live catalogue: every brand in database/brands.json, synced from its online store. */
async function loadLiveCatalogue({ config, brands, importer, logger }) {
  const list = JSON.parse(await fs.readFile(path.join(config.databaseDir, 'brands.json'), 'utf8'));
  let total = 0;
  for (const entry of list) {
    const brand = await brands.insert(entry);
    try {
      const report = await importer.syncBrand(brand.id);
      total += report.imported + report.updated;
      logger.log(`[db] ${brand.name}: ${report.imported} products${describeSkipped(report.skipped)}`);
    } catch (error) {
      logger.warn(`[db] ${brand.name}: could not sync (${error.message}). Retry later from Admin > Brands.`);
    }
  }
  return total;
}

/** Offline catalogue: fictional brands with generated images (tests and no-network demos). */
async function loadSampleCatalogue({ config, schema, brands, importer, logger }) {
  const sampleDir = path.join(config.databaseDir, 'sample');
  await schema.runScript(await fs.readFile(path.join(sampleDir, 'brands.sql'), 'utf8'));
  let total = 0;
  for (const brand of await brands.findByFeedType('sample')) {
    const report = await importer.importSampleCatalogue(brand.id, path.join(sampleDir, 'catalogue.json'));
    total += report.imported;
    if (report.rejected.length > 0) logger.warn(`[db] ${brand.name}: ${report.rejected.length} sample rows rejected`);
  }
  await schema.runScript(await fs.readFile(path.join(sampleDir, 'size-charts.sql'), 'utf8'));
  await schema.spreadProductDates();
  logger.log(`[db] imported ${total} sample products`);
  return total;
}

/**
 * Drops and recreates every table, loads reference data (database/seed.sql),
 * creates the seed accounts from environment variables and loads the
 * catalogue (live from brand stores by default, or the offline sample).
 */
export async function resetDatabase(db, config, logger = console, { source = config.catalogueSource } = {}) {
  const schema = new SchemaRepository(db);
  const users = new UserRepository(db);
  const brands = new BrandRepository(db);

  await schema.dropAll();
  await schema.runScript(await fs.readFile(path.join(config.databaseDir, 'schema.sql'), 'utf8'));
  await schema.runScript(await fs.readFile(path.join(config.databaseDir, 'seed.sql'), 'utf8'));
  logger.log('[db] schema and reference data loaded');

  const { admin, customer } = config.seedAccounts;
  const createAccount = async (account, role) =>
    users.insert({
      fullName: account.fullName,
      email: account.email,
      passwordHash: await bcrypt.hash(account.password, config.bcryptRounds),
      role,
    });
  await createAccount(admin, 'admin');
  const demoCustomer = await createAccount(customer, 'customer');
  logger.log(`[db] created administrator ${admin.email} and demo customer ${customer.email} (passwords from server/.env)`);

  const importer = new BrandImportService({
    db,
    config,
    brandRepository: brands,
    productRepository: new ProductRepository(db),
    categoryRepository: new CategoryRepository(db),
    sizeChartRepository: new SizeChartRepository(db),
  });
  const context = { config, schema, brands, importer, logger };

  let catalogue = source;
  if (source === 'live') {
    logger.log('[db] syncing brand catalogues from their online stores (this takes a minute)...');
    const total = await loadLiveCatalogue(context);
    if (total === 0) {
      logger.warn('[db] no live products could be loaded (offline?). Using the offline sample catalogue instead.');
      await schema.deleteBrandsWithoutProducts();
      catalogue = 'sample';
    } else {
      logger.log(`[db] ${total} live products loaded`);
    }
  }
  if (catalogue === 'sample') await loadSampleCatalogue(context);

  // Preferences for the demo customer, so personalised recommendations show at once.
  await new PreferenceRepository(db).save(
    demoCustomer.id,
    new UserPreference({
      gender: 'women',
      sizes: ['S', 'M'],
      maxBudget: catalogue === 'live' ? 12000 : 9000,
      seasons: [catalogue === 'live' ? 'winter' : 'summer'],
    }),
  );
  return { catalogue };
}
