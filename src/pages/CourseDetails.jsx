import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import SingleRecordDetails from "../components/crud/SingleRecordDetails";
import ReviewsRating from "../components/interactive/ReviewsRating";
import { apiRequest } from "../services/api";
import "./CourseDetails.css";

function CourseDetails() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest(`/api/courses/${courseId}`)
      .then((data) => {
        if (!active) return;
        setCourse(data?.course || null);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load course details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [courseId]);

  if (loading) {
    return (
      <div className="course-details-page">
        <p style={{ textAlign: "center" }}>Loading course details...</p>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="course-details-page">
        <h1>{error ? "Unable to Load Course" : "Course Not Found"}</h1>
        {error && <p style={{ color: "#991b1b" }}>{error}</p>}
        <button
          className="back-courses-btn"
          onClick={() => navigate("/courses")}
        >
          Back to Courses
        </button>
      </div>
    );
  }

  const objectives = course.objectives || [];
  const schedule = course.schedule || [];

  return (
    <div className="course-details-page">
      <SingleRecordDetails course={course} />

      {objectives.length > 0 && (
        <div className="details-section">
          <h2>Course Objectives</h2>
          <ul>
            {objectives.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {schedule.length > 0 && (
        <div className="details-section">
          <h2>Course Schedule</h2>
          <div className="schedule-list">
            {schedule.map((item, index) => (
              <div className="schedule-item" key={index}>
                <strong>{item.day}</strong>
                <span>{item.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ReviewsRating courseId={course.id} />

      <button
        className="back-courses-btn"
        type="button"
        onClick={() => navigate("/courses")}
      >
        Back to Courses
      </button>
    </div>
  );
}

export default CourseDetails;
