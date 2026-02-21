/**
 * validations/authValidation.js — Yup schemas for auth forms.
 *
 * Mirror the server-side Joi schemas so the user gets instant
 * feedback without a network round-trip.
 */

import * as yup from 'yup';

export const loginSchema = yup.object({
  email:    yup.string().email('Enter a valid email').required('Email is required'),
  password: yup.string().required('Password is required'),
});

export const registerSchema = yup.object({
  name:     yup.string().min(2, 'Name must be at least 2 characters').required('Name is required'),
  email:    yup.string().email('Enter a valid email').required('Email is required'),
  password: yup.string().min(8, 'Password must be at least 8 characters').required('Password is required'),
});
