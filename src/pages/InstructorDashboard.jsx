import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import CourseManagementSection from "../components/crud/CourseManagementSection";
import GradeManagementSection from "../components/crud/GradeManagementSection";
import AttendanceManagementSection from "../components/crud/AttendanceManagementSection";
import { apiRequest } from "../services/api";
import { getStoredUser } from "../utils/auth";
import "./InstructorDashboard.css";

function InstructorDashboard() {
  const navigate = useNavigate();
  const storedUser = getStoredUser();

  const instructorName = storedUser?.fullName || "Instructor";
  const [courses, setCourses] = useState([]);
  const [grades, setGrades] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchInstructorData = useCallback(async () => {
    const [coursesData, gradesData, enrollmentsData, attendanceData] =
      await Promise.all([
        apiRequest("/api/courses"),
        apiRequest("/api/grades"),
        apiRequest("/api/enrollments"),
        apiRequest("/api/attendance"),
      ]);

    setCourses(coursesData?.courses || []);
    setGrades(gradesData?.grades || []);
    setEnrollments(enrollmentsData?.enrollments || []);
    setAttendanceRecords(
      attendanceData?.records || attendanceData?.attendance || []
    );
    setError("");
  }, []);

  const loadInstructorData = useCallback(async () => {
    try {
      await fetchInstructorData();
    } catch (err) {
      setError(err.message || "Failed to load instructor dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [fetchInstructorData]);

  useEffect(() => {
    let active = true;
    fetchInstructorData()
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load instructor dashboard data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchInstructorData]);

  const uniqueStudents = new Set(
    grades.map((g) => g.student?.id || g.student).filter(Boolean)
  ).size;

  return (
    <div className="instructor-dashboard">
      <header className="instructor-header">
        <div>
          <h2>Academic Progress</h2>
          <p>Instructor Dashboard</p>
        </div>

        <div className="instructor-info">
          <div className="instructor-avatar">
            {instructorName.charAt(0).toUpperCase()}
          </div>
          <span>{instructorName}</span>
        </div>
      </header>

      <section className="instructor-welcome">
        <h1>Welcome back, {instructorName}!</h1>
        <p>Manage your courses and monitor your students' performance.</p>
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
          <section className="instructor-stats">
            <div className="instructor-stat-card">
              <h3>Courses</h3>
              <h2>{courses.length}</h2>
              <p>Available Courses</p>
            </div>

            <div className="instructor-stat-card">
              <h3>Graded Students</h3>
              <h2>{uniqueStudents}</h2>
              <p>With Recorded Grades</p>
            </div>

            <div className="instructor-stat-card">
              <h3>Grade Records</h3>
              <h2>{grades.length}</h2>
              <p>Total Submissions</p>
            </div>

            <div className="instructor-stat-card">
              <h3>Attendance</h3>
              <h2>{attendanceRecords.length}</h2>
              <p>Recorded Sessions</p>
            </div>
          </section>

          <section className="instructor-section">
            <h2>Courses</h2>

            {courses.length === 0 ? (
              <p>No courses found.</p>
            ) : (
              <div className="instructor-courses-grid">
                {courses.map((course) => (
                  <div className="instructor-course-card" key={course.id}>
                    <span className="instructor-course-code">
                      {course.code}
                    </span>
                    <h3>{course.name}</h3>
                    <p>Credit Hours: {course.creditHours}</p>
                    <p>Instructor: {course.instructor}</p>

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

          <section className="instructor-section">
            <h2>Grades Management</h2>
            <GradeManagementSection
              grades={grades}
              enrollments={enrollments}
              onRefresh={loadInstructorData}
            />
          </section>

          <section className="instructor-section">
            <h2>Attendance Management</h2>
            <AttendanceManagementSection
              attendanceRecords={attendanceRecords}
              enrollments={enrollments}
              courses={courses}
              onRefresh={loadInstructorData}
            />
          </section>
        </>
      )}

      <section className="instructor-section">
        <h2>Course Management</h2>
        <CourseManagementSection />
      </section>

      <footer className="instructor-footer">
        Academic Progress System © 2026
      </footer>
    </div>
  );
}

export default InstructorDashboard;
