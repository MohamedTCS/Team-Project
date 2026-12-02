import { useState, useEffect } from "react";
import { apiRequest } from "../services/api";
import "./GradesDisplay.css";

function GradesDisplay() {
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/api/grades")
      .then((data) => {
        if (!active) return;
        const normalized = (data?.grades || []).map((g) => ({
          id: g.id,
          course: g.course?.name || "Course",
          code: g.course?.code || "-",
          assignments: g.assignments ?? 0,
          midterm: g.midterm ?? 0,
          final: g.final ?? 0,
          total: g.total ?? 0,
          grade: g.grade || "-",
        }));
        setGrades(normalized);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load grades.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const averageScore =
    grades.length === 0
      ? "0.0"
      : (
          grades.reduce((sum, item) => sum + item.total, 0) / grades.length
        ).toFixed(1);

  return (
    <div className="grades-page">
      <div className="grades-header">
        <h1>My Grades</h1>
        <p>View your academic grades and results</p>
      </div>

      {loading && <p style={{ textAlign: "center" }}>Loading grades...</p>}

      {error && (
        <div
          style={{
            maxWidth: "800px",
            margin: "0 auto 20px",
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#fee2e2",
            color: "#991b1b",
            textAlign: "center",
          }}
        >
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="grades-summary">
            <div className="grade-summary-card">
              <h3>Total Courses</h3>
              <h2>{grades.length}</h2>
            </div>

            <div className="grade-summary-card">
              <h3>Average Score</h3>
              <h2>{averageScore}%</h2>
            </div>

            <div className="grade-summary-card">
              <h3>Passed Courses</h3>
              <h2>{grades.filter((item) => item.total >= 50).length}</h2>
            </div>
          </div>

          <div className="grades-table-container">
            <h2>Course Results</h2>

            {grades.length === 0 ? (
              <p>No grade records found.</p>
            ) : (
              <table className="grades-table">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Code</th>
                    <th>Assignments</th>
                    <th>Midterm</th>
                    <th>Final</th>
                    <th>Total</th>
                    <th>Grade</th>
                  </tr>
                </thead>

                <tbody>
                  {grades.map((item) => (
                    <tr key={item.id}>
                      <td>{item.course}</td>
                      <td>{item.code}</td>
                      <td>{item.assignments}</td>
                      <td>{item.midterm}</td>
                      <td>{item.final}</td>
                      <td>{item.total}%</td>
                      <td>
                        <span className="grade-badge">{item.grade}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default GradesDisplay;
