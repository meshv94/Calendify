/**
 * components/booking/BookingConfirmation.jsx
 *
 * Success state displayed after a booking is created.
 * Reusable component — the ConfirmationPage fetches data and renders this.
 */

export default function BookingConfirmation({ booking }) {
  return (
    <div className="confirmation-card">
      <h2>Booking Confirmed</h2>
      <p>
        <strong>{booking.guest_name}</strong>, you&apos;re booked!
      </p>
      <dl>
        <dt>Time</dt>
        <dd>{booking.start_time} – {booking.end_time}</dd>

        <dt>Email</dt>
        <dd>{booking.guest_email}</dd>
      </dl>
    </div>
  );
}
