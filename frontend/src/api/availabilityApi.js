/**
 * api/availabilityApi.js — Availability API service layer.
 */

import api from './axiosInstance';

export const availabilityApi = {
  // axiosInstance interceptor already returns response.data — no extra .data chaining
  list:   ()        => api.get('/availability/my'),
  create: (payload) => api.post('/availability', payload),
  remove: (id)      => api.delete(`/availability/${id}`),
};
