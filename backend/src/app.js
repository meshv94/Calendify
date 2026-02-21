/**
 * app.js — Express application factory.
 *
 * Middleware stack (order matters):
 *   1. Request ID        — unique ID on every request for distributed tracing
 *   2. Helmet            — sets ~14 HTTP security headers
 *   3. CORS              — configured for the known client origins
 *   4. Body parsing      — JSON + URL-encoded, capped at 10 kb
 *   5. Morgan            — HTTP request logging piped through Winston
 *   6. Rate limiter      — global 100 req / 15 min per IP
 *   7. Health endpoint   — /api/health (exempt from rate limit)
 *   8. Routes            — all API route groups
 *   9. 404 catch-all     — any unmatched path
 *  10. Error handler     — centralised last-resort error formatter
 */

const express        = require('express');
const helmet         = require('helmet');
const cors           = require('cors');
const morgan         = require('morgan');
const { v4: uuidv4 } = require('uuid');

const logger             = require('./config/logger');
const authRoutes         = require('./routes/authRoutes');
const availabilityRoutes = require('./routes/availabilityRoutes');
const bookingRoutes      = require('./routes/bookingRoutes');
const bookingLinkRoutes  = require('./routes/bookingLinkRoutes');
const publicRoutes       = require('./routes/publicRoutes');
const errorHandler       = require('./middleware/errorHandler');
const rateLimiter        = require('./middleware/rateLimiter');

const app = express();

// ── 1. Request ID ─────────────────────────────────────────────────────────────
// Stamped on every request and echoed back as X-Request-ID.
// Upstream services can pass their own ID to preserve a trace chain.
app.use((req, res, next) => {
  const id = req.headers['x-request-id'] || uuidv4();
  req.requestId = id;
  res.setHeader('X-Request-ID', id);
  next();
});

// ── 2. Security headers ───────────────────────────────────────────────────────
app.use(helmet());

// ── 3. CORS ───────────────────────────────────────────────────────────────────
// CLIENT_ORIGIN may be comma-separated for multi-origin setups.
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin(origin, cb) {
      // Allow server-to-server / curl (undefined origin) and listed origins
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS: origin ${origin} not in allowlist`));
    },
    credentials: true,
  })
);

// ── 4. Body parsing ───────────────────────────────────────────────────────────
// 10 kb limit guards against large-payload DoS attempts.
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// ── 5. HTTP request logging ───────────────────────────────────────────────────
// Production: Apache combined format → structured JSON via Winston
// Development: coloured concise 'dev' format
const morganFmt    = process.env.NODE_ENV === 'production' ? 'combined' : 'dev';
const winstonStream = { write: (msg) => logger.http(msg.trim()) };
app.use(morgan(morganFmt, { stream: winstonStream }));

// ── 6. Global rate limiter ────────────────────────────────────────────────────
app.use(rateLimiter);

// ── 7. Health check ───────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({
    status:    'ok',
    uptime:    Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    env:       process.env.NODE_ENV || 'development',
  });
});

// ── 8. Route groups ───────────────────────────────────────────────────────────
app.use('/api/auth',          authRoutes);
app.use('/api/availability',  availabilityRoutes);
app.use('/api/booking-links', bookingLinkRoutes);
app.use('/api/bookings',      bookingRoutes);
app.use('/api/public',        publicRoutes);

// ── 9. 404 catch-all ──────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    code:    'NOT_FOUND',
    message: `Cannot ${req.method} ${req.path}`,
  });
});

// ── 10. Centralised error handler (must be last) ──────────────────────────────
app.use(errorHandler);

module.exports = app;
