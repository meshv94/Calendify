/**
 * services/bookingLinkService.js — Business logic for booking link management.
 *
 * Controller → Service → Model (strict layering).
 *
 * What this service does:
 *   create      — generate a new shareable link for an existing availability slot
 *   listForUser — return all active links owned by a host
 *   revoke      — soft-delete a specific link (sets is_active = 0)
 *
 * Design notes
 * ────────────
 * • One availability slot can have multiple active booking links.
 *   Use-case: a host creates one link for "Team A" and another for "Team B"
 *   (different titles / expiry dates) pointing at the same time window.
 *
 * • An auto-created link is always minted by availabilityService.create()
 *   when a new slot is first saved.  This service handles the management
 *   endpoints (create extra links, list, revoke).
 *
 * • Token collision prevention: generateUniqueToken() retries up to 5 times
 *   using BookingLink.existsByToken() as the uniqueness oracle.  The DB
 *   UNIQUE constraint on booking_links.token is the final safety net.
 *
 * • URL construction is deferred to shapeLink() which reads CLIENT_ORIGIN at
 *   call time (not module-load time) so hot-reload works correctly in dev.
 */

const Availability  = require('../models/Availability');
const BookingLink   = require('../models/BookingLink');
const { generateUniqueToken } = require('../utils/linkGenerator');

// ─────────────────────────────────────────────────────────────────────────────
// Helper — shape a flat DB row into the API response object
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert a BookingLink DB row into the response envelope.
 * The full booking URL is included so the frontend never has to build it.
 *
 * @param {object} row
 * @returns {object}
 */
function shapeLink(row) {
  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

  return {
    id:             row.id,
    availabilityId: row.availability_id,
    token:          row.token,
    url:            `${clientOrigin}/book/${row.token}`,
    title:          row.title          || null,
    description:    row.description    || null,
    expiresAt:      row.expires_at     || null,
    isActive:       Boolean(row.is_active),
    createdAt:      row.created_at,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

const bookingLinkService = {
  /**
   * Create an additional booking link for an existing availability slot.
   *
   * Steps:
   *   1. Verify the slot exists, is active, and is owned by userId
   *   2. Generate a collision-resistant UUID v4 token
   *   3. Persist the booking_links row
   *   4. Re-fetch and return the shaped response
   *
   * @param {number} userId
   * @param {object} body  — validated by validateBookingLink middleware
   * @param {number} body.availabilityId
   * @param {string} [body.title]
   * @param {string} [body.description]
   * @param {Date}   [body.expiresAt]
   * @returns {Promise<object>}
   */
  async create(userId, { availabilityId, title, description, expiresAt }) {
    // ── 1. Ownership + existence check ───────────────────────────────────────
    //
    // findById returns user_id so we can verify ownership in one query.
    // We also confirm is_active so hosts can't add links to soft-deleted slots.
    //
    const slot = await Availability.findById(availabilityId);

    if (!slot || slot.user_id !== userId || !slot.is_active) {
      const err = new Error('Availability slot not found or access denied');
      err.statusCode = 404;
      throw err;
    }

    // ── 2. Collision-resistant token generation ───────────────────────────────
    //
    // UUID v4 has ~2^122 of address space so collisions are negligible, but
    // the retry loop + existsByToken() + DB UNIQUE constraint together form
    // three independent layers of collision prevention.
    //
    const token = await generateUniqueToken(
      (t) => BookingLink.existsByToken(t)
    );

    // ── 3. Persist ───────────────────────────────────────────────────────────
    const linkId = await BookingLink.create({
      userId,
      availabilityId,
      token,
      title:       title       || null,
      description: description || null,
      expiresAt:   expiresAt   || null,
    });

    // ── 4. Re-fetch and return ───────────────────────────────────────────────
    const row = await BookingLink.findById(linkId);
    return shapeLink(row);
  },

  /**
   * Return all active booking links for the authenticated host.
   * Links for deactivated availability slots are excluded automatically
   * by the JOIN filter in BookingLink.findByUserId().
   *
   * @param {number} userId
   * @returns {Promise<object[]>}
   */
  async listForUser(userId) {
    const rows = await BookingLink.findByUserId(userId);
    return rows.map(shapeLink);
  },

  /**
   * Revoke (soft-delete) a booking link.
   * The model method verifies ownership via a JOIN on the parent availability
   * slot — a host cannot revoke another host's link.
   *
   * @param {number} id     booking_links.id
   * @param {number} userId must own the link
   */
  async revoke(id, userId) {
    const deactivated = await BookingLink.deactivateById(id, userId);
    if (!deactivated) {
      const err = new Error('Booking link not found or access denied');
      err.statusCode = 404;
      throw err;
    }
  },
};

module.exports = bookingLinkService;
