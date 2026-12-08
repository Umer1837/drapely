import crypto from 'node:crypto';
import { ExternalServiceError } from '../../errors/index.js';
import { TryOnProvider } from './TryOnProvider.js';

function escapeAttribute(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Converts a remote image to a data URI so the composite has no external links. */
async function toDataUri(image) {
  if (!image || image.startsWith('data:')) return image;
  try {
    const response = await fetch(image, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const type = response.headers.get('content-type') ?? 'image/png';
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${type};base64,${bytes.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Offline stand-in for the try-on provider (D-01, DD-11). It behaves like the
 * real API (a job moves queued -> processing -> completed) and returns a
 * labelled preview that layers the garment over the customer's photo, so the
 * whole flow can be demonstrated without paid credits or a network.
 *
 * outcome: 'complete' (default), 'fail' (provider error) or 'hang' (never
 * finishes, to demonstrate the 60-second timeout).
 */
export class MockTryOnProvider extends TryOnProvider {
  #jobs = new Map();
  #outcome;
  #queuedMs;
  #processingMs;

  constructor({ outcome = 'complete', queuedMs = 1500, processingMs = 4500 } = {}) {
    super();
    this.#outcome = outcome;
    this.#queuedMs = queuedMs;
    this.#processingMs = processingMs;
  }

  get name() {
    return 'mock';
  }

  async submit(personImage, garmentImage) {
    if (!personImage || !garmentImage) {
      throw new ExternalServiceError(undefined, 'mock: missing person or garment image');
    }
    const jobId = `mock-${crypto.randomUUID()}`;
    this.#jobs.set(jobId, { personImage, garmentImage, startedAt: Date.now() });
    return jobId;
  }

  async getStatus(jobId) {
    const job = this.#jobs.get(jobId);
    if (!job) return { status: 'failed', error: 'Unknown job (the server may have restarted)' };

    const elapsed = Date.now() - job.startedAt;
    if (elapsed < this.#queuedMs) return { status: 'queued' };
    if (this.#outcome === 'hang' || elapsed < this.#queuedMs + this.#processingMs) {
      return { status: 'processing' };
    }

    this.#jobs.delete(jobId);
    if (this.#outcome === 'fail') {
      return { status: 'failed', error: 'Mock provider was configured to fail' };
    }
    return { status: 'completed', resultUrl: await this.#composite(job) };
  }

  async #composite({ personImage, garmentImage }) {
    const garment = await toDataUri(garmentImage);
    const garmentLayer = garment
      ? `<image href="${escapeAttribute(garment)}" x="150" y="190" width="300" height="375" preserveAspectRatio="xMidYMid meet" opacity="0.93" style="mix-blend-mode:multiply"/>`
      : '';
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
  <rect width="600" height="800" fill="#EDE7DF"/>
  <image href="${escapeAttribute(personImage)}" x="0" y="0" width="600" height="800" preserveAspectRatio="xMidYMid slice"/>
  ${garmentLayer}
  <rect x="20" y="736" width="560" height="44" rx="22" fill="#16140F" opacity="0.85"/>
  <text x="300" y="764" font-family="Inter, Arial, sans-serif" font-size="16" fill="#FFFFFF" text-anchor="middle">Mock preview - add a FASHN API key for the AI result</text>
</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  }
}
