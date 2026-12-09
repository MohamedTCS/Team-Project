import { useState } from "react";
import { apiRequest } from "../../services/api";
import {
  getActiveCourseEnrollments,
  getCourseEnrollments,
  getCourseId,
  getUnrecordedCourseEnrollments,
  hasAttendanceForEnrollmentOnDate,
} from "../../utils/instructorRecordFilters";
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
  const [singleCourseId, setSingleCourseId] = useState("");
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
  const [showStudents, setShowStudents] = useState(false);

  const selectedCourseId = mode === "single" ? singleCourseId : bulkCourseId;
  const courseStudents = getCourseEnrollments(enrollments, selectedCourseId);
  const displayedAttendanceRecords = selectedCourseId
    ? attendanceRecords.filter(
        (rec) =>
          getCourseId(rec) === String(selectedCourseId) &&
          rec.studentReference?.status !== "quarantined"
      )
    : [];

  const singleEnrollments = getActiveCourseEnrollments(
    enrollments,
    singleCourseId
  );
  const bulkCourseEnrollments = getActiveCourseEnrollments(
    enrollments,
    bulkCourseId
  );
  const bulkEnrollments = getUnrecordedCourseEnrollments(
    enrollments,
    attendanceRecords,
    bulkCourseId,
    bulkDate
  );
  const bulkAlreadyRecordedCount =
    bulkCourseEnrollments.length - bulkEnrollments.length;
  const singleAttendanceExists = enrollmentId
    ? hasAttendanceForEnrollmentOnDate(attendanceRecords, enrollmentId, date)
    : false;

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
    if (singleAttendanceExists) {
      setError("Attendance is already recorded for this student on this date.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          courseId: singleCourseId,
          enrollmentId,
          date,
          status,
          notes: notes.trim() || undefined,
        }),
      });
      setSuccess("Attendance recorded successfully.");
      setNotes("");
      setEnrollmentId("");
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
    if (bulkCourseEnrollments.length === 0) {
      setError("No active enrollments found for the selected course.");
      return;
    }
    if (bulkEnrollments.length === 0) {
      setError("Attendance is already recorded for every student on this date.");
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
              Course
              <select
                value={singleCourseId}
                onChange={(e) => {
                  setSingleCourseId(e.target.value);
                  setEnrollmentId("");
                  setError("");
                  setSuccess("");
                }}
                required
              >
                <option value="">Select a course first...</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} — {course.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Student
              <select
                value={enrollmentId}
                onChange={(e) => setEnrollmentId(e.target.value)}
                disabled={!singleCourseId}
                required
              >
                <option value="">Select a student...</option>
                {singleEnrollments.map((enr) => (
                  <option key={enr.id} value={enr.id}>
                    {enr.student?.fullName || "Student"} ({enr.semester})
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
            disabled={
              submitting ||
              !singleCourseId ||
              singleEnrollments.length === 0 ||
              singleAttendanceExists
            }
            className="ui-btn-primary"
          >
            {submitting ? "Recording..." : "Record Attendance"}
          </button>
          {singleCourseId && singleEnrollments.length === 0 && (
            <p className="mgmt-helper-note">
              No active students are enrolled in this course.
            </p>
          )}
          {singleAttendanceExists && (
            <p className="mgmt-helper-note">
              Attendance is already recorded for this student on this date.
            </p>
          )}
        </form>
      ) : (
        <form onSubmit={handleBulkSubmit} className="mgmt-form-card">
          <h3>Record Bulk Attendance</h3>
          <div className="mgmt-form-grid">
            <label>
              Course
              <select
                value={bulkCourseId}
                onChange={(e) => {
                  setBulkCourseId(e.target.value);
                  setBulkStatuses({});
                  setError("");
                  setSuccess("");
                }}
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
              {bulkAlreadyRecordedCount > 0
                ? "Attendance is already recorded for all active students on this date."
                : "No active enrollments found for this course."}
            </p>
          )}

          {bulkAlreadyRecordedCount > 0 && bulkEnrollments.length > 0 && (
            <p className="mgmt-helper-note">
              {bulkAlreadyRecordedCount} student(s) already have attendance for
              this date and will be excluded.
            </p>
          )}

          {bulkEnrollments.length > 0 && (
            <div className="mgmt-bulk-list">
              {bulkEnrollments.map((enr) => (
                <div key={enr.id} className="mgmt-bulk-row">
                  <span>
                    {enr.studentReference
                      ? `${enr.studentReference.label} (${enr.studentReference.id})`
                      : `${enr.student?.fullName || "Student"} (${enr.semester})`}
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
            disabled={submitting || !bulkCourseId || bulkEnrollments.length === 0}
            className="ui-btn-primary"
          >
            {submitting ? "Submitting..." : "Submit Bulk Attendance"}
          </button>
        </form>
      )}

      <div className="mgmt-actions-row" style={{ marginBottom: "16px" }}>
        <button
          type="button"
          className="ui-btn-secondary"
          aria-expanded={showStudents}
          onClick={() => setShowStudents((prev) => !prev)}
        >
          {showStudents ? "Hide Students" : "View Students"}
        </button>
      </div>

      {showStudents &&
        (!selectedCourseId ? (
          <div className="ui-empty-state">
            Select a course to view its enrolled students.
          </div>
        ) : courseStudents.length === 0 ? (
          <div className="ui-empty-state">
            No enrolled students found for this course.
          </div>
        ) : (
          <div className="instructor-table-wrapper">
            <table className="instructor-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Student ID</th>
                  <th>Semester</th>
                  <th>Enrollment Status</th>
                  <th>Recorded Sessions</th>
                </tr>
              </thead>
              <tbody>
                {courseStudents.map((enr) => {
                  const studentRecords = displayedAttendanceRecords.filter(
                    (rec) =>
                      String(rec.enrollment?.id ?? rec.enrollment?._id ?? rec.enrollment) ===
                      String(enr.id)
                  );
                  return (
                    <tr key={enr.id}>
                      <td>{enr.student?.fullName || "Student"}</td>
                      <td>{enr.student?.studentId || "-"}</td>
                      <td>{enr.semester || "-"}</td>
                      <td>{enr.status}</td>
                      <td>{studentRecords.length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
    </div>
  );
}

export default AttendanceManagementSection;
