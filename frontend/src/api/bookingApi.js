/**
 * api/bookingApi.js — Booking API service layer (public — no auth needed).
 */

import api from './axiosInstance';

export const bookingApi = {
  // axiosInstance interceptor already returns response.data — no extra .data chaining
  getByLink:       (token)          => api.get(`/bookings/link/${token}`),
  book:            (token, payload) => api.post(`/bookings/link/${token}`, payload),
  getConfirmation: (id)             => api.get(`/bookings/${id}/confirm`),
};
