import { TryOnSession } from '../domain/TryOnSession.js';
import {
  AppError,
  AuthorizationError,
  ExternalServiceError,
  LimitExceededError,
  NotFoundError,
} from '../errors/index.js';
import { PhotoStorage } from './storage/PhotoStorage.js';

/**
 * The try-on model needs to know which part of the body the garment covers.
 * Full outfits (suits, dresses, shalwar kameez) are one-pieces.
 */
export function garmentTypeFor(categoryName = '') {
  const name = categoryName.toLowerCase();
  if (/jeans|trouser|shorts|skirt|pant|bottom/.test(name)) return 'bottoms';
  if (/dress|suit|co-ord|shalwar|unstitched|jumpsuit/.test(name)) return 'one-pieces';
  return 'tops';
}

/**
 * Virtual try-on sessions (UC-07, FR-34 to FR-39, SDS Figure 6). The provider
 * is the abstract TryOnProvider: FASHN AI or the mock, chosen at start-up.
 */
export class TryOnService {
  #sessions;
  #products;
  #provider;
  #storage;
  #config;
  #logger;

  constructor({ tryOnRepository, productRepository, provider, storage, config, logger = console }) {
    this.#sessions = tryOnRepository;
    this.#products = productRepository;
    this.#provider = provider;
    this.#storage = storage;
    this.#config = config;
    this.#logger = logger;
  }

  get providerName() {
    return this.#provider.name;
  }

  async usage(customer) {
    const used = await this.#sessions.countStartedToday(customer.id);
    const limit = this.#config.tryOn.dailyLimit;
    return { used, limit, remaining: Math.max(0, limit - used), provider: this.#provider.name };
  }

  /**
   * Validated photo in, Queued session out (Figure 6 steps 2-3).
   * @param {import('../domain/Customer.js').Customer} customer
   * @param {number} productId
   * @param {{fileName: string}} photo stored by the uploadPhoto middleware
   */
  async startSession(customer, productId, photo) {
    let session = null;
    try {
      const product = await this.#products.findVisibleById(productId);
      if (!product) throw new NotFoundError('This product is no longer available.');

      const todayCount = await this.#sessions.countStartedToday(customer.id);
      if (!customer.canStartTryOn(todayCount, this.#config.tryOn.dailyLimit)) {
        throw new LimitExceededError('Daily try-on limit reached.');
      }

      session = await this.#sessions.insert(
        new TryOnSession({ customerId: customer.id, productId: product.id, photoPath: photo.fileName }),
      );
      const personImage = await this.#storage.photoAsDataUri(photo.fileName);
      const garmentSource = product.getPrimaryImage();
      const garmentImage = await this.#storage.garmentImage(garmentSource);
      await session.start(this.#provider, personImage, garmentImage, {
        category: garmentTypeFor(product.categoryName),
        description: product.name, // some models use a short text description of the garment
        // Brand photos show the garment on a model; the offline sample images are flat drawings.
        photoType: garmentSource.startsWith('/static/') ? 'flat-lay' : 'model',
      });
      await this.#sessions.update(session);
      return session.toJSON();
    } catch (error) {
      if (session) {
        // The session counts as started; record why it failed (SDS 8.5).
        this.#logger.error(`[tryon] session ${session.id} could not start: ${error.service ?? error.message}`);
        session.markFailed(error.service ?? error.message);
        await this.#discardFiles(session);
        await this.#sessions.update(session);
      } else {
        await this.#storage.deletePhoto(photo.fileName);
      }
      if (error instanceof AppError) throw error;
      throw new ExternalServiceError();
    }
  }

  async #ownedSession(customer, sessionId) {
    const session = await this.#sessions.findById(sessionId);
    if (!session) throw new NotFoundError('Try-on session not found.');
    // NFR-09: photos and results are visible only to their owner.
    if (!session.isOwnedBy(customer.id)) throw new AuthorizationError();
    return session;
  }

  /** Figure 6 loop: ask the provider, update the stored session, return the status (FR-35, FR-37). */
  async refreshStatus(customer, sessionId) {
    const session = await this.#ownedSession(customer, sessionId);
    if (session.isTerminal()) return session.toJSON();

    await session.refreshStatus(this.#provider, {
      timeoutMs: this.#config.tryOn.timeoutMs,
      // Keep a private copy so the result is owner-only and deleted after 24 h (NFR-09).
      saveResult: (url) => this.#storage.saveResult(session.id, url),
    });
    if (session.status === TryOnSession.STATUS.FAILED) {
      this.#logger.warn(`[tryon] session ${session.id} failed: ${session.errorMessage}`);
    }
    await this.#sessions.update(session);
    return session.toJSON();
  }

  /** The customer's recent sessions with the product name and image (Profile page). */
  async listRecent(customer) {
    const sessions = await this.#sessions.listRecentByUser(customer.id);
    const products = new Map();
    for (const productId of new Set(sessions.map((session) => session.productId))) {
      const product = await this.#products.findById(productId);
      if (product) products.set(productId, product);
    }
    return sessions.map((session) => {
      const product = products.get(session.productId);
      return { ...session.toJSON(), productName: product?.name ?? 'Product', productImage: product?.getPrimaryImage() ?? null };
    });
  }

  /** Returns { path, mimeType } of the owner's photo or result for streaming. */
  async getFile(customer, sessionId, kind) {
    const session = await this.#ownedSession(customer, sessionId);
    if (kind === 'photo') {
      if (!session.photoPath) throw new NotFoundError('This photo has been deleted.');
      return { path: this.#storage.photoPath(session.photoPath), mimeType: PhotoStorage.mimeTypeOf(session.photoPath) };
    }
    if (session.status !== TryOnSession.STATUS.COMPLETED || !session.resultUrl) {
      throw new NotFoundError('This try-on result is not available.');
    }
    return { path: this.#storage.resultPath(session.resultUrl), mimeType: PhotoStorage.mimeTypeOf(session.resultUrl) };
  }

  /** FR-39: the customer deletes their photo and result. The session row stays for counts. */
  async deleteFiles(customer, sessionId) {
    const session = await this.#ownedSession(customer, sessionId);
    await this.#discardFiles(session);
    await this.#sessions.update(session);
    return session.toJSON();
  }

  async #discardFiles(session) {
    await this.#storage.deletePhoto(session.photoPath);
    await this.#storage.deleteResult(session.resultUrl);
    session.clearFiles();
  }

  /** BR-06 / SDS 4.6: hourly job deleting photos and results older than 24 hours. */
  async purgeExpiredFiles(now = new Date()) {
    const cutoff = new Date(now.getTime() - this.#config.tryOn.photoRetentionMs);
    const sessions = await this.#sessions.findWithFilesOlderThan(cutoff);
    for (const session of sessions) {
      await this.#discardFiles(session);
      await this.#sessions.update(session);
    }
    return sessions.length;
  }
}
