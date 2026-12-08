import { NotFoundError } from '../errors/index.js';

/**
 * Product detail, brand strip, filter options and brand redirection
 * (FR-11 to FR-15, FR-40, FR-41).
 */
export class CatalogueService {
  #products;
  #brands;
  #sizeCharts;

  constructor({ productRepository, brandRepository, sizeChartRepository }) {
    this.#products = productRepository;
    this.#brands = brandRepository;
    this.#sizeCharts = sizeChartRepository;
  }

  async listActiveBrands() {
    return (await this.#brands.findActive()).map((brand) => brand.toJSON());
  }

  async getFilterOptions() {
    const [brands, options] = await Promise.all([this.#brands.findActive(), this.#products.filterOptions()]);
    return {
      brands: brands.map((b) => ({ id: b.id, name: b.name })),
      genders: ['men', 'women', 'unisex'],
      ...options,
    };
  }

  /** FR-13, FR-15: full detail plus the brand's size chart for the category, if any. */
  async getProduct(productId) {
    const product = await this.#products.findVisibleById(productId);
    if (!product) throw new NotFoundError('This product is no longer available.');
    const [brand, chart] = await Promise.all([
      this.#brands.findById(product.brandId),
      this.#sizeCharts.findFor(product.brandId, product.categoryId),
    ]);
    return {
      ...product.toJSON(),
      brandWebsite: brand?.websiteUrl ?? null,
      sizeChart: chart ? chart.toChartData() : null,
    };
  }

  /** FR-41: count the click; the browser opens the brand URL in a new tab (FR-40). */
  async recordRedirect(productId) {
    const url = await this.#products.recordRedirect(productId);
    if (!url) throw new NotFoundError('This product is no longer available.');
    return { url };
  }
}
