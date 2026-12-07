import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Register.css";
import { User, Mail, Lock, Eye, EyeOff, GraduationCap, ArrowLeft } from "lucide-react";
import { apiRequest } from "../services/api";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
      <div className="auth-ambient" aria-hidden="true">
        <span className="auth-orb auth-orb-blue" />
        <span className="auth-orb auth-orb-purple" />
      </div>

      <Link to="/" className="auth-home-link">
        <ArrowLeft size={16} />
        <span>Academic Progress</span>
      </Link>

      <div className="portal-container">
        <div className="portal-header">
          <div className="portal-brand">
            <span className="portal-brand-badge">
              <GraduationCap size={24} />
            </span>
            <div>
              <h2>Academic Progress</h2>
              <p>Learn • Grow • Succeed</p>
            </div>
          </div>
        </div>

        <div className="register-card">
          <h1>Create Account</h1>
          <p className="subtitle">Join our community</p>

          {error && <p className="error-msg ui-feedback-error">{error}</p>}
          {success && <p className="success-msg ui-feedback-success">{success}</p>}

          <form onSubmit={handleSubmit} noValidate>
            <div className="input-group">
              <div
                className={`input-wrapper ${
                  fieldErrors.fullName ? "ui-input-invalid" : ""
                }`}
              >
                <User size={18} />
                <input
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
              <div
                className={`input-wrapper ${
                  fieldErrors.email ? "ui-input-invalid" : ""
                }`}
              >
                <Mail size={18} />
                <input
                  type="email"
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
              <div
                className={`input-wrapper ${
                  fieldErrors.password ? "ui-input-invalid" : ""
                }`}
              >
                <Lock size={18} />
                <input
                  type={showPassword ? "text" : "password"}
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
              <div
                className={`input-wrapper ${
                  fieldErrors.confirmPassword ? "ui-input-invalid" : ""
                }`}
              >
                <Lock size={18} />
                <input
                  type={showConfirm ? "text" : "password"}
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
              <select value="Student" disabled aria-label="Account Type">
                <option value="Student">
                  Student Account (Public Registration)
                </option>
              </select>
            </div>

            <button type="submit" className="register-btn" disabled={submitting}>
              {submitting ? "Creating Account..." : "Register"}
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
    </div>
  );
}

export default Register;
