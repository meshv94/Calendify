/**
 * __tests__/utils/slotGenerator.test.js
 *
 * Unit tests for slotGenerator.js — pure functions, no mocking needed.
 */

const {
  generateAllSlots,
  removeBookedSlots,
  removePastSlots,
} = require('../../src/utils/slotGenerator');

// ─────────────────────────────────────────────────────────────────────────────
// generateAllSlots
// ─────────────────────────────────────────────────────────────────────────────

describe('generateAllSlots', () => {
  test('generates correct slots for a 2-hour window with 30-min duration, no buffer', () => {
    const slots = generateAllSlots('09:00', '11:00', 30, 0);
    expect(slots).toHaveLength(4);
    expect(slots[0]).toEqual({ startTime: '09:00', endTime: '09:30' });
    expect(slots[1]).toEqual({ startTime: '09:30', endTime: '10:00' });
    expect(slots[3]).toEqual({ startTime: '10:30', endTime: '11:00' });
  });

  test('respects buffer between slots', () => {
    // 09:00–12:00, 30 min slots, 10 min buffer → step = 40 min
    const slots = generateAllSlots('09:00', '12:00', 30, 10);
    expect(slots).toHaveLength(4);
    expect(slots[0]).toEqual({ startTime: '09:00', endTime: '09:30' });
    expect(slots[1]).toEqual({ startTime: '09:40', endTime: '10:10' });
    expect(slots[2]).toEqual({ startTime: '10:20', endTime: '10:50' });
    expect(slots[3]).toEqual({ startTime: '11:00', endTime: '11:30' });
  });

  test('returns empty array when slot does not fit in window', () => {
    // Window is only 20 min but slot duration is 30 min
    const slots = generateAllSlots('09:00', '09:20', 30, 0);
    expect(slots).toHaveLength(0);
  });

  test('returns exactly one slot when window = duration', () => {
    const slots = generateAllSlots('10:00', '10:30', 30, 0);
    expect(slots).toHaveLength(1);
    expect(slots[0]).toEqual({ startTime: '10:00', endTime: '10:30' });
  });

  test('handles HH:MM:SS input format (from DB TIME columns)', () => {
    const slots = generateAllSlots('09:00:00', '10:00:00', 30, 0);
    expect(slots).toHaveLength(2);
    expect(slots[0].startTime).toBe('09:00');
  });

  test('generates 60-min slots correctly', () => {
    const slots = generateAllSlots('08:00', '12:00', 60, 0);
    expect(slots).toHaveLength(4);
    expect(slots[0]).toEqual({ startTime: '08:00', endTime: '09:00' });
    expect(slots[3]).toEqual({ startTime: '11:00', endTime: '12:00' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// removeBookedSlots
// ─────────────────────────────────────────────────────────────────────────────

describe('removeBookedSlots', () => {
  const slots = [
    { startTime: '09:00', endTime: '09:30' },
    { startTime: '09:30', endTime: '10:00' },
    { startTime: '10:00', endTime: '10:30' },
    { startTime: '10:30', endTime: '11:00' },
  ];

  test('returns all slots when no bookings', () => {
    expect(removeBookedSlots(slots, [])).toHaveLength(4);
  });

  test('removes a slot that exactly overlaps a confirmed booking', () => {
    const bookings = [{ start_time: '09:00', end_time: '09:30', status: 'confirmed' }];
    const result   = removeBookedSlots(slots, bookings);
    expect(result).toHaveLength(3);
    expect(result.find((s) => s.startTime === '09:00')).toBeUndefined();
  });

  test('removes a slot that partially overlaps a booking (booking starts mid-slot)', () => {
    // Booking 09:15–09:45 overlaps slot 09:00–09:30 and slot 09:30–10:00
    const bookings = [{ start_time: '09:15', end_time: '09:45', status: 'confirmed' }];
    const result   = removeBookedSlots(slots, bookings);
    expect(result).toHaveLength(2);
    expect(result.find((s) => s.startTime === '09:00')).toBeUndefined();
    expect(result.find((s) => s.startTime === '09:30')).toBeUndefined();
  });

  test('does NOT remove slots blocked by cancelled bookings', () => {
    const bookings = [{ start_time: '09:00', end_time: '09:30', status: 'cancelled' }];
    expect(removeBookedSlots(slots, bookings)).toHaveLength(4);
  });

  test('handles multiple bookings', () => {
    const bookings = [
      { start_time: '09:00', end_time: '09:30', status: 'confirmed' },
      { start_time: '10:00', end_time: '10:30', status: 'confirmed' },
    ];
    const result = removeBookedSlots(slots, bookings);
    expect(result).toHaveLength(2);
    expect(result.map((s) => s.startTime)).toEqual(['09:30', '10:30']);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// removePastSlots
// ─────────────────────────────────────────────────────────────────────────────

describe('removePastSlots', () => {
  test('returns all slots unchanged for a future date', () => {
    const slots = [
      { startTime: '00:00', endTime: '00:30' },
      { startTime: '06:00', endTime: '06:30' },
    ];
    expect(removePastSlots(slots, '2099-01-01')).toHaveLength(2);
  });

  test('returns all slots unchanged for a past date (not today)', () => {
    const slots = [{ startTime: '09:00', endTime: '09:30' }];
    // A past date means the user requested something old — return as-is
    // (the service layer already rejects past dates; this fn only filters today)
    expect(removePastSlots(slots, '2000-01-01')).toHaveLength(1);
  });

  test('filters past slots on today', () => {
    const today = new Date().toISOString().slice(0, 10);
    // Slots guaranteed to be in the past: 00:00 and 00:01
    const slots = [
      { startTime: '00:00', endTime: '00:30' },
      { startTime: '00:01', endTime: '00:31' },
      { startTime: '23:59', endTime: '24:00' }, // always future for rest of day
    ];
    const result = removePastSlots(slots, today);
    // 00:00 and 00:01 should be gone; 23:59 should remain
    expect(result.find((s) => s.startTime === '23:59')).toBeDefined();
    expect(result.find((s) => s.startTime === '00:00')).toBeUndefined();
  });
});
