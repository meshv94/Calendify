/**
 * services/bookingService.js
 *
 * Business logic for public bookings.
 * Enforces conflict detection — a slot cannot be double-booked.
 */

const Availability = require('../models/Availability');
const Booking = require('../models/Booking');
const { isWithinAvailability } = require('../utils/dateUtils');

const bookingService = {
  /**
   * Resolve a booking link token to its availability record + existing bookings.
   * Throws 404 if token is unknown — this is the canonical invalid-link response.
   */
  async getSlotByLink(token) {
    const slot = await Availability.findByBookingLink(token);
    if (!slot) {
      const err = new Error('Booking link not found');
      err.statusCode = 404;
      throw err;
    }

    const bookings = await Booking.findByAvailabilityId(slot.id);
    return { slot, bookings };
  },

  async createBooking(token, { guestName, guestEmail, startTime, endTime }) {
    // 1. Resolve the link
    const slot = await Availability.findByBookingLink(token);
    if (!slot) {
      const err = new Error('Booking link not found');
      err.statusCode = 404;
      throw err;
    }

    // 2. Ensure requested times fall within the availability window
    if (!isWithinAvailability(slot, startTime, endTime)) {
      const err = new Error('Requested time is outside the available window');
      err.statusCode = 422;
      throw err;
    }

    // 3. Conflict check — atomic read before insert
    const conflict = await Booking.hasConflict(slot.id, startTime, endTime);
    if (conflict) {
      const err = new Error('This time slot has already been booked');
      err.statusCode = 409;
      throw err;
    }

    // 4. Persist
    const bookingId = await Booking.create({
      availabilityId: slot.id,
      guestName,
      guestEmail,
      startTime,
      endTime,
    });

    const booking = await Booking.findById(bookingId);
    return booking;
  },

  async getBookingById(id) {
    const booking = await Booking.findById(id);
    if (!booking) {
      const err = new Error('Booking not found');
      err.statusCode = 404;
      throw err;
    }
    return booking;
  },
};

module.exports = bookingService;
