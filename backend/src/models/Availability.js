/**
 * models/Availability.js — Data-access layer for the `availability` table.
 *
 * Each row represents a time window on a specific date during which a host
 * is open for bookings.  Booking link tokens live in the separate
 * `booking_links` table (FK → availability.id).
 *
 * Model responsibilities:
 *   - Raw SQL only — no business rules, no token generation
 *   - findOverlapping() is the core guard for availability conflict detection
 */

const { pool } = require('../config/db');

const Availability = {
  // ───────────────────────────────────────────────────────────────────────────
  // READ
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Fetch all active availability slots for a host, ordered by date then time.
   * LEFT JOINs booking_links so the token is returned in one round-trip
   * (no N+1 problem).
   *
   * @param {number} userId
   * @returns {Promise<object[]>}
   */
  async findByUserId(userId) {
    const [rows] = await pool.execute(
      `SELECT
         a.id,
         a.user_id,
         a.title,
         a.date,
         a.start_time,
         a.end_time,
         a.slot_duration_minutes,
         a.buffer_minutes,
         a.is_active,
         a.created_at,
         bl.id        AS booking_link_id,
         bl.token     AS booking_link_token,
         bl.is_active AS link_is_active
       FROM       availability  a
       LEFT JOIN  booking_links bl ON bl.availability_id = a.id
                                  AND bl.is_active = 1
       WHERE a.user_id   = ?
         AND a.is_active = 1
       ORDER BY a.date ASC, a.start_time ASC`,
      [userId]
    );
    return rows;
  },

  /**
   * Fetch a single availability record by primary key.
   * Includes the active booking link token via LEFT JOIN.
   *
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findById(id) {
    const [rows] = await pool.execute(
      `SELECT
         a.id,
         a.user_id,
         a.title,
         a.date,
         a.start_time,
         a.end_time,
         a.slot_duration_minutes,
         a.buffer_minutes,
         a.is_active,
         a.created_at,
         bl.id        AS booking_link_id,
         bl.token     AS booking_link_token,
         bl.is_active AS link_is_active
       FROM       availability  a
       LEFT JOIN  booking_links bl ON bl.availability_id = a.id
                                  AND bl.is_active = 1
       WHERE a.id = ?
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  },

  /**
   * Check whether a proposed time window overlaps any existing active slot
   * for the same user on the same date.
   *
   * ── Overlap formula (Allen's Interval Algebra) ───────────────────────────
   *
   *   A conflict exists when BOTH are true:
   *     existing.start_time  <  proposed_end_time     (existing starts before new ends)
   *     existing.end_time    >  proposed_start_time   (existing ends after new starts)
   *
   *   Safe (non-overlapping) cases:
   *     [existing][new]  → existing.end  <= new.start   (adjacent or completely before)
   *     [new][existing]  → new.end       <= existing.start
   *
   *   Visual (existing window = 09:00–12:00):
   *     Proposed 11:00–14:00  → CONFLICT  (right partial overlap)
   *     Proposed 08:00–10:00  → CONFLICT  (left partial overlap)
   *     Proposed 10:00–11:00  → CONFLICT  (contained inside)
   *     Proposed 08:00–13:00  → CONFLICT  (wraps around existing)
   *     Proposed 12:00–14:00  → OK        (starts exactly when existing ends)
   *     Proposed 07:00–09:00  → OK        (ends exactly when existing starts)
   *
   * @param {number}      userId
   * @param {string}      date         YYYY-MM-DD
   * @param {string}      startTime    HH:MM
   * @param {string}      endTime      HH:MM
   * @param {number|null} excludeId    Exclude this slot id (for PATCH use)
   * @returns {Promise<object|null>}   First conflicting row, or null if clear
   */
  async findOverlapping(userId, date, startTime, endTime, excludeId = null) {
    // SQL bind order: userId, date, endTime (for start_time <), startTime (for end_time >)
    const params = [userId, date, endTime, startTime];

    let sql = `
      SELECT id, title, start_time, end_time
      FROM   availability
      WHERE  user_id    = ?
        AND  date       = ?
        AND  is_active  = 1
        AND  start_time < ?
        AND  end_time   > ?
    `;

    if (excludeId !== null) {
      sql += ' AND id != ?';
      params.push(excludeId);
    }

    sql += ' LIMIT 1';

    const [rows] = await pool.execute(sql, params);
    return rows[0] || null;
  },

  /**
   * Resolve a public booking-link token to its parent availability record.
   *
   * Single-query alternative to:  BookingLink.findActiveByToken → Availability.findById
   *
   * Also used by bookingService.getSlotByLink / createBooking so that the
   * token-to-slot lookup always goes through one validated path.
   *
   * What it checks:
   *   bl.is_active = 1                      link exists and has not been revoked
   *   bl.expires_at IS NULL OR > NOW()      link has not expired
   *   a.is_active  = 1                      parent slot has not been soft-deleted
   *
   * Returned flat row includes:
   *   All availability columns (id, user_id, title, date, start_time, end_time,
   *   slot_duration_minutes, buffer_minutes, is_active, created_at)
   *   link_id, link_token, link_title, link_description, link_expires_at
   *   host_name   — from users.name (for the public booking page)
   *
   * @param {string} token  UUID v4 stored in booking_links.token
   * @returns {Promise<object|null>}
   */
  async findByBookingLink(token) {
    const [rows] = await pool.execute(
      `SELECT
         a.id,
         a.user_id,
         a.title,
         a.date,
         a.start_time,
         a.end_time,
         a.slot_duration_minutes,
         a.buffer_minutes,
         a.is_active,
         a.created_at,
         bl.id          AS link_id,
         bl.token       AS link_token,
         bl.title       AS link_title,
         bl.description AS link_description,
         bl.expires_at  AS link_expires_at,
         u.name         AS host_name
       FROM       booking_links bl
       JOIN       availability  a ON a.id      = bl.availability_id
                                 AND a.is_active = 1
       JOIN       users         u ON u.id      = a.user_id
       WHERE  bl.token     = ?
         AND  bl.is_active = 1
         AND  (bl.expires_at IS NULL OR bl.expires_at > NOW())
       LIMIT 1`,
      [token]
    );
    return rows[0] || null;
  },

  // ───────────────────────────────────────────────────────────────────────────
  // WRITE
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Insert a new availability window.
   *
   * @param {object}  p
   * @param {number}  p.userId
   * @param {string}  [p.title]
   * @param {string}  p.date               YYYY-MM-DD
   * @param {string}  p.startTime          HH:MM
   * @param {string}  p.endTime            HH:MM
   * @param {number}  [p.slotDuration=30]  minutes per bookable sub-slot
   * @param {number}  [p.buffer=0]         cooldown minutes between bookings
   * @returns {Promise<number>} insertId
   */
  async create({ userId, title, date, startTime, endTime, slotDuration = 30, buffer = 0 }) {
    const [result] = await pool.execute(
      `INSERT INTO availability
         (user_id, title, date, start_time, end_time, slot_duration_minutes, buffer_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, title || null, date, startTime, endTime, slotDuration, buffer]
    );
    return result.insertId;
  },

  /**
   * Soft-delete — sets is_active = 0 so booking history is preserved.
   * (Hard DELETE is blocked at DB level by FK ON DELETE RESTRICT on bookings.)
   *
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>} true if a row was updated
   */
  async deactivateByIdAndUser(id, userId) {
    const [result] = await pool.execute(
      `UPDATE availability
       SET    is_active  = 0,
              updated_at = NOW()
       WHERE  id = ? AND user_id = ? AND is_active = 1`,
      [id, userId]
    );
    return result.affectedRows > 0;
  },
};

module.exports = Availability;
