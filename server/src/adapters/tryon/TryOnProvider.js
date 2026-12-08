/**
 * @typedef {object} TryOnResult
 * @property {'queued'|'processing'|'completed'|'failed'} status
 * @property {string} [resultUrl] http(s) URL or data URI of the generated image
 * @property {string} [error]     provider error text when status is 'failed'
 */

/**
 * Abstract virtual try-on service (SDS Figure 3, DD-07, DD-11). TryOnService
 * only talks to this type, so the real FASHN provider and the offline mock are
 * interchangeable at run time (NFR-13).
 */
export class TryOnProvider {
  constructor() {
    if (new.target === TryOnProvider) {
      throw new TypeError('TryOnProvider is abstract: use FashnTryOnProvider or MockTryOnProvider.');
    }
  }

  /** Short name shown in logs and the health check. Abstract. */
  get name() {
    throw new Error(`${this.constructor.name} must implement name`);
  }

  /**
   * Starts a try-on job. Images are data URIs or public http(s) URLs.
   * options.category is 'tops' | 'bottoms' | 'one-pieces'; options.photoType is
   * 'model' (garment worn by a model) or 'flat-lay'. Providers that work these
   * out by themselves may ignore them.
   * Abstract. @returns {Promise<string>} provider job id
   */
  async submit(_personImage, _garmentImage, _options = {}) {
    throw new Error(`${this.constructor.name} must implement submit()`);
  }

  /** Abstract. @returns {Promise<TryOnResult>} */
  async getStatus(_jobId) {
    throw new Error(`${this.constructor.name} must implement getStatus()`);
  }
}
