import { AuthenticationError } from '../errors/index.js';

function readBearerToken(req) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/**
 * Requires a valid JWT in "Authorization: Bearer <token>" (SRS 3.4) and puts
 * the User (Customer or Administrator) on req.user. Otherwise 401 (NFR-05).
 */
export function authenticate(authService) {
  return (req, _res, next) => {
    const token = readBearerToken(req);
    if (!token) return next(new AuthenticationError('Please log in to continue.'));
    try {
      req.user = authService.verifyToken(token);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

/** Like authenticate, but a Guest (no token) may continue with req.user = null. */
export function optionalAuthenticate(authService) {
  return (req, _res, next) => {
    const token = readBearerToken(req);
    req.user = null;
    if (!token) return next();
    try {
      req.user = authService.verifyToken(token);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
