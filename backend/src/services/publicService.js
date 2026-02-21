/**
 * services/publicService.js — Business logic for public availability APIs.
 *
 * These endpoints are unauthenticated — they are accessed by guests who
 * received a booking link from a host.  The booking-link token acts as the
 * resource identifier (capability URL pattern).
 *
 * Endpoints served:
 *   GET  /api/public/:slug           → resolve link, return availability info
 *   GET  /api/public/:slug/slots     → return computed available time slots
 *   POST /api/public/:slug/book      → create a booking (transactional)
 *
 * ── Transaction + locking strategy for book() ───────────────────────────────
 *
 *   Race condition without locking:
 *     Request A: SELECT bookings WHERE ... → no conflict
 *     Request B: SELECT bookings WHERE ... → no conflict  (A hasn't committed)
 *     Request A: INSERT booking → success
 *     Request B: INSERT booking → double booking! ✗
 *
 *   Solution — mirror the stored procedure sp_create_booking:
 *     1. pool.getConnection()                 — dedicated connection for this txn
 *     2. BEGIN TRANSACTION
 *     3. SELECT bl.id, a.id, ... FOR UPDATE   — exclusive row lock on booking_links
 *                                               + availability (via JOIN).
 *                                               Concurrent requests block HERE.
 *     4. Validate link state (active, not expired)
 *     5. Validate availability state (active, date matches)
 *     6. Validate time window (startTime/endTime within avail_start/avail_end)
 *     7. Conflict check against bookings table (safe: lock prevents concurrent inserts)
 *     8. INSERT booking (trigger fires as final guard)
 *     9. COMMIT (lock released; next waiter re-runs and finds the booking)
 *    10. connection.release()
 *
 *   If any step fails → ROLLBACK → connection.release() → throw error.
 *   If the DB trigger fires (SQLSTATE 45000) → catch → rethrow as 409.
 *
 *   Three independent layers of double-booking prevention:
 *     Layer 1: SELECT … FOR UPDATE (serialises concurrent attempts)
 *     Layer 2: Application conflict check within the locked transaction
 *     Layer 3: trg_prevent_double_booking BEFORE INSERT trigger (final guard)
 */

const { pool }     = require('../config/db');
const Availability = require('../models/Availability');
const Booking      = require('../models/Booking');  // findByIdWithDetails post-commit
const {
  generateAllSlots,
  removeBookedSlots,
  removePastSlots,
} = require('../utils/slotGenerator');

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Normalise a MySQL DATE value to a plain "YYYY-MM-DD" string. */
function normaliseDate(val) {
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date)     return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

/**
 * Resolve token → throw 404 if the link or its parent slot is invalid.
 * @param {string} token
 * @returns {Promise<object>} flat DB row from Availability.findByBookingLink
 */
async function resolveToken(token) {
  const row = await Availability.findByBookingLink(token);
  if (!row) {
    const err = new Error('Booking link not found or has expired');
    err.statusCode = 404;
    err.code       = 'NOT_FOUND';
    throw err;
  }
  return row;
}

/**
 * Shape a flat DB row into the public availability response.
 * Keeps host_name but never exposes host's email or user_id.
 */
