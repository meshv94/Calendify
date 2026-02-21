/**
 * models/RefreshToken.js — Data-access layer for the `refresh_tokens` table.
 *
 * Raw tokens are NEVER stored.  The caller hashes the token before passing
 * it in, and hashes again before looking it up.  This model only ever
 * sees the SHA-256 hex digest.
 */

const { pool } = require('../config/db');

const RefreshToken = {
  /**
   * Persist a new refresh token record.
   *
   * @param {object} p
   * @param {number}  p.userId
   * @param {string}  p.tokenHash  — SHA-256 hex digest of the raw UUID token
   * @param {Date}    p.expiresAt
   * @param {string}  [p.userAgent]
   * @param {string}  [p.ipAddress]
   * @returns {Promise<number>} insertId
   */
  async create({ userId, tokenHash, expiresAt, userAgent = null, ipAddress = null }) {
    const [result] = await pool.execute(
      `INSERT INTO refresh_tokens
         (user_id, token_hash, expires_at, user_agent, ip_address)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, tokenHash, expiresAt, userAgent, ipAddress]
    );
    return result.insertId;
  },

  /**
   * Find an unexpired refresh token row by its hash.
   * Returns null if not found or already expired.
   *
   * @param {string} tokenHash
   * @returns {Promise<object|null>}
   */
  async findValidByHash(tokenHash) {
    const [rows] = await pool.execute(
      `SELECT * FROM refresh_tokens
       WHERE  token_hash = ?
         AND  expires_at > NOW()
       LIMIT  1`,
      [tokenHash]
    );
    return rows[0] || null;
  },

  /**
   * Delete a single refresh token (logout current device).
   *
   * @param {string} tokenHash
   * @returns {Promise<boolean>} true if a row was deleted
   */
  async deleteByHash(tokenHash) {
    const [result] = await pool.execute(
      'DELETE FROM refresh_tokens WHERE token_hash = ?',
      [tokenHash]
    );
    return result.affectedRows > 0;
  },

  /**
   * Delete ALL refresh tokens for a user (logout all devices).
   *
   * @param {number} userId
   */
  async deleteAllForUser(userId) {
    await pool.execute(
      'DELETE FROM refresh_tokens WHERE user_id = ?',
      [userId]
    );
  },

  /**
   * Remove expired tokens — run as a scheduled cleanup job.
   * Call from a setInterval in server.js (e.g. every 24 h).
   */
  async deleteExpired() {
    const [result] = await pool.execute(
      'DELETE FROM refresh_tokens WHERE expires_at <= NOW()'
    );
    return result.affectedRows;
  },
};

module.exports = RefreshToken;
