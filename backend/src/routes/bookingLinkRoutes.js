/**
 * routes/bookingLinkRoutes.js — Mounted at /api/booking-links
 *
 * All routes require a valid JWT — authenticate is applied at router level.
 *
 * Route map
 * ─────────
 *   GET    /       List all active booking links for the authenticated host
 *   POST   /       Create a new link for an existing availability slot
 *   DELETE /:id    Revoke (soft-delete) a specific link
 *
 * Middleware chain on POST:
 *   authenticate → validateBookingLink → create
 *
 * NOTE: Public guest access (/book/:token) is served by the frontend router,
 * not here.  The backend equivalent is GET /api/bookings/link/:token which
 * resolves a token to its availability details.
 */

const { Router }            = require('express');
const { authenticate }      = require('../middleware/auth');
const validateBookingLink   = require('../middleware/validateBookingLink');
const bookingLinkController = require('../controllers/bookingLinkController');

const router = Router();

// JWT guard on every route in this file
router.use(authenticate);

router.get('/',     bookingLinkController.list);
router.post('/',    validateBookingLink, bookingLinkController.create);
router.delete('/:id', bookingLinkController.revoke);

module.exports = router;
