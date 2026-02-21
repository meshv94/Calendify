/**
 * routes/authRoutes.js — Mounted at /api/auth
 *
 * Route map
 * ─────────
 *   POST  /register   Public       — strict auth rate limiter
 *   POST  /login      Public       — strict auth rate limiter
 *   POST  /refresh    Public       — separate refresh rate limiter
 *   POST  /logout     Semi-public  — optionalAuthenticate (expired token ok)
 *   GET   /me         Protected    — authenticate (valid token required)
 *
 * Rate limiting strategy
 * ──────────────────────
 *   /register and /login  →  10 req / 15 min / IP, skipSuccessfulRequests
 *   /refresh              →  20 req / 15 min / IP, skipSuccessfulRequests
 *   /me, /logout          →  covered only by global limiter in app.js
 */

const { Router } = require('express');
const authController = require('../controllers/authController');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');
const { authRateLimiter, refreshRateLimiter } = require('../middleware/authRateLimiter');

const router = Router();

// ── Public, rate-limited ──────────────────────────────────────────────────────
router.post('/register', authRateLimiter,    authController.register);
router.post('/login',    authRateLimiter,    authController.login);
router.post('/refresh',  refreshRateLimiter, authController.refresh);

// ── Semi-public — expired access token is fine, identified via refresh token ──
router.post('/logout',   optionalAuthenticate, authController.logout);

// ── Protected ─────────────────────────────────────────────────────────────────
router.get('/me',        authenticate,         authController.me);

module.exports = router;
