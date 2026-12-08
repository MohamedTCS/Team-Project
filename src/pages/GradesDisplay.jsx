import { useState, useEffect, useMemo } from "react";
import { Award, BarChart3, BookOpen, CheckCircle2 } from "lucide-react";
import { AnalyticsBarChart } from "../components/charts/AcademicCharts";
import { apiRequest } from "../services/api";
import { getGradePresentation } from "../utils/gradePresentation";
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

  const gradeChartItems = useMemo(
    () =>
      grades.map((item) => ({
        label: `${item.course} (${item.code})`,
        sublabel: `Grade: ${item.grade}`,
        value: Number(item.total || 0),
        color: getGradePresentation(item.grade)?.color || "#64748B",
      })),
    [grades]
  );

  return (
    <div className="grades-page">
      <div className="grades-header">
        <h1>My Grades</h1>
        <p>View your academic grades and results</p>
      </div>

      {loading && <div className="ui-loading-banner">Loading grades...</div>}

      {error && <div className="ui-feedback-error">{error}</div>}

      {!loading && !error && (
        <>
          <div className="grades-summary">
            <div className="grade-summary-card">
              <div className="grade-card-top">
                <h3>Total Courses</h3>
                <span className="grade-card-icon blue">
                  <BookOpen size={18} />
                </span>
              </div>
              <h2>{grades.length}</h2>
            </div>

            <div className="grade-summary-card">
              <div className="grade-card-top">
                <h3>Average Score</h3>
                <span className="grade-card-icon purple">
                  <Award size={18} />
                </span>
              </div>
              <h2>{averageScore}%</h2>
            </div>

            <div className="grade-summary-card">
              <div className="grade-card-top">
                <h3>Passed Courses</h3>
                <span className="grade-card-icon green">
                  <CheckCircle2 size={18} />
                </span>
              </div>
              <h2>{grades.filter((item) => item.total >= 50).length}</h2>
            </div>
          </div>

          {grades.length > 0 && (
            <div className="grades-chart-panel">
              <div className="grades-panel-title-row">
                <span className="panel-title-icon">
                  <BarChart3 size={18} />
                </span>
                <h2>Course Scores Overview</h2>
              </div>
              <AnalyticsBarChart
                items={gradeChartItems}
                unit="%"
                maxValue={100}
                emptyMessage="No grade records found."
              />
            </div>
          )}

          <div className="grades-table-container">
            <h2>Course Results</h2>

            {grades.length === 0 ? (
              <div className="ui-empty-state">No grade records found.</div>
            ) : (
              <div className="grades-table-scroll">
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
                          <span
                            className={`grade-badge grade-indicator ${
                              getGradePresentation(item.grade)?.className || ""
                            }`}
                          >
                            {item.grade}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default GradesDisplay;
