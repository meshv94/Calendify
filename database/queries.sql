-- =============================================================================
-- Calendify — Reference Queries
-- Useful patterns for the application layer and for debugging.
-- =============================================================================

USE calendify;


-- ─────────────────────────────────────────────────────────────────────────────
-- CONFLICT DETECTION QUERIES
-- ─────────────────────────────────────────────────────────────────────────────

-- Q1: Does a proposed time range conflict with any confirmed booking?
--     Use this in the Node.js service BEFORE inserting.
--     Replace ? with: availability_id, proposed_end, proposed_start
--
-- Overlap rule: existing.start < new.end  AND  existing.end > new.start
-- (Allen's Interval Algebra — the only six non-overlapping cases are
--  before, after, meets, met-by, starts-before/ends-after the window)
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  id, guest_name, start_time, end_time
FROM   bookings
WHERE  availability_id = ?          -- target window
  AND  status          = 'confirmed'
  AND  start_time      < ?          -- existing starts before proposed end
  AND  end_time        > ?;         -- existing ends after proposed start
-- BIND: (availability_id, proposed_end_time, proposed_start_time)


-- Q2: Atomic conflict check with row lock (use inside a transaction)
--     SELECT ... FOR UPDATE prevents two concurrent requests both reading
--     zero conflicts and then both inserting.
-- ─────────────────────────────────────────────────────────────────────────────
-- START TRANSACTION;
SELECT COUNT(*) AS conflicts
FROM   bookings
WHERE  availability_id = ?
  AND  status          = 'confirmed'
  AND  start_time      < ?
  AND  end_time        > ?
FOR UPDATE;
-- If conflicts = 0 → INSERT; then COMMIT. Else ROLLBACK.


-- ─────────────────────────────────────────────────────────────────────────────
-- BOOKING LINK RESOLUTION
-- ─────────────────────────────────────────────────────────────────────────────

-- Q3: Resolve a public token to slot details (used on the public booking page)
--     Returns 404 if token unknown, inactive, or expired.
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  bl.id               AS link_id,
  bl.title            AS link_title,
  bl.description,
  bl.expires_at,
  a.id                AS availability_id,
  a.date,
  a.start_time        AS window_start,
  a.end_time          AS window_end,
  a.slot_duration_minutes,
  a.buffer_minutes,
  u.name              AS host_name,
  u.timezone          AS host_timezone
FROM   booking_links bl
JOIN   availability  a  ON a.id  = bl.availability_id
JOIN   users         u  ON u.id  = bl.user_id
WHERE  bl.token     = ?
  AND  bl.is_active = 1
  AND  (bl.expires_at IS NULL OR bl.expires_at > NOW());
-- BIND: (token)


-- Q4: All confirmed bookings for a resolved availability (to show "taken" slots)
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  start_time,
  end_time
FROM   bookings
WHERE  availability_id = ?
  AND  status          = 'confirmed'
ORDER  BY start_time;
-- BIND: (availability_id)


-- ─────────────────────────────────────────────────────────────────────────────
-- DASHBOARD QUERIES (authenticated host)
-- ─────────────────────────────────────────────────────────────────────────────

-- Q5: All availability slots for a user with booking counts
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  a.id,
  a.title,
  a.date,
  a.start_time,
  a.end_time,
  a.slot_duration_minutes,
  a.buffer_minutes,
  a.is_active,
  COUNT(CASE WHEN b.status = 'confirmed' THEN 1 END) AS confirmed_bookings,
  COUNT(CASE WHEN b.status = 'cancelled' THEN 1 END) AS cancelled_bookings
FROM      availability a
LEFT JOIN bookings     b  ON b.availability_id = a.id
WHERE     a.user_id   = ?
  AND     a.is_active = 1
GROUP BY  a.id
ORDER BY  a.date ASC, a.start_time ASC;
-- BIND: (user_id)


