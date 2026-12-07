import { useState, useEffect, useMemo } from "react";
import { BarChart3, Calendar, CheckCircle2, Percent, XCircle } from "lucide-react";
import { AnalyticsBarChart } from "../components/charts/AcademicCharts";
import { apiRequest } from "../services/api";
import "./AttendanceDisplay.css";

function AttendanceDisplay() {
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/api/attendance")
      .then((data) => {
        if (!active) return;
        const records = data?.attendance || data?.records || [];
        const byCourse = new Map();

        for (const rec of records) {
          const courseId = rec.course?.id || rec.course || "unknown";
          if (!byCourse.has(courseId)) {
            byCourse.set(courseId, {
              id: courseId,
              course: rec.course?.name || "Course",
              code: rec.course?.code || "-",
              totalClasses: 0,
              attended: 0,
              absent: 0,
            });
          }
          const entry = byCourse.get(courseId);
          entry.totalClasses += 1;
          if (rec.status === "Absent") {
            entry.absent += 1;
          } else {
            entry.attended += 1;
          }
        }

        setAttendance(Array.from(byCourse.values()));
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load attendance records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const totalClasses = attendance.reduce(
    (sum, item) => sum + item.totalClasses,
    0
  );
  const totalAttended = attendance.reduce((sum, item) => sum + item.attended, 0);
  const totalAbsent = attendance.reduce((sum, item) => sum + item.absent, 0);
  const attendanceRate = totalClasses
    ? ((totalAttended / totalClasses) * 100).toFixed(1)
    : "0.0";

  const attendanceChartItems = useMemo(
    () =>
      attendance.map((item) => {
        const rate = item.totalClasses
          ? Number(((item.attended / item.totalClasses) * 100).toFixed(1))
          : 0;
        return {
          label: `${item.course} (${item.code})`,
          sublabel: `${item.attended}/${item.totalClasses} classes attended`,
          value: rate,
          color: rate >= 80 ? "#22C55E" : rate >= 65 ? "#F59E0B" : "#EF4444",
        };
      }),
    [attendance]
  );

  return (
    <div className="attendance-page">
      <div className="attendance-header">
        <h1>My Attendance</h1>
        <p>Track your attendance in all courses</p>
      </div>

      {loading && <div className="ui-loading-banner">Loading attendance...</div>}

      {error && <div className="ui-feedback-error">{error}</div>}

      {!loading && !error && (
        <>
          <div className="attendance-summary">
            <div className="attendance-card">
              <div className="attendance-card-top">
                <h3>Total Classes</h3>
                <span className="attendance-card-icon blue">
                  <Calendar size={18} />
                </span>
              </div>
              <h2>{totalClasses}</h2>
            </div>

            <div className="attendance-card">
              <div className="attendance-card-top">
                <h3>Attended Classes</h3>
                <span className="attendance-card-icon green">
                  <CheckCircle2 size={18} />
                </span>
              </div>
              <h2>{totalAttended}</h2>
            </div>

            <div className="attendance-card">
              <div className="attendance-card-top">
                <h3>Absent Classes</h3>
                <span className="attendance-card-icon red">
                  <XCircle size={18} />
                </span>
              </div>
              <h2>{totalAbsent}</h2>
            </div>

            <div className="attendance-card">
              <div className="attendance-card-top">
                <h3>Attendance Rate</h3>
                <span className="attendance-card-icon purple">
                  <Percent size={18} />
                </span>
              </div>
              <h2>{attendanceRate}%</h2>
            </div>
          </div>

          {attendance.length > 0 && (
            <div className="attendance-chart-panel">
              <div className="attendance-panel-title-row">
                <span className="panel-title-icon">
                  <BarChart3 size={18} />
                </span>
                <h2>Course Attendance Rates</h2>
              </div>
              <AnalyticsBarChart
                items={attendanceChartItems}
                unit="%"
                maxValue={100}
                emptyMessage="No attendance records found."
              />
            </div>
          )}

          <div className="attendance-table-container">
            <h2>Attendance Details</h2>

            {attendance.length === 0 ? (
              <div className="ui-empty-state">No attendance records found.</div>
            ) : (
              <div className="attendance-table-scroll">
                <table className="attendance-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Code</th>
                      <th>Total Classes</th>
                      <th>Attended</th>
                      <th>Absent</th>
                      <th>Attendance Rate</th>
                    </tr>
                  </thead>

                  <tbody>
                    {attendance.map((item) => {
                      const rate = item.totalClasses
                        ? ((item.attended / item.totalClasses) * 100).toFixed(1)
                        : "0.0";

                      return (
                        <tr key={item.id}>
                          <td>{item.course}</td>
                          <td>{item.code}</td>
                          <td>{item.totalClasses}</td>
                          <td>{item.attended}</td>
                          <td>{item.absent}</td>
                          <td>
                            <div className="attendance-rate-cell">
                              <div className="attendance-progress">
                                <div
                                  className="attendance-progress-fill"
                                  style={{ width: `${rate}%` }}
                                ></div>
                              </div>
                              <span>{rate}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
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

export default AttendanceDisplay;
