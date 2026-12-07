import { useState } from "react";
import { apiRequest } from "../../services/api";
import "./ManagementSection.css";

const ATTENDANCE_STATUSES = ["Present", "Absent", "Late", "Excused"];

/**
 * Instructor-only attendance management:
 * - Single record via POST /api/attendance
 * - Bulk record via POST /api/attendance/bulk
 */
function AttendanceManagementSection({
  attendanceRecords = [],
  enrollments = [],
  courses = [],
  onRefresh,
}) {
  const [mode, setMode] = useState("single");
  const todayStr = new Date().toISOString().slice(0, 10);

  // Single attendance state
  const [enrollmentId, setEnrollmentId] = useState("");
  const [date, setDate] = useState(todayStr);
  const [status, setStatus] = useState("Present");
  const [notes, setNotes] = useState("");

  // Bulk attendance state
  const [bulkCourseId, setBulkCourseId] = useState("");
  const [bulkDate, setBulkDate] = useState(todayStr);
  const [bulkStatuses, setBulkStatuses] = useState({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const activeEnrollments = enrollments.filter((e) => e.status === "enrolled");
  const bulkEnrollments = activeEnrollments.filter(
    (e) => String(e.course?.id || e.course) === String(bulkCourseId)
  );

  const isFutureDate = (dateValue) => {
    if (!dateValue) return true;
    return dateValue > todayStr;
  };

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!enrollmentId) {
      setError("Please select an active enrollment.");
      return;
    }
    if (!date || isFutureDate(date)) {
      setError("Please select a valid date (not in the future).");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          enrollmentId,
          date,
          status,
          notes: notes.trim() || undefined,
        }),
      });
      setSuccess("Attendance recorded successfully.");
      setNotes("");
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || "Failed to record attendance.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!bulkCourseId) {
      setError("Please select a course for bulk attendance.");
      return;
    }
    if (!bulkDate || isFutureDate(bulkDate)) {
      setError("Please select a valid date (not in the future).");
      return;
    }
    if (bulkEnrollments.length === 0) {
      setError("No active enrollments found for the selected course.");
      return;
    }

    const records = bulkEnrollments.map((enr) => ({
      enrollmentId: enr.id,
      status: bulkStatuses[enr.id] || "Present",
    }));

    setSubmitting(true);
    try {
      await apiRequest("/api/attendance/bulk", {
        method: "POST",
        body: JSON.stringify({
          courseId: bulkCourseId,
          date: bulkDate,
          records,
        }),
      });
      setSuccess(`Bulk attendance recorded for ${records.length} student(s).`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || "Failed to record bulk attendance.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mgmt-section">
      <div className="ui-tabs">
        <button
          type="button"
          onClick={() => {
            setMode("single");
            setError("");
            setSuccess("");
          }}
          className={`ui-tab-btn ${mode === "single" ? "active" : ""}`}
        >
          Single Attendance
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("bulk");
            setError("");
            setSuccess("");
          }}
          className={`ui-tab-btn ${mode === "bulk" ? "active" : ""}`}
        >
          Bulk Attendance
        </button>
      </div>

      {error && <div className="ui-feedback-error">{error}</div>}

      {success && <div className="ui-feedback-success">{success}</div>}

      {mode === "single" ? (
        <form onSubmit={handleSingleSubmit} className="mgmt-form-card">
          <h3>Record Single Attendance</h3>
          <div className="mgmt-form-grid">
            <label>
              Enrollment
              <select
                value={enrollmentId}
                onChange={(e) => setEnrollmentId(e.target.value)}
                required
              >
                <option value="">Select student & course...</option>
                {activeEnrollments.map((enr) => (
                  <option key={enr.id} value={enr.id}>
                    {enr.student?.fullName || "Student"} —{" "}
                    {enr.course?.code || "Course"} ({enr.semester})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                max={todayStr}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>
            <label>
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {ATTENDANCE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Notes (Optional)
              <input
                type="text"
                placeholder="Optional note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting || activeEnrollments.length === 0}
            className="ui-btn-primary"
          >
            {submitting ? "Recording..." : "Record Attendance"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleBulkSubmit} className="mgmt-form-card">
          <h3>Record Bulk Attendance</h3>
          <div className="mgmt-form-grid">
            <label>
              Course
              <select
                value={bulkCourseId}
                onChange={(e) => setBulkCourseId(e.target.value)}
                required
              >
                <option value="">Select course...</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                max={todayStr}
                value={bulkDate}
                onChange={(e) => setBulkDate(e.target.value)}
                required
              />
            </label>
          </div>

          {bulkCourseId && bulkEnrollments.length === 0 && (
            <p className="mgmt-helper-note">
              No active enrollments found for this course.
            </p>
          )}

          {bulkEnrollments.length > 0 && (
            <div className="mgmt-bulk-list">
              {bulkEnrollments.map((enr) => (
                <div key={enr.id} className="mgmt-bulk-row">
                  <span>
                    {enr.student?.fullName || "Student"} ({enr.semester})
                  </span>
                  <select
                    value={bulkStatuses[enr.id] || "Present"}
                    onChange={(e) =>
                      setBulkStatuses((prev) => ({
                        ...prev,
                        [enr.id]: e.target.value,
                      }))
                    }
                  >
                    {ATTENDANCE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || bulkEnrollments.length === 0}
            className="ui-btn-primary"
          >
            {submitting ? "Submitting..." : "Submit Bulk Attendance"}
          </button>
        </form>
      )}

      {attendanceRecords.length === 0 ? (
        <div className="ui-empty-state">No attendance records found.</div>
      ) : (
        <div className="instructor-table-wrapper">
          <table className="instructor-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Course</th>
                <th>Date</th>
                <th>Status</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {attendanceRecords.map((rec) => (
                <tr key={rec.id}>
                  <td>{rec.student?.fullName || "Student"}</td>
                  <td>{rec.course?.name || "Course"}</td>
                  <td>
                    {rec.date ? String(rec.date).slice(0, 10) : "-"}
                  </td>
                  <td>{rec.status}</td>
                  <td>{rec.notes || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default AttendanceManagementSection;
