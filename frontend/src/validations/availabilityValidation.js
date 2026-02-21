/**
 * validations/availabilityValidation.js — Yup schema for availability form.
 */

import * as yup from 'yup';

export const availabilitySchema = yup.object({
  title:     yup.string().max(200).optional(),
  date:      yup.string().matches(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date').required('Date is required'),
  startTime: yup.string().matches(/^\d{2}:\d{2}$/, 'Invalid time').required('Start time is required'),
  endTime:   yup.string()
    .matches(/^\d{2}:\d{2}$/, 'Invalid time')
    .required('End time is required')
    .test('after-start', 'End time must be after start time', function (endTime) {
      const { startTime } = this.parent;
      return !startTime || !endTime || endTime > startTime;
    }),
  slotDurationMinutes: yup.number()
    .oneOf([15, 30, 45, 60], 'Must be 15, 30, 45, or 60 minutes')
    .required('Slot duration is required'),
  bufferMinutes: yup.number()
    .oneOf([0, 5, 10, 15], 'Must be 0, 5, 10, or 15 minutes')
    .required('Buffer time is required'),
});
