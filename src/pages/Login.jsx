import './Login.css';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Lock, Eye, EyeOff } from 'lucide-react';

function Login() {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});

  function handleSubmit(e) {
    e.preventDefault();

    setErrors({});

    const newErrors = {};

    if (!email.trim()) {
      newErrors.email = 'Email is required';
    }

    if (!password) {
      newErrors.password = 'Password is required';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    let savedUser;

    try {
      savedUser = JSON.parse(
        localStorage.getItem('user') || 'null'
      );
    } catch {
      setErrors({ email: 'Invalid saved account data.' });
      return;
    }

    if (!savedUser) {
      setErrors({
        email: 'Account not found. Please register first.'
      });
      return;
    }

    if (
      email.trim().toLowerCase() !==
        String(savedUser.email || '').trim().toLowerCase() ||
      password !== savedUser.password
    ) {
      setErrors({
        email: 'Invalid email or password.'
      });
      return;
    }

    
    localStorage.setItem('loggedInUser', JSON.stringify(savedUser));

if (savedUser.role === 'Student') {
  navigate('/student-dashboard');
} else if (savedUser.role === 'Instructor') {
  navigate('/instructor-dashboard');
} else if (savedUser.role === 'Advisor') {
  navigate('/advisor-dashboard');
} else {
  navigate('/profile');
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

        {errors.email && (
          <p className="error-message">{errors.email}</p>
        )}

        <form onSubmit={handleSubmit}>

          <div className="input-group">
            <span>✉</span>

            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {errors.password && (
            <p className="error-message">
              {errors.password}
            </p>
          )}

          <div className="input-group">
            <div className="input-wrapper">

              <Lock size={19} />

              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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

          <button type="submit" className="login-button">
            Login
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