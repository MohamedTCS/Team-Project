import React, { useState } from "react";
import "./DeleteRecord.css";

function DeleteRecord() {
  const [courses, setCourses] = useState([
    { id: 1, name: "Programming", code: "CS101" },
    { id: 2, name: "Database", code: "CS202" },
    { id: 3, name: "Mathematics", code: "MA101" }
  ]);

  const [message, setMessage] = useState("");

  const handleDelete = (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this course?"
    );

    if (confirmed) {
      setCourses(courses.filter(course => course.id !== id));
      setMessage("Course deleted successfully!");
    }
  };

  return (
    <div className="delete-record-container">
      <h1>Delete Course</h1>
      <p>Select a course to delete it</p>

      <div className="delete-course-list">
        {courses.length > 0 ? (
          courses.map(course => (
            <div className="delete-course-item" key={course.id}>
              <div>
                <h3>{course.name}</h3>
                <p>{course.code}</p>
              </div>

              <button
                onClick={() => handleDelete(course.id)}
                className="delete-record-btn"
              >
                Delete
              </button>
            </div>
          ))
        ) : (
          <p className="no-courses">No courses available.</p>
        )}
      </div>

      {message && (
        <p className="delete-success-message">{message}</p>
      )}
    </div>
  );
}

export default DeleteRecord;