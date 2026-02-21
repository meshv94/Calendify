/**
 * validations/bookingLinkValidation.js — Joi schema for POST /api/booking-links.
 *
 * Fields
 * ──────
 *   availabilityId  required  Which slot this link points to
 *   title           optional  Human-readable label (shown on public booking page)
 *   description     optional  Extra context for guests
 *   expiresAt       optional  ISO 8601 datetime; must be in the future
 *                             null / omitted  = the link never expires
 *
 * Ownership of `availabilityId` is verified in the service layer (DB query),
 * not here — validation only checks shape and range.
 */

const Joi = require('joi');

const bookingLinkSchema = Joi.object({
  availabilityId: Joi.number()
    .integer()
    .min(1)
    .required()
    .messages({
      'any.required':   'Availability ID is required',
      'number.base':    'Availability ID must be a number',
      'number.integer': 'Availability ID must be an integer',
      'number.min':     'Availability ID must be a positive integer',
    }),

  title: Joi.string()
    .trim()
    .max(150)
    .allow('', null)
    .optional()
    .messages({
      'string.max': 'Title must be 150 characters or fewer',
    }),

  description: Joi.string()
    .trim()
    .max(500)
    .allow('', null)
    .optional()
    .messages({
      'string.max': 'Description must be 500 characters or fewer',
    }),

  expiresAt: Joi.date()
    .iso()
    .greater('now')
    .allow(null)
    .optional()
    .messages({
      'date.greater': 'Expiry date must be in the future',
      'date.format':  'Expiry date must be a valid ISO 8601 datetime',
    }),
});

module.exports = { bookingLinkSchema };
