/**
 * middleware/validateAvailability.js — Validation middleware for availability routes.
 *
 * Extracts validation out of the controller so the controller stays thin
 * (parse → service → respond) and validation can be unit-tested independently.
 *
 * On success:
 *   - Replaces req.body with the Joi-coerced value (defaults filled in, types cast)
 *   - Stores it in req.validatedBody for explicit access in the controller
 *   - Calls next()
 *
 * On failure:
 *   - Responds 422 immediately with a structured error array
 *   - Each error includes the { field, message } pair for the frontend to map
 *     onto its form field errors
 *
 * Error response shape:
 *   {
 *     "success": false,
 *     "code":    "VALIDATION_ERROR",
 *     "errors": [
 *       { "field": "date",      "message": "Availability date cannot be in the past" },
 *       { "field": "endTime",   "message": "End time must be in HH:MM format" }
 *     ]
 *   }
 *
 * Cross-field rule errors (time.order, time.tooShort, etc.) have field: null
 * because Joi does not associate them with a single field — the frontend
 * should display these as top-level form errors.
 */

const { availabilitySchema } = require('../validations/availabilityValidation');

function validateAvailability(req, res, next) {
  const { error, value } = availabilitySchema.validate(req.body, {
    abortEarly:      false,  // collect ALL errors, not just the first
    stripUnknown:    true,   // silently drop extra fields
    allowUnknown:    false,  // reject completely unrecognised fields (after strip)
  });

  if (error) {
    return res.status(422).json({
      success: false,
      code:    'VALIDATION_ERROR',
      errors:  error.details.map((d) => ({
        // d.context.key is the field name for field-level errors;
        // null for cross-field custom errors (time.order, time.tooShort, etc.)
        field:   d.context?.key || null,
        message: d.message,
      })),
    });
  }

  // Attach the coerced body so controller can use req.validatedBody
  // (avoids accidentally using the raw req.body elsewhere)
  req.validatedBody = value;
  next();
}

module.exports = validateAvailability;
