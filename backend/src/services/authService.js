/**
 * services/authService.js — Authentication business logic.
 *
 * Controller → Service → Model.
 * This is the ONLY layer that knows about bcrypt, token generation,
 * and the refresh token lifecycle.
 *
 * Timing-safe login
 * ─────────────────
 * When an email is not found we still run bcrypt.compare against a dummy hash.
 * Without this, an attacker can distinguish "email not found" (fast response)
 * from "wrong password" (slow bcrypt response) through timing analysis,
 * effectively turning the endpoint into a user-enumeration oracle.
 */

const bcrypt       = require('bcryptjs');
const User         = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} = require('../utils/tokenUtils');

// bcrypt cost factor — 12 rounds ≈ 250 ms on modern hardware.
const SALT_ROUNDS = 12;

// Pre-computed dummy hash used as the timing-safe sentinel.
// bcrypt.compare always takes ~250 ms regardless of whether the email exists.
const DUMMY_HASH =
  '$2b$12$invalidhashXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';

// ─────────────────────────────────────────────────────────────────────────────
// Private helper
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Mint a fresh access + refresh token pair and persist the refresh token hash.
 *
 * @param {{ id, name, email }} user
 * @param {{ userAgent?: string, ipAddress?: string }} [meta]
 * @returns {{ accessToken, refreshToken, expiresAt }}
 */
async function issueTokenPair(user, meta = {}) {
  const { token: accessToken, expiresAt } = generateAccessToken(user);
  const { raw, hash, expiresAt: refreshExpiresAt } = generateRefreshToken();

  await RefreshToken.create({
    userId:    user.id,
    tokenHash: hash,
    expiresAt: refreshExpiresAt,
    userAgent: meta.userAgent || null,
    ipAddress: meta.ipAddress || null,
  });

  return { accessToken, refreshToken: raw, expiresAt };
}

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

const authService = {
  /**
   * Register a new host account.
   * Issues tokens immediately — no forced re-login after signup.
   */
  async register({ name, email, password }, meta = {}) {
    const existing = await User.findByEmail(email);
    if (existing) {
      const err = new Error('An account with this email already exists');
      err.statusCode = 409;
      throw err;
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const userId = await User.create({ name, email, passwordHash });

    const user   = { id: userId, name, email };
    const tokens = await issueTokenPair(user, meta);

    return { user, ...tokens };
  },

  /**
   * Authenticate an existing user.
   *
   * Always runs bcrypt even when the email is unknown (timing safety).
   * Returns the same generic error for both "no such email" and "wrong
   * password" to prevent user enumeration.
   */
  async login({ email, password }, meta = {}) {
    const record = await User.findByEmail(email);

    // Use dummy hash when user not found — keeps response time constant
    const hashToCompare = record ? record.password_hash : DUMMY_HASH;
    const isValid = await bcrypt.compare(password, hashToCompare);

    if (!record || !isValid) {
      const err = new Error('Invalid email or password');
      err.statusCode = 401;
      throw err;
    }

    if (record.is_active === 0) {
      const err = new Error('This account has been deactivated');
      err.statusCode = 403;
      throw err;
    }

    const user   = { id: record.id, name: record.name, email: record.email };
    const tokens = await issueTokenPair(user, meta);

    return { user, ...tokens };
  },

  /**
   * Issue a new access token + rotate the refresh token.
   *
   * Rotation: old refresh token is deleted, new one created.
   * A stolen refresh token can be used at most once before it is rotated
   * away — any subsequent use of the stolen copy will fail.
   */
  async refresh({ refreshToken }, meta = {}) {
    const tokenHash = hashRefreshToken(refreshToken);
    const record    = await RefreshToken.findValidByHash(tokenHash);

    if (!record) {
      const err = new Error('Invalid or expired refresh token');
      err.statusCode = 401;
      throw err;
    }

    // Rotate — delete current record first (prevents replay)
    await RefreshToken.deleteByHash(tokenHash);

    const user = await User.findById(record.user_id);
    if (!user) {
      const err = new Error('User account not found');
      err.statusCode = 401;
      throw err;
    }

    const tokens = await issueTokenPair(user, meta);
    return { user, ...tokens };
  },

  /**
   * Revoke a refresh token.
   *
   * allDevices = false → revoke only the supplied token (current device).
   * allDevices = true  → revoke ALL tokens for the user (logout everywhere).
   *
   * Idempotent — returns normally even if token was already expired/deleted.
   */
  async logout({ refreshToken, allDevices = false }, userId = null) {
    if (allDevices && userId) {
      await RefreshToken.deleteAllForUser(userId);
      return;
    }

    const tokenHash = hashRefreshToken(refreshToken);
    await RefreshToken.deleteByHash(tokenHash);
  },

  /**
   * Return the authenticated user's profile (GET /api/auth/me).
   */
  async getProfile(userId) {
    const user = await User.findById(userId);
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }
    return user;
  },
};

module.exports = authService;
