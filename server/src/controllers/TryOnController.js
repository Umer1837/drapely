import fs from 'node:fs';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { tryOnStartSchema } from '../middleware/schemas.js';

/** Virtual try-on endpoints (UC-07, SDS Figure 6). */
export class TryOnController {
  #tryOn;
  #storage;

  constructor({ tryOnService, photoStorage }) {
    this.#tryOn = tryOnService;
    this.#storage = photoStorage;
  }

  usage = asyncHandler(async (req, res) => {
    res.json(await this.#tryOn.usage(req.user));
  });

  list = asyncHandler(async (req, res) => {
    res.json({ items: await this.#tryOn.listRecent(req.user) });
  });

  /** POST multipart { photo, productId } -> 201 { session } */
  start = asyncHandler(async (req, res) => {
    let productId;
    try {
      ({ productId } = tryOnStartSchema(req));
    } catch (error) {
      await this.#storage.deletePhoto(req.photo.fileName); // never keep a photo we will not use
      throw error;
    }
    const session = await this.#tryOn.startSession(req.user, productId, req.photo);
    res.status(201).json(session);
  });

  status = asyncHandler(async (req, res) => {
    res.json(await this.#tryOn.refreshStatus(req.user, req.valid.id));
  });

  #sendFile(kind) {
    return asyncHandler(async (req, res) => {
      const file = await this.#tryOn.getFile(req.user, req.valid.id, kind);
      res.set({
        'Content-Type': file.mimeType,
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
        'X-Content-Type-Options': 'nosniff',
      });
      const stream = fs.createReadStream(file.path);
      stream.on('error', () => {
        if (!res.headersSent) res.status(404).json({ error: 'NOT_FOUND', message: 'This image is no longer available.' });
        else res.end();
      });
      stream.pipe(res);
    });
  }

  photo = this.#sendFile('photo');

  result = this.#sendFile('result');

  remove = asyncHandler(async (req, res) => {
    res.json(await this.#tryOn.deleteFiles(req.user, req.valid.id));
  });
}
