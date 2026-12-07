import { useState } from "react";
import "./UpdateRecord.css";

function UpdateRecord({ courses, onUpdateCourse }) {
  const initialCourse =
    courses && courses.length > 0
      ? {
          id: courses[0].id,
          name: courses[0].name,
          code: courses[0].code,
          instructor: courses[0].instructor || "",
          hours: String(courses[0].hours || 3),
        }
      : {
          name: "Programming",
          code: "CS101",
          instructor: "Ahmed Mohamed",
          hours: "3",
        };

  const [course, setCourse] = useState(initialCourse);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSelectCourse = (e) => {
    const selected = courses.find((c) => String(c.id) === e.target.value);
    if (selected) {
      setCourse({
        id: selected.id,
        name: selected.name,
        code: selected.code,
        instructor: selected.instructor || "",
        hours: String(selected.hours || 3),
      });
      setFieldErrors({});
      setError("");
      setMessage("");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setCourse({
      ...course,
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

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    const nextErrors = {};
    if (course.name.trim().length < 2) {
      nextErrors.name = "Please enter a course name (at least 2 characters).";
    }
    if (course.code.trim().length < 2) {
      nextErrors.code = "Please enter a course code (at least 2 characters).";
    }
    if (course.instructor.trim().length < 2) {
      nextErrors.instructor =
        "Please enter an instructor name (at least 2 characters).";
    }
    const parsedHours = Number(course.hours);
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
      if (onUpdateCourse) {
        await onUpdateCourse({
          ...course,
          name: course.name.trim(),
          code: course.code.trim(),
          instructor: course.instructor.trim(),
          hours: parsedHours,
        });
      }
      setMessage("Course updated successfully!");
    } catch (err) {
      setError(err.message || "Unable to update course. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="update-record-container">
      <h1>Update Course</h1>
      <p>Edit the course information below</p>

      {error && <p className="ui-feedback-error">{error}</p>}
      {message && (
        <p className="update-success-message ui-feedback-success">{message}</p>
      )}

      <form onSubmit={handleUpdate} className="update-record-form" noValidate>
        {courses && courses.length > 0 && (
          <div className="update-form-group">
            <label>Select Course</label>
            <select
              value={course.id || ""}
              onChange={handleSelectCourse}
              disabled={submitting}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="update-form-group">
          <label>Course Name</label>
          <input
            type="text"
            name="name"
            value={course.name}
            onChange={handleChange}
            className={fieldErrors.name ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.name && (
            <p className="ui-field-error">{fieldErrors.name}</p>
          )}
        </div>

        <div className="update-form-group">
          <label>Course Code</label>
          <input
            type="text"
            name="code"
            value={course.code}
            onChange={handleChange}
            className={fieldErrors.code ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.code && (
            <p className="ui-field-error">{fieldErrors.code}</p>
          )}
        </div>

        <div className="update-form-group">
          <label>Instructor Name</label>
          <input
            type="text"
            name="instructor"
            value={course.instructor}
            onChange={handleChange}
            className={fieldErrors.instructor ? "ui-input-invalid" : ""}
            disabled={submitting}
          />
          {fieldErrors.instructor && (
            <p className="ui-field-error">{fieldErrors.instructor}</p>
          )}
        </div>

        <div className="update-form-group">
          <label>Credit Hours</label>
          <input
            type="number"
            name="hours"
            value={course.hours}
            onChange={handleChange}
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
          className="update-record-btn"
          disabled={submitting}
        >
          {submitting ? "Updating Course..." : "Update Course"}
        </button>
      </form>
    </div>
  );
}

export default UpdateRecord;
