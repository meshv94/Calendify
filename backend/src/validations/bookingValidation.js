/**
 * validations/bookingValidation.js — Joi schema for POST /api/public/:slug/book.
 *
 * Fields
 * ──────
 *   guestName   required  Guest's display name
 *   guestEmail  required  Valid email address
 *   date        required  YYYY-MM-DD — must match the availability's date
 *                         (server validates the match; Joi validates the format)
 *   startTime   required  HH:MM 24-hour start of the desired slot
 *   endTime     required  HH:MM 24-hour end   of the desired slot
 *   guestNotes  optional  Free text — shown to the host on the dashboard
 *
 * Cross-field rules:
 *   endTime must be strictly after startTime
 */

const Joi = require('joi');

const bookingSchema = Joi.object({
  guestName: Joi.string()
    .trim()
    .min(2)
    .max(100)
    .required()
    .messages({
      'string.min':   'Name must be at least 2 characters',
      'string.max':   'Name must be 100 characters or fewer',
      'any.required': 'Your name is required',
    }),

  guestEmail: Joi.string()
    .email({ tlds: { allow: false } })
    .lowercase()
    .required()
    .messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Your email is required',
    }),

  date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
    .required()
    .messages({
      'string.pattern.name': 'Date must be in YYYY-MM-DD format',
      'any.required':        'Date is required',
    }),

  startTime: Joi.string()
    .pattern(/^\d{2}:\d{2}$/, 'HH:MM')
    .required()
    .messages({
      'string.pattern.name': 'Start time must be in HH:MM format (24-hour clock)',
      'any.required':        'Start time is required',
    }),

  endTime: Joi.string()
    .pattern(/^\d{2}:\d{2}$/, 'HH:MM')
    .required()
    .messages({
      'string.pattern.name': 'End time must be in HH:MM format (24-hour clock)',
      'any.required':        'End time is required',
    }),

  guestNotes: Joi.string()
    .trim()
    .max(500)
    .allow('', null)
    .optional()
    .messages({
      'string.max': 'Notes must be 500 characters or fewer',
    }),

}).custom((value, helpers) => {
  // Cross-field: endTime must be strictly after startTime
  if (value.startTime >= value.endTime) {
    return helpers.error('any.invalid', {
      message: 'End time must be after start time',
    });
  }
  return value;
});

module.exports = { bookingSchema };
