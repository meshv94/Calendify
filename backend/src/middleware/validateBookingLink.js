/**
 * middleware/validateBookingLink.js — Validation middleware for POST /api/booking-links.
 *
 * On success:
 *   - Stores the Joi-coerced body in req.validatedBody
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
 *       { "field": "availabilityId", "message": "Availability ID is required" }
 *     ]
 *   }
 */

const { bookingLinkSchema } = require('../validations/bookingLinkValidation');

function validateBookingLink(req, res, next) {
  const { error, value } = bookingLinkSchema.validate(req.body, {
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

module.exports = validateBookingLink;
