/**
 * utils/formatDate.js — Client-side date/time formatting helpers.
 */

/**
 * Format "2024-06-15" → "June 15, 2024"
 * @param {string} isoDate
 */
export function formatDate(isoDate) {
  const date = new Date(isoDate + 'T00:00:00'); // force local time
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

/**
 * Format "14:30" → "2:30 PM"
 * @param {string} hhmm
 */
export function formatTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const date = new Date();
  date.setHours(h, m);
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
