import multer from 'multer';
import { AppError, NotFoundError, ValidationError } from '../errors/index.js';

/** 404 for API routes that do not exist. */
export function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`No API endpoint matches ${req.method} ${req.originalUrl}.`));
}

/**
 * The single place where errors become HTTP responses (SDS 8.4 step 4,
 * NFR-11, NFR-12). An AppError sends its own status and body; anything else
 * is logged and answered with a generic 500, so stack traces and SQL errors
 * never reach the browser.
 */
export function createErrorHandler(logger = console) {
  // Express recognises error handlers by their four parameters, so _next stays.
  return function errorHandler(error, req, res, _next) {
    let appError = error;

    if (error instanceof multer.MulterError) {
      appError =
        error.code === 'LIMIT_FILE_SIZE'
          ? new ValidationError(req.uploadSizeMessage ?? 'The file is too large.', [error.field ?? 'file'])
          : new ValidationError('The upload could not be read. Please try again.', [error.field ?? 'file']);
    } else if (error?.type === 'entity.parse.failed') {
      appError = new ValidationError('The request body is not valid JSON.');
    } else if (error?.type === 'entity.too.large') {
      appError = new ValidationError('The request is too large.');
    }

    const userId = req.user?.id ?? 'guest';
    if (appError instanceof AppError) {
      if (appError.statusCode >= 500) {
        logger.error(`[error] ${new Date().toISOString()} ${req.method} ${req.originalUrl} user=${userId} ${appError.name}: ${appError.service ?? appError.message}`);
      }
      return res.status(appError.statusCode).json(appError.toResponse());
    }

    logger.error(`[error] ${new Date().toISOString()} ${req.method} ${req.originalUrl} user=${userId}`, error);
    return res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' });
  };
}
