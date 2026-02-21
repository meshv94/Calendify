/**
 * models/User.js — Data-access layer for the `users` table.
 *
 * Models contain ONLY SQL and raw data mapping.
 * Business logic (password hashing, token generation) lives in services.
 */

const { pool } = require('../config/db');

const User = {
  /** Find a user by their email address. */
  async findByEmail(email) {
    const [rows] = await pool.execute(
      'SELECT * FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    return rows[0] || null;
  },

  /** Find a user by primary key. */
  async findById(id) {
    const [rows] = await pool.execute(
      'SELECT id, name, email, created_at FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    return rows[0] || null;
  },

  /**
   * Insert a new user row.
   * Returns the auto-incremented id of the new record.
   */
  async create({ name, email, passwordHash }) {
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );
    return result.insertId;
  },
};

module.exports = User;
