import React from "react";
import "./GradesDisplay.css";

function GradesDisplay() {
  const grades = [
    {
      id: 1,
      course: "Programming",
      code: "CS101",
      assignments: 18,
      midterm: 25,
      final: 45,
      total: 88,
      grade: "A"
    },
    {
      id: 2,
      course: "Database",
      code: "CS202",
      assignments: 15,
      midterm: 20,
      final: 40,
      total: 75,
      grade: "B"
    },
    {
      id: 3,
      course: "Mathematics",
      code: "MA101",
      assignments: 17,
      midterm: 22,
      final: 35,
      total: 74,
      grade: "B"
    }
  ];

  return (
    <div className="grades-page">
      <div className="grades-header">
        <h1>My Grades</h1>
        <p>View your academic grades and results</p>
      </div>

      <div className="grades-summary">
        <div className="grade-summary-card">
          <h3>Total Courses</h3>
          <h2>{grades.length}</h2>
        </div>

        <div className="grade-summary-card">
          <h3>Average Score</h3>
          <h2>
            {(
              grades.reduce((sum, item) => sum + item.total, 0) /
              grades.length
            ).toFixed(1)}%
          </h2>
        </div>

        <div className="grade-summary-card">
          <h3>Passed Courses</h3>
          <h2>{grades.filter(item => item.total >= 50).length}</h2>
        </div>
      </div>

      <div className="grades-table-container">
        <h2>Course Results</h2>

        <table className="grades-table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Code</th>
              <th>Assignments</th>
              <th>Midterm</th>
              <th>Final</th>
              <th>Total</th>
              <th>Grade</th>
            </tr>
          </thead>

          <tbody>
            {grades.map(item => (
              <tr key={item.id}>
                <td>{item.course}</td>
                <td>{item.code}</td>
                <td>{item.assignments}</td>
                <td>{item.midterm}</td>
                <td>{item.final}</td>
                <td>{item.total}%</td>
                <td>
                  <span className="grade-badge">{item.grade}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default GradesDisplay;