/**
 * middleware/authRateLimiter.js — Tight rate limiter for authentication routes.
 *
 * Applied only to /api/auth/login and /api/auth/register, NOT globally.
 * Why tighter than the global limiter?
 *   Credential-stuffing and brute-force attacks target login endpoints
 *   specifically. 10 attempts per 15 minutes per IP is generous enough for
 *   legitimate users (who rarely retry more than once or twice) while making
 *   automated attacks impractical.
 *
 * Production recommendation:
 *   Replace the in-memory store with a Redis store (rate-limit-redis) so
 *   limits are shared across multiple app instances behind a load balancer.
 */

const rateLimit = require('express-rate-limit');

/**
 * Limiter for POST /api/auth/login and POST /api/auth/register.
 * 10 requests per 15 minutes per IP.
 */
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15-minute rolling window
  max: 10,                    // max requests per IP per window
  standardHeaders: true,      // set RateLimit-* response headers
  legacyHeaders: false,       // do not set X-RateLimit-* headers

  // Custom key: per IP address (default). Swap for per-email to tighten further.
  keyGenerator: (req) => req.ip,

  // Skip successful requests — only failed attempts count toward the limit.
  // This prevents legitimate users from being locked out after normal activity.
  skipSuccessfulRequests: true,

  message: {
    success: false,
    code:    'RATE_LIMIT_EXCEEDED',
    message: 'Too many attempts from this IP — please try again in 15 minutes',
  },
});

/**
 * Stricter limiter for POST /api/auth/refresh.
 * Refresh token rotation should not be called more than a few times per minute
 * in normal usage.  20 attempts per 15 minutes is still generous.
 */
const refreshRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    code:    'RATE_LIMIT_EXCEEDED',
    message: 'Too many token refresh requests — please try again later',
  },
});

module.exports = { authRateLimiter, refreshRateLimiter };
