/**
 * middleware/auth.js — JWT authentication guards.
 *
 * Exports two middleware functions:
 *
 *   authenticate         Hard guard — rejects the request if no valid token.
 *                        Use on all routes that require a logged-in user.
 *
 *   optionalAuthenticate Soft guard — populates req.user when a valid token
 *                        is present, but lets the request through regardless.
 *                        Use on public routes that behave differently when the
 *                        caller is known.
 *
 * Error differentiation
 * ─────────────────────
 * jsonwebtoken throws two distinct error types, handled separately:
 *
 *   TokenExpiredError  — token was valid but `exp` has passed.
 *                        Client SHOULD use refreshToken to get a new one.
 *                        Response: { code: 'TOKEN_EXPIRED' }
 *
 *   JsonWebTokenError  — malformed token, bad signature, or wrong type
 *                        (e.g. a refresh token sent as a Bearer header).
 *                        No actionable hint returned to the caller.
 *                        Response: { code: 'TOKEN_INVALID' }
 *
 * Expected header: Authorization: Bearer <accessToken>
 */

const { verifyAccessToken } = require('../utils/tokenUtils');

// ─────────────────────────────────────────────────────────────────────────────
// Hard guard
// ─────────────────────────────────────────────────────────────────────────────

function authenticate(req, res, next) {
  const result = extractAndVerify(req);

  if (result.error) {
    return res.status(401).json(buildErrorBody(result.error));
  }

  req.user = result.user;
  next();
}

// ─────────────────────────────────────────────────────────────────────────────
// Soft guard
// ─────────────────────────────────────────────────────────────────────────────

function optionalAuthenticate(req, _res, next) {
  const result = extractAndVerify(req);
  req.user = result.user || null;
  next();
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared logic
// ─────────────────────────────────────────────────────────────────────────────

function extractAndVerify(req) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 'MISSING' };
  }

  const token = authHeader.slice(7); // strip 'Bearer '

  try {
    const user = verifyAccessToken(token);
    return { user };
  } catch (err) {
    if (err.name === 'TokenExpiredError') return { error: 'EXPIRED' };
    return { error: 'INVALID' };
  }
}

const ERROR_BODIES = {
  MISSING: {
    success: false,
    code:    'TOKEN_MISSING',
    message: 'Authentication required — provide a Bearer token',
  },
  EXPIRED: {
    success: false,
    code:    'TOKEN_EXPIRED',
    message: 'Your session has expired — please refresh your token',
  },
  INVALID: {
    success: false,
    code:    'TOKEN_INVALID',
    message: 'Invalid authentication token',
  },
};

function buildErrorBody(type) {
  return ERROR_BODIES[type] || ERROR_BODIES.INVALID;
}

module.exports = { authenticate, optionalAuthenticate };
