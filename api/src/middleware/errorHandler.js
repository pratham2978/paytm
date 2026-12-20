const { sendError } = require('../utils/response');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

function notFoundHandler(req, res) {
  return sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND');
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.code, err.details);
  }

  // Multer upload errors
  if (err && err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed size.'
        : err.message;
    return sendError(res, message, 400, 'UPLOAD_ERROR');
  }

  // PostgreSQL invalid UUID / enum / constraint errors
  if (err && err.code) {
    if (err.code === '22P02') {
      return sendError(res, 'Invalid identifier or input format.', 400, 'INVALID_INPUT');
    }
    if (err.code === '22023') {
      return sendError(res, err.message, 400, 'INVALID_TRANSITION');
    }
    if (err.code === '23505') {
      return sendError(res, 'A record with that unique value already exists.', 409, 'CONFLICT');
    }
    if (err.code === '23503') {
      return sendError(res, 'Referenced record does not exist.', 400, 'FOREIGN_KEY_ERROR');
    }
  }

  console.error('[api:error]', err && err.stack ? err.stack : err);
  return sendError(res, 'An unexpected server error occurred.', 500, 'INTERNAL_ERROR');
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
  asyncHandler,
};
