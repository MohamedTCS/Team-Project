import './Login.css';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Lock, Eye, EyeOff } from 'lucide-react';
import { apiRequest } from '../services/api';
import { getDashboardPath, setAuthSession } from '../utils/auth';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Login() {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();

    setErrors({});

    const newErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      newErrors.email = 'Please enter your email address.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      newErrors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      newErrors.password = 'Please enter your password.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      setAuthSession(data.user, data.token);
      navigate(getDashboardPath(data.user?.role));
    } catch (err) {
      setErrors({
        form: err.message || 'The email or password is incorrect.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-container">

      <div className="login-header">
        <div className="logo">
          🎓
          <div>
            <h2>Student Portal</h2>
            <p>Learn • Grow • Succeed</p>
          </div>
        </div>
      </div>

      <div className="login-card">

        <h1>Welcome Back!</h1>
        <p className="subtitle">Login to your account</p>

        {errors.form && (
          <p className="error-message ui-feedback-error">{errors.form}</p>
        )}

        {errors.email && (
          <p className="error-message ui-field-error">{errors.email}</p>
        )}

        <form onSubmit={handleSubmit} noValidate>

          <div className={`input-group ${errors.email ? 'ui-input-invalid' : ''}`}>
            <span>✉</span>

            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
            />
          </div>

          {errors.password && (
            <p className="error-message ui-field-error">
              {errors.password}
            </p>
          )}

          <div className="input-group">
            <div className={`input-wrapper ${errors.password ? 'ui-input-invalid' : ''}`}>

              <Lock size={19} />

              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <Eye size={19} /> : <EyeOff size={19} />}
              </button>

            </div>
          </div>

          <div className="login-options">
            <label>
              <input type="checkbox" />
              Remember me
            </label>

            <a href="#">Forgot Password?</a>
          </div>

          <button type="submit" className="login-button" disabled={submitting}>
            {submitting ? 'Logging in...' : 'Login'}
          </button>

        </form>

        <div className="divider">
          <span>or</span>
        </div>

        <p className="register-link">
          Don't have an account?
          <Link to="/register"> Register</Link>
        </p>

        <div className="login-illustration">
          🎓
        </div>

      </div>
    </div>
  );
}

export default Login;