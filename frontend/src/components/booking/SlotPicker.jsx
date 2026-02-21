/**
 * components/booking/SlotPicker.jsx
 *
 * Shows the availability date and a grid of time-slot chips.
 * Clicking a chip calls onSelect({ startTime, endTime }).
 * The selected chip is highlighted via .slot-chip--selected.
 *
 * Props:
 *   date         {string}               YYYY-MM-DD  availability date
 *   slots        {Array<{startTime,endTime}>}        available time chips
 *   loading      {boolean}              true while API is fetching
 *   selectedSlot {{ startTime, endTime } | null}     currently selected chip
 *   onSelect     {function}             called with slot object on click
 */

import { formatDate, formatTime } from '../../utils/formatDate';
import Spinner from '../common/Spinner';

export default function SlotPicker({ date, slots, loading, selectedSlot, onSelect }) {
  return (
    <section className="slot-picker">
      {/* ── Date header ─────────────────────────────────────────────────── */}
      <div className="slot-picker__date">
        <span className="slot-picker__date-icon" aria-hidden="true">📅</span>
        <span>{formatDate(date)}</span>
      </div>

      {/* ── Chip grid ───────────────────────────────────────────────────── */}
      {loading ? (
        <Spinner />
      ) : slots.length === 0 ? (
        <p className="slot-picker__empty">
          No available slots for this date.
        </p>
      ) : (
        <>
          <p className="slot-picker__hint">Select a time:</p>
          <div className="slot-picker__chips" role="group" aria-label="Available times">
            {slots.map((s) => {
              const isSelected = selectedSlot?.startTime === s.startTime;
              return (
                <button
                  key={s.startTime}
                  type="button"
                  className={`slot-chip${isSelected ? ' slot-chip--selected' : ''}`}
                  onClick={() => onSelect(isSelected ? null : s)}
                  aria-pressed={isSelected}
                >
                  {formatTime(s.startTime)}
                </button>
              );
            })}
          </div>

          {selectedSlot && (
            <p className="slot-picker__selection">
              Selected:&nbsp;
              <strong>
                {formatTime(selectedSlot.startTime)} – {formatTime(selectedSlot.endTime)}
              </strong>
            </p>
          )}
        </>
      )}
    </section>
  );
}
