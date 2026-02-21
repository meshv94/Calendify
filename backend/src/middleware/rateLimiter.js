/**
 * middleware/rateLimiter.js — Global request rate limiter.
 *
 * Applied globally in app.js to protect against brute-force and abuse.
 * Tighten windowMs / max for auth routes in production.
 */

const rateLimit = require('express-rate-limit');

const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15-minute window
  max: 100,                  // max 100 requests per IP per window
  standardHeaders: true,     // include RateLimit-* response headers
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests — please try again later',
  },
});

module.exports = rateLimiter;
