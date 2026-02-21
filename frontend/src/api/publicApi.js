/**
 * api/publicApi.js — Unauthenticated public booking API.
 *
 * No JWT is required.  The booking-link token in the URL acts as the key.
 *
 * Response shapes (after axiosInstance unwraps response.data):
 *   getBySlug → { success, data: { host, slot, bookingLink } }
 *   getSlots  → { success, date, slotDurationMinutes, count, slots: [{startTime,endTime}] }
 *   book      → { success, message, data: { id, guestName, guestEmail, ... } }
 */

import api from './axiosInstance';

export const publicApi = {
  /** Resolve a booking link → availability + host info. */
  getBySlug: (token)       => api.get(`/public/${token}`),

  /** Available time slots for the given date. */
  getSlots:  (token, date) => api.get(`/public/${token}/slots`, { params: { date } }),

  /** Create a booking. */
  book:      (token, body) => api.post(`/public/${token}/book`, body),
};
