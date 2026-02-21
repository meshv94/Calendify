/**
 * controllers/publicController.js
 *
 * Unauthenticated endpoints — no JWT is required.
 * The booking-link token in the URL acts as the access credential
 * (capability URL pattern: possession of the URL = right to view it).
 *
 * Endpoints
 * ─────────
 *   GET  /api/public/:slug
 *     Resolve a booking link → return availability info for the booking page.
 *
 *   GET  /api/public/:slug/slots?date=YYYY-MM-DD
 *     Return computed available time slots for the given date.
 *
 *   POST /api/public/:slug/book
 *     Submit a booking.  Body is pre-validated by validateBooking middleware.
 *     Runs inside a serialised MySQL transaction with SELECT … FOR UPDATE.
 */

const publicService = require('../services/publicService');

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/public/:slug
// ─────────────────────────────────────────────────────────────────────────────

async function getBySlug(req, res, next) {
  try {
    const data = await publicService.getBySlug(req.params.slug);

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/public/:slug/slots?date=YYYY-MM-DD
// ─────────────────────────────────────────────────────────────────────────────

async function getSlots(req, res, next) {
  try {
    const { slug } = req.params;
    const { date } = req.query;

    // Guard: date is required — service handles format + past-date checks
    if (!date) {
      return res.status(400).json({
        success: false,
        code:    'BAD_REQUEST',
        message: 'date query parameter is required (YYYY-MM-DD)',
      });
    }

    const result = await publicService.getSlots(slug, date);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/public/:slug/book
// ─────────────────────────────────────────────────────────────────────────────

async function book(req, res, next) {
  try {
    // req.validatedBody populated by validateBooking middleware
    const booking = await publicService.book(req.params.slug, req.validatedBody);

    return res.status(201).json({
      success: true,
      message: 'Booking confirmed',
      data:    booking,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getBySlug, getSlots, book };
