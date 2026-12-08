/**
 * Base class of every expected (operational) failure in Drapely (SDS 3.3, 8).
 * Services throw a subclass; only the errorHandler middleware turns it into an
 * HTTP response, using statusCode and toResponse() polymorphically.
 */
export class AppError extends Error {
  /**
   * @param {string} message plain-language text shown to the user (NFR-11)
   * @param {{statusCode?: number, code?: string, fields?: string[], details?: object}} [options]
   */
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', fields = [], details = null } = {}) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
    this.details = details;
    this.isOperational = true;
  }

  /** Standard error body: { error, message, fields? } (SRS 3.4, SDS 8.3). */
  toResponse() {
    const body = { error: this.code, message: this.message };
    if (this.fields.length > 0) body.fields = this.fields;
    if (this.details) Object.assign(body, this.details);
    return body;
  }
}
