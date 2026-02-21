/**
 * validations/availabilityValidation.js — Joi schema for availability creation.
 *
 * Validation layers
 * ─────────────────
 *   Layer 1  Format checks    — regex patterns (Joi, this file)
 *   Layer 2  Business rules   — past dates, min/max duration (Joi custom, this file)
 *   Layer 3  Overlap check    — requires a DB query, lives in the service layer
 *
 * All three layers run — Joi rejects fast before any DB call is made.
 */

const Joi = require('joi');

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** Minimum bookable window: 15 minutes (prevents ghost 1-minute slots). */
const MIN_DURATION_MINUTES = 15;

/** Maximum single availability window: 12 hours. */
const MAX_DURATION_MINUTES = 720;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert "HH:MM" to total minutes from midnight.
 * Used for computing duration in the cross-field rule.
 */
function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// ─────────────────────────────────────────────────────────────────────────────
// Schema
// ─────────────────────────────────────────────────────────────────────────────

const availabilitySchema = Joi.object({

  // Optional display label shown on the booking page
  title: Joi.string().trim().max(200).optional().allow('', null).messages({
    'string.max': 'Title must not exceed 200 characters',
  }),

  // ── Date ───────────────────────────────────────────────────────────────────
  date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .custom((value, helpers) => {
      // Compare strings — ISO 8601 sorts lexicographically (YYYY-MM-DD)
      const today = new Date().toISOString().slice(0, 10);
      if (value < today) {
        return helpers.error('date.past');
      }

      // Reject invalid calendar dates (e.g. 2026-02-30)
      const parsed = new Date(value + 'T00:00:00Z');
      if (isNaN(parsed.getTime())) {
        return helpers.error('date.invalid');
      }

      return value;
    })
    .messages({
      'string.pattern.base': 'Date must be in YYYY-MM-DD format',
      'any.required':        'Date is required',
      'string.empty':        'Date is required',
      'date.past':           'Availability date cannot be in the past',
      'date.invalid':        'Date is not a valid calendar date',
    }),

  // ── Times ──────────────────────────────────────────────────────────────────
  startTime: Joi.string()
    .pattern(/^\d{2}:\d{2}$/)
    .required()
    .messages({
      'string.pattern.base': 'Start time must be in HH:MM format (24-hour clock)',
      'any.required':        'Start time is required',
      'string.empty':        'Start time is required',
    }),

  endTime: Joi.string()
    .pattern(/^\d{2}:\d{2}$/)
    .required()
    .messages({
      'string.pattern.base': 'End time must be in HH:MM format (24-hour clock)',
      'any.required':        'End time is required',
      'string.empty':        'End time is required',
    }),

  // ── Slot configuration ─────────────────────────────────────────────────────
  slotDurationMinutes: Joi.number()
    .integer()
    .min(5)
    .max(480)
    .default(30)
    .messages({
      'number.min': 'Slot duration must be at least 5 minutes',
      'number.max': 'Slot duration must not exceed 8 hours (480 minutes)',
    }),

  bufferMinutes: Joi.number()
    .integer()
    .min(0)
    .max(60)
    .default(0)
    .messages({
      'number.min': 'Buffer must be 0 or more minutes',
      'number.max': 'Buffer must not exceed 60 minutes',
    }),

})

// ── Cross-field business rules ────────────────────────────────────────────────
.custom((value, helpers) => {
  const { startTime, endTime, slotDurationMinutes } = value;

  if (startTime && endTime) {

    // Rule 1: end must be strictly after start
    if (endTime <= startTime) {
      return helpers.error('time.order');
    }

    // Rule 2: window must meet the minimum duration
    const durationMinutes = toMinutes(endTime) - toMinutes(startTime);

    if (durationMinutes < MIN_DURATION_MINUTES) {
      return helpers.error('time.tooShort');
    }

    if (durationMinutes > MAX_DURATION_MINUTES) {
      return helpers.error('time.tooLong');
    }

    // Rule 3: slot duration must fit inside the window
    if (slotDurationMinutes && slotDurationMinutes > durationMinutes) {
      return helpers.error('time.slotExceedsWindow');
    }
  }

  return value;
})
.messages({
  'time.order':             'End time must be after start time',
  'time.tooShort':          `Availability window must be at least ${MIN_DURATION_MINUTES} minutes`,
  'time.tooLong':           `Availability window must not exceed ${MAX_DURATION_MINUTES / 60} hours`,
  'time.slotExceedsWindow': 'Slot duration cannot exceed the total availability window',
});

module.exports = { availabilitySchema, MIN_DURATION_MINUTES, MAX_DURATION_MINUTES };
