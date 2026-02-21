/**
 * utils/slotGenerator.js — Time-slot generation algorithm.
 *
 * Pure functions only — no DB access, no side effects.
 * All inputs/outputs use "HH:MM" strings.
 *
 * ── Algorithm overview ───────────────────────────────────────────────────────
 *
 *   Given an availability window [startTime, endTime) and two parameters:
 *     slotDurationMinutes  — how long each bookable block is
 *     bufferMinutes        — mandatory gap AFTER each slot before the next one
 *
 *   The cursor starts at startTime and advances by (duration + buffer) each
 *   iteration.  A slot is emitted only if its end fits within the window.
 *
 *   Example: window 09:00–12:00, duration=30, buffer=10
 *     cursor 540 → slot 09:00–09:30  (540+30=570 ≤ 720 ✓)  advance to 580
 *     cursor 580 → slot 09:40–10:10  (580+30=610 ≤ 720 ✓)  advance to 620
 *     cursor 620 → slot 10:20–10:50  (620+30=650 ≤ 720 ✓)  advance to 660
 *     cursor 660 → slot 11:00–11:30  (660+30=690 ≤ 720 ✓)  advance to 700
 *     cursor 700 → slot 11:40–12:10  (700+30=730 > 720 ✗)  stop
 *     → 4 slots emitted
 *
 *   Example: window 09:00–12:00, duration=30, buffer=0
 *     → 6 slots: 09:00, 09:30, 10:00, 10:30, 11:00, 11:30
 *
 * ── Overlap formula (Allen's Interval Algebra) ───────────────────────────────
 *
 *   A booking B conflicts with candidate slot S when:
 *     B.start < S.end  AND  B.end > S.start
 *
 *   A slot is safe (available) when NO confirmed booking satisfies this.
 *
 * ── Past-slot filtering ───────────────────────────────────────────────────────
 *
 *   On the current date only, slots whose start time ≤ now are dropped.
 *   "Now" uses the server's local clock — for production replace with
 *   the host's configured timezone.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert "HH:MM" or "HH:MM:SS" to total minutes since midnight.
 * @param {string} hhmm
 * @returns {number}
 */
function toMinutes(hhmm) {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

/**
 * Convert total minutes since midnight to "HH:MM".
 * @param {number} total
 * @returns {string}
 */
function fromMinutes(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Exported functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate every candidate time slot within an availability window.
 *
 * The buffer is applied AFTER each slot, so the next slot starts at:
 *   previous_slot_end + bufferMinutes
 *
 * A slot is only included if its END time fits within windowEnd.
 *
 * @param {string} startTime            HH:MM or HH:MM:SS (window open)
 * @param {string} endTime              HH:MM or HH:MM:SS (window close)
 * @param {number} slotDurationMinutes  Length of each bookable slot
 * @param {number} [bufferMinutes=0]    Gap between consecutive slots
 * @returns {{ startTime: string, endTime: string }[]}
 */
function generateAllSlots(startTime, endTime, slotDurationMinutes, bufferMinutes = 0) {
  const slots     = [];
  let   cursor    = toMinutes(startTime);
  const windowEnd = toMinutes(endTime);
  const step      = slotDurationMinutes + bufferMinutes;

  while (cursor + slotDurationMinutes <= windowEnd) {
    slots.push({
      startTime: fromMinutes(cursor),
      endTime:   fromMinutes(cursor + slotDurationMinutes),
    });
    cursor += step;
  }

  return slots;
}

/**
 * Remove candidate slots that overlap any confirmed booking.
 *
 * Only bookings with status = 'confirmed' are considered — cancelled /
 * pending bookings do not block a slot.
 *
 * Overlap condition (Allen's Interval Algebra):
 *   booking.start < slot.end  AND  booking.end > slot.start
 *
 * @param {{ startTime: string, endTime: string }[]} slots
 * @param {{ start_time: string, end_time: string, status: string }[]} bookings
 * @returns {{ startTime: string, endTime: string }[]}
 */
function removeBookedSlots(slots, bookings) {
  const confirmed = bookings.filter((b) => b.status === 'confirmed');
  if (confirmed.length === 0) return slots;

  return slots.filter((slot) => {
    const sStart = toMinutes(slot.startTime);
    const sEnd   = toMinutes(slot.endTime);

    return !confirmed.some((b) => {
      const bStart = toMinutes(b.start_time);
      const bEnd   = toMinutes(b.end_time);
      // Allen: conflict when ranges share any moment
      return bStart < sEnd && bEnd > sStart;
    });
  });
}

/**
 * Remove slots that have already started (only relevant when date === today).
 *
 * A slot is considered past if its startTime <= current local time.
 * Slots for future dates are always kept intact.
 *
 * @param {{ startTime: string }[]} slots
 * @param {string}                  date   YYYY-MM-DD — the availability's date
 * @returns {{ startTime: string, endTime: string }[]}
 */
function removePastSlots(slots, date) {
  const today = new Date().toISOString().slice(0, 10);
  if (date !== today) return slots;

  const now        = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Keep only slots that START strictly after the current minute
  return slots.filter((slot) => toMinutes(slot.startTime) > nowMinutes);
}

module.exports = { generateAllSlots, removeBookedSlots, removePastSlots };
