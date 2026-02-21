/**
 * controllers/availabilityController.js
 *
 * Thin HTTP layer — read validated input, call service, return response.
 * Validation is handled upstream by validateAvailability middleware.
 * Business logic (overlap detection, link generation) lives in the service.
 *
 * Endpoints
 * ─────────
 *   GET    /api/availability/my   List all slots for the authenticated host
 *   POST   /api/availability      Create a new availability slot
 *   DELETE /api/availability/:id  Soft-delete a slot (must be owner)
 *
 * Frontend state management contract
 * ──────────────────────────────────
 * The frontend must NOT derive list state locally.  It must:
 *   On mount  → call GET /my, store full response array as state
 *   On create → call POST, APPEND response.data to local array
 *   On delete → call DELETE, FILTER local array by id on success
 */

const availabilityService = require('../services/availabilityService');

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/availability/my
// ─────────────────────────────────────────────────────────────────────────────

async function list(req, res, next) {
  try {
    const slots = await availabilityService.listForUser(req.user.id);

    return res.status(200).json({
      success: true,
      count:   slots.length,
      data:    slots,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/availability
// ─────────────────────────────────────────────────────────────────────────────

async function create(req, res, next) {
  try {
    // req.validatedBody is set by validateAvailability middleware
    // (Joi-coerced: defaults applied, strings trimmed, unknowns stripped)
    const slot = await availabilityService.create(req.user.id, req.validatedBody);

    return res.status(201).json({
      success: true,
      message: 'Availability slot created',
      data:    slot,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/availability/:id
// ─────────────────────────────────────────────────────────────────────────────

async function remove(req, res, next) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        code:    'BAD_REQUEST',
        message: 'Invalid availability id',
      });
    }

    await availabilityService.remove(id, req.user.id);

    return res.status(200).json({
      success: true,
      message: 'Availability slot deleted',
      data:    { id },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, remove };
