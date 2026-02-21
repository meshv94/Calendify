/**
 * pages/LoginPage.jsx — Route: /login
 *
 * Renders the LoginForm and handles the post-login redirect.
 * Page components own routing logic; form components own form logic.
 */

import { useNavigate, Link } from 'react-router-dom';
import LoginForm from '../components/auth/LoginForm';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../api/authApi';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate  = useNavigate();

  const handleLogin = async (data) => {
    const res = await authApi.login(data);
    console.log('Login response:', res);
    login(res.accessToken);
    navigate('/dashboard');
  };

  return (
    <div className="auth-page">
      <h1>Sign in to Calendify</h1>
      <LoginForm onSubmit={handleLogin} />
      <p>
        No account? <Link to="/register">Register</Link>
      </p>
    </div>
  );
}
