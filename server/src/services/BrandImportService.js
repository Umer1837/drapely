import { createBrandAdapter, detectFeedType } from '../adapters/brand/index.js';
import { SizeChart } from '../domain/SizeChart.js';
import { NotFoundError, ValidationError } from '../errors/index.js';

/**
 * Imports a brand's products from a feed (UC-09, FR-42, FR-43). The adapter
 * is chosen from the source type, but every adapter is used through the same
 * BrandAdapter interface (polymorphism, DD-10). Rows are checked one by one
 * (for...of): valid rows are inserted or updated by brand + product URL,
 * invalid rows are reported with their row number and reason.
 */
export class BrandImportService {
  #db;
  #brands;
  #products;
  #categories;
  #sizeCharts;
  #shopify;
  #adapterFactory;

  constructor({ db, brandRepository, productRepository, categoryRepository, sizeChartRepository = null, config = null, adapterFactory = createBrandAdapter }) {
    this.#db = db;
    this.#brands = brandRepository;
    this.#products = productRepository;
    this.#categories = categoryRepository;
    this.#sizeCharts = sizeChartRepository;
    this.#shopify = config?.shopify ?? { maxProducts: 200, maxPages: 2 };
    this.#adapterFactory = adapterFactory;
  }

  /**
   * Admin upload of a JSON or CSV feed file.
   * @param {{originalname: string, mimetype: string, buffer: Buffer}} file
   * @param {{deactivateMissing?: boolean}} [options]
   */
  async importFeed(brandId, file, { deactivateMissing = false } = {}) {
    const feedType = detectFeedType(file?.originalname, file?.mimetype);
    if (!feedType) throw new ValidationError('Only JSON or CSV feeds are supported.', ['file']);
    return this.#import(brandId, feedType, { buffer: file.buffer }, { deactivateMissing });
  }

  /**
   * Re-reads a brand's catalogue from its online store. The whole catalogue is
   * read, so products that disappeared from the store become inactive (SDS 4.6).
   */
  async syncBrand(brandId) {
    const brand = await this.#brands.findById(brandId);
    if (!brand) throw new NotFoundError('Brand not found.');
    if (!brand.hasLiveFeed()) {
      throw new ValidationError(`${brand.name} has no live store feed. Upload a JSON or CSV feed instead.`, ['feedType']);
    }
    const source = {
      storeUrl: brand.websiteUrl,
      defaultGender: brand.defaultGender,
      maxProducts: this.#shopify.maxProducts,
      maxPages: this.#shopify.maxPages,
    };
    return this.#import(brandId, 'shopify', source, { deactivateMissing: true });
  }

  /** Seeds a brand from the offline sample catalogue. */
  async importSampleCatalogue(brandId, filePath) {
    const brand = await this.#brands.findById(brandId);
    if (!brand) throw new NotFoundError('Brand not found.');
    return this.#import(brandId, 'sample', { filePath, brandName: brand.name }, { deactivateMissing: false });
  }

  async #import(brandId, feedType, source, { deactivateMissing }) {
    const brand = await this.#brands.findById(brandId);
    if (!brand) throw new NotFoundError('Brand not found.');

    const adapter = this.#adapterFactory(feedType);
    brand.useAdapter(adapter);
    // Reading the source (possibly over the network) happens before the transaction.
    const rows = await brand.loadProducts(source);

    const report = {
      brandId: brand.id,
      brandName: brand.name,
      feedType,
      totalRows: rows.length,
      imported: 0,
      updated: 0,
      rejected: [],
      deactivated: 0,
      newCategories: [],
      sizeCharts: 0,
      skipped: adapter.summary ?? null,
    };
    const categoryCache = new Map();
    const sizeCache = new Map();
    const chartsDone = new Set();

    await this.#db.transaction(async (tx) => {
      const keptProductIds = [];
      for (const [index, row] of rows.entries()) {
        const rowNumber = index + 1;
        const check = adapter.validateRow(row);
        if (!check.valid) {
          report.rejected.push({ row: rowNumber, reason: check.reason });
          continue;
        }
        const product = adapter.toProduct(row);
        const { category, created } = await this.#categories.findOrCreate(product.categoryName, product.gender, tx, categoryCache);
        if (created) report.newCategories.push(`${category.name} (${category.gender})`);

        const { id, inserted } = await this.#products.upsertFromFeed(brand.id, category.id, product, tx);
        await this.#products.replaceImages(id, product.imageUrls, tx);
        const sizeIds = await this.#categories.ensureSizes(product.sizes, tx, sizeCache);
        await this.#products.replaceSizes(id, [...sizeIds.values()], tx);

        // A feed may carry the brand's own measurements for this category.
        if (product.sizeChart && this.#sizeCharts && !chartsDone.has(category.id)) {
          try {
            const chart = new SizeChart({ brandId: brand.id, categoryId: category.id, chartData: product.sizeChart });
            await this.#sizeCharts.upsert(chart, { tx });
            chartsDone.add(category.id);
            report.sizeCharts += 1;
          } catch {
            // An unusable chart never blocks the product import.
          }
        }

        keptProductIds.push(id);
        if (inserted) report.imported += 1;
        else report.updated += 1;
      }
      // SDS 4.6: a full feed replaces the catalogue; missing products become inactive.
      if (deactivateMissing && keptProductIds.length > 0) {
        report.deactivated = await this.#products.deactivateMissing(brand.id, keptProductIds, tx);
      }
    });

    return report;
  }
}
