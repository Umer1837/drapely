import { AuthenticationError, AuthorizationError } from '../errors/index.js';

/**
 * Role check after authenticate (FR-08, BR-03). A user whose role is not in
 * the list gets HTTP 403 "Access denied."
 */
export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new AuthenticationError('Please log in to continue.'));
    if (!roles.includes(req.user.role)) return next(new AuthorizationError('Access denied.'));
    return next();
  };
}
