import { useState } from "react";
import { apiRequest } from "../../services/api";

/**
 * Instructor-only grade creation (POST /api/grades) and editing (PATCH /api/grades/:id).
 */
function GradeManagementSection({ grades = [], enrollments = [], onRefresh }) {
  const [enrollmentId, setEnrollmentId] = useState("");
  const [assignments, setAssignments] = useState("");
  const [midterm, setMidterm] = useState("");
  const [finalScore, setFinalScore] = useState("");
  const [editingGrade, setEditingGrade] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const gradedEnrollmentIds = new Set(
    grades.map((g) => String(g.enrollment?.id || g.enrollment || ""))
  );
  const ungradedEnrollments = enrollments.filter(
    (e) => e.status !== "dropped" && !gradedEnrollmentIds.has(String(e.id))
  );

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
      await apiRequest("/api/grades", {
        method: "POST",
        body: JSON.stringify({
          enrollmentId,
          assignments: Number(assignments),
          midterm: Number(midterm),
          final: Number(finalScore),
        }),
      });
      setSuccess("Grade created successfully.");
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
    setEditingGrade({
      id: g.id,
      studentName: g.student?.fullName || "Student",
      courseName: g.course?.name || "Course",
      assignments: String(g.assignments ?? 0),
      midterm: String(g.midterm ?? 0),
      final: String(g.final ?? 0),
    });
    setError("");
    setSuccess("");
  };

  const handleUpdateGrade = async (e) => {
    e.preventDefault();
    if (!editingGrade) return;
    setError("");
    setSuccess("");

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
      await apiRequest(`/api/grades/${editingGrade.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          assignments: Number(editingGrade.assignments),
          midterm: Number(editingGrade.midterm),
          final: Number(editingGrade.final),
        }),
      });
      setSuccess("Grade updated successfully.");
      setEditingGrade(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || "Failed to update grade.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ marginTop: "16px" }}>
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

      {editingGrade ? (
        <form
          onSubmit={handleUpdateGrade}
          style={{
            background: "#f8fafc",
            padding: "16px",
            borderRadius: "10px",
            marginBottom: "20px",
            border: "1px solid #e2e8f0",
          }}
        >
          <h3 style={{ marginTop: 0 }}>
            Edit Grade — {editingGrade.studentName} ({editingGrade.courseName})
          </h3>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
              />
            </label>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                border: "none",
                background: "#1d4ed8",
                color: "#fff",
                cursor: "pointer",
              }}
            >
              {submitting ? "Saving..." : "Save Grade"}
            </button>
            <button
              type="button"
              onClick={() => setEditingGrade(null)}
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                background: "#fff",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleCreateGrade}
          style={{
            background: "#f8fafc",
            padding: "16px",
            borderRadius: "10px",
            marginBottom: "20px",
            border: "1px solid #e2e8f0",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Add Student Grade</h3>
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
                {ungradedEnrollments.map((enr) => (
                  <option key={enr.id} value={enr.id}>
                    {enr.student?.fullName || "Student"} — {enr.course?.code || "Course"} ({enr.semester})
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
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
                style={{ width: "100%", padding: "8px", marginTop: "4px" }}
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting || ungradedEnrollments.length === 0}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "none",
              background: "#1d4ed8",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            {submitting ? "Submitting..." : "Add Grade"}
          </button>
          {ungradedEnrollments.length === 0 && (
            <p style={{ marginTop: "8px", fontSize: "0.9rem", color: "#64748b" }}>
              No ungraded active enrollments available.
            </p>
          )}
        </form>
      )}

      {grades.length === 0 ? (
        <p>No grade records found.</p>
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
              {grades.map((g) => (
                <tr key={g.id}>
                  <td>{g.student?.fullName || "Student"}</td>
                  <td>{g.course?.name || "Course"}</td>
                  <td>{g.assignments}</td>
                  <td>{g.midterm}</td>
                  <td>{g.final}</td>
                  <td>{g.total}%</td>
                  <td>
                    <span className="instructor-grade">{g.grade}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => startEdit(g)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: "6px",
                        border: "1px solid #1d4ed8",
                        background: "#fff",
                        color: "#1d4ed8",
                        cursor: "pointer",
                      }}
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
