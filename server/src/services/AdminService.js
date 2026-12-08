import { Brand } from '../domain/Brand.js';
import { Category } from '../domain/Category.js';
import { SizeChart } from '../domain/SizeChart.js';
import { NotFoundError, ValidationError } from '../errors/index.js';

const ADMIN_PAGE_SIZE = 25;

/**
 * Administrator use cases (UC-09, UC-10, FR-42 to FR-46). Only reachable
 * through routes guarded by authorize('admin') (BR-03).
 */
export class AdminService {
  #brands;
  #products;
  #categories;
  #sizeCharts;
  #users;
  #tryOns;

  constructor({ brandRepository, productRepository, categoryRepository, sizeChartRepository, userRepository, tryOnRepository }) {
    this.#brands = brandRepository;
    this.#products = productRepository;
    this.#categories = categoryRepository;
    this.#sizeCharts = sizeChartRepository;
    this.#users = userRepository;
    this.#tryOns = tryOnRepository;
  }

  /** FR-46 (and FR-41 redirect clicks per brand). */
  async dashboard() {
    const [brands, customers, tryOnsToday, activeProducts] = await Promise.all([
      this.#brands.findAllWithStats(),
      this.#users.countByRole('customer'),
      this.#tryOns.countAllStartedToday(),
      this.#products.countAll(),
    ]);
    return {
      customers,
      tryOnsToday,
      activeProducts,
      productsPerBrand: brands.map((b) => ({
        brandId: b.id,
        name: b.name,
        isActive: b.isActive,
        productCount: b.productCount,
        redirectClicks: b.redirectClicks,
      })),
    };
  }

  // ---------------------------------------------------------------- brands (FR-42)

  async listBrands() {
    return this.#brands.findAllWithStats();
  }

  async createBrand(input) {
    return (await this.#brands.insert(input)).toJSON();
  }

  async updateBrand(id, input) {
    const existing = await this.#brands.findById(id);
    if (!existing) throw new NotFoundError('Brand not found.');
    const brand = new Brand({ ...existing.toJSON(), ...input, id });
    return (await this.#brands.update(brand)).toJSON();
  }

  /** BR-07: deactivating a brand hides all its products from shoppers. */
  async setBrandActive(id, isActive) {
    const brand = await this.#brands.findById(id);
    if (!brand) throw new NotFoundError('Brand not found.');
    if (isActive) brand.activate();
    else brand.deactivate();
    return (await this.#brands.update(brand)).toJSON();
  }

  // -------------------------------------------------------------- products (FR-44)

  async listProducts({ brandId = null, q = null, status = null, page = 1 }) {
    const { items, total } = await this.#products.adminList({ brandId, q, status, page, pageSize: ADMIN_PAGE_SIZE });
    return {
      items: items.map((p) => p.toJSON()),
      page,
      pageSize: ADMIN_PAGE_SIZE,
      total,
      totalPages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
    };
  }

  /** Edit or reclassify (change category of) a product. */
  async updateProduct(id, input) {
    const existing = await this.#products.findById(id);
    if (!existing) throw new NotFoundError('Product not found.');
    const category = await this.#categories.findById(input.categoryId ?? existing.categoryId);
    if (!category) throw new ValidationError('That category does not exist.', ['categoryId']);
    const current = existing.toJSON();
    const price = input.price ?? current.price;
    const originalPrice = input.originalPrice !== undefined ? input.originalPrice : current.originalPrice;
    if (originalPrice !== null && originalPrice <= price) {
      throw new ValidationError('The original price must be higher than the price, or empty when there is no discount.', ['originalPrice']);
    }
    const merged = {
      name: input.name ?? current.name,
      description: input.description ?? current.description,
      price,
      originalPrice,
      currency: (input.currency ?? current.currency).toUpperCase(),
      categoryId: category.id,
      colour: input.colour !== undefined ? input.colour || null : current.colour,
      season: input.season !== undefined ? input.season || null : current.season,
      occasion: input.occasion !== undefined ? input.occasion || null : current.occasion,
      productUrl: input.productUrl ?? current.productUrl,
      isActive: input.isActive ?? current.isActive,
    };
    return (await this.#products.update(id, merged)).toJSON();
  }

  /** "Remove" keeps the row but hides it, so wishlists and try-on history stay valid. */
  async removeProduct(id) {
    if (!(await this.#products.setActive(id, false))) throw new NotFoundError('Product not found.');
  }

  // ------------------------------------------------------------ categories (UC-10)

  async listCategories() {
    return this.#categories.findAll();
  }

  #checkCategory({ name, gender }) {
    if (!Category.GENDERS.includes(gender)) throw new ValidationError('Choose men, women or unisex.', ['gender']);
    return { name: name.trim(), gender };
  }

  async createCategory(input) {
    return (await this.#categories.insert(this.#checkCategory(input))).toJSON();
  }

  async updateCategory(id, input) {
    const updated = await this.#categories.update(id, this.#checkCategory(input));
    if (!updated) throw new NotFoundError('Category not found.');
    return updated.toJSON();
  }

  // ----------------------------------------------------------- size charts (FR-45)

  async listSizeCharts(brandId = null) {
    return this.#sizeCharts.list(brandId);
  }

  async getSizeChart(brandId, categoryId) {
    const chart = await this.#sizeCharts.findFor(brandId, categoryId);
    return chart ? chart.toJSON() : null;
  }

  async saveSizeChart({ brandId, categoryId, chartData }) {
    const [brand, category] = await Promise.all([this.#brands.findById(brandId), this.#categories.findById(categoryId)]);
    if (!brand) throw new ValidationError('Choose a brand for the size chart.', ['brandId']);
    if (!category) throw new ValidationError('Choose a category for the size chart.', ['categoryId']);
    const chart = new SizeChart({ brandId, categoryId, chartData });
    return (await this.#sizeCharts.upsert(chart)).toJSON();
  }

  async deleteSizeChart(id) {
    if (!(await this.#sizeCharts.delete(id))) throw new NotFoundError('Size chart not found.');
  }

  async listSizes() {
    return this.#categories.findAllSizes();
  }
}
