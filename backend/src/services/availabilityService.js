/**
 * services/availabilityService.js — Business logic for availability management.
 *
 * Controller → Service → Model.
 * This is the only layer that knows about:
 *   - Past date guard (belt-and-suspenders below Joi)
 *   - Overlap detection (DB query via Availability.findOverlapping)
 *   - Booking link creation (UUID token via BookingLink model)
 *   - Response shaping (combine availability + booking link data)
 *
 * Overlap detection algorithm
 * ───────────────────────────
 * Delegated to Availability.findOverlapping() which executes:
 *
 *   SELECT ... FROM availability
 *   WHERE user_id = ? AND date = ? AND is_active = 1
 *     AND start_time < proposed_end_time    (existing starts before new ends)
 *     AND end_time   > proposed_start_time  (existing ends after new starts)
 *   LIMIT 1
 *
 * Returns the first conflicting row with title, start_time, end_time so the
 * service can produce a descriptive, actionable error message for the client.
 */

const Availability = require('../models/Availability');
const BookingLink  = require('../models/BookingLink');
const Booking      = require('../models/Booking');
const { generateBookingLink } = require('../utils/linkGenerator');

// ─────────────────────────────────────────────────────────────────────────────
// Helper — shapes a flat DB row into a clean nested response object
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The Availability.findById / findByUserId queries return flat rows with
 * columns like `booking_link_id`, `booking_link_token` from the LEFT JOIN.
 * This helper lifts those into a nested { bookingLink: { id, token, url } }.
 *
 * The full booking page URL is included so the frontend does not need to
 * know the domain — it can read it directly from the API response.
 *
 * @param {object} row
 * @returns {object}
 */
function shapeSlot(row) {
  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

  const {
    booking_link_id:    linkId,
    booking_link_token: token,
    link_is_active:     linkActive,
    ...slotFields
  } = row;

  return {
    ...slotFields,
    bookingLink: token
      ? {
          id:     linkId,
          token,
          url:    `${clientOrigin}/book/${token}`,
          active: Boolean(linkActive),
        }
      : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

const availabilityService = {
  /**
   * Return all active availability slots for the authenticated host.
   *
   * Each slot is enriched with:
   *   bookingLink  — { id, token, url } for the shareable link
   *   bookings     — confirmed appointments (so UI can show occupancy)
   *
   * "Frontend should show list only from response state" means:
   *   The response IS the authoritative state — the frontend stores it as-is
   *   and updates only by calling this endpoint again (or by appending the
   *   POST /api/availability response to the local array after creation).
   *
   * @param {number} userId
   * @returns {Promise<object[]>}
   */
  async listForUser(userId) {
    const rows = await Availability.findByUserId(userId);

    // Booking lookup: Promise.all runs all queries concurrently
    const enriched = await Promise.all(
      rows.map(async (row) => {
        const bookings = await Booking.findByAvailabilityId(row.id);
        return {
          ...shapeSlot(row),
          bookings,
        };
      })
    );

    return enriched;
  },

  /**
   * Create a new availability slot.
   *
   * Steps:
   *   1. Past date guard   (belt-and-suspenders — Joi already rejected past dates)
   *   2. Overlap detection — query DB for conflicting slot on same user/date
   *   3. Insert `availability` row
   *   4. Insert `booking_links` row with UUID v4 token
   *   5. Re-fetch via findById (includes LEFT JOIN) → shape → return
   *
   * @param {number} userId
   * @param {object} body   — already validated by validateAvailability middleware
   * @returns {Promise<object>}
   */
  async create(userId, { title, date, startTime, endTime, slotDurationMinutes, bufferMinutes }) {
    // ── 1. Past date guard ───────────────────────────────────────────────────
    const today = new Date().toISOString().slice(0, 10);
    if (date < today) {
      const err = new Error('Availability date cannot be in the past');
      err.statusCode = 422;
      throw err;
    }

    // ── 2. Overlap detection ─────────────────────────────────────────────────
    //
    // Query: does any existing active slot for this user on this date
    // satisfy:  existing.start < new.end  AND  existing.end > new.start ?
    //
    const conflict = await Availability.findOverlapping(
      userId,
      date,
      startTime,
      endTime
    );

    if (conflict) {
      const conflictLabel = conflict.title
        ? `"${conflict.title}"`
        : 'an existing slot';

      const err = new Error(
        `This window overlaps ${conflictLabel} ` +
        `(${conflict.start_time}–${conflict.end_time}). ` +
        `Choose a non-overlapping time range.`
      );
      err.statusCode = 409;
      err.code       = 'AVAILABILITY_OVERLAP';
      throw err;
    }

    // ── 3. Insert availability ───────────────────────────────────────────────
    const availabilityId = await Availability.create({
      userId,
      title,
      date,
      startTime,
      endTime,
      slotDuration: slotDurationMinutes,
      buffer:       bufferMinutes,
    });

    // ── 4. Create booking link ───────────────────────────────────────────────
    const token = generateBookingLink(); // UUID v4
    console.log('Generated booking link token:', token);
    await BookingLink.create({
      userId,
      availabilityId,
      token,
      title,
    });

    // ── 5. Fetch full record and return shaped response ───────────────────────
    const row = await Availability.findById(availabilityId);
    return shapeSlot(row);
  },

  /**
   * Soft-delete a slot and deactivate its booking links.
   *
   * Existing confirmed bookings are unaffected — we only hide the slot from
   * the host dashboard and prevent new bookings through the now-dead link.
   *
   * @param {number} id
   * @param {number} userId
   */
  async remove(id, userId) {
    // Deactivate links first so guests can't land on a 404 page mid-session
    await BookingLink.deactivateByAvailabilityId(id);

    const deactivated = await Availability.deactivateByIdAndUser(id, userId);
    if (!deactivated) {
      const err = new Error('Availability slot not found or access denied');
      err.statusCode = 404;
      throw err;
    }
  },
};

module.exports = availabilityService;
