const STATUS = Object.freeze({
  QUEUED: 'queued',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
});

export const TRYON_FAILURE_MESSAGE = 'Try-on could not be generated. Please try again.';

/**
 * One request to generate an image of a customer wearing a product (UC-07).
 * The state can only move Queued -> Processing -> Completed or Failed, and only
 * through these methods (encapsulation of state, SDS 3.6).
 */
export class TryOnSession {
  static STATUS = STATUS;

  #id;
  #customerId;
  #productId;
  #photoPath;
  #resultUrl;
  #status;
  #providerJobId;
  #errorMessage;
  #createdAt;
  #completedAt;

  constructor({
    id = null,
    customerId,
    productId,
    photoPath = null,
    resultUrl = null,
    status = STATUS.QUEUED,
    providerJobId = null,
    errorMessage = null,
    createdAt = new Date(),
    completedAt = null,
  }) {
    if (!Object.values(STATUS).includes(status)) {
      throw new TypeError(`Invalid try-on status: ${status}`);
    }
    this.#id = id;
    this.#customerId = customerId;
    this.#productId = productId;
    this.#photoPath = photoPath;
    this.#resultUrl = resultUrl;
    this.#status = status;
    this.#providerJobId = providerJobId;
    this.#errorMessage = errorMessage;
    this.#createdAt = createdAt ? new Date(createdAt) : new Date();
    this.#completedAt = completedAt ? new Date(completedAt) : null;
  }

  get id() { return this.#id; }
  get customerId() { return this.#customerId; }
  get productId() { return this.#productId; }
  get photoPath() { return this.#photoPath; }
  get resultUrl() { return this.#resultUrl; }
  get status() { return this.#status; }
  get providerJobId() { return this.#providerJobId; }
  get errorMessage() { return this.#errorMessage; }
  get createdAt() { return this.#createdAt; }
  get completedAt() { return this.#completedAt; }

  assignId(id) {
    if (this.#id !== null) throw new Error('Session already has an id.');
    this.#id = id;
  }

  isOwnedBy(userId) {
    return this.#customerId === Number(userId);
  }

  isTerminal() {
    return this.#status === STATUS.COMPLETED || this.#status === STATUS.FAILED;
  }

  /** FR-37: no result within the time limit. */
  hasTimedOut(timeoutMs, now = new Date()) {
    return !this.isTerminal() && now.getTime() - this.#createdAt.getTime() > timeoutMs;
  }

  /** BR-06: the uploaded photo must be deleted once this returns true. */
  isExpired(retentionMs = 24 * 60 * 60 * 1000, now = new Date()) {
    return now.getTime() - this.#createdAt.getTime() >= retentionMs;
  }

  /** Sends the photo and garment to the provider and records the job id. */
  async start(provider, personImage, garmentImage, options = {}) {
    if (this.#status !== STATUS.QUEUED || this.#providerJobId) {
      throw new Error('A try-on session can only be started once.');
    }
    this.#providerJobId = await provider.submit(personImage, garmentImage, options);
    return this.#providerJobId;
  }

  /**
   * Asks the provider for the job status and moves the session forward.
   * Marks the session Failed on a provider error or after the time limit.
   * `saveResult(url)` may keep a private copy of the result and return its
   * local file name; if it throws, the session fails instead of completing.
   */
  async refreshStatus(provider, { timeoutMs = 60_000, now = new Date(), saveResult = null } = {}) {
    if (this.isTerminal()) return this.#status;
    if (this.hasTimedOut(timeoutMs, now)) {
      this.markFailed(`No result within ${Math.round(timeoutMs / 1000)} seconds`);
      return this.#status;
    }
    if (!this.#providerJobId) {
      this.markFailed('The try-on job was never submitted');
      return this.#status;
    }
    let result;
    try {
      result = await provider.getStatus(this.#providerJobId);
    } catch (error) {
      this.markFailed(error.message || 'Provider error');
      return this.#status;
    }
    switch (result.status) {
      case STATUS.COMPLETED: {
        let resultUrl = result.resultUrl;
        if (resultUrl && saveResult) {
          try {
            resultUrl = await saveResult(resultUrl);
          } catch (error) {
            this.markFailed(`Result could not be stored: ${error.message}`);
            break;
          }
        }
        this.markCompleted(resultUrl);
        break;
      }
      case STATUS.FAILED:
        this.markFailed(result.error || 'Provider reported a failure');
        break;
      case STATUS.PROCESSING:
        this.#status = STATUS.PROCESSING;
        break;
      default:
        break; // still queued
    }
    return this.#status;
  }

  markCompleted(resultUrl) {
    if (this.isTerminal()) throw new Error(`Cannot complete a ${this.#status} session.`);
    if (!resultUrl) {
      this.markFailed('Provider returned no image');
      return;
    }
    this.#status = STATUS.COMPLETED;
    this.#resultUrl = resultUrl;
    this.#completedAt = new Date();
  }

  /** The only way to set the Failed status (SDS 3.6). */
  markFailed(reason) {
    if (this.#status === STATUS.COMPLETED) throw new Error('Cannot fail a completed session.');
    this.#status = STATUS.FAILED;
    this.#errorMessage = String(reason ?? 'Unknown error').slice(0, 500);
    this.#completedAt = new Date();
  }

  /** FR-39 / BR-06: forget the stored photo and result files. */
  clearFiles() {
    this.#photoPath = null;
    this.#resultUrl = null;
  }

  /** Client view. Provider details and internal error text are not exposed. */
  toJSON() {
    return {
      id: this.#id,
      productId: this.#productId,
      status: this.#status,
      hasPhoto: Boolean(this.#photoPath),
      hasResult: this.#status === STATUS.COMPLETED && Boolean(this.#resultUrl),
      message: this.#status === STATUS.FAILED ? TRYON_FAILURE_MESSAGE : null,
      createdAt: this.#createdAt,
      completedAt: this.#completedAt,
    };
  }
}
