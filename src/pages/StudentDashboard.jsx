import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../services/api";
import { getStoredUser } from "../utils/auth";
import "./StudentDashboard.css";

function StudentDashboard() {
  const navigate = useNavigate();
  const storedUser = getStoredUser();

  const [student, setStudent] = useState({
    name: storedUser?.fullName || "Student",
    gpa: 0,
    attendance: 0,
    coursesCount: 0,
    completedCourses: 0,
  });
  const [courses, setCourses] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([apiRequest("/api/progress/me"), apiRequest("/api/alerts")])
      .then(([progressData, alertsData]) => {
        if (!active) return;
        const summary = progressData?.summary || {};
        setStudent({
          name: progressData?.student?.fullName || storedUser?.fullName || "Student",
          gpa: summary.gpa ?? 0,
          attendance: progressData?.summary?.attendance?.attendanceRate ?? 0,
          coursesCount: summary.totalEnrolledCourses ?? 0,
          completedCourses: summary.completedCourses ?? 0,
        });

        setCourses(
          (progressData?.courses || []).map((item) => ({
            id: item.course?.id || item.enrollmentId,
            name: item.course?.name || "Course",
            code: item.course?.code || "-",
            grade: item.grade?.grade || "Pending",
            progress: item.progress ?? 0,
          }))
        );

        setAlerts(
          (alertsData?.alerts || []).map((a) => ({
            id: a.id,
            title: a.title,
            message: a.message,
            type: a.severity === "danger" ? "warning" : "warning",
          }))
        );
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
  }, [storedUser?.fullName]);

  return (
    <div className="student-dashboard">
      <header className="student-header">
        <div>
          <h2>Academic Progress</h2>
          <p>Student Dashboard</p>
        </div>

        <div className="student-info">
          <div className="student-avatar">
            {student.name.charAt(0).toUpperCase()}
          </div>
          <span>{student.name}</span>
        </div>
      </header>

      <section className="student-welcome">
        <h1>Welcome back, {student.name}!</h1>
        <p>Here is an overview of your academic performance.</p>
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

      {!loading && !error && (
        <>
          <section className="student-stats">
            <div className="stat-card">
              <h3>Total Courses</h3>
              <h2>{student.coursesCount}</h2>
              <p>Enrolled Courses</p>
            </div>

            <div className="stat-card">
              <h3>Current GPA</h3>
              <h2>{student.gpa}</h2>
              <p>Out of 4.0</p>
            </div>

            <div className="stat-card">
              <h3>Attendance</h3>
              <h2>{student.attendance}%</h2>
              <p>Overall Attendance</p>
            </div>

            <div className="stat-card">
              <h3>Completed</h3>
              <h2>{student.completedCourses}</h2>
              <p>Completed Courses</p>
            </div>
          </section>

          <section className="student-section">
            <h2>My Courses</h2>

            {courses.length === 0 ? (
              <p>No enrolled courses found.</p>
            ) : (
              <div className="courses-grid">
                {courses.map((course) => (
                  <div className="course-card" key={course.id}>
                    <span className="course-code">{course.code}</span>
                    <h3>{course.name}</h3>
                    <p>Current Grade: {course.grade}</p>

                    <div className="progress-info">
                      <span>Progress</span>
                      <span>{course.progress}%</span>
                    </div>

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${course.progress}%` }}
                      ></div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/courses/${course.id}`)}
                    >
                      View Details
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="student-section">
            <h2>Academic Alerts</h2>

            {alerts.length === 0 ? (
              <p>No active academic alerts.</p>
            ) : (
              <div className="alerts-list">
                {alerts.map((alert) => (
                  <div className={`alert-card ${alert.type}`} key={alert.id}>
                    <div>
                      <h3>{alert.title}</h3>
                      <p>{alert.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <footer className="student-footer">
        Academic Progress System © 2026
      </footer>
    </div>
  );
}

export default StudentDashboard;
