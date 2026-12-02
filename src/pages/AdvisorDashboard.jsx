import { useState, useEffect } from "react";
import CourseManagementSection from "../components/crud/CourseManagementSection";
import { apiRequest } from "../services/api";
import { getStoredUser } from "../utils/auth";
import "./AdvisorDashboard.css";

const ALERT_STATUS_OPTIONS = ["open", "in_review", "resolved", "dismissed"];

function AdvisorDashboard() {
  const storedUser = getStoredUser();
  const advisorName = storedUser?.fullName || "Advisor";

  const [summary, setSummary] = useState({
    totalStudents: 0,
    studentsAtRisk: 0,
    activeAlerts: 0,
    averageProgress: 0,
  });
  const [students, setStudents] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [alertDrafts, setAlertDrafts] = useState({});
  const [savingAlertId, setSavingAlertId] = useState(null);
  const [alertMessage, setAlertMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [evaluating, setEvaluating] = useState(false);

  const applyAdvisorData = (overviewData, alertsData) => {
    const studentsList = overviewData?.students || [];
    const alertList = alertsData?.alerts || [];
    const activeAlertsList = alertList.filter(
      (a) => a.status === "open" || a.status === "in_review"
    );
    const activeRiskIds = new Set(
      activeAlertsList
        .map((a) => String(a.student?.id || a.student || ""))
        .filter(Boolean)
    );

    setSummary({
      totalStudents: overviewData?.totalStudents ?? studentsList.length,
      studentsAtRisk: activeRiskIds.size,
      activeAlerts: activeAlertsList.length,
      averageProgress: overviewData?.averageProgress ?? 0,
    });
    setStudents(studentsList);
    setAlerts(alertList);

    const drafts = {};
    for (const a of alertList) {
      drafts[a.id] = {
        status: a.status || "open",
        advisorNotes: a.advisorNotes || "",
      };
    }
    setAlertDrafts(drafts);
    setError("");
  };

  const loadAdvisorData = async () => {
    try {
      const [overviewData, alertsData] = await Promise.all([
        apiRequest("/api/progress/overview"),
        apiRequest("/api/alerts"),
      ]);
      applyAdvisorData(overviewData, alertsData);
    } catch (err) {
      setError(err.message || "Failed to load advisor dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/progress/overview"),
      apiRequest("/api/alerts"),
    ])
      .then(([overviewData, alertsData]) => {
        if (!active) return;
        applyAdvisorData(overviewData, alertsData);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load advisor dashboard data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleEvaluateAlerts = async () => {
    setEvaluating(true);
    setAlertMessage("");
    try {
      await apiRequest("/api/alerts/evaluate", { method: "POST" });
      setAlertMessage("Student risk evaluation completed.");
      await loadAdvisorData();
    } catch (err) {
      setError(err.message || "Failed to evaluate student alerts.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleAlertUpdate = async (alertId) => {
    const draft = alertDrafts[alertId];
    if (!draft) return;

    setSavingAlertId(alertId);
    setError("");
    setAlertMessage("");
    try {
      await apiRequest(`/api/alerts/${alertId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: draft.status,
          advisorNotes: draft.advisorNotes,
        }),
      });
      setAlertMessage("Alert updated successfully.");
      await loadAdvisorData();
    } catch (err) {
      setError(err.message || "Failed to update alert.");
    } finally {
      setSavingAlertId(null);
    }
  };

  return (
    <div className="advisor-dashboard">
      <header className="advisor-header">
        <div>
          <h2>Academic Progress</h2>
          <p>Advisor Dashboard</p>
        </div>

        <div className="advisor-info">
          <div className="advisor-avatar">
            {advisorName.charAt(0).toUpperCase()}
          </div>
          <span>{advisorName}</span>
        </div>
      </header>

      <section className="advisor-welcome">
        <h1>Welcome back, {advisorName}!</h1>
        <p>
          Monitor students' academic performance and manage early warning
          alerts.
        </p>
      </section>

      {loading && <p style={{ textAlign: "center" }}>Loading dashboard...</p>}

      {error && (
        <div
          style={{
            margin: "16px 0",
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#fee2e2",
            color: "#991b1b",
          }}
        >
          {error}
        </div>
      )}

      {alertMessage && (
        <div
          style={{
            margin: "16px 0",
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#dcfce7",
            color: "#166534",
          }}
        >
          {alertMessage}
        </div>
      )}

      {!loading && !error && (
        <>
          <section className="advisor-stats">
            <div className="advisor-stat-card">
              <h3>Total Students</h3>
              <h2>{summary.totalStudents}</h2>
              <p>Assigned Students</p>
            </div>

            <div className="advisor-stat-card">
              <h3>Students At Risk</h3>
              <h2>{summary.studentsAtRisk}</h2>
              <p>Need Attention</p>
            </div>

            <div className="advisor-stat-card">
              <h3>Active Alerts</h3>
              <h2>{summary.activeAlerts}</h2>
              <p>Open / In Review</p>
            </div>

            <div className="advisor-stat-card">
              <h3>Average Progress</h3>
              <h2>{summary.averageProgress}%</h2>
              <p>Academic Progress</p>
            </div>
          </section>

          <section className="advisor-section">
            <h2>Students Overview</h2>

            {students.length === 0 ? (
              <p>No student progress records found.</p>
            ) : (
              <div className="advisor-table-wrapper">
                <table className="advisor-table">
                  <thead>
                    <tr>
                      <th>Student Name</th>
                      <th>Student ID</th>
                      <th>GPA</th>
                      <th>Attendance</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {students.map((item) => {
                      const s = item.student || item;
                      const studentIdStr = String(s.id || item.id || "");
                      const isAtRisk = alerts.some(
                        (a) =>
                          (a.status === "open" || a.status === "in_review") &&
                          String(a.student?.id || a.student || "") ===
                            studentIdStr
                      );
                      return (
                        <tr key={studentIdStr}>
                          <td>{s.fullName || s.name || "Student"}</td>
                          <td>{s.studentId || "-"}</td>
                          <td>{item.gpa ?? item.summary?.gpa ?? 0}</td>
                          <td>
                            {item.attendanceRate ??
                              item.attendance?.attendanceRate ??
                              0}
                            %
                          </td>
                          <td>
                            <span
                              className={`advisor-status ${
                                isAtRisk ? "risk" : "good"
                              }`}
                            >
                              {isAtRisk ? "At Risk" : "Good"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="advisor-section">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              <h2>Academic Alerts</h2>
              <button
                type="button"
                onClick={handleEvaluateAlerts}
                disabled={evaluating}
                style={{
                  padding: "8px 14px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#1d4ed8",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {evaluating ? "Evaluating..." : "Evaluate Student Risks"}
              </button>
            </div>

            {alerts.length === 0 ? (
              <p>No alerts found.</p>
            ) : (
              <div className="advisor-alerts">
                {alerts.map((alert) => {
                  const draft = alertDrafts[alert.id] || {
                    status: alert.status || "open",
                    advisorNotes: alert.advisorNotes || "",
                  };
                  return (
                    <div
                      className={`advisor-alert ${alert.severity || "warning"}`}
                      key={alert.id}
                      style={{ flexDirection: "column", alignItems: "stretch" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "8px",
                        }}
                      >
                        <h3>{alert.title}</h3>
                        <span>
                          <strong>Status:</strong> {alert.status} |{" "}
                          <strong>Risk:</strong> {alert.riskType} |{" "}
                          <strong>Semester:</strong> {alert.semester}
                        </span>
                      </div>

                      <p>
                        <strong>Student:</strong>{" "}
                        {alert.student?.fullName || "Student"}{" "}
                        {alert.student?.studentId
                          ? `(${alert.student.studentId})`
                          : ""}
                      </p>
                      <p>{alert.message}</p>

                      {Array.isArray(alert.reasons) &&
                        alert.reasons.length > 0 && (
                          <ul style={{ margin: "6px 0", paddingLeft: "20px" }}>
                            {alert.reasons.map((r, idx) => (
                              <li key={idx}>{r}</li>
                            ))}
                          </ul>
                        )}

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "minmax(160px, 220px) 1fr auto",
                          gap: "10px",
                          marginTop: "10px",
                          alignItems: "center",
                        }}
                      >
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setAlertDrafts((prev) => ({
                              ...prev,
                              [alert.id]: {
                                ...draft,
                                status: e.target.value,
                              },
                            }))
                          }
                          style={{ padding: "8px", borderRadius: "6px" }}
                        >
                          {ALERT_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          placeholder="Advisor notes..."
                          value={draft.advisorNotes}
                          onChange={(e) =>
                            setAlertDrafts((prev) => ({
                              ...prev,
                              [alert.id]: {
                                ...draft,
                                advisorNotes: e.target.value,
                              },
                            }))
                          }
                          style={{ padding: "8px", borderRadius: "6px" }}
                        />

                        <button
                          type="button"
                          onClick={() => handleAlertUpdate(alert.id)}
                          disabled={savingAlertId === alert.id}
                          style={{
                            padding: "8px 14px",
                            borderRadius: "6px",
                            border: "none",
                            background: "#1d4ed8",
                            color: "#fff",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          {savingAlertId === alert.id
                            ? "Saving..."
                            : "Update Alert"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <section className="advisor-section">
        <h2>Course Management</h2>
        <CourseManagementSection />
      </section>

      <footer className="advisor-footer">
        Academic Progress System © 2026
      </footer>
    </div>
  );
}

export default AdvisorDashboard;
