import crypto from 'node:crypto';
import { ExternalServiceError } from '../../errors/index.js';
import { TryOnProvider } from './TryOnProvider.js';

const REQUEST_TIMEOUT_MS = 30_000;
const RESULT_TIMEOUT_MS = 180_000;
const FINISHED_JOB_TTL_MS = 10 * 60 * 1000;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export const BUSY_MESSAGE = 'The free try-on server is busy right now. Please try again in a few minutes.';

/** Reads a Gradio server-sent-events body and returns the last { event, data }. */
export function lastEvent(text) {
  let result = null;
  for (const block of text.split(/\r?\n\r?\n/)) {
    const event = /^event:\s*(.+)$/m.exec(block)?.[1]?.trim();
    const data = /^data:\s*(.*)$/m.exec(block)?.[1];
    if (event && event !== 'heartbeat') result = { event, data };
  }
  return result;
}

/** Finds the first image file in a Gradio result (plain image, or a gallery item). */
export function firstImageFile(value) {
  if (!value || typeof value !== 'object') return null;
  if (typeof value.path === 'string' || typeof value.url === 'string') return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstImageFile(item?.image ?? item);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Abstract try-on provider for any Gradio app on Hugging Face Spaces (Template
 * Method pattern). It does the shared work: upload the two images, call the
 * Space's named endpoint, read the result stream in the background and fetch
 * the result image. Each subclass only says which endpoint to call, which
 * garments it supports and how to arrange the inputs.
 *
 * Gradio's API is call-then-listen: POST {prefix}/call/{api} returns an event
 * id and GET {prefix}/call/{api}/{id} streams until the result is ready, so
 * getStatus() can be polled like any other provider (FR-35).
 */
export class GradioSpaceProvider extends TryOnProvider {
  #spaceUrl;
  #token;
  #fetch;
  #apiPrefix;
  #jobs = new Map();

  constructor({ spaceUrl, token = null, fetchImpl = globalThis.fetch, apiPrefix = undefined }) {
    super();
    if (new.target === GradioSpaceProvider) {
      throw new TypeError('GradioSpaceProvider is abstract: use a Space-specific provider.');
    }
    this.#spaceUrl = String(spaceUrl).replace(/\/+$/, '');
    this.#token = token;
    this.#fetch = fetchImpl;
    this.#apiPrefix = apiPrefix; // undefined = read it from the Space's /config
  }

  get spaceUrl() {
    return this.#spaceUrl;
  }

  /** Named Gradio endpoint, e.g. 'try_on'. Abstract. */
  get apiName() {
    throw new Error(`${this.constructor.name} must implement apiName`);
  }

  /** Whether this model can try on this kind of garment. */
  supports(_options = {}) {
    return true;
  }

  /** The endpoint's input list, given uploaded person and garment files. Abstract. */
  buildInputs(_person, _garment, _options) {
    throw new Error(`${this.constructor.name} must implement buildInputs()`);
  }

  #headers(extra = {}) {
    return this.#token ? { Authorization: `Bearer ${this.#token}`, ...extra } : extra;
  }

  async #call(path, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    try {
      return await this.#fetch(`${this.#spaceUrl}${path}`, {
        ...options,
        headers: this.#headers(options.headers),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new ExternalServiceError(undefined, `${this.name}: ${error.name === 'TimeoutError' ? 'request timed out' : error.message}`);
    }
  }

  /** Gradio 4 serves its API at the root; Gradio 5+ under /gradio_api. */
  async #prefix() {
    if (this.#apiPrefix === undefined) {
      const response = await this.#call('/config');
      if (!response.ok) throw new ExternalServiceError(BUSY_MESSAGE, `${this.name}: Space unavailable (HTTP ${response.status})`);
      const config = await response.json();
      this.#apiPrefix = config.api_prefix ?? '';
    }
    return this.#apiPrefix;
  }

  /** Image bytes from a data URI or a public URL. */
  async #imageBytes(image) {
    const dataUri = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(image);
    if (dataUri) {
      const bytes = dataUri[2] ? Buffer.from(dataUri[3], 'base64') : Buffer.from(decodeURIComponent(dataUri[3]));
      return { bytes, type: dataUri[1] };
    }
    let response;
    try {
      response = await this.#fetch(image, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch (error) {
      throw new ExternalServiceError(undefined, `${this.name}: image download failed (${error.name === 'TimeoutError' ? 'timed out' : error.message})`);
    }
    if (!response.ok) throw new ExternalServiceError(undefined, `${this.name}: image download failed (HTTP ${response.status})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES) throw new ExternalServiceError(undefined, `${this.name}: image is too large`);
    return { bytes, type: (response.headers.get('content-type') ?? 'image/jpeg').split(';')[0] };
  }

  /** Uploads an image to the Space and returns Gradio FileData pointing at it. */
  async #upload(image, label) {
    const { bytes, type } = await this.#imageBytes(image);
    const extension = (type.split('/')[1] ?? 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const name = `${label}-${crypto.randomUUID()}.${extension}`;
    const form = new FormData();
    form.append('files', new Blob([bytes], { type }), name);
    const response = await this.#call(`${await this.#prefix()}/upload`, { method: 'POST', body: form });
    if (!response.ok) throw new ExternalServiceError(BUSY_MESSAGE, `${this.name}: upload failed (HTTP ${response.status})`);
    const [path] = await response.json();
    return { path, orig_name: name, mime_type: type, meta: { _type: 'gradio.FileData' } };
  }

  async submit(personImage, garmentImage, options = {}) {
    if (!this.supports(options)) {
      throw new ExternalServiceError(undefined, `${this.name}: does not support ${options.category ?? 'this'} garments`);
    }
    const prefix = await this.#prefix();
    const person = await this.#upload(personImage, 'person');
    const garment = await this.#upload(garmentImage, 'garment');
    const response = await this.#call(`${prefix}/call/${this.apiName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: this.buildInputs(person, garment, options) }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.event_id) {
      const detail = typeof body.detail === 'string' ? body.detail : `HTTP ${response.status}`;
      const busy = response.status === 503 || response.status === 429 || /queue is full/i.test(detail);
      throw new ExternalServiceError(busy ? BUSY_MESSAGE : undefined, `${this.name}: ${detail}`);
    }
    const job = { status: 'queued', finishedAt: null };
    this.#jobs.set(body.event_id, job);
    this.#listen(prefix, body.event_id, job); // runs in the background
    return body.event_id;
  }

  async #listen(prefix, eventId, job) {
    try {
      const response = await this.#call(`${prefix}/call/${this.apiName}/${eventId}`, {}, RESULT_TIMEOUT_MS);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      job.status = 'processing';
      const last = lastEvent(await response.text());
      if (last?.event !== 'complete') {
        throw new Error(last?.data && last.data !== 'null' ? last.data : 'the Space reported an error (it may be out of free GPU time)');
      }
      const file = firstImageFile(JSON.parse(last.data));
      const url = file?.url ?? (file?.path ? `${this.#spaceUrl}${prefix}/file=${file.path}` : null);
      if (!url) throw new Error('no image in the result');
      job.resultUrl = await this.#download(url);
      job.status = 'completed';
    } catch (error) {
      job.status = 'failed';
      job.error = `${this.name}: ${error.message}`;
    } finally {
      job.finishedAt = Date.now();
      this.#forgetOldJobs();
    }
  }

  /** The result is fetched now (with the token, if any) and kept as a data URI. */
  async #download(url) {
    const response = await this.#fetch(url, { headers: this.#headers(), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`result download failed (HTTP ${response.status})`);
    const type = (response.headers.get('content-type') ?? 'image/webp').split(';')[0];
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${type};base64,${bytes.toString('base64')}`;
  }

  #forgetOldJobs() {
    const now = Date.now();
    for (const [id, job] of this.#jobs) {
      if (job.finishedAt && now - job.finishedAt > FINISHED_JOB_TTL_MS) this.#jobs.delete(id);
    }
  }

  async getStatus(jobId) {
    const job = this.#jobs.get(jobId);
    if (!job) return { status: 'failed', error: `${this.name}: unknown job (the server may have restarted)` };
    if (job.status === 'completed' || job.status === 'failed') this.#jobs.delete(jobId);
    if (job.status === 'completed') return { status: 'completed', resultUrl: job.resultUrl };
    if (job.status === 'failed') return { status: 'failed', error: job.error };
    return { status: job.status };
  }
}
