/**
 * api/authApi.js — Auth API service layer.
 *
 * Functions here mirror backend routes 1-to-1.
 * Components call these functions — never axios directly.
 */

import api from './axiosInstance';

export const authApi = {
  register: (payload) => api.post('/auth/register', payload),
  login:    (payload) => api.post('/auth/login', payload),
  me:       ()        => api.get('/auth/me'),
};
