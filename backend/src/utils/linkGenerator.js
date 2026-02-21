/**
 * utils/linkGenerator.js — Booking link token generator.
 *
 * Uses UUID v4 (128-bit random) as the token.
 * Tokens are stored in the DB and used as public URL slugs, e.g.:
 *   https://calendify.com/book/3f2504e0-4f89-11d3-9a0c-0305e82c3301
 *
 * UUID collision probability at scale is negligible (~2^122 space).
 * The retry loop in generateUniqueToken() is a belt-and-suspenders guard
 * on top of the DB UNIQUE constraint on booking_links.token.
 */

const { v4: uuidv4 } = require('uuid');

/**
 * Generate a UUID v4 booking link token (synchronous, no collision check).
 * Used by availabilityService.create() where a fresh slot guarantees no
 * prior token exists.
 *
 * @returns {string} UUID v4 string
 */
function generateBookingLink() {
  return uuidv4();
}

/**
 * Generate a unique token, retrying if the DB already contains that token.
 *
 * checkExists must be an async function that accepts a token string and
 * returns true if that token is already in the database (active OR inactive —
 * we never reuse tokens so old bookmarked URLs keep their meaning).
 *
 * Retry budget: 5 attempts.  The probability of needing even a second attempt
 * with UUID v4 is ~N/2^122 where N is the total token count — effectively zero
 * for any realistic deployment.  If all 5 fail a 500 is thrown so the caller
 * discovers the problem rather than silently looping forever.
 *
 * @param   {function} checkExists  async (token: string) => boolean
 * @returns {Promise<string>}       Unique UUID v4 token
 */
async function generateUniqueToken(checkExists) {
  const MAX_ATTEMPTS = 5;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const token = uuidv4();
    const exists = await checkExists(token);
    if (!exists) return token;
  }

  const err = new Error('Could not generate a unique token — max retries exceeded');
  err.statusCode = 500;
  throw err;
}

module.exports = { generateBookingLink, generateUniqueToken };
