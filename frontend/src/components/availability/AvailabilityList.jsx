/**
 * components/availability/AvailabilityList.jsx
 *
 * Renders the host's slots as cards.
 * Each card shows the booking link and a delete button.
 */

import BookingLinkCard from './BookingLinkCard';

export default function AvailabilityList({ slots, onDelete }) {
  if (slots.length === 0) {
    return <p>No availability slots yet. Add one above.</p>;
  }

  return (
    <ul className="slot-list">
      {slots.map((slot) => (
        <li key={slot.id} className="slot-list__item">
          <BookingLinkCard slot={slot} onDelete={onDelete} />
        </li>
      ))}
    </ul>
  );
}
