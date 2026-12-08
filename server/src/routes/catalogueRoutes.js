import { Router } from 'express';
import { compareSchema, idParam, productQuerySchema } from '../middleware/schemas.js';
import { validate } from '../middleware/validators.js';

/** /api/products, /api/brands, /api/compare, /api/recommendations: open to Guests. */
export function catalogueRoutes({ productController, optionalAuthenticate }) {
  const router = Router();
  router.get('/products', validate(productQuerySchema), productController.list);
  router.get('/products/filters', productController.filters);
  router.get('/products/:id', validate(idParam), productController.detail);
  router.post('/products/:id/redirect', validate(idParam), productController.redirect);
  router.get('/brands', productController.brands);
  router.get('/compare', validate(compareSchema), productController.compare);
  router.get('/recommendations', optionalAuthenticate, productController.recommendations);
  return router;
}
