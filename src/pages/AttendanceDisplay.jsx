import { useState, useEffect } from "react";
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

  return (
    <div className="attendance-page">
      <div className="attendance-header">
        <h1>My Attendance</h1>
        <p>Track your attendance in all courses</p>
      </div>

      {loading && <p style={{ textAlign: "center" }}>Loading attendance...</p>}

      {error && (
        <div
          style={{
            maxWidth: "800px",
            margin: "0 auto 20px",
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#fee2e2",
            color: "#991b1b",
            textAlign: "center",
          }}
        >
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="attendance-summary">
            <div className="attendance-card">
              <h3>Total Classes</h3>
              <h2>{totalClasses}</h2>
            </div>

            <div className="attendance-card">
              <h3>Attended Classes</h3>
              <h2>{totalAttended}</h2>
            </div>

            <div className="attendance-card">
              <h3>Absent Classes</h3>
              <h2>{totalAbsent}</h2>
            </div>

            <div className="attendance-card">
              <h3>Attendance Rate</h3>
              <h2>{attendanceRate}%</h2>
            </div>
          </div>

          <div className="attendance-table-container">
            <h2>Attendance Details</h2>

            {attendance.length === 0 ? (
              <p>No attendance records found.</p>
            ) : (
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
                          <div className="attendance-progress">
                            <div
                              className="attendance-progress-fill"
                              style={{ width: `${rate}%` }}
                            ></div>
                          </div>
                          <span>{rate}%</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default AttendanceDisplay;
