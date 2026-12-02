import { useState } from "react";
import "./CreateRecord.css";

function CreateRecord({ onCreateCourse }) {
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    instructor: "",
    hours: "",
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setError("");
    setMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    const nextErrors = {};
    if (formData.name.trim().length < 2) {
      nextErrors.name = "Please enter a course name (at least 2 characters).";
    }
    if (formData.code.trim().length < 2) {
      nextErrors.code = "Please enter a course code (at least 2 characters).";
    }
    if (formData.instructor.trim().length < 2) {
      nextErrors.instructor =
        "Please enter an instructor name (at least 2 characters).";
    }
    const parsedHours = Number(formData.hours);
    if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 12) {
      nextErrors.hours = "Credit hours must be between 1 and 12.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Please correct the highlighted fields.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      if (onCreateCourse) {
        await onCreateCourse({
          name: formData.name.trim(),
          code: formData.code.trim(),
          instructor: formData.instructor.trim(),
          hours: parsedHours,
        });
      }

      setMessage("Course added successfully!");
      setFormData({
        name: "",
        code: "",
        instructor: "",
        hours: "",
      });
    } catch (err) {
      setError(err.message || "Unable to add course. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="create-record-container">
      <h1>Add New Course</h1>
      <p>Enter the course information below</p>

      {error && <p className="ui-feedback-error">{error}</p>}
      {message && <p className="create-success-message ui-feedback-success">{message}</p>}

      <form onSubmit={handleSubmit} className="create-record-form" noValidate>
        <div className="create-form-group">
          <label>Course Name</label>
          <input
            type="text"
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="Enter course name"
            className={fieldErrors.name ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.name && (
            <p className="ui-field-error">{fieldErrors.name}</p>
          )}
        </div>

        <div className="create-form-group">
          <label>Course Code</label>
          <input
            type="text"
            name="code"
            value={formData.code}
            onChange={handleChange}
            placeholder="Enter course code"
            className={fieldErrors.code ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.code && (
            <p className="ui-field-error">{fieldErrors.code}</p>
          )}
        </div>

        <div className="create-form-group">
          <label>Instructor Name</label>
          <input
            type="text"
            name="instructor"
            value={formData.instructor}
            onChange={handleChange}
            placeholder="Enter instructor name"
            className={fieldErrors.instructor ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.instructor && (
            <p className="ui-field-error">{fieldErrors.instructor}</p>
          )}
        </div>

        <div className="create-form-group">
          <label>Credit Hours</label>
          <input
            type="number"
            name="hours"
            value={formData.hours}
            onChange={handleChange}
            placeholder="Enter credit hours (1-12)"
            min="1"
            max="12"
            className={fieldErrors.hours ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.hours && (
            <p className="ui-field-error">{fieldErrors.hours}</p>
          )}
        </div>

        <button
          type="submit"
          className="create-record-btn"
          disabled={submitting}
        >
          {submitting ? "Adding Course..." : "Add Course"}
        </button>
      </form>
    </div>
  );
}

export default CreateRecord;