-- Q6: All booking links for a user (with availability info)
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  bl.id,
  bl.token,
  bl.title,
  bl.is_active,
  bl.expires_at,
  bl.created_at,
  a.date,
  a.start_time,
  a.end_time,
  COUNT(b.id) AS total_bookings
FROM      booking_links bl
JOIN      availability  a   ON a.id  = bl.availability_id
LEFT JOIN bookings      b   ON b.booking_link_id = bl.id
                           AND b.status = 'confirmed'
WHERE     bl.user_id = ?
GROUP BY  bl.id
ORDER BY  bl.created_at DESC;
-- BIND: (user_id)


-- Q7: Full booking detail for a single booking (confirmation page)
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  b.id             AS booking_id,
  b.guest_name,
  b.guest_email,
  b.guest_notes,
  b.start_time     AS booked_start,
  b.end_time       AS booked_end,
  b.status,
  b.created_at     AS booked_at,
  a.date           AS slot_date,
  a.title          AS slot_title,
  u.name           AS host_name,
  u.email          AS host_email,
  u.timezone       AS host_timezone
FROM   bookings      b
JOIN   booking_links bl ON bl.id = b.booking_link_id
JOIN   availability  a  ON a.id  = b.availability_id
JOIN   users         u  ON u.id  = bl.user_id
WHERE  b.id = ?;
-- BIND: (booking_id)


-- ─────────────────────────────────────────────────────────────────────────────
-- CANCELLATION
-- ─────────────────────────────────────────────────────────────────────────────

-- Q8: Cancel a booking (mark as cancelled — never hard-delete for audit trail)
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE bookings
SET    status               = 'cancelled',
       cancelled_at         = NOW(),
       cancellation_reason  = ?
WHERE  id                   = ?
  AND  status               = 'confirmed';  -- idempotent guard
-- BIND: (reason, booking_id)


-- ─────────────────────────────────────────────────────────────────────────────
-- USING THE STORED PROCEDURE (Node.js side — shown here for reference)
-- ─────────────────────────────────────────────────────────────────────────────

-- Q9: Atomic booking via stored procedure
--     The procedure handles: link resolution, window validation,
--     conflict check WITH row lock, INSERT, and COMMIT/ROLLBACK.
-- ─────────────────────────────────────────────────────────────────────────────
CALL sp_create_booking(
  'c3d4e5f6-a7b8-9012-cdef-012345678902',   -- booking link token
  'Frank Miller',                             -- guest_name
  'frank@example.com',                        -- guest_email
  'Looking forward to it.',                   -- guest_notes
  '13:00:00',                                 -- start_time
  '13:45:00',                                 -- end_time
  @booking_id,                                -- OUT param
  @error_message                              -- OUT param
);
SELECT @booking_id AS booking_id, @error_message AS error_message;
-- @booking_id    → set on success (non-NULL)
-- @error_message → set on failure (non-NULL), prefixed with error code


-- ─────────────────────────────────────────────────────────────────────────────
-- ADMIN / DIAGNOSTICS
-- ─────────────────────────────────────────────────────────────────────────────

-- Q10: View full booking summary (uses v_booking_summary view)
-- ─────────────────────────────────────────────────────────────────────────────
SELECT * FROM v_booking_summary;

-- Q11: Detect any legacy overlapping bookings (data integrity check)
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  a.id   AS booking_a,
  b.id   AS booking_b,
  a.availability_id,
  a.start_time AS a_start,
  a.end_time   AS a_end,
  b.start_time AS b_start,
  b.end_time   AS b_end
FROM   bookings a
JOIN   bookings b ON  b.availability_id = a.availability_id
                  AND b.id              > a.id      -- avoid self-join + dupes
                  AND b.status          = 'confirmed'
                  AND a.status          = 'confirmed'
WHERE  a.start_time < b.end_time
  AND  a.end_time   > b.start_time;
-- Should return 0 rows if triggers are working correctly
