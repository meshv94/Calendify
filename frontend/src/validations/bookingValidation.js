/**
 * validations/bookingValidation.js — Yup schema for the guest booking form.
 *
 * Fields validated here:  guestName, guestEmail, guestNotes (optional)
 * Fields NOT validated here (injected from chip selection):
 *   date, startTime, endTime  — these come from the selected SlotPicker chip
 *   and are added by useBooking.submitBooking before the API call.
 */

import * as yup from 'yup';

export const bookingSchema = yup.object({
  guestName: yup.string()
    .trim()
    .min(2,  'Name must be at least 2 characters')
    .max(100, 'Name must be 100 characters or fewer')
    .required('Your name is required'),

  guestEmail: yup.string()
    .email('Please enter a valid email address')
    .required('Your email is required'),

  guestNotes: yup.string()
    .trim()
    .max(500, 'Notes must be 500 characters or fewer')
    .optional(),
});
