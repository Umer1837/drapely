import { Router } from 'express';
import { loginSchema, registerSchema } from '../middleware/schemas.js';
import { validate } from '../middleware/validators.js';

/** /api/auth */
export function authRoutes({ authController, authenticate }) {
  const router = Router();
  router.post('/register', validate(registerSchema), authController.register);
  router.post('/login', validate(loginSchema), authController.login);
  router.get('/me', authenticate, authController.me);
  router.post('/logout', authController.logout);
  return router;
}
