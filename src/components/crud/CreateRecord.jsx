import React, { useState } from "react";
import "./CreateRecord.css";

function CreateRecord() {
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    instructor: "",
    hours: ""
  });

  const [message, setMessage] = useState("");

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    setMessage("Course added successfully!");

    setFormData({
      name: "",
      code: "",
      instructor: "",
      hours: ""
    });
  };

  return (
    <div className="create-record-container">
      <h1>Add New Course</h1>
      <p>Enter the course information below</p>

      <form onSubmit={handleSubmit} className="create-record-form">

        <div className="create-form-group">
          <label>Course Name</label>
          <input
            type="text"
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="Enter course name"
            required
          />
        </div>

        <div className="create-form-group">
          <label>Course Code</label>
          <input
            type="text"
            name="code"
            value={formData.code}
            onChange={handleChange}
            placeholder="Enter course code"
            required
          />
        </div>

        <div className="create-form-group">
          <label>Instructor Name</label>
          <input
            type="text"
            name="instructor"
            value={formData.instructor}
            onChange={handleChange}
            placeholder="Enter instructor name"
            required
          />
        </div>

        <div className="create-form-group">
          <label>Credit Hours</label>
          <input
            type="number"
            name="hours"
            value={formData.hours}
            onChange={handleChange}
            placeholder="Enter credit hours"
            min="1"
            required
          />
        </div>

        <button type="submit" className="create-record-btn">
          Add Course
        </button>

        {message && (
          <p className="create-success-message">{message}</p>
        )}

      </form>
    </div>
  );
}

export default CreateRecord;