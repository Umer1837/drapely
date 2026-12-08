import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import {
  adminProductQuerySchema,
  administratorSchema,
  brandSchema,
  brandStatusSchema,
  categorySchema,
  idParam,
  importSchema,
  productUpdateSchema,
  sizeChartQuerySchema,
  sizeChartSchema,
} from '../middleware/schemas.js';
import { uploadFeed } from '../middleware/upload.js';
import { validate } from '../middleware/validators.js';

/** /api/admin: every route needs an Administrator; others get 403 (FR-08, BR-03). */
export function adminRoutes({ adminController, authenticate }) {
  const router = Router();
  router.use(authenticate, authorize('admin'));

  const withId = (schema) => validate((req) => ({ ...idParam(req), ...schema(req) }));

  router.get('/dashboard', adminController.dashboard);

  router.get('/brands', adminController.listBrands);
  router.post('/brands', validate(brandSchema), adminController.createBrand);
  router.put('/brands/:id', withId(brandSchema), adminController.updateBrand);
  router.patch('/brands/:id/status', withId(brandStatusSchema), adminController.setBrandStatus);
  router.post('/brands/:id/import', validate(idParam), uploadFeed(), validate((req) => ({ ...idParam(req), ...importSchema(req) })), adminController.importFeed);
  router.post('/brands/:id/sync', validate(idParam), adminController.syncBrand);

  router.get('/products', validate(adminProductQuerySchema), adminController.listProducts);
  router.put('/products/:id', withId(productUpdateSchema), adminController.updateProduct);
  router.delete('/products/:id', validate(idParam), adminController.removeProduct);

  router.get('/categories', adminController.listCategories);
  router.post('/categories', validate(categorySchema), adminController.createCategory);
  router.put('/categories/:id', withId(categorySchema), adminController.updateCategory);

  router.get('/size-charts', validate(sizeChartQuerySchema), adminController.listSizeCharts);
  router.put('/size-charts', validate(sizeChartSchema), adminController.saveSizeChart);
  router.delete('/size-charts/:id', validate(idParam), adminController.deleteSizeChart);

  router.post('/administrators', validate(administratorSchema), adminController.createAdministrator);

  return router;
}
