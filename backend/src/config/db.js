/**
 * config/db.js — MySQL connection pool.
 *
 * Using a pool (not a single connection) so the app handles concurrent
 * requests without queuing.  mysql2/promise gives us async/await support.
 */

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'root',
  database: process.env.DB_NAME || 'calendify',
  waitForConnections: true,
  connectionLimit: 10,       // max simultaneous connections
  queueLimit: 0,             // unlimited queued requests
  timezone: 'Z',             // store/retrieve datetimes as UTC
});

/**
 * Verify the DB is reachable at startup.
 * Throws so the process exits loudly rather than silently degrading.
 */
async function testConnection() {
  const conn = await pool.getConnection();
  console.log('[db] connected to MySQL');
  conn.release();
}

module.exports = { pool, testConnection };
