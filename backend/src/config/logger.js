/**
 * config/logger.js — Structured application logger (Winston).
 *
 * Two output formats:
 *   development — human-readable coloured text to stdout
 *   production  — JSON lines to stdout (structured for log aggregators)
 *                 + separate error.log / combined.log files
 *
 * Usage anywhere in the app:
 *   const logger = require('./config/logger');
 *   logger.info('Server started', { port: 5000 });
 *   logger.error('DB error', { err: error.message });
 */

const winston = require('winston');
const path    = require('path');

const { combine, timestamp, colorize, printf, json, errors } = winston.format;
const isProd = process.env.NODE_ENV === 'production';

// ── Human-readable format for development ─────────────────────────────────
const devFormat = combine(
  colorize({ all: true }),
  timestamp({ format: 'HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ timestamp: ts, level, message, stack, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ' ' + JSON.stringify(meta) : '';
    return `${ts} [${level}] ${message}${metaStr}${stack ? '\n' + stack : ''}`;
  })
);

// ── JSON format for production (one object per line) ──────────────────────
const prodFormat = combine(
  timestamp(),
  errors({ stack: true }),
  json()
);

// ── Transports ────────────────────────────────────────────────────────────
const transports = [
  new winston.transports.Console({
    handleExceptions: true,
    handleRejections: true,
  }),
];

if (isProd) {
  const logsDir = path.join(__dirname, '../../logs');
  transports.push(
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level:    'error',
      maxsize:  10 * 1024 * 1024, // 10 MB
      maxFiles: 5,
      tailable: true,
    }),
    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      maxsize:  20 * 1024 * 1024,
      maxFiles: 10,
      tailable: true,
    })
  );
}

const logger = winston.createLogger({
  level:            process.env.LOG_LEVEL || (isProd ? 'info' : 'debug'),
  format:           isProd ? prodFormat : devFormat,
  transports,
  exitOnError:      false,
});

module.exports = logger;
