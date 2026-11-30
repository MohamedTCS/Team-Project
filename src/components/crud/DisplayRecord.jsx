import React, { useState } from "react";
import "./DisplayRecords.css";

function DisplayRecords() {
  const [courses] = useState([
    {
      id: 1,
      name: "Programming",
      code: "CS101",
      instructor: "Ahmed Mohamed",
      hours: 3
    },
    {
      id: 2,
      name: "Database",
      code: "CS202",
      instructor: "Mohamed Ali",
      hours: 3
    },
    {
      id: 3,
      name: "Mathematics",
      code: "MA101",
      instructor: "Sara Ahmed",
      hours: 4
    },
    {
      id: 4,
      name: "Data Structures",
      code: "CS203",
      instructor: "Omar Hassan",
      hours: 3
    }
  ]);

  const [search, setSearch] = useState("");

  const filteredCourses = courses.filter(course =>
    course.name.toLowerCase().includes(search.toLowerCase()) ||
    course.code.toLowerCase().includes(search.toLowerCase()) ||
    course.instructor.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="display-records-container">
      <div className="display-records-header">
        <h1>Courses List</h1>
        <p>View and search all available courses</p>
      </div>

      <div className="display-records-search">
        <input
          type="text"
          placeholder="Search by course name, code or instructor..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="display-records-count">
        Total Courses: {filteredCourses.length}
      </div>

      <div className="display-records-table-container">
        <table className="display-records-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Course Name</th>
              <th>Course Code</th>
              <th>Instructor</th>
              <th>Credit Hours</th>
            </tr>
          </thead>

          <tbody>
            {filteredCourses.length > 0 ? (
              filteredCourses.map(course => (
                <tr key={course.id}>
                  <td>{course.id}</td>
                  <td>{course.name}</td>
                  <td>{course.code}</td>
                  <td>{course.instructor}</td>
                  <td>{course.hours}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" className="no-records">
                  No courses found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default DisplayRecords;