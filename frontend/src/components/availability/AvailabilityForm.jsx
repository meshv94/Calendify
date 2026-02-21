/**
 * components/availability/AvailabilityForm.jsx
 *
 * Form for a host to define a new availability window.
 * Validates dates and times on the client before submitting.
 */

import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { availabilitySchema } from '../../validations/availabilityValidation';
import Input from '../common/Input';
import Button from '../common/Button';
import ErrorMessage from '../common/ErrorMessage';
import { useState } from 'react';

export default function AvailabilityForm({ onSubmit }) {
  const [serverError, setServerError] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: yupResolver(availabilitySchema),
    defaultValues: { slotDurationMinutes: 30, bufferMinutes: 0 },
  });

  const submit = async (data) => {
    setServerError(null);
    try {
      await onSubmit(data);
      reset();
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      {serverError && <ErrorMessage message={serverError} />}

      <Input
        label="Title (optional)"
        type="text"
        {...register('title')}
        error={errors.title?.message}
      />
      <Input
        label="Date"
        type="date"
        {...register('date')}
        error={errors.date?.message}
      />
      <Input
        label="Start time"
        type="time"
        {...register('startTime')}
        error={errors.startTime?.message}
      />
      <Input
        label="End time"
        type="time"
        {...register('endTime')}
        error={errors.endTime?.message}
      />

      <div className="field">
        <label className="field__label">Slot duration</label>
        <select
          className={`field__input ${errors.slotDurationMinutes ? 'field__input--error' : ''}`}
          {...register('slotDurationMinutes', { valueAsNumber: true })}
        >
          <option value={15}>15 minutes</option>
          <option value={30}>30 minutes</option>
          <option value={45}>45 minutes</option>
          <option value={60}>60 minutes</option>
        </select>
        {errors.slotDurationMinutes && (
          <span className="field__error">{errors.slotDurationMinutes.message}</span>
        )}
      </div>

      <div className="field">
        <label className="field__label">Buffer between slots</label>
        <select
          className={`field__input ${errors.bufferMinutes ? 'field__input--error' : ''}`}
          {...register('bufferMinutes', { valueAsNumber: true })}
        >
          <option value={0}>No buffer</option>
          <option value={5}>5 minutes</option>
          <option value={10}>10 minutes</option>
          <option value={15}>15 minutes</option>
        </select>
        {errors.bufferMinutes && (
          <span className="field__error">{errors.bufferMinutes.message}</span>
        )}
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving…' : 'Create slot'}
      </Button>
    </form>
  );
}
