import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  KeyRound,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { AnalyticsBarChart } from "../components/charts/AcademicCharts";
import { apiRequest } from "../services/api";
import { getStoredUser } from "../utils/auth";
import "./AdminDashboard.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function StaffCreationForm({ role, onCreated }) {
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    department: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const nextErrors = {};
    if (formData.fullName.trim().length < 2) {
      nextErrors.fullName = "Please enter a full name (at least 2 characters).";
    }
    if (!EMAIL_REGEX.test(formData.email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (formData.password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Please correct the highlighted fields.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const data = await apiRequest("/api/admin/staff", {
        method: "POST",
        body: JSON.stringify({
          fullName: formData.fullName.trim(),
          email: formData.email.trim(),
          password: formData.password,
          role,
          department: formData.department.trim() || undefined,
        }),
      });

      setSuccess(`${role} account created successfully.`);
      setFormData({
        fullName: "",
        email: "",
        password: "",
        department: "",
      });
      if (onCreated && data?.user) {
        onCreated(data.user);
      }
    } catch (err) {
      if (err.status === 409) {
        setFieldErrors({ email: "This email address is already registered." });
      }
      setError(err.message || `Unable to create ${role} account.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-form-card">
      <div className="admin-card-title-row">
        <span className={`admin-card-icon ${role.toLowerCase()}`}>
          <UserPlus size={18} />
        </span>
        <h2>Create {role} Account</h2>
      </div>

      {error && <p className="ui-feedback-error">{error}</p>}
      {success && <p className="ui-feedback-success">{success}</p>}

      <form onSubmit={handleSubmit} noValidate>
        <div className="admin-field">
          <label>Full Name</label>
          <input
            type="text"
            name="fullName"
            placeholder={`Enter ${role.toLowerCase()} full name`}
            value={formData.fullName}
            onChange={handleChange}
            className={fieldErrors.fullName ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.fullName && (
            <p className="ui-field-error">{fieldErrors.fullName}</p>
          )}
        </div>

        <div className="admin-field">
          <label>Email Address</label>
          <input
            type="email"
            name="email"
            placeholder={`Enter ${role.toLowerCase()} email`}
            value={formData.email}
            onChange={handleChange}
            className={fieldErrors.email ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.email && (
            <p className="ui-field-error">{fieldErrors.email}</p>
          )}
        </div>

        <div className="admin-field">
          <label>Temporary Password</label>
          <input
            type="password"
            name="password"
            placeholder="At least 6 characters"
            value={formData.password}
            onChange={handleChange}
            className={fieldErrors.password ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.password && (
            <p className="ui-field-error">{fieldErrors.password}</p>
          )}
        </div>

        <div className="admin-field">
          <label>Department (Optional)</label>
          <input
            type="text"
            name="department"
            placeholder="e.g. Computer Science"
            value={formData.department}
            onChange={handleChange}
            disabled={submitting}
          />
        </div>

        <button
          type="submit"
          className="admin-submit-btn"
          disabled={submitting}
        >
          {submitting ? `Creating ${role}...` : `Create ${role}`}
        </button>
      </form>
    </div>
  );
}

function AdminDashboard() {
  const navigate = useNavigate();
  const storedUser = getStoredUser();
  const adminName = storedUser?.fullName || "Admin";

  const [staff, setStaff] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Admin password reset state
  const [selectedUserId, setSelectedUserId] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [confirmResetPassword, setConfirmResetPassword] = useState("");
  const [resetFieldErrors, setResetFieldErrors] = useState({});
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState("");
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/admin/staff"),
      apiRequest("/api/admin/users"),
    ])
      .then(([staffData, usersData]) => {
        if (!active) return;
        setStaff(staffData?.staff || []);
        setAllUsers(usersData?.users || []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load admin management data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleStaffCreated = (newUser) => {
    setStaff((prev) => [newUser, ...prev]);
    setAllUsers((prev) => [newUser, ...prev]);
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetError("");
    setResetSuccess("");

    const nextErrors = {};
    if (!selectedUserId) {
      nextErrors.selectedUserId = "Please select a user account.";
    }
    if (!resetPassword) {
      nextErrors.resetPassword = "Please enter a new password.";
    } else if (resetPassword.length < 6) {
      nextErrors.resetPassword = "New password must be at least 6 characters.";
    }
    if (!confirmResetPassword) {
      nextErrors.confirmResetPassword = "Please confirm the new password.";
    } else if (resetPassword && resetPassword !== confirmResetPassword) {
      nextErrors.confirmResetPassword =
        "New password and confirmation do not match.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setResetFieldErrors(nextErrors);
      setResetError("Please correct the highlighted fields.");
      return;
    }

    setResetFieldErrors({});
    setResetting(true);
    try {
      const data = await apiRequest(
        `/api/admin/users/${selectedUserId}/password`,
        {
          method: "PATCH",
          body: JSON.stringify({
            newPassword: resetPassword,
            confirmNewPassword: confirmResetPassword,
          }),
        }
      );
      setResetSuccess(data?.message || "Password reset successfully.");
      setResetPassword("");
      setConfirmResetPassword("");
    } catch (err) {
      setResetError(err.message || "Unable to reset password.");
    } finally {
      setResetting(false);
    }
  };

  const roleChartItems = useMemo(() => {
    if (allUsers.length === 0) return [];
    const counts = { Student: 0, Instructor: 0, Advisor: 0, Admin: 0 };
    for (const u of allUsers) {
      const r = u.role || "Student";
      counts[r] = (counts[r] || 0) + 1;
    }
    const total = allUsers.length || 1;
    return [
      { label: "Students", value: counts.Student, color: "#2563EB" },
      { label: "Instructors", value: counts.Instructor, color: "#3B82F6" },
      { label: "Advisors", value: counts.Advisor, color: "#7C3AED" },
      { label: "Admins", value: counts.Admin, color: "#16A34A" },
    ].map((item) => ({
      ...item,
      displayValue: `${item.value}`,
      sublabel: `${Math.round((item.value / total) * 100)}% of users`,
    }));
  }, [allUsers]);

  return (
    <div className="admin-dashboard">
      <div className="dashboard-container">
        <section className="admin-welcome">
          <div>
            <span className="role-hero-eyebrow">Admin Dashboard</span>
            <h1>Welcome, {adminName}</h1>
            <p>
              Create and manage Instructor and Advisor accounts securely. Public
              registration remains restricted to Student accounts.
            </p>
            <button
              type="button"
              className="role-hero-btn"
              onClick={() => navigate("/profile")}
            >
              <span>View Profile</span>
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="admin-welcome-badge">
            <Shield size={28} />
          </div>
        </section>

        {/* Real User Role Analytics */}
        {!loading && !error && (
          <section className="admin-section">
            <div className="admin-card-title-row">
              <span className="admin-card-icon">
                <BarChart3 size={18} />
              </span>
              <h2>Platform Accounts Overview ({allUsers.length} Total Users)</h2>
            </div>
            <AnalyticsBarChart
              items={roleChartItems}
              unit=""
              maxValue={Math.max(allUsers.length, 1)}
              emptyMessage="No user accounts found."
            />
          </section>
        )}

        <div className="admin-forms-grid">
          <StaffCreationForm role="Instructor" onCreated={handleStaffCreated} />
          <StaffCreationForm role="Advisor" onCreated={handleStaffCreated} />
        </div>

        <section className="admin-section">
          <div className="admin-card-title-row">
            <span className="admin-card-icon reset">
              <KeyRound size={18} />
            </span>
            <h2>Reset User Password</h2>
          </div>

          {resetError && <p className="ui-feedback-error">{resetError}</p>}
          {resetSuccess && <p className="ui-feedback-success">{resetSuccess}</p>}

          <form onSubmit={handleResetPassword} noValidate>
            <div className="admin-field">
              <label>Select User Account</label>
              <select
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  setResetFieldErrors((prev) => ({
                    ...prev,
                    selectedUserId: "",
                  }));
                }}
                className={
                  resetFieldErrors.selectedUserId ? "ui-input-invalid" : ""
                }
                disabled={resetting || loading}
              >
                <option value="">Choose a user (Student, Instructor, Advisor, Admin)...</option>
                {allUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.role}) — {u.email}
                  </option>
                ))}
              </select>
              {resetFieldErrors.selectedUserId && (
                <p className="ui-field-error">
                  {resetFieldErrors.selectedUserId}
                </p>
              )}
            </div>

            <div className="admin-reset-grid">
              <div className="admin-field">
                <label>New Password</label>
                <input
                  type="password"
                  placeholder="At least 6 characters"
                  value={resetPassword}
                  onChange={(e) => {
                    setResetPassword(e.target.value);
                    setResetFieldErrors((prev) => ({
                      ...prev,
                      resetPassword: "",
                    }));
                  }}
                  className={
                    resetFieldErrors.resetPassword ? "ui-input-invalid" : ""
                  }
                  disabled={resetting}
                />
                {resetFieldErrors.resetPassword && (
                  <p className="ui-field-error">
                    {resetFieldErrors.resetPassword}
                  </p>
                )}
              </div>

              <div className="admin-field">
                <label>Confirm New Password</label>
                <input
                  type="password"
                  placeholder="Repeat new password"
                  value={confirmResetPassword}
                  onChange={(e) => {
                    setConfirmResetPassword(e.target.value);
                    setResetFieldErrors((prev) => ({
                      ...prev,
                      confirmResetPassword: "",
                    }));
                  }}
                  className={
                    resetFieldErrors.confirmResetPassword
                      ? "ui-input-invalid"
                      : ""
                  }
                  disabled={resetting}
                />
                {resetFieldErrors.confirmResetPassword && (
                  <p className="ui-field-error">
                    {resetFieldErrors.confirmResetPassword}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="admin-submit-btn admin-reset-btn"
              disabled={resetting}
            >
              {resetting ? "Resetting Password..." : "Reset Password"}
            </button>
          </form>
        </section>

        <section className="admin-section">
          <div className="admin-card-title-row">
            <span className="admin-card-icon staff">
              <Users size={18} />
            </span>
            <h2>Staff Accounts ({staff.length})</h2>
          </div>

          {loading && <div className="ui-loading-banner">Loading staff accounts...</div>}
          {error && <p className="ui-feedback-error">{error}</p>}

          {!loading && !error && staff.length === 0 && (
            <div className="ui-empty-state">
              No Instructor or Advisor accounts found.
            </div>
          )}

          {!loading && !error && staff.length > 0 && (
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Full Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Department</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((member) => (
                    <tr key={member.id}>
                      <td>{member.fullName}</td>
                      <td>{member.email}</td>
                      <td>
                        <span
                          className={`admin-role-badge ${String(
                            member.role || ""
                          ).toLowerCase()}`}
                        >
                          {member.role}
                        </span>
                      </td>
                      <td>{member.department || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default AdminDashboard;
