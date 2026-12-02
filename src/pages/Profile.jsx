import { useState, useEffect } from "react";
import ProfileImageload from "../components/interactive/ProfileImageload";
import {
  getStoredToken,
  getStoredUser,
  normalizeRole,
  setAuthSession,
} from "../utils/auth";
import { apiRequest, resolveAssetUrl } from "../services/api";
import "./Profile.css";

function Profile({ user }) {
  const savedUser = getStoredUser();

  const initialProfile = user || {
    name: savedUser?.fullName || "User",
    email: savedUser?.email || "",
    studentId: savedUser?.studentId || "Not assigned",
    department: savedUser?.department || "",
    academicLevel: savedUser?.academicLevel || "",
    gpa: 0,
    role: normalizeRole(savedUser?.role) || "Student",
  };

  const isAdvisor = initialProfile.role === "Advisor";
  const isStudent = initialProfile.role === "Student";

  const [name, setName] = useState(initialProfile.name);
  const [email, setEmail] = useState(initialProfile.email);
  const [department, setDepartment] = useState(initialProfile.department);
  const [academicLevel, setAcademicLevel] = useState(
    initialProfile.academicLevel
  );
  const [studentId, setStudentId] = useState(initialProfile.studentId);

  const [savedProfile, setSavedProfile] = useState({
    name: initialProfile.name,
    email: initialProfile.email,
    department: initialProfile.department,
    academicLevel: initialProfile.academicLevel,
  });

  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [profileImage, setProfileImage] = useState(
    savedUser?.profileImage || null
  );

  // Change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [pwFieldErrors, setPwFieldErrors] = useState({});
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/api/auth/me")
      .then((data) => {
        if (!active || !data?.user) return;
        const u = data.user;
        const loaded = {
          name: u.fullName || "User",
          email: u.email || "",
          department: u.department || "",
          academicLevel: u.academicLevel || "",
        };
        setName(loaded.name);
        setEmail(loaded.email);
        setDepartment(loaded.department);
        setAcademicLevel(loaded.academicLevel);
        setStudentId(u.studentId || "Not assigned");
        setProfileImage(u.profileImage || null);
        setSavedProfile(loaded);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load profile from backend.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (name.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }

    if (!email.trim().includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    const payload = {
      fullName: name.trim(),
      email: email.trim(),
      department: department.trim(),
    };

    if (isStudent) {
      payload.academicLevel = academicLevel.trim();
    }

    setSaving(true);
    try {
      const data = await apiRequest("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });

      if (data?.user) {
        const u = data.user;
        const updated = {
          name: u.fullName || name.trim(),
          email: u.email || email.trim(),
          department: u.department || "",
          academicLevel: u.academicLevel || "",
        };
        setName(updated.name);
        setEmail(updated.email);
        setDepartment(updated.department);
        setAcademicLevel(updated.academicLevel);
        setSavedProfile(updated);

        const token = getStoredToken();
        setAuthSession(u, token);
      }

      setIsEditing(false);
      setSuccess("Profile updated successfully.");
    } catch (err) {
      setError(err.message || "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setName(savedProfile.name);
    setEmail(savedProfile.email);
    setDepartment(savedProfile.department);
    setAcademicLevel(savedProfile.academicLevel);
    setError("");
    setSuccess("");
    setIsEditing(false);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError("");
    setPwSuccess("");

    const nextErrors = {};
    if (!currentPassword) {
      nextErrors.currentPassword = "Please enter your current password.";
    }
    if (!newPassword) {
      nextErrors.newPassword = "Please enter a new password.";
    } else if (newPassword.length < 6) {
      nextErrors.newPassword = "New password must be at least 6 characters.";
    }
    if (!confirmNewPassword) {
      nextErrors.confirmNewPassword = "Please confirm your new password.";
    } else if (newPassword && newPassword !== confirmNewPassword) {
      nextErrors.confirmNewPassword =
        "New password and confirmation do not match.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setPwFieldErrors(nextErrors);
      setPwError("Please correct the highlighted password fields.");
      return;
    }

    setPwFieldErrors({});
    setChangingPassword(true);
    try {
      const data = await apiRequest("/api/auth/me/password", {
        method: "PATCH",
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmNewPassword,
        }),
      });
      setPwSuccess(data?.message || "Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (err) {
      setPwError(err.message || "Unable to change password.");
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="profile-page">
      <div className="profile-container">
        <div className="profile-header">
          <div>
            <h1>{isAdvisor ? "Advisor Profile" : "My Profile"}</h1>
            <p>
              {isAdvisor
                ? "Manage your advisor account"
                : "Manage your personal and academic information"}
            </p>
          </div>

          <span className="student-badge">{initialProfile.role} Account</span>
        </div>

        {loading && (
          <p style={{ textAlign: "center", marginBottom: "16px" }}>
            Loading profile...
          </p>
        )}

        {error && (
          <p
            style={{
              background: "#fee2e2",
              color: "#991b1b",
              padding: "10px 14px",
              borderRadius: "8px",
              marginBottom: "16px",
            }}
          >
            {error}
          </p>
        )}

        {success && (
          <p
            style={{
              background: "#dcfce7",
              color: "#166534",
              padding: "10px 14px",
              borderRadius: "8px",
              marginBottom: "16px",
            }}
          >
            {success}
          </p>
        )}

        <div className="profile-card">
          <div className="profile-top">
            <div className="profile-avatar">
              {profileImage ? (
                <img
                  src={resolveAssetUrl(profileImage)}
                  alt={savedProfile.name}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    borderRadius: "50%",
                  }}
                />
              ) : (
                savedProfile.name.charAt(0).toUpperCase()
              )}
            </div>

            <div className="profile-identity">
              <h2>{savedProfile.name}</h2>
              <p>{savedProfile.email}</p>
              <span>{initialProfile.role}</span>
            </div>
          </div>

          <div className="profile-divider"></div>

          {isAdvisor ? (
            <>
              <h3 className="section-title">Advisor Overview</h3>

              <div className="academic-card">
                <div>
                  <span>Account Type</span>
                  <h2>Advisor</h2>
                  <p>Welcome to your advisor account</p>
                </div>

                <div className="gpa-icon">AD</div>
              </div>
            </>
          ) : (
            <>
              <h3 className="section-title">Account Overview</h3>

              <div className="academic-card">
                <div>
                  <span>Account Role</span>
                  <h2>{initialProfile.role}</h2>
                  <p>
                    {savedProfile.department
                      ? `Department: ${savedProfile.department}`
                      : "Manage your personal details below"}
                  </p>
                </div>

                <div className="gpa-icon">
                  {initialProfile.role.slice(0, 2).toUpperCase()}
                </div>
              </div>
            </>
          )}

          <div className="section-header">
            <h3 className="section-title">Personal Information</h3>

            {!isEditing && (
              <button
                type="button"
                className="edit-button"
                onClick={() => {
                  setError("");
                  setSuccess("");
                  setIsEditing(true);
                }}
              >
                Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSave}>
            <div className="profile-fields">
              <div className="field-group">
                <label>Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!isEditing || saving}
                  required
                />
              </div>

              {isStudent && (
                <div className="field-group">
                  <label>Student ID</label>
                  <input type="text" value={studentId} disabled />
                </div>
              )}

              <div className="field-group full-width">
                <label>Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!isEditing || saving}
                  required
                />
              </div>

              <div className="field-group">
                <label>Department</label>
                <input
                  type="text"
                  value={department}
                  placeholder="Enter department"
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={!isEditing || saving}
                />
              </div>

              {isStudent && (
                <div className="field-group">
                  <label>Academic Level</label>
                  <input
                    type="text"
                    value={academicLevel}
                    placeholder="e.g. Junior, Senior, Level 3"
                    onChange={(e) => setAcademicLevel(e.target.value)}
                    disabled={!isEditing || saving}
                  />
                </div>
              )}
            </div>

            {isEditing && (
              <div className="form-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={handleCancel}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-button"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            )}
          </form>
        </div>

        <div className="profile-card" style={{ marginTop: "24px" }}>
          <ProfileImageload
            initialImage={profileImage}
            onImageChange={(img, updatedUser) => {
              setProfileImage(img);
              if (updatedUser) {
                setAuthSession(updatedUser, getStoredToken());
              }
            }}
          />
        </div>

        <div className="profile-card" style={{ marginTop: "24px" }}>
          <h3 className="section-title">Change Password</h3>

          {pwError && <p className="ui-feedback-error">{pwError}</p>}
          {pwSuccess && <p className="ui-feedback-success">{pwSuccess}</p>}

          <form onSubmit={handleChangePassword} noValidate>
            <div className="profile-fields">
              <div className="field-group full-width">
                <label>Current Password</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    setPwFieldErrors((prev) => ({
                      ...prev,
                      currentPassword: "",
                    }));
                  }}
                  className={
                    pwFieldErrors.currentPassword ? "ui-input-invalid" : ""
                  }
                  disabled={changingPassword}
                />
                {pwFieldErrors.currentPassword && (
                  <p className="ui-field-error">
                    {pwFieldErrors.currentPassword}
                  </p>
                )}
              </div>

              <div className="field-group">
                <label>New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setPwFieldErrors((prev) => ({ ...prev, newPassword: "" }));
                  }}
                  className={
                    pwFieldErrors.newPassword ? "ui-input-invalid" : ""
                  }
                  disabled={changingPassword}
                />
                {pwFieldErrors.newPassword && (
                  <p className="ui-field-error">{pwFieldErrors.newPassword}</p>
                )}
              </div>

              <div className="field-group">
                <label>Confirm New Password</label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => {
                    setConfirmNewPassword(e.target.value);
                    setPwFieldErrors((prev) => ({
                      ...prev,
                      confirmNewPassword: "",
                    }));
                  }}
                  className={
                    pwFieldErrors.confirmNewPassword ? "ui-input-invalid" : ""
                  }
                  disabled={changingPassword}
                />
                {pwFieldErrors.confirmNewPassword && (
                  <p className="ui-field-error">
                    {pwFieldErrors.confirmNewPassword}
                  </p>
                )}
              </div>
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="save-button"
                disabled={changingPassword}
              >
                {changingPassword ? "Updating Password..." : "Change Password"}
              </button>
            </div>
          </form>
        </div>

        <p className="profile-footer">
          Academic Progress & Early Warning System
        </p>
      </div>
    </div>
  );
}

export default Profile;
