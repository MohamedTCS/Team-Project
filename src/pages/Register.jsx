import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Register.css";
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
  User,
  UserCheck,
} from "lucide-react";
import { apiRequest } from "../services/api";
import cairoScienceImg from "../assets/cairo-university-faculty-of-science.jpg";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FEATURE_HIGHLIGHTS = [
  {
    icon: TrendingUp,
    title: "Track Your Performance",
    description:
      "Monitor GPA trends, grade breakdowns, and academic milestones in real time.",
  },
  {
    icon: BookOpen,
    title: "Manage Your Courses",
    description:
      "Stay organized with enrolled courses, attendance records, and advising plans.",
  },
  {
    icon: Award,
    title: "Plan Your Success",
    description:
      "Receive timely academic alerts and map your path toward graduation.",
  },
];

function Register() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const nextFieldErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      nextFieldErrors.fullName = "Please enter your full name.";
    } else if (trimmedName.length < 2) {
      nextFieldErrors.fullName = "Full name must be at least 2 characters.";
    }

    if (!trimmedEmail) {
      nextFieldErrors.email = "Please enter your email address.";
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextFieldErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      nextFieldErrors.password = "Please enter a password.";
    } else if (password.length < 6) {
      nextFieldErrors.password = "Password must be at least 6 characters.";
    }

    if (!confirmPassword) {
      nextFieldErrors.confirmPassword = "Please confirm your password.";
    } else if (password && password !== confirmPassword) {
      nextFieldErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError("Please complete all required fields correctly.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: trimmedName,
          email: trimmedEmail,
          password,
          confirmPassword,
          role: "Student",
        }),
      });

      setSuccess(
        "Student account created successfully! Redirecting to login..."
      );
      setTimeout(() => navigate("/login"), 1200);
    } catch (err) {
      if (err.status === 409) {
        setFieldErrors({ email: "This email address is already registered." });
      }
      setError(
        err.message || "Unable to create your account. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="register-page">
      {/* Left Section: Cairo University Showcase & Academic Highlights */}
      <section
        className="register-hero-panel"
        aria-label="Academic Progress overview"
      >
        <img
          src={cairoScienceImg}
          alt="Cairo University Faculty of Science building"
          className="register-hero-bg"
        />
        <div className="register-hero-overlay" aria-hidden="true" />
        <div className="register-hero-glow" aria-hidden="true" />

        <div className="register-hero-content">
          <header className="register-hero-top">
            <Link to="/" className="register-brand-link">
              <span className="register-brand-badge">
                <GraduationCap size={22} />
              </span>
              <span className="register-brand-text">
                <strong>Academic Progress</strong>
                <span>Student &amp; Faculty Portal</span>
              </span>
            </Link>

            <Link to="/" className="register-back-pill">
              <ArrowLeft size={15} />
              <span>Home</span>
            </Link>
          </header>

          <div className="register-hero-main">
            <span className="register-campus-badge">
              <MapPin size={14} />
              <span>Cairo University • Faculty of Science</span>
            </span>

            <h1 className="register-hero-title">
              Your Academic Journey,{" "}
              <span className="register-hero-accent">Smarter.</span>
            </h1>

            <p className="register-hero-description">
              Create your student account to monitor academic performance, track
              course attendance, and plan every milestone toward graduation.
            </p>

            <ul className="register-features-list">
              {FEATURE_HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                <li key={title} className="register-feature-item">
                  <span className="register-feature-icon" aria-hidden="true">
                    <Icon size={19} />
                  </span>
                  <div className="register-feature-copy">
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <footer className="register-hero-footer">
            <span>Academic Progress System • Learn • Grow • Succeed</span>
          </footer>
        </div>
      </section>

      {/* Right Section: Glassmorphism Registration Card */}
      <section className="register-form-panel" aria-label="Create account">
        <div className="register-panel-ambient" aria-hidden="true">
          <span className="register-glow-orb register-glow-blue" />
          <span className="register-glow-orb register-glow-purple" />
        </div>

        <div className="register-card-shell">
          <div className="register-card">
            <div className="register-card-header">
              <span className="register-card-badge" aria-hidden="true">
                <GraduationCap size={28} />
              </span>
              <h2>Create Your Account</h2>
              <p className="subtitle">
                Join Academic Progress to manage your university journey
              </p>
            </div>

            {error && (
              <p className="error-msg ui-feedback-error" role="alert">
                {error}
              </p>
            )}
            {success && (
              <p className="success-msg ui-feedback-success" role="status">
                {success}
              </p>
            )}

            <form onSubmit={handleSubmit} noValidate className="register-form">
              <div className="input-group">
                <label htmlFor="register-fullname" className="register-field-label">
                  Full Name
                </label>
                <div
                  className={`input-wrapper ${
                    fieldErrors.fullName ? "ui-input-invalid" : ""
                  }`}
                >
                  <User size={18} aria-hidden="true" />
                  <input
                    id="register-fullname"
                    autoComplete="name"
                    placeholder="Full Name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError("fullName");
                    }}
                    disabled={submitting}
                  />
                </div>
                {fieldErrors.fullName && (
                  <p className="ui-field-error">{fieldErrors.fullName}</p>
                )}
              </div>

              <div className="input-group">
                <label htmlFor="register-email" className="register-field-label">
                  Email Address
                </label>
                <div
                  className={`input-wrapper ${
                    fieldErrors.email ? "ui-input-invalid" : ""
                  }`}
                >
                  <Mail size={18} aria-hidden="true" />
                  <input
                    id="register-email"
                    type="email"
                    autoComplete="email"
                    placeholder="Email Address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError("email");
                    }}
                    disabled={submitting}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="ui-field-error">{fieldErrors.email}</p>
                )}
              </div>

              <div className="input-group">
                <label htmlFor="register-password" className="register-field-label">
                  Password
                </label>
                <div
                  className={`input-wrapper ${
                    fieldErrors.password ? "ui-input-invalid" : ""
                  }`}
                >
                  <Lock size={18} aria-hidden="true" />
                  <input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError("password");
                    }}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="ui-field-error">{fieldErrors.password}</p>
                )}
              </div>

              <div className="input-group">
                <label
                  htmlFor="register-confirm-password"
                  className="register-field-label"
                >
                  Confirm Password
                </label>
                <div
                  className={`input-wrapper ${
                    fieldErrors.confirmPassword ? "ui-input-invalid" : ""
                  }`}
                >
                  <Lock size={18} aria-hidden="true" />
                  <input
                    id="register-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Confirm Password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError("confirmPassword");
                    }}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowConfirm(!showConfirm)}
                    aria-label={showConfirm ? "Hide password" : "Show password"}
                  >
                    {showConfirm ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="ui-field-error">{fieldErrors.confirmPassword}</p>
                )}
              </div>

              <div className="input-group">
                <label htmlFor="register-account-type" className="register-field-label">
                  Account Type
                </label>
                <div className="input-wrapper register-select-wrapper">
                  <UserCheck size={18} aria-hidden="true" />
                  <select
                    id="register-account-type"
                    value="Student"
                    disabled
                    aria-label="Account Type"
                  >
                    <option value="Student">
                      Student Account (Public Registration)
                    </option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="register-btn"
                disabled={submitting}
              >
                <span>{submitting ? "Creating Account..." : "Register"}</span>
                {!submitting && <ArrowRight size={18} aria-hidden="true" />}
              </button>
            </form>

            <div className="divider">
              <span>or</span>
            </div>

            <p className="login-link">
              Already have an account? <Link to="/login">Login</Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Register;
