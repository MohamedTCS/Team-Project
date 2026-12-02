import { useState } from "react";
import { apiRequest } from "../../services/api";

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
    <div style={{ marginTop: "16px" }}>
      <div style={{ display: "flex", gap: "10px", marginBottom: "16px" }}>
        <button
          type="button"
          onClick={() => {
            setMode("single");
            setError("");
            setSuccess("");
          }}
          style={{
            padding: "8px 14px",
            borderRadius: "8px",
            border: "1px solid #1d4ed8",
            background: mode === "single" ? "#1d4ed8" : "#fff",
            color: mode === "single" ? "#fff" : "#1d4ed8",
            fontWeight: 600,
            cursor: "pointer",
          }}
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
          style={{
            padding: "8px 14px",
            borderRadius: "8px",
            border: "1px solid #1d4ed8",
            background: mode === "bulk" ? "#1d4ed8" : "#fff",
            color: mode === "bulk" ? "#fff" : "#1d4ed8",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Bulk Attendance
        </button>
      </div>

      {error && (
        <div
          style={{
            marginBottom: "12px",
            padding: "10px 14px",
            borderRadius: "8px",
            background: "#fee2e2",
            color: "#991b1b",
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            marginBottom: "12px",
            padding: "10px 14px",
            borderRadius: "8px",
            background: "#dcfce7",
            color: "#166534",
          }}
        >
          {success}
        </div>
      )}

      {mode === "single" ? (
        <form
          onSubmit={handleSingleSubmit}
          style={{
            background: "#f8fafc",
            padding: "16px",
            borderRadius: "10px",
            marginBottom: "20px",
            border: "1px solid #e2e8f0",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Record Single Attendance</h3>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <label>
              Enrollment
              <select
                value={enrollmentId}
                onChange={(e) => setEnrollmentId(e.target.value)}
                required
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
              />
            </label>
            <label>
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting || activeEnrollments.length === 0}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "none",
              background: "#1d4ed8",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            {submitting ? "Recording..." : "Record Attendance"}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleBulkSubmit}
          style={{
            background: "#f8fafc",
            padding: "16px",
            borderRadius: "10px",
            marginBottom: "20px",
            border: "1px solid #e2e8f0",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Record Bulk Attendance</h3>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <label>
              Course
              <select
                value={bulkCourseId}
                onChange={(e) => setBulkCourseId(e.target.value)}
                required
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
              />
            </label>
          </div>

          {bulkCourseId && bulkEnrollments.length === 0 && (
            <p style={{ color: "#64748b" }}>
              No active enrollments found for this course.
            </p>
          )}

          {bulkEnrollments.length > 0 && (
            <div style={{ marginBottom: "12px" }}>
              {bulkEnrollments.map((enr) => (
                <div
                  key={enr.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 0",
                    borderBottom: "1px solid #e2e8f0",
                  }}
                >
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
                    style={{ padding: "6px 10px" }}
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
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "none",
              background: "#1d4ed8",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            {submitting ? "Submitting..." : "Submit Bulk Attendance"}
          </button>
        </form>
      )}

      {attendanceRecords.length === 0 ? (
        <p>No attendance records found.</p>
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
