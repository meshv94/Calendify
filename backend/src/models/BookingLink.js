/**
 * models/BookingLink.js — Data-access layer for the `booking_links` table.
 *
 * A booking link is the public-facing URL artifact a host shares with guests.
 * It is decoupled from the availability record so one availability slot can
 * have multiple independent links (different titles, expiry dates, audiences)
 * and links can be revoked without touching the underlying availability.
 *
 * Token: UUID v4, stored in plain text here.
 * The token is the slug in the public URL:  /book/<token>
 */

const { pool } = require('../config/db');

const BookingLink = {
  /**
   * Create a booking link for an availability slot.
   *
   * @param {object}  p
   * @param {number}  p.userId          Owner (host)
   * @param {number}  p.availabilityId  FK → availability.id
   * @param {string}  p.token           UUID v4
   * @param {string}  [p.title]
   * @param {string}  [p.description]
   * @param {Date}    [p.expiresAt]     null = never expires
   * @returns {Promise<number>}         insertId
   */
  async create({ userId, availabilityId, token, title = null, description = null, expiresAt = null }) {
    const [result] = await pool.execute(
      `INSERT INTO booking_links
         (user_id, availability_id, token, title, description, expires_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [userId, availabilityId, token, title || null, description || null, expiresAt]
    );
    return result.insertId;
  },

  /**
   * Find an active, unexpired link by its token.
   * This is the hot path: called on every public booking page load.
   *
   * @param {string} token
   * @returns {Promise<object|null>}
   */
  async findActiveByToken(token) {
    const [rows] = await pool.execute(
      `SELECT
         bl.id,
         bl.user_id,
         bl.availability_id,
         bl.token,
         bl.title,
         bl.description,
         bl.expires_at,
         bl.is_active,
         bl.created_at
       FROM   booking_links bl
       WHERE  bl.token     = ?
         AND  bl.is_active = 1
         AND  (bl.expires_at IS NULL OR bl.expires_at > NOW())
       LIMIT  1`,
      [token]
    );
    return rows[0] || null;
  },

  /**
   * Find all active links for a given availability slot.
   *
   * @param {number} availabilityId
   * @returns {Promise<object[]>}
   */
  async findByAvailabilityId(availabilityId) {
    const [rows] = await pool.execute(
      `SELECT id, token, title, is_active, expires_at, created_at
       FROM   booking_links
       WHERE  availability_id = ?
         AND  is_active = 1
       ORDER BY created_at DESC`,
      [availabilityId]
    );
    return rows;
  },

  /**
   * Deactivate all booking links for an availability slot.
   * Called when the availability itself is deactivated.
   *
   * @param {number} availabilityId
   */
  async deactivateByAvailabilityId(availabilityId) {
    await pool.execute(
      `UPDATE booking_links
       SET    is_active = 0,
              updated_at = NOW()
       WHERE  availability_id = ? AND is_active = 1`,
      [availabilityId]
    );
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Methods used by booking-link management endpoints
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Check whether a token already exists in the table (active OR inactive).
   * Used by generateUniqueToken() to prevent token reuse — we never reassign
   * a UUID so that old bookmarked URLs stay permanently meaningless.
   *
   * @param {string} token
   * @returns {Promise<boolean>}
   */
  async existsByToken(token) {
    const [rows] = await pool.execute(
      `SELECT 1 FROM booking_links WHERE token = ? LIMIT 1`,
      [token]
    );
    return rows.length > 0;
  },

  /**
   * Fetch a single booking link row by primary key.
   *
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findById(id) {
    const [rows] = await pool.execute(
      `SELECT id, user_id, availability_id, token, title, description,
              expires_at, is_active, created_at
       FROM   booking_links
       WHERE  id = ?
       LIMIT  1`,
      [id]
    );
    return rows[0] || null;
  },

  /**
   * Return all active booking links owned by a host.
   * Filters out links whose parent availability slot has been deactivated.
   *
   * @param {number} userId
   * @returns {Promise<object[]>}
   */
  async findByUserId(userId) {
    const [rows] = await pool.execute(
      `SELECT bl.id,
              bl.availability_id,
              bl.token,
              bl.title,
              bl.description,
              bl.expires_at,
              bl.is_active,
              bl.created_at
       FROM   booking_links bl
       JOIN   availability  a ON a.id = bl.availability_id
       WHERE  bl.user_id   = ?
         AND  bl.is_active = 1
         AND  a.is_active  = 1
       ORDER BY bl.created_at DESC`,
      [userId]
    );
    return rows;
  },

  /**
   * Soft-delete (revoke) a specific booking link.
   * The JOIN on `availability` verifies the caller owns the link —
   * prevents one host from revoking another host's link.
   *
   * @param {number} id      booking_links.id to revoke
   * @param {number} userId  must match the parent slot's user_id
   * @returns {Promise<boolean>} true if a row was updated
   */
  async deactivateById(id, userId) {
    const [result] = await pool.execute(
      `UPDATE booking_links bl
       JOIN   availability  a ON a.id = bl.availability_id AND a.user_id = ?
       SET    bl.is_active  = 0,
              bl.updated_at = NOW()
       WHERE  bl.id        = ?
         AND  bl.is_active = 1`,
      [userId, id]
    );
    return result.affectedRows > 0;
  },
};

module.exports = BookingLink;
