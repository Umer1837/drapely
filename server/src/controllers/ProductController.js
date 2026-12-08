import { asyncHandler } from '../middleware/asyncHandler.js';

/** Catalogue, search, comparison and recommendations (UC-03, UC-04, UC-06, UC-08). */
export class ProductController {
  #search;
  #catalogue;
  #comparison;
  #recommendations;

  constructor({ searchService, catalogueService, comparisonService, recommendationEngine }) {
    this.#search = searchService;
    this.#catalogue = catalogueService;
    this.#comparison = comparisonService;
    this.#recommendations = recommendationEngine;
  }

  list = asyncHandler(async (req, res) => {
    res.json(await this.#search.search(req.valid));
  });

  filters = asyncHandler(async (_req, res) => {
    res.json(await this.#catalogue.getFilterOptions());
  });

  brands = asyncHandler(async (_req, res) => {
    res.json({ items: await this.#catalogue.listActiveBrands() });
  });

  detail = asyncHandler(async (req, res) => {
    res.json(await this.#catalogue.getProduct(req.valid.id));
  });

  redirect = asyncHandler(async (req, res) => {
    res.json(await this.#catalogue.recordRedirect(req.valid.id));
  });

  compare = asyncHandler(async (req, res) => {
    res.json(await this.#comparison.compare(req.valid.ids));
  });

  recommendations = asyncHandler(async (req, res) => {
    res.json(await this.#recommendations.getRecommendations(req.user));
  });
}
