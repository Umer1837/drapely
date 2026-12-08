/**
 * The single API client of the Presentation layer (SDS 2.2): it attaches the
 * JWT and turns the server's standard error JSON into an ApiError with a
 * plain-language message (SDS 8.4 step 5).
 */

const TOKEN_KEY = 'drapely.token';
const GENERIC_MESSAGE = 'Something went wrong. Please try again.';

let unauthorizedHandler = null;

export class ApiError extends Error {
  constructor({ status, code, message, fields = [], details = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }

  hasField(name) {
    return this.fields.includes(name);
  }
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked (private mode); the session then lasts until reload.
  }
}

let memoryToken = readStorage(TOKEN_KEY);

export function getToken() {
  return memoryToken;
}

export function setToken(token) {
  memoryToken = token;
  writeStorage(TOKEN_KEY, token);
}

/** Called when a request with a token comes back 401 (expired or invalid). */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function buildUrl(path, query) {
  const url = new URL(`/api${path}`, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length > 0) url.searchParams.set(key, value.join(','));
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

/**
 * @param {string} path API path after /api, e.g. "/products"
 * @param {{method?: string, body?: object, form?: FormData, query?: object, raw?: boolean, signal?: AbortSignal}} options
 */
export async function apiRequest(path, { method = 'GET', body, form, query, raw = false, signal } = {}) {
  const token = getToken();
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(buildUrl(path, query), { method, headers, body: payload, signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError({ status: 0, code: 'NETWORK', message: 'We could not reach Drapely. Check your connection and try again.' });
  }

  if (raw && response.ok) return response;
  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new ApiError({
      status: response.status,
      code: data?.error ?? 'UNKNOWN',
      message: data?.message ?? GENERIC_MESSAGE,
      fields: data?.fields ?? [],
      details: data,
    });
    if (response.status === 401 && token) {
      setToken(null);
      unauthorizedHandler?.(error);
    }
    throw error;
  }
  return data;
}
