/**
 * middleware/validateBooking.js — Validation middleware for POST /api/public/:slug/book.
 *
 * On success:
 *   - Stores the Joi-coerced body in req.validatedBody (guestEmail lowercased,
 *     guestName / guestNotes trimmed, unknowns stripped)
 *   - Calls next()
 *
 * On failure:
 *   - Responds 422 with a structured error array
 *
 * Error response shape:
 *   {
 *     "success": false,
 *     "code":    "VALIDATION_ERROR",
 *     "errors": [
 *       { "field": "guestEmail", "message": "Please provide a valid email address" },
 *       { "field": null,         "message": "End time must be after start time" }
 *     ]
 *   }
 *
 * The date ↔ availability date match is a business rule — validated in the
 * service layer after the slug is resolved, not here.
 */

const { bookingSchema } = require('../validations/bookingValidation');

function validateBooking(req, res, next) {
  const { error, value } = bookingSchema.validate(req.body, {
    abortEarly:   false,   // collect ALL errors at once
    stripUnknown: true,    // drop unrecognised fields silently
  });

  if (error) {
    return res.status(422).json({
      success: false,
      code:    'VALIDATION_ERROR',
      errors:  error.details.map((d) => ({
        field:   d.context?.key || null,
        message: d.message,
      })),
    });
  }

  req.validatedBody = value;
  next();
}

module.exports = validateBooking;
