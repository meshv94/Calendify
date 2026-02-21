/**
 * controllers/bookingLinkController.js
 *
 * Thin HTTP layer for the authenticated booking-link management endpoints.
 * All three handlers delegate immediately to bookingLinkService; they only
 * deal with request parsing and response shaping.
 *
 * Endpoints
 * ─────────
 *   GET    /api/booking-links        List all active links for the host
 *   POST   /api/booking-links        Create a new link for an existing slot
 *   DELETE /api/booking-links/:id    Revoke (soft-delete) a specific link
 *
 * Middleware chain on POST:
 *   authenticate → validateBookingLink → create
 *
 * The :id on DELETE is validated here (must be a positive integer).
 * Ownership verification is in the service / model layer.
 */

const bookingLinkService = require('../services/bookingLinkService');

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/booking-links
// ─────────────────────────────────────────────────────────────────────────────

async function list(req, res, next) {
  try {
    const links = await bookingLinkService.listForUser(req.user.id);

    return res.status(200).json({
      success: true,
      count:   links.length,
      data:    links,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/booking-links
// ─────────────────────────────────────────────────────────────────────────────

async function create(req, res, next) {
  try {
    // req.validatedBody is populated by validateBookingLink middleware
    const link = await bookingLinkService.create(req.user.id, req.validatedBody);

    return res.status(201).json({
      success: true,
      message: 'Booking link created',
      data:    link,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/booking-links/:id
// ─────────────────────────────────────────────────────────────────────────────

async function revoke(req, res, next) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        code:    'BAD_REQUEST',
        message: 'Invalid booking link id',
      });
    }

    await bookingLinkService.revoke(id, req.user.id);

    return res.status(200).json({
      success: true,
      message: 'Booking link revoked',
      data:    { id },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, revoke };
