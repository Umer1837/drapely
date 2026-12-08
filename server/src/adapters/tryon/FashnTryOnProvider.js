import { ExternalServiceError } from '../../errors/index.js';
import { TryOnProvider } from './TryOnProvider.js';

const REQUEST_TIMEOUT_MS = 20_000;

/** FASHN job states -> Drapely session states. */
const STATUS_MAP = {
  starting: 'queued',
  in_queue: 'queued',
  processing: 'processing',
  completed: 'completed',
  failed: 'failed',
};

/**
 * Calls the FASHN AI virtual try-on API (SI-02).
 * POST {baseUrl}/run          -> { id, error }
 * GET  {baseUrl}/status/{id}  -> { id, status, output: [url], error }
 */
export class FashnTryOnProvider extends TryOnProvider {
  #apiKey;
  #baseUrl;
  #modelName;
  #generationMode;
  #fetch;

  constructor({ apiKey, baseUrl = 'https://api.fashn.ai/v1', modelName = 'tryon-max', generationMode = 'fast', fetchImpl = globalThis.fetch }) {
    super();
    if (!apiKey) throw new Error('FashnTryOnProvider needs an API key.');
    this.#apiKey = apiKey;
    this.#baseUrl = baseUrl.replace(/\/+$/, '');
    this.#modelName = modelName;
    this.#generationMode = generationMode;
    this.#fetch = fetchImpl;
  }

  get name() {
    return 'fashn';
  }

  /** Builds the model inputs. Older tryon-v1.x models name the garment field differently. */
  #buildInputs(personImage, garmentImage, options = {}) {
    if (this.#modelName.startsWith('tryon-v1')) {
      return {
        model_image: personImage,
        garment_image: garmentImage,
        category: options.category ?? 'auto',
        garment_photo_type: options.photoType ?? 'auto',
        mode: 'balanced',
      };
    }
    return {
      model_image: personImage,
      product_image: garmentImage,
      generation_mode: this.#generationMode,
      output_format: 'png',
      num_images: 1,
    };
  }

  async #request(path, options = {}) {
    let response;
    try {
      response = await this.#fetch(`${this.#baseUrl}${path}`, {
        ...options,
        headers: {
          Authorization: `Bearer ${this.#apiKey}`,
          'Content-Type': 'application/json',
          ...(options.headers ?? {}),
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new ExternalServiceError(undefined, `fashn: ${error.name === 'TimeoutError' ? 'request timed out' : error.message}`);
    }
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) {
      const detail = body?.message ?? body?.error ?? response.statusText;
      const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
      throw new ExternalServiceError(undefined, `fashn: HTTP ${response.status} ${text}`);
    }
    return body ?? {};
  }

  async submit(personImage, garmentImage, options = {}) {
    const body = await this.#request('/run', {
      method: 'POST',
      body: JSON.stringify({ model_name: this.#modelName, inputs: this.#buildInputs(personImage, garmentImage, options) }),
    });
    if (body.error || !body.id) {
      const detail = body.error?.message ?? body.error ?? 'no job id returned';
      throw new ExternalServiceError(undefined, `fashn: ${detail}`);
    }
    return String(body.id);
  }

  async getStatus(jobId) {
    const body = await this.#request(`/status/${encodeURIComponent(jobId)}`, { method: 'GET' });
    const status = STATUS_MAP[body.status] ?? 'queued';
    if (status === 'completed') {
      const resultUrl = Array.isArray(body.output) ? body.output[0] : null;
      return resultUrl ? { status, resultUrl } : { status: 'failed', error: 'FASHN returned no output image' };
    }
    if (status === 'failed') {
      const error = body.error;
      return { status, error: error ? `${error.name ?? 'Error'}: ${error.message ?? ''}`.trim() : 'FASHN job failed' };
    }
    return { status };
  }
}
