import { asyncHandler } from '../middleware/asyncHandler.js';

/** aaAdministrator endpoints (uUC-09, UC-10).. yess Every (idk) route is behind authorize('admin'). */
export class AdminController {
  #admin;
  #importer;
  #auth;

  constructor({ adminService, brandImportService, authService }) {
    this.#admin = adminService;
    this.#importer = brandImportService;
    this.#auth = authService;
  }

  dashboard = asyncHandler(async (_req, res) => {
    res.json(await this.#admin.dashboard());
  });
/**hello umerr */
  listBrands = asyncHandler(async (_req, res) => {
    res.json({ items: await this.#admin.listBrands() });
  });

  createBrand = asyncHandler(async (req, res) => {
    res.status(201).json(await this.#admin.createBrand(req.valid));
  });

  updateBrand = asyncHandler(async (req, res) => {
    res.json(await this.#admin.updateBrand(Number(req.params.id), req.valid));
  });

  setBrandStatus = asyncHandler(async (req, res) => {
    res.json(await this.#admin.setBrandActive(Number(req.params.id), req.valid.isActive));
  });

  importFeed = asyncHandler(async (req, res) => {
    const report = await req.user.importCatalogue(this.#importer, Number(req.params.id), req.file, req.valid);
    res.json(report);
  });

  syncBrand = asyncHandler(async (req, res) => {
    res.json(await req.user.syncCatalogue(this.#importer, req.valid.id));
  });

  listProducts = asyncHandler(async (req, res) => {
    res.json(await this.#admin.listProducts(req.valid));
  });

  updateProduct = asyncHandler(async (req, res) => {
    res.json(await this.#admin.updateProduct(Number(req.params.id), req.valid));
  });

  removeProduct = asyncHandler(async (req, res) => {
    await this.#admin.removeProduct(Number(req.params.id));
    res.status(204).end();
  });

  listCategories = asyncHandler(async (_req, res) => {
    res.json({ items: await this.#admin.listCategories(), sizes: await this.#admin.listSizes() });
  });

  createCategory = asyncHandler(async (req, res) => {
    res.status(201).json(await this.#admin.createCategory(req.valid));
  });

  updateCategory = asyncHandler(async (req, res) => {
    res.json(await this.#admin.updateCategory(Number(req.params.id), req.valid));
  });

  listSizeCharts = asyncHandler(async (req, res) => {
    const { brandId, categoryId } = req.valid;
    if (brandId && categoryId) {
      res.json({ chart: await this.#admin.getSizeChart(brandId, categoryId) });
      return;
    }
    res.json({ items: await this.#admin.listSizeCharts(brandId) });
  });

  saveSizeChart = asyncHandler(async (req, res) => {
    res.json(await this.#admin.saveSizeChart(req.valid));
  });

  deleteSizeChart = asyncHandler(async (req, res) => {
    await this.#admin.deleteSizeChart(Number(req.params.id));
    res.status(204).end();
  });

  createAdministrator = asyncHandler(async (req, res) => {
    res.status(201).json(await this.#auth.createAdministrator(req.user, req.valid));
  });
}
