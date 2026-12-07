import { useState } from "react";
import "./DisplayRecord.css";

const FALLBACK_COURSES = [
  {
    id: 1,
    name: "Programming",
    code: "CS101",
    instructor: "Ahmed Mohamed",
    hours: 3,
  },
  {
    id: 2,
    name: "Database",
    code: "CS202",
    instructor: "Mohamed Ali",
    hours: 3,
  },
  {
    id: 3,
    name: "Mathematics",
    code: "MA101",
    instructor: "Sara Ahmed",
    hours: 4,
  },
  {
    id: 4,
    name: "Data Structures",
    code: "CS203",
    instructor: "Omar Hassan",
    hours: 3,
  },
];

function DisplayRecords({ courses: propCourses, onViewDetails }) {
  const courses = Array.isArray(propCourses) ? propCourses : FALLBACK_COURSES;
  const [search, setSearch] = useState("");

  const filteredCourses = courses.filter((course) => {
    const q = search.toLowerCase();
    return (
      String(course.name || "").toLowerCase().includes(q) ||
      String(course.code || "").toLowerCase().includes(q) ||
      String(course.instructor || "").toLowerCase().includes(q)
    );
  });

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
              <th>Code</th>
              <th>Course Name</th>
              <th>Instructor</th>
              <th>Credit Hours</th>
              {onViewDetails && <th>Action</th>}
            </tr>
          </thead>

          <tbody>
            {filteredCourses.length > 0 ? (
              filteredCourses.map((course) => (
                <tr key={course.id}>
                  <td>
                    <span className="display-code-pill">{course.code}</span>
                  </td>
                  <td>{course.name}</td>
                  <td>{course.instructor}</td>
                  <td>{course.creditHours ?? course.hours ?? "-"}</td>
                  {onViewDetails && (
                    <td>
                      <button
                        type="button"
                        className="ui-btn-outline"
                        onClick={() => onViewDetails(course)}
                      >
                        View Details
                      </button>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={onViewDetails ? 5 : 4} className="no-records">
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
