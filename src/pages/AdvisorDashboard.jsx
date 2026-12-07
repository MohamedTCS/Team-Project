import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  ShieldAlert,
  Users,
} from "lucide-react";
import { AnalyticsBarChart } from "../components/charts/AcademicCharts";
import CourseManagementSection from "../components/crud/CourseManagementSection";
import { apiRequest } from "../services/api";
import { getStoredUser } from "../utils/auth";
import "./AdvisorDashboard.css";

const ALERT_STATUS_OPTIONS = ["open", "in_review", "resolved", "dismissed"];

function AdvisorDashboard() {
  const navigate = useNavigate();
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

  const studentAttendanceChartItems = useMemo(
    () =>
      students.slice(0, 6).map((item) => {
        const s = item.student || item;
        const rate = Number(
          item.attendanceRate ?? item.attendance?.attendanceRate ?? 0
        );
        const gpa = item.gpa ?? item.summary?.gpa ?? 0;
        return {
          label: s.fullName || s.name || "Student",
          sublabel: `GPA: ${gpa} • ID: ${s.studentId || "-"}`,
          value: rate,
          color: rate >= 75 ? "#22C55E" : rate >= 50 ? "#F59E0B" : "#EF4444",
        };
      }),
    [students]
  );

  const alertStatusChartItems = useMemo(() => {
    if (alerts.length === 0) return [];
    const counts = { open: 0, in_review: 0, resolved: 0, dismissed: 0 };
    for (const a of alerts) {
      const key = a.status || "open";
      counts[key] = (counts[key] || 0) + 1;
    }
    const total = alerts.length || 1;
    return [
      {
        label: "Open",
        value: counts.open,
        displayValue: `${counts.open}`,
        color: "#EF4444",
      },
      {
        label: "In Review",
        value: counts.in_review,
        displayValue: `${counts.in_review}`,
        color: "#F59E0B",
      },
      {
        label: "Resolved",
        value: counts.resolved,
        displayValue: `${counts.resolved}`,
        color: "#22C55E",
      },
      {
        label: "Dismissed",
        value: counts.dismissed,
        displayValue: `${counts.dismissed}`,
        color: "#64748B",
      },
    ].map((item) => ({ ...item, sublabel: `${Math.round((item.value / total) * 100)}% of total` }));
  }, [alerts]);

  return (
    <div className="advisor-dashboard">
      <div className="dashboard-container">
        <section className="role-hero-banner">
          <div className="role-hero-content">
            <span className="role-hero-eyebrow">Advisor Dashboard</span>
            <h1>Welcome back, {advisorName}!</h1>
            <p>
              Monitor students' academic performance and manage early warning
              alerts.
            </p>
            <button
              type="button"
              className="role-hero-btn"
              onClick={() => navigate("/academic-progress")}
            >
              <span>Progress Overview</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>

        {loading && <div className="ui-loading-banner">Loading dashboard...</div>}

        {error && <div className="ui-feedback-error">{error}</div>}

        {alertMessage && <div className="ui-feedback-success">{alertMessage}</div>}

        {!loading && !error && (
          <>
            <section className="advisor-stats">
              <div className="advisor-stat-card">
                <div className="stat-card-top">
                  <h3>Total Students</h3>
                  <span className="stat-icon stat-icon-blue">
                    <Users size={18} />
                  </span>
                </div>
                <h2>{summary.totalStudents}</h2>
                <p>Assigned Students</p>
              </div>

              <div className="advisor-stat-card">
                <div className="stat-card-top">
                  <h3>Students At Risk</h3>
                  <span className="stat-icon stat-icon-red">
                    <ShieldAlert size={18} />
                  </span>
                </div>
                <h2>{summary.studentsAtRisk}</h2>
                <p>Need Attention</p>
              </div>

              <div className="advisor-stat-card">
                <div className="stat-card-top">
                  <h3>Active Alerts</h3>
                  <span className="stat-icon stat-icon-orange">
                    <Bell size={18} />
                  </span>
                </div>
                <h2>{summary.activeAlerts}</h2>
                <p>Open / In Review</p>
              </div>

              <div className="advisor-stat-card">
                <div className="stat-card-top">
                  <h3>Average Progress</h3>
                  <span className="stat-icon stat-icon-green">
                    <Activity size={18} />
                  </span>
                </div>
                <h2>{summary.averageProgress}%</h2>
                <p>Academic Progress</p>
              </div>
            </section>

            {/* Real Analytics Charts Row */}
            <section className="advisor-charts-grid">
              <div className="advisor-panel">
                <div className="advisor-panel-header">
                  <span className="panel-title-icon">
                    <BarChart3 size={18} />
                  </span>
                  <h2>Student Attendance Rates</h2>
                </div>
                <AnalyticsBarChart
                  items={studentAttendanceChartItems}
                  unit="%"
                  maxValue={100}
                  emptyMessage="No student progress records found."
                />
              </div>

              <div className="advisor-panel">
                <div className="advisor-panel-header">
                  <span className="panel-title-icon">
                    <Bell size={18} />
                  </span>
                  <h2>Alert Status Breakdown</h2>
                </div>
                <AnalyticsBarChart
                  items={alertStatusChartItems}
                  unit=""
                  maxValue={Math.max(alerts.length, 1)}
                  emptyMessage="No alerts recorded yet."
                />
              </div>
            </section>

            <section className="advisor-section advisor-panel">
              <h2>Students Overview</h2>

              {students.length === 0 ? (
                <div className="ui-empty-state">
                  No student progress records found.
                </div>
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

            <section className="advisor-section advisor-panel">
              <div className="advisor-section-header">
                <h2>Academic Alerts</h2>
                <button
                  type="button"
                  onClick={handleEvaluateAlerts}
                  disabled={evaluating}
                  className="ui-btn-primary"
                >
                  <AlertTriangle size={16} />
                  <span>
                    {evaluating ? "Evaluating..." : "Evaluate Student Risks"}
                  </span>
                </button>
              </div>

              {alerts.length === 0 ? (
                <div className="ui-empty-state">No alerts found.</div>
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
                      >
                        <div className="advisor-alert-top">
                          <h3>{alert.title}</h3>
                          <span className="advisor-alert-meta">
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
                            <ul className="advisor-alert-reasons">
                              {alert.reasons.map((r, idx) => (
                                <li key={idx}>{r}</li>
                              ))}
                            </ul>
                          )}

                        <div className="advisor-alert-controls">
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
                          />

                          <button
                            type="button"
                            onClick={() => handleAlertUpdate(alert.id)}
                            disabled={savingAlertId === alert.id}
                            className="ui-btn-primary"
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

        <section className="advisor-section advisor-panel">
          <h2>Course Management</h2>
          <CourseManagementSection />
        </section>

        <footer className="advisor-footer">
          Academic Progress System © 2026
        </footer>
      </div>
    </div>
  );
}

export default AdvisorDashboard;
