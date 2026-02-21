/**
 * middleware/errorHandler.js — Centralised Express error handler.
 *
 * Must be registered LAST in app.js (Express identifies it by the 4-arg
 * signature: err, req, res, next).
 *
 * Normalises every thrown error into a consistent JSON envelope:
 *   { success: false, code: string, message: string, errors?: [...] }
 *
 * Error code mapping
 * ──────────────────
 *   err.statusCode     → HTTP status (set by services for domain errors)
 *   TokenExpiredError  → 401 + TOKEN_EXPIRED  (client should refresh)
 *   JsonWebTokenError  → 401 + TOKEN_INVALID
 *   default            → 500 + INTERNAL_ERROR
 */

const logger = require('../config/logger');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // ── Map error name/statusCode → HTTP status + code ─────────────────────────
  let statusCode = err.statusCode || 500;
  let code       = 'INTERNAL_ERROR';

  if (err.name === 'TokenExpiredError') {
    statusCode = 401; code = 'TOKEN_EXPIRED';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    statusCode = 401; code = 'TOKEN_INVALID';
  } else if (statusCode === 400) { code = 'BAD_REQUEST';
  } else if (statusCode === 401) { code = 'UNAUTHORIZED';
  } else if (statusCode === 403) { code = 'FORBIDDEN';
  } else if (statusCode === 404) { code = 'NOT_FOUND';
  } else if (statusCode === 409) { code = 'CONFLICT';
  } else if (statusCode === 422) { code = 'VALIDATION_ERROR';
  } else if (statusCode === 429) { code = 'RATE_LIMIT_EXCEEDED';
  }

  // ── Structured log via Winston ─────────────────────────────────────────────
  const meta = {
    requestId:  req.requestId,
    method:     req.method,
    path:       req.path,
    statusCode,
    code,
  };

  if (statusCode >= 500) {
    logger.error(err.message, { ...meta, stack: err.stack });
  } else {
    logger.warn(err.message, meta);
  }

  // ── Respond ─────────────────────────────────────────────────────────────────
  const body = {
    success: false,
    code,
    message: err.message || 'Internal server error',
  };

  // Include Joi validation details if re-thrown from service layer
  if (err.details) {
    body.errors = err.details.map((d) => ({
      field:   d.context?.key || null,
      message: d.message,
    }));
  }

  // Stack trace only in development, only for 5xx
  if (process.env.NODE_ENV !== 'production' && statusCode >= 500) {
    body.stack = err.stack;
  }

  res.status(statusCode).json(body);
}

module.exports = errorHandler;
