/**
 * utils/dateUtils.js — Date/time helpers shared across services.
 *
 * All comparisons use ISO 8601 strings (YYYY-MM-DD HH:MM:SS) which sort
 * lexicographically, so simple string comparison works correctly.
 */

/**
 * Returns true if [startTime, endTime] fits entirely within a slot's
 * availability window (same date, within start/end bounds).
 *
 * @param {{ date: string, start_time: string, end_time: string }} slot
 * @param {string} startTime  — requested start  "HH:MM:SS"
 * @param {string} endTime    — requested end    "HH:MM:SS"
 */
function isWithinAvailability(slot, startTime, endTime) {
  return startTime >= slot.start_time && endTime <= slot.end_time;
}

/**
 * Format a JS Date to "YYYY-MM-DD".
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

module.exports = { isWithinAvailability, formatDate };
