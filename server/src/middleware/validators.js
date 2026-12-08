import { ValidationError } from '../errors/index.js';

/**
 * Small server-side input checks (NFR-07). Each function returns a clean value
 * or throws a ValidationError naming the field, so the client can highlight it.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmpty(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

export function requiredString(value, field, message, { max = 200 } = {}) {
  if (isEmpty(value) || typeof value !== 'string') throw new ValidationError(message, [field]);
  const text = value.trim();
  if (text.length > max) throw new ValidationError(`This field can be at most ${max} characters.`, [field]);
  return text;
}

export function optionalString(value, field, { max = 200 } = {}) {
  if (isEmpty(value)) return null;
  if (typeof value !== 'string') throw new ValidationError('This field must be text.', [field]);
  const text = value.trim();
  if (text.length > max) throw new ValidationError(`This field can be at most ${max} characters.`, [field]);
  return text;
}

export function email(value, field = 'email') {
  const text = requiredString(value, field, 'Please enter your email address.', { max: 255 });
  if (!EMAIL.test(text)) throw new ValidationError('Please enter a valid email address.', [field]);
  return text.toLowerCase();
}

export function positiveInt(value, field, message = 'Please choose a valid item.') {
  const number = Number(value);
  if (isEmpty(value) || !Number.isInteger(number) || number < 1) throw new ValidationError(message, [field]);
  return number;
}

export function optionalPositiveInt(value, field, message) {
  return isEmpty(value) ? null : positiveInt(value, field, message);
}

export function optionalNumber(value, field, message, { min = 0 } = {}) {
  if (isEmpty(value)) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min) throw new ValidationError(message, [field]);
  return number;
}

export function requiredNumber(value, field, message, options) {
  const number = optionalNumber(value, field, message, options);
  if (number === null) throw new ValidationError(message, [field]);
  return number;
}

/** "1,2,3" or ["1","2"] -> [1, 2, 3] */
export function intList(value, field, { max = 50 } = {}) {
  if (isEmpty(value)) return [];
  const parts = (Array.isArray(value) ? value : String(value).split(',')).map((p) => String(p).trim()).filter(Boolean);
  const numbers = parts.map(Number);
  if (numbers.some((n) => !Number.isInteger(n) || n < 1) || numbers.length > max) {
    throw new ValidationError('The selection is not valid.', [field]);
  }
  return [...new Set(numbers)];
}

/** "a,b" or ["a","b"] -> ["a", "b"], optionally restricted to allowed values */
export function stringList(value, field, { allowed = null, max = 50 } = {}) {
  if (isEmpty(value)) return [];
  const parts = (Array.isArray(value) ? value : String(value).split(','))
    .map((p) => String(p).trim())
    .filter(Boolean);
  if (parts.length > max || parts.some((p) => p.length > 60)) throw new ValidationError('The selection is not valid.', [field]);
  if (allowed && parts.some((p) => !allowed.includes(p.toLowerCase()))) {
    throw new ValidationError('The selection is not valid.', [field]);
  }
  return [...new Set(parts)];
}

export function oneOf(value, field, allowed, message) {
  if (!allowed.includes(value)) throw new ValidationError(message, [field]);
  return value;
}

export function optionalBoolean(value, field) {
  if (isEmpty(value)) return null;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new ValidationError('This field must be true or false.', [field]);
}

export function url(value, field, message, { required = true } = {}) {
  if (isEmpty(value)) {
    if (required) throw new ValidationError(message, [field]);
    return null;
  }
  const text = String(value).trim();
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
  } catch {
    throw new ValidationError(message, [field]);
  }
  if (text.length > 500) throw new ValidationError('This link is too long.', [field]);
  return text;
}

/** Runs a schema function and stores the clean values on req.valid. */
export function validate(schema) {
  return (req, _res, next) => {
    try {
      req.valid = schema(req);
      next();
    } catch (error) {
      next(error);
    }
  };
}
