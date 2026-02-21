/**
 * App.jsx — Root routing component.
 *
 * Route groups:
 *   Public  — accessible to anyone (login, register, booking page)
 *   Private — requires a valid JWT (dashboard)
 *
 * PrivateRoute redirects unauthenticated users to /login.
 */

import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';

import LoginPage        from './pages/LoginPage';
import RegisterPage     from './pages/RegisterPage';
import DashboardPage    from './pages/DashboardPage';
import BookingPage      from './pages/BookingPage';
import ConfirmationPage from './pages/ConfirmationPage';
import NotFoundPage     from './pages/NotFoundPage';

function PrivateRoute({ children }) {
  const { token } = useAuth();
  return token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      {/* Auth */}
      <Route path="/login"    element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Protected */}
      <Route
        path="/dashboard"
        element={
          <PrivateRoute>
            <DashboardPage />
          </PrivateRoute>
        }
      />

      {/* Public booking flow */}
      <Route path="/book/:token"           element={<BookingPage />} />
      <Route path="/booking/:id/confirmed" element={<ConfirmationPage />} />

      {/* Redirects */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
