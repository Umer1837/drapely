import crypto from 'node:crypto';
import { ExternalServiceError } from '../../errors/index.js';
import { BUSY_MESSAGE } from './GradioSpaceProvider.js';
import { TryOnProvider } from './TryOnProvider.js';

/**
 * Tries several try-on providers in order (Composite pattern, NFR-13). If a
 * model is busy, does not support the garment, or fails part-way, the job
 * moves on to the next model, so the customer only sees a failure when every
 * model has failed. To TryOnService it is just another TryOnProvider.
 */
export class FallbackTryOnProvider extends TryOnProvider {
  #providers;
  #logger;
  #jobs = new Map();

  constructor(providers, { logger = console } = {}) {
    super();
    if (!Array.isArray(providers) || providers.length === 0) {
      throw new TypeError('FallbackTryOnProvider needs at least one provider.');
    }
    this.#providers = providers;
    this.#logger = logger;
  }

  get name() {
    return 'huggingface';
  }

  /** Model names in the order they are tried. */
  get models() {
    return this.#providers.map((provider) => provider.name);
  }

  /** Starts the job on the next provider that accepts it; false when none is left. */
  async #startNext(job) {
    for (let index = job.index + 1; index < this.#providers.length; index += 1) {
      const provider = this.#providers[index];
      if (provider.supports && !provider.supports(job.options)) continue;
      try {
        job.innerId = await provider.submit(job.personImage, job.garmentImage, job.options);
        job.index = index;
        return true;
      } catch (error) {
        job.errors.push(error.service ?? error.message);
        this.#logger.warn?.(`[tryon] ${provider.name} unavailable: ${error.service ?? error.message}`);
      }
    }
    job.index = this.#providers.length;
    return false;
  }

  async submit(personImage, garmentImage, options = {}) {
    const job = { personImage, garmentImage, options, index: -1, innerId: null, errors: [] };
    if (!(await this.#startNext(job))) {
      throw new ExternalServiceError(BUSY_MESSAGE, `all try-on models failed: ${job.errors.join(' | ')}`);
    }
    const jobId = `fallback-${crypto.randomUUID()}`;
    this.#jobs.set(jobId, job);
    return jobId;
  }

  async getStatus(jobId) {
    const job = this.#jobs.get(jobId);
    if (!job) return { status: 'failed', error: 'Unknown job (the server may have restarted)' };
    const provider = this.#providers[job.index];
    const result = await provider.getStatus(job.innerId);

    if (result.status === 'completed') {
      this.#jobs.delete(jobId);
      this.#logger.log?.(`[tryon] result from ${provider.name}`);
      return { ...result, model: provider.name };
    }
    if (result.status !== 'failed') return result;

    // This model failed part-way (e.g. it ran out of free GPU time): try the next one.
    job.errors.push(result.error);
    this.#logger.warn?.(`[tryon] ${provider.name} failed: ${result.error}`);
    if (await this.#startNext(job)) return { status: 'processing' };
    this.#jobs.delete(jobId);
    return { status: 'failed', error: `all try-on models failed: ${job.errors.join(' | ')}` };
  }
}
