import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const MIME_BY_EXTENSION = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const EXTENSION_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

const MAX_RESULT_BYTES = 30 * 1024 * 1024;

/**
 * Private disk storage for try-on photos and results (DD-15). Files are never
 * served statically: they are read only through owner-checked endpoints and
 * deleted after 24 hours (NFR-09, BR-06).
 */
export class PhotoStorage {
  #photoDir;
  #resultDir;
  #publicDir;

  constructor({ uploadDir, publicDir }) {
    this.#photoDir = path.join(uploadDir, 'photos');
    this.#resultDir = path.join(uploadDir, 'results');
    this.#publicDir = publicDir;
  }

  get photoDir() {
    return this.#photoDir;
  }

  async init() {
    await fs.mkdir(this.#photoDir, { recursive: true });
    await fs.mkdir(this.#resultDir, { recursive: true });
  }

  static mimeTypeOf(fileName) {
    return MIME_BY_EXTENSION[path.extname(fileName).toLowerCase()] ?? 'application/octet-stream';
  }

  /** Only bare file names are stored in the database, never paths (no traversal). */
  #safeName(fileName) {
    const name = path.basename(String(fileName));
    if (!name || name !== fileName) throw new Error('Invalid stored file name');
    return name;
  }

  photoPath(fileName) {
    return path.join(this.#photoDir, this.#safeName(fileName));
  }

  resultPath(fileName) {
    return path.join(this.#resultDir, this.#safeName(fileName));
  }

  async photoAsDataUri(fileName) {
    const bytes = await fs.readFile(this.photoPath(fileName));
    return `data:${PhotoStorage.mimeTypeOf(fileName)};base64,${bytes.toString('base64')}`;
  }

  /**
   * Garment images are public: a local catalogue image (/static/...) is sent
   * as a data URI because the provider cannot reach localhost; an http(s) URL
   * is passed through unchanged.
   */
  async garmentImage(imageUrl) {
    if (/^https?:\/\//i.test(imageUrl)) {
      // Brand photos can be 4000+ px; Shopify's CDN resizes on request.
      const url = new URL(imageUrl);
      if (url.hostname === 'cdn.shopify.com' || url.pathname.includes('/cdn/shop/')) url.searchParams.set('width', '1024');
      return url.toString();
    }
    if (imageUrl?.startsWith('/static/')) {
      const relative = imageUrl.slice('/static/'.length);
      const filePath = path.resolve(this.#publicDir, relative);
      if (!filePath.startsWith(path.resolve(this.#publicDir))) throw new Error('Invalid garment image path');
      const bytes = await fs.readFile(filePath);
      return `data:${PhotoStorage.mimeTypeOf(filePath)};base64,${bytes.toString('base64')}`;
    }
    throw new Error(`Unsupported garment image: ${imageUrl}`);
  }

  /** Keeps a private copy of the provider's result (data URI or URL). */
  async saveResult(sessionId, source) {
    let bytes;
    let mime;
    if (source.startsWith('data:')) {
      const match = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(source);
      if (!match) throw new Error('Malformed data URI from provider');
      mime = match[1];
      bytes = match[2] ? Buffer.from(match[3], 'base64') : Buffer.from(decodeURIComponent(match[3]));
    } else {
      const response = await fetch(source, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`Result download failed: HTTP ${response.status}`);
      mime = (response.headers.get('content-type') ?? 'image/png').split(';')[0].trim();
      bytes = Buffer.from(await response.arrayBuffer());
    }
    if (bytes.length > MAX_RESULT_BYTES) throw new Error('Result image is too large');
    const extension = EXTENSION_BY_MIME[mime] ?? '.png';
    const fileName = `result-${sessionId}-${crypto.randomUUID()}${extension}`;
    await fs.writeFile(this.resultPath(fileName), bytes);
    return fileName;
  }

  async deletePhoto(fileName) {
    if (fileName) await fs.rm(this.photoPath(fileName), { force: true });
  }

  async deleteResult(fileName) {
    if (fileName && !/^(https?:|data:)/.test(fileName)) await fs.rm(this.resultPath(fileName), { force: true });
  }
}
