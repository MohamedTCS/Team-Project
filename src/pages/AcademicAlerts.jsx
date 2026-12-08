import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight } from "lucide-react";
import { apiRequest } from "../services/api";
import { getAdvisorAlertNotes } from "../utils/alertDetailNotes";
import "./AcademicAlerts.css";

const RISK_FACTOR_LABELS = {
  LOW_GPA: "Low GPA",
  LOW_AVERAGE_SCORE: "Low average score",
  FAILING_COURSE: "Failing course",
  LOW_ATTENDANCE: "Low attendance",
};

function formatDate(value) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString();
}

function getStudentLabel(alert) {
  if (alert.studentReference) {
    return `${alert.studentReference.label} (${alert.studentReference.id})`;
  }
  return alert.student?.fullName || "Student";
}

function AlertMetrics({ metrics = {} }) {
  const rows = [
    ["GPA", metrics.gpa, ""],
    ["Average score", metrics.averageScore, "%"],
    ["Attendance rate", metrics.attendanceRate, "%"],
    ["Failing courses", metrics.failingCourses, ""],
  ].filter(([, value]) => value !== undefined && value !== null);

  if (rows.length === 0) return null;

  return (
    <dl className="academic-alert-metrics">
      {rows.map(([label, value, suffix]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}{suffix}</dd>
        </div>
      ))}
    </dl>
  );
}

function formatRiskFactor(code) {
  return (
    RISK_FACTOR_LABELS[code] ||
    String(code || "Risk factor").replaceAll("_", " ")
  );
}

