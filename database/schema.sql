-- =============================================================================
-- Calendify — Production MySQL Schema
-- Engine: InnoDB (transactions, FK enforcement, row-level locking)
-- Charset: utf8mb4 (full Unicode + emoji support)
--
-- Run:  mysql -u root -p < database/schema.sql
-- =============================================================================

CREATE DATABASE IF NOT EXISTS calendify
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE calendify;

-- Enforce FK checks for this session
SET FOREIGN_KEY_CHECKS = 1;


-- =============================================================================
-- TABLE 1: users
-- =============================================================================
-- Stores host accounts. Each user can own many availability slots and booking
-- links. timezone is stored per-user so times can be correctly localised when
-- sending confirmation emails in later steps.
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100)     NOT NULL,
  email         VARCHAR(255)     NOT NULL,
  password_hash VARCHAR(255)     NOT NULL,
  timezone      VARCHAR(64)      NOT NULL DEFAULT 'UTC',
  is_active     TINYINT(1)       NOT NULL DEFAULT 1,
  created_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP
  ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE  KEY uq_email     (email),
  INDEX        idx_active  (is_active)
) 
ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Host accounts';


-- =============================================================================
-- TABLE 2: availability
-- =============================================================================
-- Defines a time window on a specific date when a host is free.
-- One host can have multiple windows per day (e.g. 9-12, 14-17).
--
-- slot_duration_minutes  — the granularity guests can book in (e.g. 30 min)
-- buffer_minutes         — dead time injected after each booking (cooldown)
-- =============================================================================

CREATE TABLE IF NOT EXISTS availability (
  id                    BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id               BIGINT UNSIGNED   NOT NULL,

  title                 VARCHAR(200)      NULL
                          COMMENT 'Optional label e.g. "Morning Consultation"',

  date                  DATE              NOT NULL,
  start_time            TIME              NOT NULL,
  end_time              TIME              NOT NULL,

  -- Duration of each bookable slot in minutes (e.g. 15, 30, 60)
  slot_duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 30,

  -- Buffer between consecutive bookings (prep/travel time)
  buffer_minutes        SMALLINT UNSIGNED NOT NULL DEFAULT 0,

  is_active             TINYINT(1)        NOT NULL DEFAULT 1,
  created_at            DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP
                                                   ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),

  -- ── Indexes ──────────────────────────────────────────────────────────────
  -- Most common query pattern: "give me all slots for this user on this date"
  INDEX  idx_user_date        (user_id, date),

  -- Dashboard loads all active slots for a user
  INDEX  idx_user_active      (user_id, is_active),

  -- ── Foreign keys ─────────────────────────────────────────────────────────
  CONSTRAINT fk_avail_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE   -- deleting a user removes their availability
    ON UPDATE CASCADE,

  -- ── Check constraints ────────────────────────────────────────────────────
  CONSTRAINT chk_avail_times
    CHECK (end_time > start_time),

  CONSTRAINT chk_slot_duration
    CHECK (slot_duration_minutes BETWEEN 5 AND 480),

  CONSTRAINT chk_buffer
    CHECK (buffer_minutes >= 0)

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Host availability windows';


-- =============================================================================
-- TABLE 3: booking_links
-- =============================================================================
-- A booking link is the shareable URL artifact a host sends to guests.
-- It is decoupled from availability so one availability slot can have
-- multiple links (e.g. one per event type) and links can be independently
-- deactivated or given expiry dates without affecting the availability record.
--
-- token  — UUID v4 used as the public URL slug: /book/<token>
--          Never expose the numeric id in URLs.
-- =============================================================================

