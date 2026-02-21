/**
 * components/availability/BookingLinkCard.jsx
 *
 * Displays a single availability slot with:
 *  - Title / date / time range
 *  - Copyable booking link URL
 *  - Booked slots count
 *  - Delete button
 */

import { useState } from 'react';
import Button from '../common/Button';

export default function BookingLinkCard({ slot, onDelete }) {
  const [copied, setCopied] = useState(false);
  // bookingLink.url is the full URL already built by availabilityService.shapeSlot()
  const bookingUrl = slot.bookingLink?.url || '';

  const copyLink = async () => {
    await navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = () => {
    if (window.confirm('Delete this availability slot?')) {
      onDelete(slot.id);
    }
  };

  return (
    <div className="slot-card">
      <div className="slot-card__info">
        <strong>{slot.title || 'Availability Slot'}</strong>
        <span>{slot.date}</span>
        <span>{slot.start_time} – {slot.end_time}</span>
        <span>{slot.bookings?.length ?? 0} booking(s)</span>
      </div>

      <div className="slot-card__actions">
        <input readOnly value={bookingUrl} className="slot-card__link-input" />
        <Button variant="secondary" type="button" onClick={copyLink}>
          {copied ? 'Copied!' : 'Copy link'}
        </Button>
        <Button variant="danger" type="button" onClick={handleDelete}>
          Delete
        </Button>
      </div>
    </div>
  );
}
