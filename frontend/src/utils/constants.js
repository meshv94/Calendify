/**
 * utils/constants.js — App-wide constants.
 */

export const APP_NAME = 'Calendify';

export const ROUTES = {
  LOGIN:        '/login',
  REGISTER:     '/register',
  DASHBOARD:    '/dashboard',
  BOOK:         (token) => `/book/${token}`,
  CONFIRMATION: (id)    => `/booking/${id}/confirmed`,
};
