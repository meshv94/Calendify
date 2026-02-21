/**
 * api/axiosInstance.js — Pre-configured Axios client.
 *
 * Single place to set base URL, default headers, and request/response
 * interceptors.  All API modules import from here, not from axios directly.
 *
 * Request interceptor: attaches JWT from localStorage on every request.
 * Response interceptor: unwraps { success, data } envelope; throws on errors.
 */

import axios from 'axios';

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 10_000,
});

// ── Attach JWT ────────────────────────────────────────────────────────────────
instance.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Unwrap response envelope ─────────────────────────────────────────────────
instance.interceptors.response.use(
  (response) => response.data,   // caller receives { success, data, ... }
  (error) => {
    const message =
      error.response?.data?.message ||
      error.response?.data?.errors?.[0] ||
      error.message ||
      'An unexpected error occurred';

    const err = new Error(message);
    err.statusCode = error.response?.status;
    err.errors = error.response?.data?.errors;
    return Promise.reject(err);
  }
);

export default instance;