function AdvisorNotes({ alert }) {
  const { note, comments, isEmpty } = getAdvisorAlertNotes(alert);

  return (
    <section className="academic-alert-section">
      <h3>Advisor notes &amp; comments</h3>
      {isEmpty ? (
        <div className="ui-empty-state">
          No advisor notes or comments have been recorded for this alert.
        </div>
      ) : (
        <div className="academic-alert-notes">
          {note && (
            <article className="academic-alert-note">
              <h4>Advisor note</h4>
              <p>{note.text}</p>
              <p className="academic-alert-note-meta">
                {note.author ? `By ${note.author}` : "Author not recorded"}
                {" · "}
                {note.date ? formatDate(note.date) : "Date not recorded"}
              </p>
            </article>
          )}
          {comments.map((comment, index) => (
            <article
              className="academic-alert-note"
              key={`${comment.action}-${comment.date || index}-${index}`}
            >
              <h4>{formatRiskFactor(comment.action)}</h4>
              <p>{comment.text}</p>
              <p className="academic-alert-note-meta">
                {comment.author
                  ? `By ${comment.author}`
                  : "Author not available"}
                {" · "}
                {comment.date ? formatDate(comment.date) : "Date not available"}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function AcademicAlerts() {
  const { alertId } = useParams();
  const requestKey = alertId || "list";
  const [response, setResponse] = useState({
    key: null,
    loading: true,
    error: "",
    alerts: [],
    alert: null,
  });

  useEffect(() => {
    let active = true;
    const loadAlerts = async () => {
      try {
        const data = alertId
          ? await apiRequest(`/api/alerts/${encodeURIComponent(alertId)}`)
          : await apiRequest("/api/alerts");
        if (!active) return;
        setResponse({
          key: requestKey,
          loading: false,
          error: "",
          alerts: data?.alerts || [],
          alert: data?.alert || null,
        });
      } catch (err) {
        if (!active) return;
        setResponse({
          key: requestKey,
          loading: false,
          error: err.message || "Failed to load academic alerts.",
          alerts: [],
          alert: null,
        });
      }
    };

    void loadAlerts();

    return () => {
      active = false;
    };
  }, [alertId, requestKey]);

  const responseIsCurrent = response.key === requestKey;
  const loading = !responseIsCurrent || response.loading;
  const error = responseIsCurrent ? response.error : "";
  const alerts = responseIsCurrent ? response.alerts : [];
  const alert = responseIsCurrent ? response.alert : null;
  const riskFactorDetails = new Map(
    (Array.isArray(alert?.riskFactorDetails) ? alert.riskFactorDetails : []).map(
      (item) => [item.code, item.description]
    )
  );

  return (
    <div className="academic-alerts-page">
      <header className="academic-alerts-header">
        <h1>{alertId ? "Academic Alert Details" : "Academic Alerts"}</h1>
        <p>
          {alertId
            ? "Review the alert assessment and related academic information."
            : "View current and historical student announcements."}
        </p>
      </header>

      {loading && <div className="ui-loading-banner">Loading alerts...</div>}
      {error && <div className="ui-feedback-error">{error}</div>}

      {!loading && !error && alertId && alert && (
        <article className={`academic-alert-detail ${alert.severity || "warning"}`}>
          <div className="academic-alert-detail-heading">
            <span className="academic-alert-icon">
              <AlertTriangle size={20} />
            </span>
            <div>
              <p className="academic-alert-eyebrow">
                {alert.riskType?.replaceAll("_", " ") || "Academic alert"}
              </p>
              <h2>{alert.title}</h2>
            </div>
          </div>

          <p className="academic-alert-description">{alert.message}</p>

          <dl className="academic-alert-fields">
            <div><dt>Status</dt><dd>{alert.status || "open"}</dd></div>
            <div><dt>Risk type</dt><dd>{alert.riskType || "Not specified"}</dd></div>
            <div><dt>Semester</dt><dd>{alert.semester || "All semesters"}</dd></div>
            <div><dt>Severity</dt><dd>{alert.severity || "warning"}</dd></div>
            <div><dt>Student</dt><dd>{getStudentLabel(alert)}</dd></div>
            <div><dt>Created</dt><dd>{formatDate(alert.createdAt)}</dd></div>
            <div><dt>Last updated</dt><dd>{formatDate(alert.updatedAt)}</dd></div>
          </dl>

          {alert.studentReference && (
            <p className="academic-alert-quarantine-note">
              This alert references an unresolved student and is read-only.
            </p>
          )}

          {Array.isArray(alert.reasons) && alert.reasons.length > 0 && (
            <section className="academic-alert-section">
              <h3>Risk factors</h3>
              <ul className="academic-alert-risk-factors">
                {alert.reasons.map((reason) => (
                  <li key={reason}>
                    <strong>{formatRiskFactor(reason)}</strong>
                    <p>
                      {riskFactorDetails.get(reason) ||
                        "No detailed explanation was recorded for this factor."}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="academic-alert-data-note">
                Explanations use the saved assessment metrics and current
                configured thresholds; historical threshold values are not
                stored with alerts.
              </p>
            </section>
          )}

          <section className="academic-alert-section">
            <h3>Related courses</h3>
            {!alert.courseDetailsAvailable ? (
              <div className="ui-empty-state">
                Course details are unavailable for this alert.
              </div>
            ) : Array.isArray(alert.affectedCourses) &&
              alert.affectedCourses.length > 0 ? (
              <>
                <p className="academic-alert-data-note">
                  Course information comes from current academic records for
                  this semester and may differ from the records at assessment
                  time.
                </p>
                <div className="academic-alert-courses">
                  {alert.affectedCourses.map((course, index) => (
                    <article
                      className="academic-alert-course"
                      key={course.id || course.code || index}
                    >
                      <div className="academic-alert-course-heading">
                        <h4>{course.name || "Course name unavailable"}</h4>
                        {course.code && <span>{course.code}</span>}
                      </div>
                      <p>
                        Relevant factors:{" "}
                        {course.factors.map(formatRiskFactor).join(", ")}
                      </p>
                      {course.grade && (
                        <p>
                          Grade:{" "}
                          {course.grade.total !== undefined
                            ? `${course.grade.total}%`
                            : "Total not available"}
                          {course.grade.letter
                            ? ` (${course.grade.letter})`
                            : ""}
                          {[
                            ["Assignments", course.grade.assignments],
                            ["Midterm", course.grade.midterm],
                            ["Final", course.grade.final],
                          ]
                            .filter(([, value]) => value !== undefined)
                            .map(([label, value]) => ` · ${label}: ${value}`)
                            .join("")}
                        </p>
                      )}
                      {course.attendance && (
                        <p>
                          Attendance: {course.attendance.attendanceRate}%
                          {course.attendance.totalClasses !== undefined
                            ? ` across ${course.attendance.totalClasses} classes`
                            : ""}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <div className="ui-empty-state">
                No current course records match the risk factors stored on this
                alert.
              </div>
            )}
          </section>

          <section className="academic-alert-section">
            <h3>Assessment metrics</h3>
            <AlertMetrics metrics={alert.metrics} />
          </section>

          <AdvisorNotes alert={alert} />
        </article>
      )}

      {!loading && !error && alertId && !alert && (
        <div className="ui-empty-state">This alert is no longer available.</div>
      )}

      {!loading && !error && !alertId && alerts.length === 0 && (
        <div className="ui-empty-state">No academic alerts are available.</div>
      )}

      {!loading && !error && !alertId && alerts.length > 0 && (
        <div className="academic-alert-list">
          {alerts.map((item) => (
            <Link
              className={`academic-alert-card ${item.severity || "warning"}`}
              key={item.id}
              to={`/academic-alerts/${item.id}`}
              aria-label={`View details for ${item.title}`}
            >
              <span className="academic-alert-icon">
                <AlertTriangle size={18} />
              </span>
              <div className="academic-alert-card-content">
                <div className="academic-alert-card-heading">
                  <h2>{item.title}</h2>
                  <span className={`academic-alert-status ${item.status || "open"}`}>
                    {item.status || "open"}
                  </span>
                </div>
                <p>{item.message}</p>
                <span className="academic-alert-card-meta">
                  {item.riskType?.replaceAll("_", " ") || "Academic alert"}
                  {" · "}
                  {item.semester || "All semesters"}
                </span>
              </div>
              <ArrowRight className="academic-alert-card-arrow" size={18} />
            </Link>
          ))}
        </div>
      )}

      {alertId && (
        <Link className="academic-alert-back-link" to="/academic-alerts">
          <ArrowLeft size={16} /> Back to all alerts
        </Link>
      )}
    </div>
  );
}

export default AcademicAlerts;
