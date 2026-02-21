/**
 * pages/BookingPage.jsx — Route: /book/:token  (public, no auth)
 *
 * Layout:
 *   1. Header     — host name, link title / description
 *   2. SlotPicker — formatted date + time-slot chips (GET /public/:token/slots)
 *   3. BookingForm — revealed once a chip is selected (name, email, notes)
 *
 * After a successful booking the user navigates to /booking/:id/confirmed.
 */

import { useState }               from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useBooking }             from '../hooks/useBooking';
import SlotPicker                 from '../components/booking/SlotPicker';
import BookingForm                from '../components/booking/BookingForm';
import Spinner                    from '../components/common/Spinner';

export default function BookingPage() {
  const { token }      = useParams();
  const navigate       = useNavigate();
  const [selectedSlot, setSelectedSlot] = useState(null);

  const {
    availability,
    timeSlots,
    loading,
    slotsLoading,
    error,
    submitBooking,
  } = useBooking(token);

  // ── Full-page loading state ────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="booking-page booking-page--loading">
        <Spinner />
      </div>
    );
  }

  // ── Invalid / expired link → 404 ──────────────────────────────────────────
  if (error || !availability) {
    return (
      <div className="not-found">
        <h1>404</h1>
        <p>This booking link is invalid or has expired.</p>
      </div>
    );
  }

  const { host, slot, bookingLink } = availability;

  // ── Submit → POST /api/public/:token/book ─────────────────────────────────
  const handleBook = async (guestInfo) => {
    const booking = await submitBooking(guestInfo, selectedSlot);
    navigate(`/booking/${booking.id}/confirmed`);
  };

  return (
    <div className="booking-page">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header className="booking-page__header">
        <p className="booking-page__host">Booking with {host.name}</p>
        <h1 className="booking-page__title">
          {bookingLink.title || slot.title || 'Book a slot'}
        </h1>
        {bookingLink.description && (
          <p className="booking-page__desc">{bookingLink.description}</p>
        )}
      </header>

      {/* ── Date + available time chips ──────────────────────────────────── */}
      <SlotPicker
        date={slot.date}
        slots={timeSlots}
        loading={slotsLoading}
        selectedSlot={selectedSlot}
        onSelect={(s) => {
          setSelectedSlot(s);
        }}
      />

      {/* ── Guest info form — only shown after a chip is selected ─────────── */}
      {selectedSlot && (
        <BookingForm
          selectedSlot={selectedSlot}
          onSubmit={handleBook}
          onClearSlot={() => setSelectedSlot(null)}
        />
      )}
    </div>
  );
}
