/**
 * validations/authValidation.js — Joi schemas for all auth endpoints.
 *
 * Password strength rules (register only):
 *   • 8–128 characters
 *   • At least one uppercase letter  [A-Z]
 *   • At least one lowercase letter  [a-z]
 *   • At least one digit             [0-9]
 *   • At least one special character [!@#$%^&*...]
 *
 * Login has NO strength check — we must not hint which password shapes are
 * "valid" to an attacker before they are verified against the DB hash.
 */

const Joi = require('joi');

// ─────────────────────────────────────────────────────────────────────────────
// Shared field definitions
// ─────────────────────────────────────────────────────────────────────────────

const emailField = Joi.string()
  .email({ tlds: { allow: false } })  // skip TLD validation (safe offline)
  .lowercase()
  .max(255)
  .required()
  .messages({
    'string.email':    'Please provide a valid email address',
    'string.max':      'Email must not exceed 255 characters',
    'any.required':    'Email is required',
    'string.empty':    'Email is required',
  });

// One uppercase + one lowercase + one digit + one special char
const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()\-_=+[\]{};':"\\|,.<>/?`~]).+$/;

const strongPasswordField = Joi.string()
  .min(8)
  .max(128)
  .pattern(PASSWORD_REGEX)
  .required()
  .messages({
    'string.min':          'Password must be at least 8 characters',
    'string.max':          'Password must not exceed 128 characters',
    'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
    'any.required':        'Password is required',
    'string.empty':        'Password is required',
  });

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────────────────────────────────────
const registerSchema = Joi.object({
  name: Joi.string()
    .trim()
    .min(2)
    .max(100)
    .required()
    .messages({
      'string.min':   'Name must be at least 2 characters',
      'string.max':   'Name must not exceed 100 characters',
      'any.required': 'Name is required',
      'string.empty': 'Name is required',
    }),

  email:    emailField,
  password: strongPasswordField,
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────────────────────
const loginSchema = Joi.object({
  email: emailField,

  password: Joi.string()
    .required()
    .messages({
      'any.required': 'Password is required',
      'string.empty': 'Password is required',
    }),
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/refresh
// ─────────────────────────────────────────────────────────────────────────────
const refreshSchema = Joi.object({
  refreshToken: Joi.string()
    .uuid({ version: 'uuidv4' })
    .required()
    .messages({
      'string.guid':  'Invalid refresh token format',
      'any.required': 'refreshToken is required',
      'string.empty': 'refreshToken is required',
    }),
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/logout
// ─────────────────────────────────────────────────────────────────────────────
const logoutSchema = Joi.object({
  refreshToken: Joi.string()
    .uuid({ version: 'uuidv4' })
    .required()
    .messages({
      'string.guid':  'Invalid refresh token format',
      'any.required': 'refreshToken is required',
      'string.empty': 'refreshToken is required',
    }),

  // true → revoke ALL sessions for the user (logout everywhere)
  allDevices: Joi.boolean().default(false),
});

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
};