function shapeAvailability(row) {
  return {
    host: {
      name: row.host_name,
    },
    slot: {
      id:                  row.id,
      title:               row.title        || null,
      date:                normaliseDate(row.date),
      startTime:           row.start_time,
      endTime:             row.end_time,
      slotDurationMinutes: row.slot_duration_minutes,
      bufferMinutes:       row.buffer_minutes,
    },
    bookingLink: {
      token:       row.link_token,
      title:       row.link_title        || null,
      description: row.link_description  || null,
      expiresAt:   row.link_expires_at   || null,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

const publicService = {
  /**
   * GET /api/public/:slug
   *
   * Resolve a booking link to its availability details.
   * Response is the data a guest needs to render the booking page:
   *   host name, availability date/window, slot parameters, link metadata.
   *
   * @param {string} token  UUID v4 slug from the URL
   * @returns {Promise<object>}
   */
  async getBySlug(token) {
    const row = await resolveToken(token);
    return shapeAvailability(row);
  },

  /**
   * GET /api/public/:slug/slots?date=YYYY-MM-DD
   *
   * Return available (not yet booked, not past) time slots for the given date.
   *
   * Validation:
   *   date absent           → 400 BAD_REQUEST  (caught by controller before this)
   *   date format invalid   → 422 VALIDATION_ERROR
   *   date in the past      → 422 VALIDATION_ERROR
   *   date ≠ avail date     → 200 with empty slots array (not an error — the
   *                            frontend might offer a date picker in the future)
   *
   * Algorithm (see slotGenerator.js for full details):
   *   1. generateAllSlots  — walk the window in (duration + buffer) steps
   *   2. removeBookedSlots — subtract confirmed bookings (Allen's overlap)
   *   3. removePastSlots   — drop slots whose start ≤ now (today only)
   *
   * @param {string} token  UUID v4 slug
   * @param {string} date   YYYY-MM-DD query param
   * @returns {Promise<object>}  { date, slotDurationMinutes, count, slots }
   */
  async getSlots(token, date) {
    // ── 1. Validate date ─────────────────────────────────────────────────────
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    if (!DATE_RE.test(date)) {
      const err = new Error('Invalid date format — use YYYY-MM-DD');
      err.statusCode = 422;
      err.code       = 'VALIDATION_ERROR';
      throw err;
    }

    const today = new Date().toISOString().slice(0, 10);
    if (date < today) {
      const err = new Error('Date is in the past — no slots available');
      err.statusCode = 422;
      err.code       = 'VALIDATION_ERROR';
      throw err;
    }

    // ── 2. Resolve token ─────────────────────────────────────────────────────
    const row      = await resolveToken(token);
    const availDate = normaliseDate(row.date);

    // ── 3. Date mismatch → return empty (don't 404 — keeps API extensible) ───
    if (availDate !== date) {
      return {
        date,
        slotDurationMinutes: row.slot_duration_minutes,
        count:               0,
        slots:               [],
      };
    }

    // ── 4. Fetch confirmed bookings for this slot ─────────────────────────────
    const bookings = await Booking.findByAvailabilityId(row.id);

    // ── 5. Generate → filter booked → filter past ────────────────────────────
    let slots = generateAllSlots(
      row.start_time,
      row.end_time,
      row.slot_duration_minutes,
      row.buffer_minutes,
    );

    slots = removeBookedSlots(slots, bookings);
    slots = removePastSlots(slots, date);

    return {
      date,
      slotDurationMinutes: row.slot_duration_minutes,
      count:               slots.length,
      slots,
    };
  },

  /**
   * POST /api/public/:slug/book
   *
   * Create a confirmed booking inside a serialised transaction.
   *
   * ── Locking sequence ─────────────────────────────────────────────────────
   *
   *   SELECT bl.id, a.id, a.date, ... FROM booking_links bl
   *   JOIN availability a ON a.id = bl.availability_id
   *   WHERE bl.token = ? LIMIT 1
   *   FOR UPDATE
   *
   *   This acquires an exclusive row lock on both the booking_link row and
   *   the related availability row (InnoDB locks through foreign key indexes).
   *   Any concurrent request trying the same FOR UPDATE blocks until we
   *   COMMIT or ROLLBACK, then re-executes the conflict check with our
   *   booking already in the table — getting a 409.
   *
   * ── Trigger as final safety net ──────────────────────────────────────────
   *
   *   Even if two requests somehow pass the application-level conflict check
   *   simultaneously, the BEFORE INSERT trigger trg_prevent_double_booking
   *   fires SQLSTATE '45000'.  We detect the error code and rethrow as 409.
   *
   * @param {string} token   UUID v4 slug
   * @param {object} body    validated by validateBooking middleware
   * @param {string} body.guestName
   * @param {string} body.guestEmail
   * @param {string} body.date        YYYY-MM-DD  (must match availability's date)
   * @param {string} body.startTime   HH:MM
   * @param {string} body.endTime     HH:MM
   * @param {string} [body.guestNotes]
   * @returns {Promise<object>}  shaped booking confirmation
   */
  async book(token, { guestName, guestEmail, date, startTime, endTime, guestNotes }) {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // ── Step 1: Lock the booking_links + availability rows ────────────────
      //
      // FOR UPDATE acquires exclusive IX locks on both rows.
      // Concurrent requests for the same token block here until we commit.
      //
      const [lockRows] = await connection.execute(
        `SELECT
           bl.id              AS link_id,
           bl.is_active       AS link_active,
           bl.expires_at      AS link_expires_at,
           a.id               AS avail_id,
           a.is_active        AS avail_active,
           a.date             AS avail_date,
           a.start_time       AS avail_start,
           a.end_time         AS avail_end,
           u.name             AS host_name,
           a.title            AS slot_title
         FROM   booking_links bl
         JOIN   availability  a ON a.id  = bl.availability_id
         JOIN   users         u ON u.id  = a.user_id
         WHERE  bl.token = ?
         LIMIT  1
         FOR UPDATE`,
        [token]
      );

      // ── Step 2: Link + slot existence ─────────────────────────────────────
      if (lockRows.length === 0) {
        await connection.rollback();
        const err = new Error('Booking link not found or has expired');
        err.statusCode = 404;
        err.code       = 'NOT_FOUND';
        throw err;
      }

      const link = lockRows[0];

      // ── Step 3: Link validity checks ──────────────────────────────────────
      if (
        !link.link_active ||
        (link.link_expires_at && new Date(link.link_expires_at) < new Date())
      ) {
        await connection.rollback();
        const err = new Error('Booking link not found or has expired');
        err.statusCode = 404;
        err.code       = 'NOT_FOUND';
        throw err;
      }

      if (!link.avail_active) {
        await connection.rollback();
        const err = new Error('Booking link not found or has expired');
        err.statusCode = 404;
        err.code       = 'NOT_FOUND';
        throw err;
      }

      // ── Step 4: Date validation ────────────────────────────────────────────
      //
      // Normalise MySQL DATE (may be string or Date object) for comparison.
      //
      const availDate = normaliseDate(link.avail_date);
      const today     = new Date().toISOString().slice(0, 10);

      if (date < today) {
        await connection.rollback();
        const err = new Error('Cannot book a slot in the past');
        err.statusCode = 422;
        err.code       = 'VALIDATION_ERROR';
        throw err;
      }

      if (date !== availDate) {
        await connection.rollback();
        const err = new Error(
          `No availability on ${date} — this link is for ${availDate}`
        );
        err.statusCode = 422;
        err.code       = 'VALIDATION_ERROR';
        throw err;
      }

      // ── Step 5: Time window validation ────────────────────────────────────
      //
      // Compare HH:MM (request) against HH:MM from HH:MM:SS (DB).
      // Normalise both to 5-char "HH:MM" before comparing.
      //
      const availStart = link.avail_start.slice(0, 5);
      const availEnd   = link.avail_end.slice(0, 5);

      if (startTime < availStart || endTime > availEnd) {
        await connection.rollback();
        const err = new Error(
          `Requested time ${startTime}–${endTime} is outside the available window ` +
          `(${availStart}–${availEnd})`
        );
        err.statusCode = 422;
        err.code       = 'OUT_OF_WINDOW';
        throw err;
      }

      // ── Step 6: Conflict check within the locked transaction ──────────────
      //
      // Safe: we hold the FOR UPDATE lock, so no other transaction can INSERT
      // a booking for this availability between this SELECT and our INSERT.
      //
      const [conflictRows] = await connection.execute(
        `SELECT id, start_time, end_time
         FROM   bookings
         WHERE  availability_id = ?
           AND  status          = 'confirmed'
           AND  start_time      < ?
           AND  end_time        > ?
         LIMIT  1`,
        [link.avail_id, endTime, startTime]
      );

      if (conflictRows.length > 0) {
        await connection.rollback();
        const c   = conflictRows[0];
        const err = new Error(
          `This slot conflicts with an existing booking ` +
          `(${c.start_time.slice(0, 5)}–${c.end_time.slice(0, 5)})`
        );
        err.statusCode = 409;
        err.code       = 'BOOKING_CONFLICT';
        throw err;
      }

      // ── Step 7: Insert (trigger fires as final safety net) ────────────────
      const [result] = await connection.execute(
        `INSERT INTO bookings
           (booking_link_id, availability_id, guest_name, guest_email,
            guest_notes, start_time, end_time, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed')`,
        [
          link.link_id,
          link.avail_id,
          guestName,
          guestEmail,
          guestNotes || null,
          startTime,
          endTime,
        ]
      );

      // ── Step 8: Commit ────────────────────────────────────────────────────
      await connection.commit();

      const bookingId = result.insertId;

      // ── Step 9: Fetch full details for response ───────────────────────────
      //
      // Use pool (not connection) — transaction is done, connection is clean.
      //
      const booking = await Booking.findByIdWithDetails(bookingId);

      return {
        id:         booking.id,
        guestName:  booking.guest_name,
        guestEmail: booking.guest_email,
        guestNotes: booking.guest_notes || null,
        date:       normaliseDate(booking.slot_date),
        startTime:  booking.start_time,
        endTime:    booking.end_time,
        status:     booking.status,
        host:       { name: booking.host_name },
        slot:       { title: booking.slot_title || null },
        createdAt:  booking.created_at,
      };
    } catch (err) {
      // Rollback on any unhandled error (connection may already be rolled back
      // for application-level throws above, but a second rollback is harmless).
      try { await connection.rollback(); } catch (_) { /* ignore */ }

      // ── Map DB trigger error to 409 ───────────────────────────────────────
      //
      // BEFORE INSERT trigger signals SQLSTATE '45000' with a message starting
      // with 'BOOKING_CONFLICT:' — detect and rethrow with HTTP semantics.
      //
      if (err.sqlState === '45000' && err.sqlMessage?.includes('BOOKING_CONFLICT')) {
        const conflict = new Error('This time slot has already been booked');
        conflict.statusCode = 409;
        conflict.code       = 'BOOKING_CONFLICT';
        throw conflict;
      }

      throw err;
    } finally {
      connection.release();
    }
  },
};

module.exports = publicService;