CREATE TABLE IF NOT EXISTS booking_links (
  id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED  NOT NULL,
  availability_id BIGINT UNSIGNED  NOT NULL,

  -- UUID v4 — 128-bit random, collision probability negligible at scale
  token           CHAR(36)         NOT NULL
                    COMMENT 'Public URL token — /book/<token>',

  title           VARCHAR(200)     NULL,
  description     TEXT             NULL,

  -- NULL = active until manually disabled
  -- Set to a future DATETIME to auto-expire the link
  expires_at      DATETIME         NULL
                    COMMENT 'NULL means never expires',

  is_active       TINYINT(1)       NOT NULL DEFAULT 1,
  created_at      DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP
                                            ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),

  -- ── Indexes ──────────────────────────────────────────────────────────────
  -- Token lookups on every public page load — must be O(1) unique index
  UNIQUE  KEY uq_token              (token),

  -- "Show me all links for this user" (dashboard)
  INDEX        idx_user             (user_id),

  -- Cascade deletes from availability hit this FK index
  INDEX        idx_availability     (availability_id),

  -- Active/unexpired link resolution
  INDEX        idx_active_expires   (is_active, expires_at),

  -- ── Foreign keys ─────────────────────────────────────────────────────────
  CONSTRAINT fk_link_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_link_availability
    FOREIGN KEY (availability_id) REFERENCES availability (id)
    ON DELETE CASCADE   -- removing an availability invalidates its links
    ON UPDATE CASCADE

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Shareable booking link tokens';


-- =============================================================================
-- TABLE 4: bookings
-- =============================================================================
-- A confirmed appointment made by a guest via a booking link.
-- Stores BOTH booking_link_id (which link was used) and availability_id
-- (which window was booked) to enable:
--   1. "Show all bookings made through this link"
--   2. "Show all bookings occupying this time window" (conflict detection)
-- =============================================================================

CREATE TABLE IF NOT EXISTS bookings (
  id               BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  booking_link_id  BIGINT UNSIGNED   NOT NULL,

  -- Denormalised for direct conflict queries without joining booking_links
  availability_id  BIGINT UNSIGNED   NOT NULL,

  guest_name       VARCHAR(100)      NOT NULL,
  guest_email      VARCHAR(255)      NOT NULL,
  guest_notes      TEXT              NULL
                     COMMENT 'Optional message from guest',

  -- Times are stored relative to the availability date
  -- Full DATETIME would be needed for cross-day support (future scalability)
  start_time       TIME              NOT NULL,
  end_time         TIME              NOT NULL,

  status           ENUM(
                     'confirmed',   -- active booking
                     'cancelled',   -- cancelled by host or guest
                     'no_show'      -- guest did not attend
                   ) NOT NULL DEFAULT 'confirmed',

  -- Audit trail for status changes
  cancelled_at         DATETIME      NULL,
  cancellation_reason  VARCHAR(500)  NULL,

  created_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP
                                              ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),

  -- ── Indexes ──────────────────────────────────────────────────────────────

  -- "Show all bookings for this link" — dashboard view
  INDEX  idx_booking_link          (booking_link_id),

  -- "Show all confirmed bookings for this availability window"
  -- This composite index is the hot path for conflict detection:
  --   WHERE availability_id = ? AND status = 'confirmed'
  INDEX  idx_conflict_check        (availability_id, status),

  -- Guest lookup — for searching / cancellation by email
  INDEX  idx_guest_email           (guest_email),

  -- Time range queries per availability
  INDEX  idx_avail_time_range      (availability_id, start_time, end_time),

  -- ── Foreign keys ─────────────────────────────────────────────────────────
  CONSTRAINT fk_booking_link
    FOREIGN KEY (booking_link_id) REFERENCES booking_links (id)
    ON DELETE RESTRICT  -- never silently delete a link with bookings
    ON UPDATE CASCADE,

  CONSTRAINT fk_booking_availability
    FOREIGN KEY (availability_id) REFERENCES availability (id)
    ON DELETE RESTRICT  -- never silently delete availability with bookings
    ON UPDATE CASCADE,

  -- ── Check constraints ────────────────────────────────────────────────────
  CONSTRAINT chk_booking_times
    CHECK (end_time > start_time),

  -- Cancelled bookings must record when they were cancelled
  CONSTRAINT chk_cancellation_audit
    CHECK (
      (status != 'cancelled') OR (cancelled_at IS NOT NULL)
    )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Guest bookings via booking links';


