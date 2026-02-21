/**
 * utils/tokenUtils.js — Token generation and verification helpers.
 *
 * Two-token strategy
 * ──────────────────
 *   Access token   Short-lived JWT (default 15 min).
 *                  Sent as Authorization: Bearer <token> on every request.
 *                  Stateless — verified with the secret alone, no DB hit.
 *
 *   Refresh token  Long-lived opaque UUID (default 7 days).
 *                  Only the SHA-256 hash is stored in the DB.
 *                  Used exclusively at POST /api/auth/refresh to get a new
 *                  access token.  Revoked by deleting the DB row.
 *
 * Why not store the raw refresh token?
 *   If an attacker dumps the refresh_tokens table they still cannot reuse
 *   the tokens — they only have SHA-256 hashes with no known preimage.
 */

const jwt    = require('jsonwebtoken');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

// ─────────────────────────────────────────────────────────────────────────────
// ACCESS TOKEN
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Signs a short-lived access token.
 *
 * Payload includes `type: 'access'` so the middleware can reject refresh
 * tokens if they are mistakenly sent as a Bearer header.
 *
 * @param {{ id: number, name: string, email: string }} user
 * @returns {{ token: string, expiresAt: Date }}
 */
function generateAccessToken(user) {
  const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || '15m';

  const token = jwt.sign(
    {
      sub:   user.id,          // standard JWT "subject" claim
      id:    user.id,
      name:  user.name,
      email: user.email,
      type:  'access',
    },
    process.env.JWT_SECRET,
    {
      expiresIn,
      algorithm: 'HS256',
    }
  );

  // Decode the token we just signed so we can return the exact `exp` timestamp
  // without duplicating the TTL calculation in two places.
  const decoded = jwt.decode(token);
  const expiresAt = new Date(decoded.exp * 1000);  // exp is UNIX seconds

  return { token, expiresAt };
}

/**
 * Verify and decode an access token.
 * Throws `TokenExpiredError` or `JsonWebTokenError` on failure — the caller
 * handles each distinctly (expired → 401 + hint to refresh;
 * invalid → 401 no hint).
 *
 * @param {string} token
 * @returns {{ id: number, name: string, email: string }}
 */
function verifyAccessToken(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET, {
    algorithms: ['HS256'],
  });

  if (payload.type !== 'access') {
    const err = new Error('Wrong token type');
    err.name = 'JsonWebTokenError';
    throw err;
  }

  return { id: payload.id, name: payload.name, email: payload.email };
}

// ─────────────────────────────────────────────────────────────────────────────
// REFRESH TOKEN
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate a cryptographically random refresh token.
 *
 * Returns both the raw token (send to client once, never again) and its
 * SHA-256 hash (persist in the DB).
 *
 * @returns {{ raw: string, hash: string, expiresAt: Date }}
 */
function generateRefreshToken() {
  const raw  = uuidv4();                                    // random 128-bit UUID
  const hash = crypto.createHash('sha256').update(raw).digest('hex');

  const ttlMs    = parseTtlToMs(process.env.JWT_REFRESH_EXPIRES_IN || '7d');
  const expiresAt = new Date(Date.now() + ttlMs);

  return { raw, hash, expiresAt };
}

/**
 * Hash a raw refresh token the same way generateRefreshToken does.
 * Used when the client sends back a raw token for verification.
 *
 * @param {string} rawToken
 * @returns {string}  SHA-256 hex digest
 */
function hashRefreshToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERNAL HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert a duration string like "7d", "15m", "1h" to milliseconds.
 * Falls back to 7 days if the string is unrecognised.
 *
 * @param {string} ttl
 * @returns {number}
 */
function parseTtlToMs(ttl) {
  const UNITS = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  const match  = String(ttl).match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 86_400_000;
  return parseInt(match[1], 10) * UNITS[match[2]];
}

module.exports = {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashRefreshToken,
};
