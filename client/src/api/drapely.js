import { apiRequest } from './client.js';

/** One function per API endpoint used by the pages. */

export const authApi = {
  register: (data) => apiRequest('/auth/register', { method: 'POST', body: data }),
  login: (data) => apiRequest('/auth/login', { method: 'POST', body: data }),
  me: () => apiRequest('/auth/me'),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
};

export const catalogueApi = {
  search: (query, signal) => apiRequest('/products', { query, signal }),
  filters: () => apiRequest('/products/filters'),
  product: (id) => apiRequest(`/products/${id}`),
  brands: () => apiRequest('/brands'),
  compare: (ids) => apiRequest('/compare', { query: { ids } }),
  recommendations: () => apiRequest('/recommendations'),
  recordRedirect: (id) => apiRequest(`/products/${id}/redirect`, { method: 'POST' }),
};

export const wishlistApi = {
  list: () => apiRequest('/wishlist'),
  add: (productId) => apiRequest('/wishlist', { method: 'POST', body: { productId } }),
  remove: (productId) => apiRequest(`/wishlist/${productId}`, { method: 'DELETE' }),
};

export const profileApi = {
  get: () => apiRequest('/profile'),
  update: (data) => apiRequest('/profile', { method: 'PUT', body: data }),
};

export const tryOnApi = {
  usage: () => apiRequest('/tryon/usage'),
  list: () => apiRequest('/tryon'),
  start: (productId, photo) => {
    const form = new FormData();
    form.append('productId', String(productId));
    form.append('photo', photo);
    return apiRequest('/tryon', { method: 'POST', form });
  },
  status: (id) => apiRequest(`/tryon/${id}`),
  remove: (id) => apiRequest(`/tryon/${id}`, { method: 'DELETE' }),
  /** Photos and results need the JWT, so they are fetched as blobs. */
  image: async (id, kind, signal) => {
    const response = await apiRequest(`/tryon/${id}/${kind}`, { raw: true, signal });
    return response.blob();
  },
};

export const adminApi = {
  dashboard: () => apiRequest('/admin/dashboard'),
  brands: () => apiRequest('/admin/brands'),
  createBrand: (data) => apiRequest('/admin/brands', { method: 'POST', body: data }),
  updateBrand: (id, data) => apiRequest(`/admin/brands/${id}`, { method: 'PUT', body: data }),
  setBrandStatus: (id, isActive) => apiRequest(`/admin/brands/${id}/status`, { method: 'PATCH', body: { isActive } }),
  syncBrand: (id) => apiRequest(`/admin/brands/${id}/sync`, { method: 'POST' }),
  importFeed: (brandId, file, deactivateMissing) => {
    const form = new FormData();
    form.append('deactivateMissing', String(Boolean(deactivateMissing)));
    form.append('file', file);
    return apiRequest(`/admin/brands/${brandId}/import`, { method: 'POST', form });
  },
  products: (query) => apiRequest('/admin/products', { query }),
  updateProduct: (id, data) => apiRequest(`/admin/products/${id}`, { method: 'PUT', body: data }),
  removeProduct: (id) => apiRequest(`/admin/products/${id}`, { method: 'DELETE' }),
  categories: () => apiRequest('/admin/categories'),
  createCategory: (data) => apiRequest('/admin/categories', { method: 'POST', body: data }),
  updateCategory: (id, data) => apiRequest(`/admin/categories/${id}`, { method: 'PUT', body: data }),
  sizeCharts: () => apiRequest('/admin/size-charts'),
  sizeChart: (brandId, categoryId) => apiRequest('/admin/size-charts', { query: { brandId, categoryId } }),
  saveSizeChart: (data) => apiRequest('/admin/size-charts', { method: 'PUT', body: data }),
  deleteSizeChart: (id) => apiRequest(`/admin/size-charts/${id}`, { method: 'DELETE' }),
  createAdministrator: (data) => apiRequest('/admin/administrators', { method: 'POST', body: data }),
};