-- =============================================================================
-- TABLE 5: refresh_tokens
-- =============================================================================
-- Stores long-lived refresh tokens that allow clients to obtain new access
-- tokens without re-authenticating.
--
-- Security model:
--   • The raw UUID token is sent to the client only once (at login/register).
--   • Only a SHA-256 hash of the token is stored here — if the table is
--     compromised, raw tokens are not exposed.
--   • Access tokens are short-lived (15 min). Refresh tokens are long-lived
--     (7 days) but can be revoked instantly by deleting the row.
--   • POST /api/auth/logout deletes the row → forces full re-login.
-- =============================================================================

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED  NOT NULL,

  -- SHA-256 hex digest of the raw UUID token sent to the client
  token_hash  CHAR(64)         NOT NULL,

  -- Absolute expiry — checked on every refresh request
  expires_at  DATETIME         NOT NULL,

  -- Track which device/session issued the token (optional but useful)
  user_agent  VARCHAR(500)     NULL,
  ip_address  VARCHAR(45)      NULL,   -- supports IPv6

  created_at  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),

  -- ── Indexes ──────────────────────────────────────────────────────────────
  -- Token lookup on every /refresh request — must be O(1)
  UNIQUE  KEY uq_token_hash  (token_hash),

  -- "Revoke all sessions for this user" → DELETE WHERE user_id = ?
  INDEX        idx_user       (user_id),

  -- Scheduled cleanup job: DELETE WHERE expires_at < NOW()
  INDEX        idx_expires    (expires_at),

  -- ── Foreign keys ─────────────────────────────────────────────────────────
  CONSTRAINT fk_rt_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE   -- revoke all tokens when user is deleted
    ON UPDATE CASCADE

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Refresh token store — only hashes are persisted';


