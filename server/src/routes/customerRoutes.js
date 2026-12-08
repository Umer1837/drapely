import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { idParam, productIdParam, profileSchema, wishlistAddSchema } from '../middleware/schemas.js';
import { uploadPhoto } from '../middleware/upload.js';
import { validate } from '../middleware/validators.js';

/** /api/wishlist, /api/profile, /api/tryon: Customers only (FR-27, UC-05 to UC-07). */
export function customerRoutes({ wishlistController, tryOnController, authenticate, photoStorage, config }) {
  const router = Router();
  const customerOnly = [authenticate, authorize('customer')];

  router.get('/wishlist', customerOnly, wishlistController.list);
  router.post('/wishlist', customerOnly, validate(wishlistAddSchema), wishlistController.add);
  router.delete('/wishlist/:productId', customerOnly, validate(productIdParam), wishlistController.remove);

  router.get('/profile', customerOnly, wishlistController.getProfile);
  router.put('/profile', customerOnly, validate(profileSchema), wishlistController.updateProfile);

  router.get('/tryon/usage', customerOnly, tryOnController.usage);
  router.get('/tryon', customerOnly, tryOnController.list);
  router.post(
    '/tryon',
    customerOnly,
    uploadPhoto({ photoDir: photoStorage.photoDir, maxBytes: config.tryOn.maxPhotoBytes }),
    tryOnController.start,
  );
  router.get('/tryon/:id', customerOnly, validate(idParam), tryOnController.status);
  router.get('/tryon/:id/photo', customerOnly, validate(idParam), tryOnController.photo);
  router.get('/tryon/:id/result', customerOnly, validate(idParam), tryOnController.result);
  router.delete('/tryon/:id', customerOnly, validate(idParam), tryOnController.remove);

  return router;
}
