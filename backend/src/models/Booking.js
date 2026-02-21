/**
 * models/Booking.js — Data-access layer for the `bookings` table.
 *
 * Conflict detection is enforced at multiple layers:
 *   1. Application layer — hasConflict() before insert (fast, descriptive error)
 *   2. DB trigger       — trg_prevent_double_booking BEFORE INSERT (final guard)
 *
 * All methods on this object use pool.execute() (connection pool, auto-commit).
 * The transactional booking path (POST /api/public/:slug/book) passes an
 * explicit connection through the service layer and does NOT use these pool
 * methods — see publicService.book() for the transaction-aware queries.
 */

const { pool } = require('../config/db');

const Booking = {
  /**
   * Check whether a time range overlaps any confirmed booking
   * for the given availability slot.
   *
   * Overlap condition (Allen's interval algebra):
   *   existing.start < new.end  AND  existing.end > new.start
   *
   * @param {number} availabilityId
   * @param {string} startTime  HH:MM or HH:MM:SS
   * @param {string} endTime    HH:MM or HH:MM:SS
   * @returns {Promise<boolean>}
   */
  async hasConflict(availabilityId, startTime, endTime) {
    const [rows] = await pool.execute(
      `SELECT id FROM bookings
       WHERE availability_id = ?
         AND status          = 'confirmed'
         AND start_time      < ?
         AND end_time        > ?
       LIMIT 1`,
      [availabilityId, endTime, startTime]
    );
    return rows.length > 0;
  },

  /**
   * Insert a new booking record.
   *
   * IMPORTANT: booking_link_id is NOT NULL in the schema — it MUST be provided.
   *
   * @param {object}  p
   * @param {number}  p.bookingLinkId   FK → booking_links.id
   * @param {number}  p.availabilityId  FK → availability.id
   * @param {string}  p.guestName
   * @param {string}  p.guestEmail
   * @param {string}  [p.guestNotes]
   * @param {string}  p.startTime       HH:MM or HH:MM:SS
   * @param {string}  p.endTime         HH:MM or HH:MM:SS
   * @returns {Promise<number>} insertId
   */
  async create({ bookingLinkId, availabilityId, guestName, guestEmail, guestNotes, startTime, endTime }) {
    const [result] = await pool.execute(
      `INSERT INTO bookings
         (booking_link_id, availability_id, guest_name, guest_email,
          guest_notes, start_time, end_time, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed')`,
      [bookingLinkId, availabilityId, guestName, guestEmail, guestNotes || null, startTime, endTime]
    );
    return result.insertId;
  },

  /**
   * Fetch all bookings for a given availability slot, ordered by start time.
   *
   * @param {number} availabilityId
   * @returns {Promise<object[]>}
   */
  async findByAvailabilityId(availabilityId) {
    const [rows] = await pool.execute(
      `SELECT id, booking_link_id, availability_id, guest_name, guest_email,
              guest_notes, start_time, end_time, status, created_at
       FROM   bookings
       WHERE  availability_id = ?
       ORDER BY start_time ASC`,
      [availabilityId]
    );
    return rows;
  },

  /**
   * Fetch a single booking row (used for the confirmation screen).
   *
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findById(id) {
    const [rows] = await pool.execute(
      `SELECT id, booking_link_id, availability_id, guest_name, guest_email,
              guest_notes, start_time, end_time, status, created_at
       FROM   bookings
       WHERE  id = ?
       LIMIT  1`,
      [id]
    );
    return rows[0] || null;
  },

  /**
   * Fetch a booking enriched with availability date and host name.
   * Used to render the guest confirmation page without extra round-trips.
   *
   * Returned shape (flat row):
   *   id, guest_name, guest_email, guest_notes, start_time, end_time,
   *   status, created_at,
   *   slot_date, slot_title,
   *   host_name
   *
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findByIdWithDetails(id) {
    const [rows] = await pool.execute(
      `SELECT
         b.id,
         b.guest_name,
         b.guest_email,
         b.guest_notes,
         b.start_time,
         b.end_time,
         b.status,
         b.created_at,
         a.date            AS slot_date,
         a.title           AS slot_title,
         u.name            AS host_name
       FROM       bookings      b
       JOIN       availability  a ON a.id = b.availability_id
       JOIN       users         u ON u.id = a.user_id
       WHERE  b.id = ?
       LIMIT  1`,
      [id]
    );
    return rows[0] || null;
  },
};

module.exports = Booking;
