import { useState } from "react";
import { apiRequest } from "../../services/api";
import {
  getCourseId,
  getUngradedCourseEnrollments,
} from "../../utils/instructorRecordFilters";
import { getGradePresentation } from "../../utils/gradePresentation";
import "./ManagementSection.css";

function getGradeSaveFeedback(action, riskEvaluation) {
  const saved = `Grade ${action} successfully.`;
  if (riskEvaluation?.status === "skipped") {
    return `${saved} Alert evaluation was skipped because the student reference is unresolved.`;
  }
  if (riskEvaluation?.status === "failed") {
    return `${saved} Academic risk evaluation failed: ${
      riskEvaluation.message || "Please ask an advisor to evaluate risks."
    }`;
  }
  if (riskEvaluation?.outcome === "created") {
    return `${saved} An academic alert was generated.`;
  }
  if (riskEvaluation?.outcome === "updated") {
    return `${saved} The existing academic alert was updated.`;
  }
  if (riskEvaluation?.outcome === "resolved") {
    return `${saved} The resolved risk alert was updated.`;
  }
  if (!riskEvaluation) {
    return `${saved} Risk-evaluation status was not returned.`;
  }
  return `${saved} Academic risks were evaluated.`;
}

/**
 * Instructor-only grade creation (POST /api/grades) and editing (PATCH /api/grades/:id).
 */
