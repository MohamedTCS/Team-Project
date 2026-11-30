import React from "react";
import "./AttendanceDisplay.css";

function AttendanceDisplay() {
  const attendance = [
    {
      id: 1,
      course: "Programming",
      code: "CS101",
      totalClasses: 20,
      attended: 18,
      absent: 2
    },
    {
      id: 2,
      course: "Database",
      code: "CS202",
      totalClasses: 20,
      attended: 16,
      absent: 4
    },
    {
      id: 3,
      course: "Mathematics",
      code: "MA101",
      totalClasses: 20,
      attended: 19,
      absent: 1
    }
  ];

  const totalClasses = attendance.reduce(
    (sum, item) => sum + item.totalClasses, 0
  );

  const totalAttended = attendance.reduce(
    (sum, item) => sum + item.attended, 0
  );

  const totalAbsent = attendance.reduce(
    (sum, item) => sum + item.absent, 0
  );

  const attendanceRate = totalClasses
    ? ((totalAttended / totalClasses) * 100).toFixed(1)
    : 0;

  return (
    <div className="attendance-page">
      <div className="attendance-header">
        <h1>My Attendance</h1>
        <p>Track your attendance in all courses</p>
      </div>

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
            {attendance.map(item => {
              const rate = (
                (item.attended / item.totalClasses) * 100
              ).toFixed(1);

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
      </div>
    </div>
  );
}

export default AttendanceDisplay;