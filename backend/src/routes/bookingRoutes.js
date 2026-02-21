/**
 * routes/bookingRoutes.js
 *
 * Mounted at /api/bookings in app.js.
 * Public routes — no JWT required; the booking_link token is the key.
 */

const { Router } = require('express');
const bookingController = require('../controllers/bookingController');

const router = Router();

// Guest-facing: resolve a booking link and show available slots
router.get('/link/:token',  bookingController.getByLink);

// Guest-facing: submit a booking against a link
router.post('/link/:token', bookingController.book);

// Confirmation page data
router.get('/:id/confirm',  bookingController.getConfirmation);

module.exports = router;
