/**
 * pages/ConfirmationPage.jsx — Route: /booking/:id/confirmed (public)
 *
 * Shown after a guest successfully books a slot.
 */

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { bookingApi } from '../api/bookingApi';
import Spinner from '../components/common/Spinner';

export default function ConfirmationPage() {
  const { id }          = useParams();
  const [booking, set]  = useState(null);
  const [loading, setL] = useState(true);

  useEffect(() => {
    // axiosInstance returns { success, data: booking } — unwrap .data
    bookingApi.getConfirmation(id)
      .then((res) => set(res.data))
      .finally(() => setL(false));
  }, [id]);

  if (loading) return <Spinner />;
  if (!booking) return <p>Booking not found.</p>;

  return (
    <div className="confirmation">
      <h1>You're booked!</h1>
      <p>Hi <strong>{booking.guest_name}</strong>, your slot is confirmed.</p>
      <p>Time: {booking.start_time} — {booking.end_time}</p>
      <p>A confirmation has been noted for {booking.guest_email}.</p>
    </div>
  );
}
