/**
 * pages/RegisterPage.jsx — Route: /register
 */

import { useNavigate, Link } from 'react-router-dom';
import RegisterForm from '../components/auth/RegisterForm';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../api/authApi';

export default function RegisterPage() {
  const { login } = useAuth();
  const navigate  = useNavigate();

  const handleRegister = async (data) => {
    const res = await authApi.register(data);
    login(res.token);
    navigate('/dashboard');
  };

  return (
    <div className="auth-page">
      <h1>Create your Calendify account</h1>
      <RegisterForm onSubmit={handleRegister} />
      <p>
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