-- =============================================================================
-- CONFLICT PREVENTION — BEFORE INSERT TRIGGER
-- =============================================================================
-- MySQL has no exclusion constraints (unlike PostgreSQL).
-- A BEFORE INSERT trigger is the most reliable DB-level guard against
-- overlapping bookings on the same availability slot.
--
-- Overlap condition (Allen's Interval Algebra):
--   An existing booking [E.start, E.end) conflicts with [NEW.start, NEW.end)
--   if and only if:
--       E.start_time < NEW.end_time
--   AND E.end_time   > NEW.start_time
--
-- Only 'confirmed' bookings block new ones — cancelled slots are freed.
-- =============================================================================

DROP TRIGGER IF EXISTS trg_prevent_double_booking;

DELIMITER //

CREATE TRIGGER trg_prevent_double_booking
BEFORE INSERT ON bookings
FOR EACH ROW
BEGIN
  DECLARE v_conflict_count INT DEFAULT 0;

  SELECT COUNT(*) INTO v_conflict_count
  FROM   bookings
  WHERE  availability_id = NEW.availability_id
    AND  status          = 'confirmed'
    AND  start_time      < NEW.end_time    -- existing starts before new ends
    AND  end_time        > NEW.start_time; -- existing ends after new starts

  IF v_conflict_count > 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT =
        'BOOKING_CONFLICT: This time range overlaps an existing confirmed booking';
  END IF;
END //

DELIMITER ;


-- =============================================================================
-- CONFLICT PREVENTION — BEFORE UPDATE TRIGGER
-- =============================================================================
-- Prevent reschedule operations from creating conflicts too.
-- Guards UPDATE statements that change start_time, end_time, or status.
-- =============================================================================

DROP TRIGGER IF EXISTS trg_prevent_double_booking_update;

DELIMITER //

CREATE TRIGGER trg_prevent_double_booking_update
BEFORE UPDATE ON bookings
FOR EACH ROW
BEGIN
  DECLARE v_conflict_count INT DEFAULT 0;

  -- Only recheck if the booking is being moved or reconfirmed
  IF NEW.status = 'confirmed' AND (
       NEW.start_time    != OLD.start_time    OR
       NEW.end_time      != OLD.end_time      OR
       NEW.status        != OLD.status
     )
  THEN
    SELECT COUNT(*) INTO v_conflict_count
    FROM   bookings
    WHERE  availability_id = NEW.availability_id
      AND  status          = 'confirmed'
      AND  id             != NEW.id            -- exclude the row being updated
      AND  start_time      < NEW.end_time
      AND  end_time        > NEW.start_time;

    IF v_conflict_count > 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
          'BOOKING_CONFLICT: Updated time range overlaps an existing confirmed booking';
    END IF;
  END IF;
END //

DELIMITER ;


-- =============================================================================
-- STORED PROCEDURE: sp_create_booking
-- =============================================================================
-- Wraps booking creation in a transaction with SELECT ... FOR UPDATE
-- so concurrent requests cannot both pass the conflict check simultaneously.
--
-- Usage:
--   CALL sp_create_booking(
--     p_token, p_guest_name, p_guest_email, p_guest_notes,
--     p_start_time, p_end_time,
--     @booking_id, @error_message
--   );
--   SELECT @booking_id, @error_message;
-- =============================================================================

DROP PROCEDURE IF EXISTS sp_create_booking;

DELIMITER //

CREATE PROCEDURE sp_create_booking (
  IN  p_token             CHAR(36),
  IN  p_guest_name        VARCHAR(100),
  IN  p_guest_email       VARCHAR(255),
  IN  p_guest_notes       TEXT,
  IN  p_start_time        TIME,
  IN  p_end_time          TIME,
  OUT p_booking_id        BIGINT UNSIGNED,
  OUT p_error_message     VARCHAR(500)
)
proc_label: BEGIN

  DECLARE v_link_id       BIGINT UNSIGNED DEFAULT NULL;
  DECLARE v_avail_id      BIGINT UNSIGNED DEFAULT NULL;
  DECLARE v_avail_start   TIME            DEFAULT NULL;
  DECLARE v_avail_end     TIME            DEFAULT NULL;
  DECLARE v_conflict      INT             DEFAULT 0;
  DECLARE v_is_active     TINYINT(1)      DEFAULT 0;
  DECLARE v_expires_at    DATETIME        DEFAULT NULL;

  SET p_booking_id    = NULL;
  SET p_error_message = NULL;

  START TRANSACTION;

  -- ── Step 1: Resolve booking link ──────────────────────────────────────────
  SELECT
    bl.id,
    bl.availability_id,
    bl.is_active,
    bl.expires_at,
    a.start_time,
    a.end_time
  INTO
    v_link_id,
    v_avail_id,
    v_is_active,
    v_expires_at,
    v_avail_start,
    v_avail_end
  FROM   booking_links bl
  JOIN   availability  a  ON a.id = bl.availability_id
  WHERE  bl.token = p_token
  LIMIT  1
  FOR UPDATE;   -- row-level lock: blocks concurrent booking for same link

  IF v_link_id IS NULL THEN
    ROLLBACK;
    SET p_error_message = 'LINK_NOT_FOUND: Booking link does not exist';
    LEAVE proc_label;
  END IF;

  -- ── Step 2: Link active + not expired ─────────────────────────────────────
  IF v_is_active = 0 OR (v_expires_at IS NOT NULL AND v_expires_at < NOW()) THEN
    ROLLBACK;
    SET p_error_message = 'LINK_INACTIVE: This booking link is no longer active';
    LEAVE proc_label;
  END IF;

  -- ── Step 3: Requested window fits within availability ─────────────────────
  IF p_start_time < v_avail_start OR p_end_time > v_avail_end THEN
    ROLLBACK;
    SET p_error_message = 'OUT_OF_WINDOW: Requested time is outside available hours';
    LEAVE proc_label;
  END IF;

  -- ── Step 4: Conflict check (redundant guard — trigger also fires) ─────────
  SELECT COUNT(*) INTO v_conflict
  FROM   bookings
  WHERE  availability_id = v_avail_id
    AND  status          = 'confirmed'
    AND  start_time      < p_end_time
    AND  end_time        > p_start_time;

  IF v_conflict > 0 THEN
    ROLLBACK;
    SET p_error_message = 'BOOKING_CONFLICT: This time slot is already taken';
    LEAVE proc_label;
  END IF;

  -- ── Step 5: Insert (trigger fires again as final safety net) ──────────────
  INSERT INTO bookings (
    booking_link_id,
    availability_id,
    guest_name,
    guest_email,
    guest_notes,
    start_time,
    end_time,
    status
  ) VALUES (
    v_link_id,
    v_avail_id,
    p_guest_name,
    p_guest_email,
    p_guest_notes,
    p_start_time,
    p_end_time,
    'confirmed'
  );

  SET p_booking_id = LAST_INSERT_ID();
  COMMIT;

END //

DELIMITER ;


-- =============================================================================
-- VIEW: v_booking_summary
-- =============================================================================
-- Convenience view for the dashboard — joins all four tables.
-- =============================================================================

CREATE OR REPLACE VIEW v_booking_summary AS
SELECT
  b.id                  AS booking_id,
  u.id                  AS host_id,
  u.name                AS host_name,
  u.email               AS host_email,
  bl.token              AS booking_link_token,
  bl.title              AS link_title,
  a.date                AS slot_date,
  a.start_time          AS window_start,
  a.end_time            AS window_end,
  b.guest_name,
  b.guest_email,
  b.start_time          AS booked_start,
  b.end_time            AS booked_end,
  b.status,
  b.created_at          AS booked_at
FROM       bookings      b
JOIN       booking_links bl ON bl.id      = b.booking_link_id
JOIN       availability  a  ON a.id       = b.availability_id
JOIN       users         u  ON u.id       = bl.user_id
ORDER BY   a.date ASC, b.start_time ASC;


-- =============================================================================
-- SAMPLE DATA
-- =============================================================================

-- ── Users ────────────────────────────────────────────────────────────────────
-- Passwords below are bcrypt hashes of "Password123"
INSERT INTO users (name, email, password_hash, timezone) VALUES
  (
    'Alice Johnson',
    'alice@example.com',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN9j6e2HnFCn/oOuKWkMu',
    'America/New_York'
  ),
  (
    'Bob Smith',
    'bob@example.com',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN9j6e2HnFCn/oOuKWkMu',
    'Europe/London'
  );


-- ── Availability ──────────────────────────────────────────────────────────────
INSERT INTO availability
  (user_id, title, date, start_time, end_time, slot_duration_minutes, buffer_minutes)
VALUES
  -- Alice: two windows on the same day
  (1, 'Morning Consultations', '2026-03-10', '09:00:00', '12:00:00', 30, 5),
  (1, 'Afternoon Sessions',    '2026-03-10', '14:00:00', '17:00:00', 60, 10),

  -- Bob: one window
  (2, 'Strategy Calls',        '2026-03-11', '10:00:00', '16:00:00', 45, 0);


-- ── Booking links ─────────────────────────────────────────────────────────────
INSERT INTO booking_links
  (user_id, availability_id, token, title, description, expires_at, is_active)
VALUES
  -- Alice has two links pointing to her morning slot (different audiences)
  (
    1, 1,
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    'Book a Morning Call with Alice',
    'Available Monday–Friday, 9 AM–12 PM EST.',
    '2026-12-31 23:59:59',
    1
  ),
  (
    1, 2,
    'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    'Afternoon Deep Dive',
    '60-minute sessions only.',
    NULL,
    1
  ),

  -- Bob
  (
    2, 3,
    'c3d4e5f6-a7b8-9012-cdef-012345678902',
    'Strategy Session with Bob',
    '45-minute advisory call.',
    '2026-06-30 23:59:59',
    1
  );


-- ── Bookings (via stored procedure in production; direct insert for seed) ──────
INSERT INTO bookings
  (booking_link_id, availability_id, guest_name, guest_email,
   guest_notes, start_time, end_time, status)
VALUES
  -- Alice's morning slot: two back-to-back (30 min each, 5 min buffer)
  (
    1, 1,
    'Carol White', 'carol@example.com',
    'Please send agenda beforehand.',
    '09:00:00', '09:30:00',
    'confirmed'
  ),
  (
    1, 1,
    'David Brown', 'david@example.com',
    NULL,
    '09:35:00', '10:05:00',   -- starts 5 min after Carol's slot ends (buffer)
    'confirmed'
  ),

  -- Bob's strategy session
  (
    3, 3,
    'Eve Davis', 'eve@example.com',
    'Interested in Q3 planning.',
    '11:00:00', '11:45:00',
    'confirmed'
  );
