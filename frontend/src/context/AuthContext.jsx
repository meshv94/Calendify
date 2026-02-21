/**
 * context/AuthContext.jsx — Global authentication state.
 *
 * Persists the JWT token in localStorage so the user stays logged in
 * across page refreshes.  The token is decoded client-side to extract
 * the user object — no extra /me round-trip on every load.
 */

import { createContext, useState, useCallback } from 'react';

export const AuthContext = createContext(null);

function parseToken(token) {
  if (!token) return null;
  try {
    // JWT payload is base64url-encoded in the middle segment
    const payload = JSON.parse(atob(token.split('.')[1]));
    return { id: payload.id, name: payload.name, email: payload.email };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser]   = useState(() => parseToken(localStorage.getItem('token')));

  const login = useCallback((newToken) => {
    localStorage.setItem('token', newToken);
    setToken(newToken);
    setUser(parseToken(newToken));
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ token, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
