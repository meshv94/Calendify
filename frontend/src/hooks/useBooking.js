/**
 * hooks/useBooking.js — State management for the public booking page.
 *
 * Data flow:
 *   1. getBySlug(token)  → availability = { host, slot, bookingLink }
 *   2. getSlots(token, slot.date) → timeSlots = [{ startTime, endTime }, ...]
 *   3. Guest selects a chip → selectedSlot set by page
 *   4. submitBooking({ guestName, guestEmail, guestNotes })
 *      → POST /api/public/:token/book (date + times injected from availability/selectedSlot)
 *      → returns { id, guestName, ... }  (page navigates to /booking/:id/confirmed)
 */

import { useState, useEffect } from 'react';
import { publicApi } from '../api/publicApi';

export function useBooking(token) {
  const [availability,  setAvailability]  = useState(null);  // { host, slot, bookingLink }
  const [timeSlots,     setTimeSlots]     = useState([]);    // [{ startTime, endTime }]
  const [loading,       setLoading]       = useState(true);
  const [slotsLoading,  setSlotsLoading]  = useState(false);
  const [error,         setError]         = useState(null);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    (async () => {
      try {
        // ── 1. Resolve the booking link ──────────────────────────────────
        // Response: { success, data: { host, slot, bookingLink } }
        const infoRes = await publicApi.getBySlug(token);
        const avail   = infoRes.data;           // { host, slot, bookingLink }

        if (cancelled) return;
        setAvailability(avail);

        // ── 2. Fetch available time slots for that date ──────────────────
        // Response: { success, date, slotDurationMinutes, count, slots: [...] }
        setSlotsLoading(true);
        const slotsRes = await publicApi.getSlots(token, avail.slot.date);
        if (cancelled) return;
        setTimeSlots(slotsRes.slots ?? []);
      } catch (err) {
        if (!cancelled) setError(err);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setSlotsLoading(false);
        }
      }
    })();

    return () => { cancelled = true; };
  }, [token]);

  /**
   * Submit a booking.
   * The caller passes guest info only; date + times are injected here.
   *
   * @param {{ guestName, guestEmail, guestNotes }} guestInfo
   * @param {{ startTime, endTime }}                selectedSlot
   * @returns {Promise<{ id, guestName, ... }>}
   */
  const submitBooking = async (guestInfo, selectedSlot) => {
    // Response: { success, message, data: { id, guestName, ... } }
    const res = await publicApi.book(token, {
      guestName:  guestInfo.guestName,
      guestEmail: guestInfo.guestEmail,
      guestNotes: guestInfo.guestNotes || undefined,
      date:       availability.slot.date,
      startTime:  selectedSlot.startTime,
      endTime:    selectedSlot.endTime,
    });
    return res.data;  // { id, guestName, guestEmail, date, startTime, endTime, ... }
  };

  return {
    availability,   // { host, slot, bookingLink } | null
    timeSlots,      // [{ startTime, endTime }]
    loading,        // true while getBySlug is in-flight
    slotsLoading,   // true while getSlots is in-flight
    error,          // Error object | null  (null = link valid)
    submitBooking,
  };
}
