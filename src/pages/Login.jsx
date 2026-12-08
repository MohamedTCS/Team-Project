import './Login.css';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  TrendingUp,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { getDashboardPath, setAuthSession } from '../utils/auth';
import cairoScienceImg from '../assets/cairo-university-faculty-of-science.jpg';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FEATURE_HIGHLIGHTS = [
  {
    icon: TrendingUp,
    title: 'Track Your Performance',
    description: 'Monitor GPA trends, grade breakdowns, and academic milestones in real time.',
  },
  {
    icon: BookOpen,
    title: 'Manage Your Courses',
    description: 'Stay organized with enrolled courses, attendance records, and advising plans.',
  },
  {
    icon: Award,
    title: 'Plan Your Success',
    description: 'Receive timely academic alerts and map your path toward graduation.',
  },
];

function Login() {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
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
    <div className="login-page">
      {/* Left Section: Cairo University Showcase & Academic Highlights */}
      <section className="login-hero-panel" aria-label="Academic Progress overview">
        <img
          src={cairoScienceImg}
          alt="Cairo University Faculty of Science building"
          className="login-hero-bg"
        />
        <div className="login-hero-overlay" aria-hidden="true" />
        <div className="login-hero-glow" aria-hidden="true" />

        <div className="login-hero-content">
          <header className="login-hero-top">
            <Link to="/" className="login-brand-link">
              <span className="login-brand-badge">
                <GraduationCap size={22} />
              </span>
              <span className="login-brand-text">
                <strong>Academic Progress</strong>
                <span>Student &amp; Faculty Portal</span>
              </span>
            </Link>

            <Link to="/" className="login-back-pill">
              <ArrowLeft size={15} />
              <span>Home</span>
            </Link>
          </header>

          <div className="login-hero-main">
            <span className="login-campus-badge">
              <MapPin size={14} />
              <span>Cairo University • Faculty of Science</span>
            </span>

            <h1 className="login-hero-title">
              Your Academic Journey,{' '}
              <span className="login-hero-accent">Smarter.</span>
            </h1>

            <p className="login-hero-description">
              Gain clear visibility into your academic performance, course progress,
              and attendance analytics from one modern university portal.
            </p>

            <ul className="login-features-list">
              {FEATURE_HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                <li key={title} className="login-feature-item">
                  <span className="login-feature-icon" aria-hidden="true">
                    <Icon size={19} />
                  </span>
                  <div className="login-feature-copy">
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <footer className="login-hero-footer">
            <span>Academic Progress System • Learn • Grow • Succeed</span>
          </footer>
        </div>
      </section>

      {/* Right Section: Glassmorphism Login Card */}
      <section className="login-form-panel" aria-label="Sign in">
        <div className="login-panel-ambient" aria-hidden="true">
          <span className="login-glow-orb login-glow-blue" />
          <span className="login-glow-orb login-glow-purple" />
        </div>

        <div className="login-card-shell">
          <div className="login-card">
            <div className="login-card-header">
              <span className="login-card-badge" aria-hidden="true">
                <GraduationCap size={28} />
              </span>
              <h2>Welcome Back</h2>
              <p className="subtitle">
                Sign in to continue to your Academic Progress dashboard
              </p>
            </div>

            {errors.form && (
              <p className="error-message ui-feedback-error" role="alert">
                {errors.form}
              </p>
            )}

            <form onSubmit={handleSubmit} noValidate className="login-form">
              <div className="login-field">
                <label htmlFor="login-email" className="login-field-label">
                  Email Address
                </label>

                <div className={`input-group ${errors.email ? 'ui-input-invalid' : ''}`}>
                  <Mail size={18} className="login-input-icon" aria-hidden="true" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@university.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                {errors.email && (
                  <p className="error-message ui-field-error">{errors.email}</p>
                )}
              </div>

              <div className="login-field">
                <label htmlFor="login-password" className="login-field-label">
                  Password
                </label>

                <div className={`input-group ${errors.password ? 'ui-input-invalid' : ''}`}>
                  <div className="input-wrapper">
                    <Lock size={18} className="login-input-icon" aria-hidden="true" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submitting}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                    </button>
                  </div>
                </div>

                {errors.password && (
                  <p className="error-message ui-field-error">{errors.password}</p>
                )}
              </div>

              <div className="login-options">
                <label className="remember-label">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    disabled={submitting}
                  />
                  <span>Remember me</span>
                </label>
              </div>

              <button type="submit" className="login-button" disabled={submitting}>
                <span>{submitting ? 'Logging in...' : 'Login'}</span>
                {!submitting && <ArrowRight size={18} aria-hidden="true" />}
              </button>
            </form>

            <div className="divider">
              <span>or</span>
            </div>

            <p className="register-link">
              Don&apos;t have an account?{' '}
              <Link to="/register">Register</Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Login;
