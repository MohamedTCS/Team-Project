import React, { useState } from "react";
import "./UpdateRecord.css";

function UpdateRecord() {
  const [course, setCourse] = useState({
    name: "Programming",
    code: "CS101",
    instructor: "Ahmed Mohamed",
    hours: "3"
  });

  const [message, setMessage] = useState("");

  const handleChange = (e) => {
    setCourse({
      ...course,
      [e.target.name]: e.target.value
    });

    setMessage("");
  };

  const handleUpdate = (e) => {
    e.preventDefault();
    setMessage("Course updated successfully!");
  };

  return (
    <div className="update-record-container">
      <h1>Update Course</h1>
      <p>Edit the course information below</p>

      <form onSubmit={handleUpdate} className="update-record-form">

        <div className="update-form-group">
          <label>Course Name</label>
          <input
            type="text"
            name="name"
            value={course.name}
            onChange={handleChange}
            required
          />
        </div>

        <div className="update-form-group">
          <label>Course Code</label>
          <input
            type="text"
            name="code"
            value={course.code}
            onChange={handleChange}
            required
          />
        </div>

        <div className="update-form-group">
          <label>Instructor Name</label>
          <input
            type="text"
            name="instructor"
            value={course.instructor}
            onChange={handleChange}
            required
          />
        </div>

        <div className="update-form-group">
          <label>Credit Hours</label>
          <input
            type="number"
            name="hours"
            value={course.hours}
            onChange={handleChange}
            min="1"
            required
          />
        </div>

        <button type="submit" className="update-record-btn">
          Update Course
        </button>

        {message && (
          <p className="update-success-message">{message}</p>
        )}

      </form>
    </div>
  );
}

export default UpdateRecord;