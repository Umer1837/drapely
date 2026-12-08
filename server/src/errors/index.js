import { AppError } from './AppError.js';

export { AppError };

/** 400: empty or invalid field, weak password, wrong file type, bad price range. */
export class ValidationError extends AppError {
  constructor(message, fields = []) {
    super(message, { statusCode: 400, code: 'VALIDATION_FAILED', fields });
  }
}

/** 401: wrong login, missing or expired JWT, locked account. */
export class AuthenticationError extends AppError {
  constructor(message = 'Please log in again.', details = null) {
    super(message, { statusCode: 401, code: 'AUTH_REQUIRED', details });
  }
}

/** 403: a user asks for something their role or ownership does not allow. */
export class AuthorizationError extends AppError {
  constructor(message = 'Access denied.') {
    super(message, { statusCode: 403, code: 'ACCESS_DENIED' });
  }
}

/** 404: the product, brand or session does not exist or is inactive. */
export class NotFoundError extends AppError {
  constructor(message = 'This product is no longer available.') {
    super(message, { statusCode: 404, code: 'NOT_FOUND' });
  }
}

/** 409: duplicate email, product already in wishlist. */
export class ConflictError extends AppError {
  constructor(message = 'This item already exists.') {
    super(message, { statusCode: 409, code: 'CONFLICT' });
  }
}

/** 429: fifth comparison item, eleventh try-on in a day. */
export class LimitExceededError extends AppError {
  constructor(message) {
    super(message, { statusCode: 429, code: 'LIMIT_EXCEEDED' });
  }
}

/** 502: FASHN AI error or timeout, unreadable feed file. */
export class ExternalServiceError extends AppError {
  constructor(message = 'Try-on could not be generated. Please try again.', service = 'external') {
    super(message, { statusCode: 502, code: 'EXTERNAL_SERVICE' });
    this.service = service;
  }
}
