import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Code2,
  Cpu,
  Info,
  Megaphone,
  Sigma,
  Trophy,
} from "lucide-react";
import {
  GpaLineChart,
  MiniSparkline,
} from "../components/charts/AcademicCharts";
import { apiRequest } from "../services/api";
import { getGradePresentation } from "../utils/gradePresentation";
import { getStoredUser } from "../utils/auth";
import { getActiveAlertNotifications } from "../utils/alertNotifications";
import "./StudentDashboard.css";

const GRADE_POINTS = {
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  D: 1.0,
  F: 0.0,
};

const COURSE_BADGE_THEMES = [
  { bg: "rgba(139, 92, 246, 0.18)", color: "#A78BFA", Icon: Sigma },
  { bg: "rgba(16, 185, 129, 0.18)", color: "#34D399", Icon: Code2 },
  { bg: "rgba(245, 158, 11, 0.18)", color: "#FBBF24", Icon: Cpu },
  { bg: "rgba(59, 130, 246, 0.18)", color: "#60A5FA", Icon: BarChart3 },
];

const TERM_ORDER = {
  winter: 0,
  spring: 1,
  summer: 2,
  fall: 3,
  autumn: 3,
};

function getSemesterSortKey(label = "") {
  const normalized = String(label).trim().toLowerCase();
  const yearMatch = normalized.match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? Number(yearMatch[0]) : null;

  let termRank = null;
  for (const [term, rank] of Object.entries(TERM_ORDER)) {
    if (normalized.includes(term)) {
      termRank = rank;
      break;
    }
  }

  if (termRank === null) {
    const numMatch = normalized.match(
      /(?:sem(?:ester)?|term|s)\s*[-_#:]?\s*(\d+)/i
    );
    if (numMatch) {
      termRank = Number(numMatch[1]);
    }
  }

  return { year, termRank, raw: normalized };
}

function compareSemestersChronologically(aLabel, bLabel) {
  const a = getSemesterSortKey(aLabel);
  const b = getSemesterSortKey(bLabel);

  if (a.year !== null && b.year !== null) {
    if (a.year !== b.year) return a.year - b.year;
    if (
      a.termRank !== null &&
      b.termRank !== null &&
      a.termRank !== b.termRank
    ) {
      return a.termRank - b.termRank;
    }
  }

  return a.raw.localeCompare(b.raw, undefined, { numeric: true });
}

function computeSemesterGpaSeries(courses = []) {
  const bySemester = new Map();

  for (const item of courses) {
    const sem = item.semester || item.course?.semester;
    if (!sem) continue;
    if (!item.successfullyCompleted || !item.grade?.grade) continue;

    const points = GRADE_POINTS[item.grade.grade];
    const hours = Number(item.course?.creditHours || 0);
    if (typeof points !== "number" || hours <= 0) continue;

    if (!bySemester.has(sem)) {
      bySemester.set(sem, { weighted: 0, hours: 0, count: 0 });
    }
    const bucket = bySemester.get(sem);
    bucket.weighted += points * hours;
    bucket.hours += hours;
    bucket.count += 1;
  }

  return Array.from(bySemester.entries())
    .sort(([semA], [semB]) => compareSemestersChronologically(semA, semB))
    .map(([semester, bucket]) => ({
      label: semester,
      value: bucket.hours > 0 ? Number((bucket.weighted / bucket.hours).toFixed(2)) : 0,
      meta: `${bucket.count} completed course${bucket.count === 1 ? "" : "s"} (${bucket.hours} cr)`,
    }));
}

function formatShortDate(dateValue) {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getCourseBarColor(progress) {
  if (progress >= 80) return "linear-gradient(90deg, #3B82F6, #8B5CF6)";
  if (progress >= 65) return "#3B82F6";
  if (progress >= 50) return "#F59E0B";
  return "#60A5FA";
}

function StudentDashboard() {
  const navigate = useNavigate();
  const storedUser = getStoredUser();

  const [student, setStudent] = useState({
    name: storedUser?.fullName || "Student",
    department: storedUser?.department || "",
    academicLevel: storedUser?.academicLevel || "",
    gpa: 0,
    attendance: 0,
    overallProgress: 0,
    coursesCount: 0,
    completedCourses: 0,
  });
  const [courses, setCourses] = useState([]);
  const [rawProgressCourses, setRawProgressCourses] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [termFilter, setTermFilter] = useState("4");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/progress/me"),
      apiRequest("/api/alerts"),
      apiRequest("/api/notifications").catch(() => ({ notifications: [] })),
    ])
      .then(([progressData, alertsData, notificationsData]) => {
        if (!active) return;
        const summary = progressData?.summary || {};
        const studentInfo = progressData?.student || {};
        setStudent({
          name: studentInfo.fullName || storedUser?.fullName || "Student",
          department: studentInfo.department || storedUser?.department || "",
          academicLevel:
            studentInfo.academicLevel || storedUser?.academicLevel || "",
          gpa: summary.gpa ?? 0,
          attendance: summary.attendance?.attendanceRate ?? 0,
          overallProgress:
            summary.averageCourseProgress ?? summary.enrollmentProgress ?? 0,
          coursesCount: summary.totalEnrolledCourses ?? 0,
          completedCourses: summary.completedCourses ?? 0,
        });

        const progressCourses = progressData?.courses || [];
        setRawProgressCourses(progressCourses);

        setCourses(
          progressCourses.map((item) => ({
            id: item.course?.id || item.enrollmentId,
            name: item.course?.name || "Course",
            code: item.course?.code || "-",
            grade: item.grade?.grade || "Pending",
            progress: item.progress ?? 0,
            semester: item.semester || item.course?.semester || "",
          }))
        );

        setAlerts(
          getActiveAlertNotifications(alertsData?.alerts || []).map((a) => ({
            id: a.id,
            title: a.title,
            message: a.message,
            severity: a.severity || "warning",
            status: a.status || "open",
            riskType: a.riskType,
            semester: a.semester,
            createdAt: a.createdAt,
          }))
        );
        setNotifications(notificationsData?.notifications || []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load student dashboard data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [storedUser?.fullName, storedUser?.department, storedUser?.academicLevel]);

  const semesterGpaSeries = useMemo(
    () => computeSemesterGpaSeries(rawProgressCourses),
    [rawProgressCourses]
  );

  const visibleGpaSeries = useMemo(() => {
    if (termFilter === "4") {
      return semesterGpaSeries.slice(-4);
    }
    return semesterGpaSeries;
  }, [semesterGpaSeries, termFilter]);

  const gpaDelta = useMemo(() => {
    if (semesterGpaSeries.length < 2) return null;
    const latest = semesterGpaSeries[semesterGpaSeries.length - 1].value;
    const prev = semesterGpaSeries[semesterGpaSeries.length - 2].value;
    return Number((latest - prev).toFixed(2));
  }, [semesterGpaSeries]);

  const firstName = student.name.split(" ")[0] || student.name;

  return (
    <div className="student-dashboard">
      <div className="dashboard-container">
        {loading && <div className="ui-loading-banner">Loading dashboard...</div>}

        {error && <div className="ui-feedback-error">{error}</div>}

        {!loading && !error && (
          <>
            {/* Top Row: Welcome Banner + 3 KPI Cards */}
            <section className="student-hero-row">
              <div className="student-welcome-banner">
                <div className="welcome-banner-content">
                  <span className="welcome-eyebrow">Welcome back,</span>
                  <h1>{firstName}!</h1>
                  <p>
                    Here is an overview of your academic performance.
                    {(student.department || student.academicLevel) && (
                      <span className="welcome-meta-inline">
                        {" "}
                        {[student.department, student.academicLevel]
                          .filter(Boolean)
                          .join(" • ")}
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    className="welcome-cta-btn"
                    onClick={() => navigate("/profile")}
                  >
                    <span>View Profile</span>
                    <ArrowRight size={15} />
                  </button>
                </div>

                {/* Classical academic building watermark */}
                <svg
                  className="welcome-watermark"
                  viewBox="0 0 180 140"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M90 14L162 46H18L90 14Z"
                    fill="rgba(255,255,255,0.16)"
                  />
                  <rect
                    x="26"
                    y="48"
                    width="128"
                    height="8"
                    rx="2"
                    fill="rgba(255,255,255,0.18)"
                  />
                  <rect x="38" y="60" width="14" height="58" rx="2" fill="rgba(255,255,255,0.15)" />
                  <rect x="66" y="60" width="14" height="58" rx="2" fill="rgba(255,255,255,0.15)" />
                  <rect x="100" y="60" width="14" height="58" rx="2" fill="rgba(255,255,255,0.15)" />
                  <rect x="128" y="60" width="14" height="58" rx="2" fill="rgba(255,255,255,0.15)" />
                  <rect
                    x="20"
                    y="120"
                    width="140"
                    height="10"
                    rx="3"
                    fill="rgba(255,255,255,0.2)"
                  />
                </svg>
              </div>

              {/* Current GPA Card */}
              <div className="kpi-card">
                <div className="kpi-icon-box">
                  <Trophy size={20} />
                </div>
                <div className="kpi-main">
                  <h2>{Number(student.gpa).toFixed(2)}</h2>
                  <p>Current GPA</p>
                </div>
                <div className="kpi-footer-row">
                  {gpaDelta !== null ? (
                    <span
                      className={`kpi-delta ${
                        gpaDelta >= 0 ? "positive" : "negative"
                      }`}
                    >
                      {gpaDelta >= 0 ? `↑ +${gpaDelta.toFixed(2)}` : `↓ ${gpaDelta.toFixed(2)}`}
                    </span>
                  ) : (
                    <span className="kpi-subtext">
                      {student.completedCourses} Completed
                    </span>
                  )}
                  <MiniSparkline
                    values={semesterGpaSeries.map((s) => s.value)}
                    color="#2563EB"
                  />
                </div>
              </div>

              {/* Overall Progress Card */}
              <div className="kpi-card">
                <div className="kpi-icon-box">
                  <BookOpen size={20} />
                </div>
                <div className="kpi-main">
                  <h2>{student.overallProgress}%</h2>
                  <p>Overall Progress</p>
                </div>
                <div className="kpi-progress-track">
                  <div
                    className="kpi-progress-fill blue"
                    style={{
                      width: `${Math.min(100, Math.max(0, student.overallProgress))}%`,
                    }}
                  />
                </div>
              </div>

              {/* Attendance Card */}
              <div className="kpi-card">
                <div className="kpi-icon-box">
                  <CalendarCheck size={20} />
                </div>
                <div className="kpi-main">
                  <h2>{student.attendance}%</h2>
                  <p>Attendance</p>
                </div>
                <div className="kpi-progress-track">
                  <div
                    className="kpi-progress-fill green"
                    style={{
                      width: `${Math.min(100, Math.max(0, student.attendance))}%`,
                    }}
                  />
                </div>
              </div>
            </section>

            {/* Middle Row: GPA Progress Line Chart + Upcoming Exams */}
            <section className="student-middle-grid">
              <div className="dashboard-panel">
                <div className="panel-header">
                  <div className="panel-title-wrap">
                    <span className="panel-title-icon">
                      <BarChart3 size={18} />
                    </span>
                    <h2>GPA Progress</h2>
                  </div>

                  <select
                    className="panel-filter-select"
                    value={termFilter}
                    onChange={(e) => setTermFilter(e.target.value)}
                    aria-label="Select semester range"
                  >
                    <option value="4">Last 4 Terms</option>
                    <option value="all">All Terms</option>
                  </select>
                </div>

                <GpaLineChart
                  data={visibleGpaSeries}
                  maxValue={4.0}
                  emptyMessage="No completed semester GPA records available yet."
                />
              </div>

              <div className="dashboard-panel">
                <div className="panel-header">
                  <div className="panel-title-wrap">
                    <span className="panel-title-icon">
                      <CalendarClock size={18} />
                    </span>
                    <h2>Upcoming Exams</h2>
                  </div>

                  <Link to="/courses" className="panel-see-all">
                    See all <ArrowRight size={14} />
                  </Link>
                </div>

                <div className="panel-unavailable-box">
                  <Info size={18} />
                  <div>
                    <strong>No Upcoming Exams Data Available</strong>
                    <p>
                      Exam dates and rooms are not provided by the current
                      backend API. Visit Courses to view your enrolled courses.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Bottom Row: Courses Progress + Academic Alerts & Announcements */}
            <section className="student-bottom-grid">
              <div className="dashboard-panel">
                <div className="panel-header">
                  <div className="panel-title-wrap">
                    <span className="panel-title-icon">
                      <BookOpen size={18} />
                    </span>
                    <h2>Courses Progress</h2>
                  </div>

                  <Link to="/courses" className="panel-see-all">
                    See all <ArrowRight size={14} />
                  </Link>
                </div>

                {courses.length === 0 ? (
                  <div className="ui-empty-state">No enrolled courses found.</div>
                ) : (
                  <div className="courses-progress-list">
                    {courses.map((course, idx) => {
                      const theme =
                        COURSE_BADGE_THEMES[idx % COURSE_BADGE_THEMES.length];
                      const BadgeIcon = theme.Icon;
                      const pct = Math.min(100, Math.max(0, Number(course.progress || 0)));

                      return (
                        <button
                          type="button"
                          className="course-progress-row"
                          key={course.id}
                          onClick={() => navigate(`/courses/${course.id}`)}
                        >
                          <div className="course-row-left">
                            <span
                              className="course-row-badge"
                              style={{
                                background: theme.bg,
                                color: theme.color,
                              }}
                            >
                              <BadgeIcon size={16} />
                            </span>
                            <div className="course-row-name-wrap">
                              <span className="course-row-name">
                                {course.name} ({course.code})
                              </span>
                              <span
                                className={`course-row-grade grade-indicator ${
                                  getGradePresentation(course.grade)?.className ||
                                  ""
                                }`}
                              >
                                Grade: {course.grade}
                              </span>
                            </div>
                          </div>

                          <div className="course-row-bar-wrap">
                            <div className="course-row-track">
                              <div
                                className="course-row-fill"
                                style={{
                                  width: `${pct}%`,
                                  background: getCourseBarColor(pct),
                                }}
                              />
                            </div>
                            <span className="course-row-pct">{pct}%</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="dashboard-panel">
                <div className="panel-header">
                  <div className="panel-title-wrap">
                    <span className="panel-title-icon">
                      <Megaphone size={18} />
                    </span>
                    <h2>Recent Announcements</h2>
                  </div>

                  <Link to="/academic-alerts" className="panel-see-all">
                    See all <ArrowRight size={14} />
                  </Link>
                </div>

                {alerts.length === 0 && notifications.length === 0 ? (
                  <div className="announcement-empty-wrap">
                    <div className="announcement-row">
                      <span className="announcement-badge success">
                        <CheckCircle2 size={17} />
                      </span>
                      <div className="announcement-body">
                        <strong>No active academic alerts</strong>
                        <p>
                          Your academic alerts will appear here. General
                          announcements are not currently provided by the backend.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="announcements-list">
                    {notifications.map((notif) => (
                      <Link
                        className="announcement-row announcement-link"
                        key={`notif-${notif.id}`}
                        to={
                          notif.alert
                            ? `/academic-alerts/${notif.alert}`
                            : "/academic-alerts"
                        }
                        aria-label={`View details for ${notif.title}`}
                      >
                        <span className="announcement-badge success">
                          <CheckCircle2 size={17} />
                        </span>
                        <div className="announcement-body">
                          <div className="announcement-top">
                            <strong>{notif.title}</strong>
                            <span>
                              {[notif.semester, formatShortDate(notif.createdAt)]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                          <p>{notif.message}</p>
                        </div>
                      </Link>
                    ))}
                    {alerts.map((alert) => (
                      <Link
                        className="announcement-row announcement-link"
                        key={alert.id}
                        to={`/academic-alerts/${alert.id}`}
                        aria-label={`View details for ${alert.title}`}
                      >
                        <span
                          className={`announcement-badge ${
                            alert.severity === "danger" ? "danger" : "warning"
                          }`}
                        >
                          <AlertTriangle size={17} />
                        </span>
                        <div className="announcement-body">
                          <div className="announcement-top">
                            <strong>{alert.title}</strong>
                            <span>
                              {[alert.semester, formatShortDate(alert.createdAt)]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                          <p>{alert.message}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        <footer className="student-footer">
          Academic Progress System © 2026
        </footer>
      </div>
    </div>
  );
}

export default StudentDashboard;