function GradeManagementSection({
  grades = [],
  enrollments = [],
  courses = [],
  onRefresh,
}) {
  const [courseId, setCourseId] = useState("");
  const [enrollmentId, setEnrollmentId] = useState("");
  const [assignments, setAssignments] = useState("");
  const [midterm, setMidterm] = useState("");
  const [finalScore, setFinalScore] = useState("");
  const [editingGrade, setEditingGrade] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [warning, setWarning] = useState("");

  const ungradedEnrollments = getUngradedCourseEnrollments(
    enrollments,
    grades,
    courseId
  );
  const displayedGrades = courseId
    ? grades.filter(
        (grade) =>
          getCourseId(grade) === String(courseId) &&
          grade.studentReference?.status !== "quarantined"
      )
    : [];

  const validateScores = (a, m, f) => {
    const nums = [Number(a), Number(m), Number(f)];
    if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) {
      return "Each score (Assignments, Midterm, Final) must be between 0 and 100.";
    }
    if (nums[0] + nums[1] + nums[2] > 100) {
      return "The sum of Assignments, Midterm, and Final cannot exceed 100.";
    }
    return null;
  };

  const handleCreateGrade = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setWarning("");

    if (!enrollmentId) {
      setError("Please select a student enrollment.");
      return;
    }

    const validationError = validateScores(assignments, midterm, finalScore);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiRequest("/api/grades", {
        method: "POST",
        body: JSON.stringify({
          courseId,
          enrollmentId,
          assignments: Number(assignments),
          midterm: Number(midterm),
          final: Number(finalScore),
        }),
      });
      const feedback = getGradeSaveFeedback(
        "created",
        result?.riskEvaluation
      );
      if (result?.riskEvaluation?.status === "failed") {
        setError(feedback);
      } else if (
        !result?.riskEvaluation ||
        result.riskEvaluation.status === "skipped"
      ) {
        setWarning(feedback);
      } else {
        setSuccess(feedback);
      }
      setEnrollmentId("");
      setAssignments("");
      setMidterm("");
      setFinalScore("");
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || "Failed to create grade.");
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (g) => {
    setCourseId(getCourseId(g));
    setEditingGrade({
      id: g.id,
      studentName: g.studentReference
        ? `${g.studentReference.label} (${g.studentReference.id})`
        : g.student?.fullName || "Student",
      courseName: g.course?.name || "Course",
      assignments: String(g.assignments ?? 0),
      midterm: String(g.midterm ?? 0),
      final: String(g.final ?? 0),
    });
    setError("");
    setSuccess("");
    setWarning("");
  };

  const handleUpdateGrade = async (e) => {
    e.preventDefault();
    if (!editingGrade) return;
    setError("");
    setSuccess("");
    setWarning("");

    const validationError = validateScores(
      editingGrade.assignments,
      editingGrade.midterm,
      editingGrade.final
    );
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiRequest(`/api/grades/${editingGrade.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          assignments: Number(editingGrade.assignments),
          midterm: Number(editingGrade.midterm),
          final: Number(editingGrade.final),
        }),
      });
      const feedback = getGradeSaveFeedback(
        "updated",
        result?.riskEvaluation
      );
      if (result?.riskEvaluation?.status === "failed") {
        setError(feedback);
      } else if (
        !result?.riskEvaluation ||
        result.riskEvaluation.status === "skipped"
      ) {
        setWarning(feedback);
      } else {
        setSuccess(feedback);
      }
      setEditingGrade(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || "Failed to update grade.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mgmt-section">
      {error && <div className="ui-feedback-error">{error}</div>}

      {success && <div className="ui-feedback-success">{success}</div>}
      {warning && <div className="ui-feedback-warning">{warning}</div>}

      {editingGrade ? (
        <form onSubmit={handleUpdateGrade} className="mgmt-form-card">
          <h3>
            Edit Grade — {editingGrade.studentName} ({editingGrade.courseName})
          </h3>
          <div className="mgmt-form-grid">
            <label>
              Assignments
              <input
                type="number"
                min="0"
                max="100"
                value={editingGrade.assignments}
                onChange={(e) =>
                  setEditingGrade({ ...editingGrade, assignments: e.target.value })
                }
                required
              />
            </label>
            <label>
              Midterm
              <input
                type="number"
                min="0"
                max="100"
                value={editingGrade.midterm}
                onChange={(e) =>
                  setEditingGrade({ ...editingGrade, midterm: e.target.value })
                }
                required
              />
            </label>
            <label>
              Final
              <input
                type="number"
                min="0"
                max="100"
                value={editingGrade.final}
                onChange={(e) =>
                  setEditingGrade({ ...editingGrade, final: e.target.value })
                }
                required
              />
            </label>
          </div>
          <div className="mgmt-actions-row">
            <button
              type="submit"
              disabled={submitting}
              className="ui-btn-primary"
            >
              {submitting ? "Saving..." : "Save Grade"}
            </button>
            <button
              type="button"
              onClick={() => setEditingGrade(null)}
              className="ui-btn-secondary"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleCreateGrade} className="mgmt-form-card">
          <h3>Add Student Grade</h3>
          <div className="mgmt-form-grid">
            <label>
              Course
              <select
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setEnrollmentId("");
                  setError("");
                  setSuccess("");
                  setWarning("");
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
                disabled={!courseId}
                required
              >
                <option value="">Select a student...</option>
                {ungradedEnrollments.map((enr) => (
                  <option key={enr.id} value={enr.id}>
                    {enr.student?.fullName || "Student"} ({enr.semester})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assignments
              <input
                type="number"
                min="0"
                max="100"
                placeholder="0 - 100"
                value={assignments}
                onChange={(e) => setAssignments(e.target.value)}
                required
              />
            </label>
            <label>
              Midterm
              <input
                type="number"
                min="0"
                max="100"
                placeholder="0 - 100"
                value={midterm}
                onChange={(e) => setMidterm(e.target.value)}
                required
              />
            </label>
            <label>
              Final
              <input
                type="number"
                min="0"
                max="100"
                placeholder="0 - 100"
                value={finalScore}
                onChange={(e) => setFinalScore(e.target.value)}
                required
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={
              submitting || !courseId || ungradedEnrollments.length === 0
            }
            className="ui-btn-primary"
          >
            {submitting ? "Submitting..." : "Add Grade"}
          </button>
          {courseId && ungradedEnrollments.length === 0 && (
            <p className="mgmt-helper-note">
              No ungraded enrollments are available for this course.
            </p>
          )}
        </form>
      )}

      {displayedGrades.length === 0 ? (
        <div className="ui-empty-state">
          {courseId
            ? "No grade records found for this course."
            : "Select a course to view its grade records."}
        </div>
      ) : (
        <div className="instructor-table-wrapper">
          <table className="instructor-table">
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Course</th>
                <th>Assignments</th>
                <th>Midterm</th>
                <th>Final</th>
                <th>Total</th>
                <th>Grade</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {displayedGrades.map((g) => (
                <tr key={g.id}>
                  <td>
                    {g.studentReference
                      ? `${g.studentReference.label} (${g.studentReference.id})`
                      : g.student?.fullName || "Student"}
                  </td>
                  <td>{g.course?.name || "Course"}</td>
                  <td>{g.assignments}</td>
                  <td>{g.midterm}</td>
                  <td>{g.final}</td>
                  <td>{g.total}%</td>
                  <td>
                    <span
                      className={`instructor-grade grade-indicator ${
                        getGradePresentation(g.grade)?.className || ""
                      }`}
                    >
                      {g.grade}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => startEdit(g)}
                      disabled={Boolean(g.studentReference)}
                      className="ui-btn-outline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default GradeManagementSection;
