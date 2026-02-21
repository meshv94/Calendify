/**
 * __tests__/middleware/errorHandler.test.js
 *
 * Unit tests for the centralised error handler middleware.
 * Mocks Winston logger so tests don't produce log output.
 */

jest.mock('../../src/config/logger', () => ({
  error: jest.fn(),
  warn:  jest.fn(),
  info:  jest.fn(),
  http:  jest.fn(),
  debug: jest.fn(),
}));

const errorHandler = require('../../src/middleware/errorHandler');
const logger       = require('../../src/config/logger');

// Helper: build a minimal mock req/res/next
function buildMocks(overrides = {}) {
  const req = { method: 'GET', path: '/test', requestId: 'req-123', ...overrides };
  const res = {
    status: jest.fn().mockReturnThis(),
    json:   jest.fn().mockReturnThis(),
  };
  const next = jest.fn();
  return { req, res, next };
}

// Helper: build an error with optional props
function makeError(message, statusCode, extra = {}) {
  const err = new Error(message);
  if (statusCode) err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

afterEach(() => jest.clearAllMocks());

// ─────────────────────────────────────────────────────────────────────────────
// HTTP status + code mapping
// ─────────────────────────────────────────────────────────────────────────────

describe('status code and error code mapping', () => {
  test.each([
    [400, 'BAD_REQUEST'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [422, 'VALIDATION_ERROR'],
    [429, 'RATE_LIMIT_EXCEEDED'],
    [500, 'INTERNAL_ERROR'],
  ])('statusCode %i → code %s', (statusCode, expectedCode) => {
    const { req, res, next } = buildMocks();
    errorHandler(makeError('test', statusCode), req, res, next);
    expect(res.status).toHaveBeenCalledWith(statusCode);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, code: expectedCode })
    );
  });

  test('TokenExpiredError → 401 TOKEN_EXPIRED', () => {
    const { req, res, next } = buildMocks();
    const err = makeError('jwt expired');
    err.name = 'TokenExpiredError';
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'TOKEN_EXPIRED' })
    );
  });

  test('JsonWebTokenError → 401 TOKEN_INVALID', () => {
    const { req, res, next } = buildMocks();
    const err = makeError('invalid token');
    err.name = 'JsonWebTokenError';
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'TOKEN_INVALID' })
    );
  });

  test('unknown error defaults to 500 INTERNAL_ERROR', () => {
    const { req, res, next } = buildMocks();
    errorHandler(new Error('unexpected'), req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'INTERNAL_ERROR' })
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Response body shape
// ─────────────────────────────────────────────────────────────────────────────

describe('response body shape', () => {
  test('always sets success: false', () => {
    const { req, res, next } = buildMocks();
    errorHandler(makeError('boom', 400), req, res, next);
    const body = res.json.mock.calls[0][0];
    expect(body.success).toBe(false);
  });

  test('includes message from error', () => {
    const { req, res, next } = buildMocks();
    errorHandler(makeError('Something broke', 400), req, res, next);
    const body = res.json.mock.calls[0][0];
    expect(body.message).toBe('Something broke');
  });

  test('includes Joi validation details when err.details is set', () => {
    const { req, res, next } = buildMocks();
    const err = makeError('Validation failed', 422, {
      details: [
        { message: 'date is required', context: { key: 'date' } },
        { message: 'email is invalid', context: { key: 'email' } },
      ],
    });
    errorHandler(err, req, res, next);
    const body = res.json.mock.calls[0][0];
    expect(body.errors).toHaveLength(2);
    expect(body.errors[0]).toEqual({ field: 'date',  message: 'date is required' });
    expect(body.errors[1]).toEqual({ field: 'email', message: 'email is invalid' });
  });

  test('does NOT leak stack trace in production', () => {
    process.env.NODE_ENV = 'production';
    const { req, res, next } = buildMocks();
    errorHandler(new Error('server crash'), req, res, next);
    const body = res.json.mock.calls[0][0];
    expect(body.stack).toBeUndefined();
    process.env.NODE_ENV = 'test';
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Logging behaviour
// ─────────────────────────────────────────────────────────────────────────────

describe('logging', () => {
  test('calls logger.error for 5xx errors', () => {
    const { req, res, next } = buildMocks();
    errorHandler(new Error('crash'), req, res, next);
    expect(logger.error).toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  test('calls logger.warn for 4xx errors', () => {
    const { req, res, next } = buildMocks();
    errorHandler(makeError('not found', 404), req, res, next);
    expect(logger.warn).toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });
});
