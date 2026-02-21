/**
 * controllers/authController.js
 *
 * Thin HTTP layer only — parse request, call service, return response.
 * No business logic, no SQL, no bcrypt here.
 *
 * Endpoints
 * ─────────
 *   POST  /api/auth/register   Create account → issue token pair
 *   POST  /api/auth/login      Verify credentials → issue token pair
 *   POST  /api/auth/refresh    Rotate refresh token → new access token
 *   POST  /api/auth/logout     Revoke refresh token(s)
 *   GET   /api/auth/me         Return current user profile  [protected]
 */

const authService = require('../services/authService');
const {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
} = require('../validations/authValidation');

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Extract request metadata stored alongside the refresh token record. */
function extractMeta(req) {
  return {
    userAgent: req.headers['user-agent'] || null,
    ipAddress: req.ip || req.socket?.remoteAddress || null,
  };
}

/**
 * Validate a Joi schema.
 * Returns the coerced value on success.
 * Writes a 422 response and returns null on failure — caller must guard.
 */
function validateBody(schema, body, res) {
  const { error, value } = schema.validate(body, { abortEarly: false });
  if (error) {
    res.status(422).json({
      success: false,
      code:    'VALIDATION_ERROR',
      errors:  error.details.map((d) => ({
        field:   d.context?.key || null,
        message: d.message,
      })),
    });
    return null;
  }
  return value;
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────────────────────────────────────

async function register(req, res, next) {
  try {
    const value = validateBody(registerSchema, req.body, res);
    if (!value) return;

    const result = await authService.register(value, extractMeta(req));

    return res.status(201).json({
      success:      true,
      message:      'Account created successfully',
      user:         result.user,
      accessToken:  result.accessToken,
      refreshToken: result.refreshToken,
      expiresAt:    result.expiresAt,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────────────────────

async function login(req, res, next) {
  try {
    const value = validateBody(loginSchema, req.body, res);
    if (!value) return;

    const result = await authService.login(value, extractMeta(req));

    return res.status(200).json({
      success:      true,
      message:      'Login successful',
      user:         result.user,
      accessToken:  result.accessToken,
      refreshToken: result.refreshToken,
      expiresAt:    result.expiresAt,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/refresh
// ─────────────────────────────────────────────────────────────────────────────

async function refresh(req, res, next) {
  try {
    const value = validateBody(refreshSchema, req.body, res);
    if (!value) return;

    const result = await authService.refresh(value, extractMeta(req));

    return res.status(200).json({
      success:      true,
      message:      'Token refreshed',
      accessToken:  result.accessToken,
      refreshToken: result.refreshToken,   // rotated — old token is now invalid
      expiresAt:    result.expiresAt,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/logout
// ─────────────────────────────────────────────────────────────────────────────

async function logout(req, res, next) {
  try {
    const value = validateBody(logoutSchema, req.body, res);
    if (!value) return;

    // req.user is populated by optionalAuthenticate on this route.
    // If the access token is already expired the user can still logout —
    // we identify them via the refresh token, not the access token.
    const userId = req.user?.id || null;

    await authService.logout(value, userId);

    return res.status(200).json({
      success: true,
      message: value.allDevices
        ? 'Logged out from all devices'
        : 'Logged out successfully',
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/me  [protected]
// ─────────────────────────────────────────────────────────────────────────────

async function me(req, res, next) {
  try {
    const user = await authService.getProfile(req.user.id);
    return res.status(200).json({ success: true, user });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, refresh, logout, me };
