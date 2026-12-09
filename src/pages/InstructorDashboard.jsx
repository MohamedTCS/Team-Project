import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Users,
} from "lucide-react";
import { AnalyticsBarChart } from "../components/charts/AcademicCharts";
import CourseManagementSection from "../components/crud/CourseManagementSection";
import GradeManagementSection from "../components/crud/GradeManagementSection";
import AttendanceManagementSection from "../components/crud/AttendanceManagementSection";
import { apiRequest } from "../services/api";
import { getStoredUser } from "../utils/auth";
import {
  getGradePresentation,
  getLetterGradeForScore,
} from "../utils/gradePresentation";
import {
  countUniqueKnownStudents,
  countUnresolvedStudentReferences,
} from "../utils/studentReferenceMetrics";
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

    return {
      coursesData,
      gradesData,
      enrollmentsData,
      attendanceData,
    };
  }, []);

  const updateInstructorData = useCallback(
    ({ coursesData, gradesData, enrollmentsData, attendanceData }) => {
      setCourses(coursesData?.courses || []);
      setGrades(gradesData?.grades || []);
      setEnrollments(enrollmentsData?.enrollments || []);
      setAttendanceRecords(
        attendanceData?.records || attendanceData?.attendance || []
      );
      setError("");
    },
    []
  );

  const loadInstructorData = useCallback(async () => {
    try {
      const data = await fetchInstructorData();
      updateInstructorData(data);
    } catch (err) {
      setError(err.message || "Failed to load instructor dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [fetchInstructorData, updateInstructorData]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await fetchInstructorData();
        if (active) updateInstructorData(data);
      } catch (err) {
        if (active) {
          setError(err.message || "Failed to load instructor dashboard data.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [fetchInstructorData, updateInstructorData]);

  const uniqueStudents = countUniqueKnownStudents(grades);
  const unresolvedRecords = [
    ...enrollments,
    ...grades,
    ...attendanceRecords,
  ].filter(
    (record) =>
      record.studentReference &&
      record.studentReference.status !== "quarantined"
  );
  const unresolvedRecordCount =
    countUnresolvedStudentReferences(unresolvedRecords);

  const courseAverageScoreItems = useMemo(() => {
    const grouped = new Map();
    for (const g of grades) {
      const code = g.course?.code || "Course";
      const name = g.course?.name || "Course";
      const key = `${code}-${name}`;
      if (!grouped.has(key)) {
        grouped.set(key, { label: `${name} (${code})`, sum: 0, count: 0 });
      }
      const bucket = grouped.get(key);
      bucket.sum += Number(g.total || 0);
      bucket.count += 1;
    }

    return Array.from(grouped.values()).map((b) => {
      const avg = b.count > 0 ? Number((b.sum / b.count).toFixed(1)) : 0;
      return {
        label: b.label,
        sublabel: `${b.count} graded submission${b.count === 1 ? "" : "s"}`,
        value: avg,
        color:
          getGradePresentation(getLetterGradeForScore(avg))?.color || "#64748B",
      };
    });
  }, [grades]);

  const attendanceBreakdownItems = useMemo(() => {
    if (attendanceRecords.length === 0) return [];
    const counts = { Present: 0, Late: 0, Absent: 0, Excused: 0 };
    for (const rec of attendanceRecords) {
      const s = rec.status || "Present";
      counts[s] = (counts[s] || 0) + 1;
    }
    const total = attendanceRecords.length || 1;
    return [
      { label: "Present", value: counts.Present, color: "#22C55E" },
      { label: "Late", value: counts.Late, color: "#F59E0B" },
      { label: "Absent", value: counts.Absent, color: "#EF4444" },
      { label: "Excused", value: counts.Excused, color: "#3B82F6" },
    ].map((item) => ({
      ...item,
      displayValue: `${item.value}`,
      sublabel: `${Math.round((item.value / total) * 100)}% of sessions`,
    }));
  }, [attendanceRecords]);

  return (
    <div className="instructor-dashboard">
      <div className="dashboard-container">
        <section className="role-hero-banner">
          <div className="role-hero-content">
            <span className="role-hero-eyebrow">Instructor Dashboard</span>
            <h1>Welcome back, {instructorName}!</h1>
            <p>Manage your courses and monitor your students' performance.</p>
            <button
              type="button"
              className="role-hero-btn"
              onClick={() => navigate("/profile")}
            >
              <span>View Profile</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>

        {loading && <div className="ui-loading-banner">Loading dashboard...</div>}

        {error && <div className="ui-feedback-error">{error}</div>}

        {!loading && !error && (
          <>
            <section className="instructor-stats">
              <div className="instructor-stat-card">
                <div className="stat-card-top">
                  <h3>Courses</h3>
                  <span className="stat-icon stat-icon-blue">
                    <BookOpen size={18} />
                  </span>
                </div>
                <h2>{courses.length}</h2>
                <p>Available Courses</p>
              </div>

              <div className="instructor-stat-card">
                <div className="stat-card-top">
                  <h3>Graded Students</h3>
                  <span className="stat-icon stat-icon-purple">
                    <Users size={18} />
                  </span>
                </div>
                <h2>{uniqueStudents}</h2>
                <p>With Recorded Grades</p>
              </div>

              <div className="instructor-stat-card">
                <div className="stat-card-top">
                  <h3>Grade Records</h3>
                  <span className="stat-icon stat-icon-green">
                    <ClipboardCheck size={18} />
                  </span>
                </div>
                <h2>{grades.length}</h2>
                <p>Total Submissions</p>
              </div>

              <div className="instructor-stat-card">
                <div className="stat-card-top">
                  <h3>Attendance</h3>
                  <span className="stat-icon stat-icon-orange">
                    <CalendarCheck size={18} />
                  </span>
                </div>
                <h2>{attendanceRecords.length}</h2>
                <p>Recorded Sessions</p>
              </div>

              {unresolvedRecordCount > 0 && (
                <div className="instructor-stat-card">
                  <div className="stat-card-top">
                    <h3>Unresolved Records</h3>
                    <span className="stat-icon stat-icon-orange">
                      <Users size={18} />
                    </span>
                  </div>
                  <h2>{unresolvedRecordCount}</h2>
                  <p>Missing student references; excluded from student counts</p>
                </div>
              )}
            </section>

            {/* Real Analytics Charts */}
            <section className="instructor-charts-grid">
              <div className="instructor-panel">
                <div className="instructor-panel-header">
                  <span className="panel-title-icon">
                    <BarChart3 size={18} />
                  </span>
                  <h2>Course Average Scores</h2>
                </div>
                <AnalyticsBarChart
                  items={courseAverageScoreItems}
                  unit="%"
                  maxValue={100}
                  emptyMessage="No grade records found yet."
                />
              </div>

              <div className="instructor-panel">
                <div className="instructor-panel-header">
                  <span className="panel-title-icon">
                    <CalendarCheck size={18} />
                  </span>
                  <h2>Attendance Breakdown</h2>
                </div>
                <AnalyticsBarChart
                  items={attendanceBreakdownItems}
                  unit=""
                  maxValue={Math.max(attendanceRecords.length, 1)}
                  emptyMessage="No attendance records found yet."
                />
              </div>
            </section>

            {unresolvedRecords.length > 0 && (
              <section className="instructor-section instructor-panel">
                <h2>Unresolved Student References</h2>
                <p>
                  These records are preserved but excluded from known-student
                  counts.
                </p>
                <ul>
                  {unresolvedRecords.map((record) => (
                    <li key={`${record.id}:${record.studentReference.id}`}>
                      {record.studentReference.label} (
                      {record.studentReference.id}) — record {record.id}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="instructor-section instructor-panel">
              <h2>Courses</h2>

              {courses.length === 0 ? (
                <div className="ui-empty-state">No courses found.</div>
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
                        className="instructor-course-btn"
                        onClick={() => navigate(`/courses/${course.id}`)}
                      >
                        <span>View Details</span>
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="instructor-section instructor-panel">
              <h2>Grades Management</h2>
              <GradeManagementSection
                grades={grades}
                enrollments={enrollments}
                courses={courses}
                onRefresh={loadInstructorData}
              />
            </section>

            <section className="instructor-section instructor-panel">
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

        <section className="instructor-section instructor-panel">
          <h2>Course Management</h2>
          <CourseManagementSection onRefresh={loadInstructorData} />
        </section>

        <footer className="instructor-footer">
          Academic Progress System © 2026
        </footer>
      </div>
    </div>
  );
}

export default InstructorDashboard;
