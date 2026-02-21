/**
 * components/booking/BookingForm.jsx
 *
 * Guest info form — shown after the user picks a time chip in SlotPicker.
 *
 * Collects: name, email, optional notes.
 * Does NOT collect time — that comes from the selected chip (selectedSlot prop).
 *
 * Props:
 *   selectedSlot  {{ startTime, endTime }}   the chip the guest chose
 *   onSubmit      {function}                 receives { guestName, guestEmail, guestNotes }
 *   onClearSlot   {function}                 called when guest clicks "Change time"
 */

import { useState }      from 'react';
import { useForm }       from 'react-hook-form';
import { yupResolver }   from '@hookform/resolvers/yup';
import { bookingSchema } from '../../validations/bookingValidation';
import { formatTime }    from '../../utils/formatDate';
import Input             from '../common/Input';
import Button            from '../common/Button';
import ErrorMessage      from '../common/ErrorMessage';

export default function BookingForm({ selectedSlot, onSubmit, onClearSlot }) {
  const [serverError, setServerError] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: yupResolver(bookingSchema) });

  const submit = async (data) => {
    setServerError(null);
    try {
      await onSubmit(data);
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <div className="booking-form">
      {/* ── Selected time summary ─────────────────────────────────────────── */}
      <div className="booking-form__slot-summary">
        <span className="booking-form__slot-time">
          {formatTime(selectedSlot.startTime)} – {formatTime(selectedSlot.endTime)}
        </span>
        <button
          type="button"
          className="booking-form__change-btn"
          onClick={onClearSlot}
        >
          Change time
        </button>
      </div>

      {/* ── Guest info ────────────────────────────────────────────────────── */}
      <form onSubmit={handleSubmit(submit)} noValidate>
        {serverError && <ErrorMessage message={serverError} />}

        <Input
          label="Your name"
          type="text"
          autoComplete="name"
          placeholder="Jane Smith"
          {...register('guestName')}
          error={errors.guestName?.message}
        />

        <Input
          label="Your email"
          type="email"
          autoComplete="email"
          placeholder="jane@example.com"
          {...register('guestEmail')}
          error={errors.guestEmail?.message}
        />

        <div className="field">
          <label className="field__label">Notes <span className="field__optional">(optional)</span></label>
          <textarea
            className={`field__input field__textarea${errors.guestNotes ? ' field__input--error' : ''}`}
            rows={3}
            placeholder="Anything you'd like the host to know…"
            {...register('guestNotes')}
          />
          {errors.guestNotes && (
            <span className="field__error">{errors.guestNotes.message}</span>
          )}
        </div>

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Booking…' : 'Confirm booking'}
        </Button>
      </form>
    </div>
  );
}
