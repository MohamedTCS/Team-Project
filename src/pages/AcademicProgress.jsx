import { useState, useEffect } from "react";
import { Award, BookCheck, TrendingUp } from "lucide-react";
import { apiRequest } from "../services/api";
import { getStoredUser, normalizeRole } from "../utils/auth";
import "./AcademicProgress.css";

function AcademicProgress() {
  const user = getStoredUser();
  const role = normalizeRole(user?.role);

  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const endpoint =
      role === "Advisor" ? "/api/progress/overview" : "/api/progress/me";

    apiRequest(endpoint)
      .then((data) => {
        if (!active) return;
        if (role === "Advisor") {
          setProgress({
            isOverview: true,
            gpa: data?.averageGpa ?? 0,
            averageProgress: data?.averageProgress ?? 0,
            totalStudents: data?.totalStudents ?? data?.students?.length ?? 0,
            unresolvedAcademicRecords:
              data?.unresolvedAcademicRecords ?? {
                total: 0,
                records: [],
              },
            atRiskStudents: 0,
            degreeProgress: null,
          });
        } else {
          const summary = data?.summary || {};
          setProgress({
            isOverview: false,
            gpa: summary.gpa ?? 0,
            completedHours: summary.completedCreditHours ?? 0,
            totalHours: summary.totalCreditHours ?? 0,
            completedCourses: summary.completedCourses ?? 0,
            totalCourses: summary.totalEnrolledCourses ?? 0,
            enrollmentProgress: summary.enrollmentProgress ?? 0,
            averageCourseProgress: summary.averageCourseProgress ?? 0,
            attendanceRate: data?.summary?.attendance?.attendanceRate ?? 0,
            degreeProgress: data?.degreeProgress ?? null,
          });
        }
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load academic progress.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [role]);

  const coursesPercentage =
    progress && !progress.isOverview && progress.totalCourses > 0
      ? ((progress.completedCourses / progress.totalCourses) * 100).toFixed(1)
      : "0.0";

  return (
    <div className="academic-progress-page">
      <div className="progress-header">
        <h1>Academic Progress</h1>
        <p>Track your academic performance and study progress</p>
      </div>

      {loading && (
        <div className="ui-loading-banner">Loading academic progress...</div>
      )}

      {error && <div className="ui-feedback-error">{error}</div>}

      {!loading && !error && progress && (
        <>
          <div className="progress-summary">
            <div className="progress-card">
              <div className="progress-card-top">
                <h3>{progress.isOverview ? "Average GPA" : "Current GPA"}</h3>
                <span className="progress-card-icon blue">
                  <Award size={18} />
                </span>
              </div>
              <h2>{progress.gpa} / 4.0</h2>
            </div>

            <div className="progress-card">
              <div className="progress-card-top">
                <h3>
                  {progress.isOverview ? "Average Progress" : "Completed Hours"}
                </h3>
                <span className="progress-card-icon green">
                  <TrendingUp size={18} />
                </span>
              </div>
              <h2>
                {progress.isOverview
                  ? `${progress.averageProgress}%`
                  : progress.completedHours}
              </h2>
            </div>

            <div className="progress-card">
              <div className="progress-card-top">
                <h3>
                  {progress.isOverview ? "Total Students" : "Completed Courses"}
                </h3>
                <span className="progress-card-icon purple">
                  <BookCheck size={18} />
                </span>
              </div>
              <h2>
                {progress.isOverview
                  ? progress.totalStudents
                  : progress.completedCourses}
              </h2>
            </div>

            {progress.isOverview && (
              <div className="progress-card">
                <div className="progress-card-top">
                  <h3>Unresolved Academic Records</h3>
                  <span className="progress-card-icon purple">
                    <BookCheck size={18} />
                  </span>
                </div>
                <h2>{progress.unresolvedAcademicRecords.total}</h2>
                <p className="progress-muted-note">
                  Excluded from known-student metrics.
                </p>
              </div>
            )}
          </div>

          {progress.isOverview &&
            progress.unresolvedAcademicRecords.records.length > 0 && (
              <div className="progress-details">
                <h2>Unresolved Student References</h2>
                <ul>
                  {progress.unresolvedAcademicRecords.records.map((record) => (
                    <li key={`${record.collectionName}:${record.documentId}`}>
                      Unresolved student ({record.studentReferenceId}) —{" "}
                      {record.collectionName} record {record.documentId}
                    </li>
                  ))}
                </ul>
              </div>
            )}

          {!progress.isOverview && (
            <div className="progress-details">
              <h2>Current Enrollment Progress</h2>

              {progress.totalCourses === 0 ? (
                <p className="progress-muted-note">
                  No enrolled courses found yet. Once you are enrolled in
                  courses, your credit hours, course progress, and GPA will
                  appear here.
                </p>
              ) : (
                <>
                  <div className="progress-item">
                    <div className="progress-label">
                      <span>Enrolled Credit Hours Completed</span>
                      <strong>
                        {progress.completedHours} / {progress.totalHours}
                      </strong>
                    </div>

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${progress.enrollmentProgress}%` }}
                      ></div>
                    </div>

                    <p>
                      {progress.enrollmentProgress}% Completed (Average Course
                      Progress: {progress.averageCourseProgress}% | Attendance:{" "}
                      {progress.attendanceRate}%)
                    </p>
                  </div>

                  <div className="progress-item">
                    <div className="progress-label">
                      <span>Enrolled Courses Completed</span>
                      <strong>
                        {progress.completedCourses} / {progress.totalCourses}
                      </strong>
                    </div>

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${coursesPercentage}%` }}
                      ></div>
                    </div>

                    <p>{coursesPercentage}% Completed</p>
                  </div>
                </>
              )}

              {progress.degreeProgress === null && (
                <div className="ui-feedback-warning progress-warning-box">
                  <strong>Degree Completion Rules Unavailable:</strong> The
                  backend currently provides enrollment-level progress metrics
                  only (<code>degreeProgress: null</code>). Overall degree
                  credit targets are not configured in the backend.
                </div>
              )}
            </div>
          )}

          {progress.isOverview && progress.totalStudents === 0 && (
            <div className="progress-details">
              <p className="progress-muted-note">
                No student progress records are available yet.
              </p>
            </div>
          )}

          <div className="progress-message">
            <h2>Keep Going!</h2>
            <p>
              Track your enrolled courses, grades, and attendance from the
              navigation bar to stay on top of your academic goals.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

export default AcademicProgress;
