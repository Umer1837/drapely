import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { adminRoutes } from './routes/adminRoutes.js';
import { authRoutes } from './routes/authRoutes.js';
import { catalogueRoutes } from './routes/catalogueRoutes.js';
import { customerRoutes } from './routes/customerRoutes.js';

/** Builds the Express application (API layer) from a wired container. */
export function createApp(container, { logger = console } = {}) {
  const { config } = container;
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          connectSrc: ["'self'"],
        },
      },
    }),
  );
  app.use(cors({ origin: config.clientOrigin, exposedHeaders: ['Content-Type'] }));
  app.use(express.json({ limit: '1mb' }));

  // Public catalogue images (sample catalogue). Try-on photos are never static.
  app.use('/static', express.static(config.publicDir, { maxAge: '7d', fallthrough: false }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', database: container.db.kind, tryOnProvider: container.tryOnService.providerName });
  });

  app.use('/api/auth', authRoutes(container));
  app.use('/api/admin', adminRoutes(container));
  app.use('/api', catalogueRoutes(container));
  app.use('/api', customerRoutes(container));
  app.use('/api', notFoundHandler);

  // In production the server also serves the built React app.
  if (fs.existsSync(path.join(config.clientDistDir, 'index.html'))) {
    app.use(express.static(config.clientDistDir));
    app.get('*', (_req, res) => res.sendFile(path.join(config.clientDistDir, 'index.html')));
  }

  app.use(createErrorHandler(logger));
  return app;
}
