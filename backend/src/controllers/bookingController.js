/**
 * controllers/bookingController.js
 *
 * Public-facing endpoints consumed by guests visiting a booking link.
 * No JWT is required — the booking_link token acts as the resource identifier.
 */

const bookingService = require('../services/bookingService');
const { bookingSchema } = require('../validations/bookingValidation');

const bookingController = {
  /**
   * GET /api/bookings/link/:token
   * Returns availability details + list of already-booked slots.
   * Returns 404 if token does not match any availability record.
   */
  async getByLink(req, res, next) {
    try {
      const data = await bookingService.getSlotByLink(req.params.token);
      return res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/bookings/link/:token
   * Guest submits their name, email, and desired time window.
   * Service layer checks conflicts and persists the booking.
   */
  async book(req, res, next) {
    try {
      const { error, value } = bookingSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(422).json({
          success: false,
          errors: error.details.map((d) => d.message),
        });
      }

      const booking = await bookingService.createBooking(req.params.token, value);
      return res.status(201).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/bookings/:id/confirm
   * Returns a single booking — used to render the confirmation page.
   */
  async getConfirmation(req, res, next) {
    try {
      const booking = await bookingService.getBookingById(req.params.id);
      return res.status(200).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = bookingController;
