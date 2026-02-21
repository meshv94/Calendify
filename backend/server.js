/**
 * server.js — Entry point.
 *
 * Boots the Express app, verifies the DB, then listens for traffic.
 * Handles OS signals for graceful shutdown so in-flight requests complete
 * before the process exits (important for zero-downtime deployments).
 */

require('dotenv').config();
require('./src/config/env');    // validate required env vars before anything else

const app    = require('./src/app');
const { pool, testConnection } = require('./src/config/db');
const logger = require('./src/config/logger');

const PORT = process.env.PORT || 5000;

// ── Boot ───────────────────────────────────────────────────────────────────
let server;

(async () => {
  try {
    await testConnection();
    server = app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`, {
        env:  process.env.NODE_ENV || 'development',
        port: PORT,
      });
    });
  } catch (err) {
    logger.error('Failed to start server', { err: err.message });
    process.exit(1);
  }
})();

// ── Graceful shutdown ──────────────────────────────────────────────────────
// SIGTERM is sent by container orchestrators (Docker, Kubernetes) before
// stopping a container.  SIGINT is sent by Ctrl-C in development.
async function shutdown(signal) {
  logger.info(`${signal} received — shutting down gracefully`);

  if (server) {
    // Stop accepting new connections; wait for in-flight requests to finish
    server.close(async () => {
      logger.info('HTTP server closed');
      try {
        await pool.end();          // drain the MySQL connection pool
        logger.info('DB pool closed');
      } catch (err) {
        logger.error('Error closing DB pool', { err: err.message });
      }
      process.exit(0);
    });

    // Hard-exit after 10 s if requests are still running
    setTimeout(() => {
      logger.error('Graceful shutdown timed out — forcing exit');
      process.exit(1);
    }, 10_000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

// ── Unhandled rejection guard ──────────────────────────────────────────────
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason: String(reason) });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { err: err.message, stack: err.stack });
  process.exit(1);
});
