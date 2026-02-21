/**
 * routes/publicRoutes.js — Mounted at /api/public
 *
 * Fully public — no JWT, no rate-limit beyond the global 100 req/15min.
 * These routes are accessed by guests who received a booking link.
 *
 * Route map
 * ─────────
 *   GET  /:slug            Resolve link → availability info (booking page)
 *   GET  /:slug/slots      Return available time slots for ?date=YYYY-MM-DD
 *   POST /:slug/book       Submit a booking (transaction + row locking)
 *
 * :slug is the UUID v4 token stored in booking_links.token.
 *
 * Route registration order matters:
 *   /:slug/slots and /:slug/book are registered BEFORE /:slug so that Express
 *   does not match "slots" or "book" as a slug value.
 */

const { Router }       = require('express');
const validateBooking  = require('../middleware/validateBooking');
const publicController = require('../controllers/publicController');

const router = Router();

// More specific sub-routes first
router.get ('/:slug/slots', publicController.getSlots);
router.post('/:slug/book',  validateBooking, publicController.book);

// Generic slug resolver last
router.get ('/:slug',       publicController.getBySlug);

module.exports = router;
