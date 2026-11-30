import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./CoursesList.css";

function CoursesList() {
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  const courses = [
    {
      id: 1,
      name: "Programming",
      code: "CS101",
      instructor: "Ahmed Mohamed",
      hours: 3,
      semester: "First Semester"
    },
    {
      id: 2,
      name: "Database",
      code: "CS202",
      instructor: "Mohamed Ali",
      hours: 3,
      semester: "Second Semester"
    },
    {
      id: 3,
      name: "Mathematics",
      code: "MA101",
      instructor: "Sara Ahmed",
      hours: 4,
      semester: "First Semester"
    },
    {
      id: 4,
      name: "Data Structures",
      code: "CS203",
      instructor: "Omar Hassan",
      hours: 3,
      semester: "Second Semester"
    }
  ];

  const filteredCourses = courses.filter((course) =>
    course.name.toLowerCase().includes(search.toLowerCase()) ||
    course.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="courses-page">

      <div className="courses-header">
        <h1>Courses List</h1>
        <p>View all your registered courses</p>
      </div>

      <div className="courses-search">
        <input
          type="text"
          placeholder="Search courses..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="courses-grid">

        {filteredCourses.length > 0 ? (
          filteredCourses.map((course) => (

            <div className="course-card" key={course.id}>

              <h2>{course.name}</h2>

              <p><strong>Course Code:</strong> {course.code}</p>

              <p><strong>Instructor:</strong> {course.instructor}</p>

              <p><strong>Credit Hours:</strong> {course.hours}</p>

              <p><strong>Semester:</strong> {course.semester}</p>

              <button
                type="button"
                onClick={() => navigate(`/courses/${course.id}`)}
              >
                View Details
              </button>

            </div>

          ))
        ) : (
          <p className="no-courses">No courses found.</p>
        )}

      </div>

    </div>
  );
}

export default CoursesList;