import { User } from './User.js';

const ADMIN_PERMISSIONS = Object.freeze([
  'catalogue:browse',
  'compare:use',
  'admin:dashboard',
  'admin:brands',
  'admin:products',
  'admin:categories',
  'admin:size-charts',
  'admin:users',
]);

/** Platform operator (SRS 2.3). Only Administrators may change the catalogue (BR-03). */
export class Administrator extends User {
  constructor(fields) {
    super({ ...fields, role: 'admin' });
  }

  getDashboardRoute() {
    return '/admin';
  }

  getPermissions() {
    return [...ADMIN_PERMISSIONS];
  }

  /**
   * Imports a brand feed by delegating to the import service, so the
   * administrator is recorded as the actor of the import (SDS Figure 2).
   */
  importCatalogue(importService, brandId, file, options) {
    return importService.importFeed(brandId, file, options);
  }

  /** Re-reads a brand's live catalogue from its online store. */
  syncCatalogue(importService, brandId) {
    return importService.syncBrand(brandId);
  }
}
