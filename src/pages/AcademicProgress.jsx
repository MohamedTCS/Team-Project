import React from "react";
import "./AcademicProgress.css";

function AcademicProgress() {
  const progress = {
    gpa: 3.25,
    completedHours: 75,
    totalHours: 132,
    completedCourses: 25,
    totalCourses: 44
  };

  const hoursPercentage = (
    (progress.completedHours / progress.totalHours) * 100
  ).toFixed(1);

  const coursesPercentage = (
    (progress.completedCourses / progress.totalCourses) * 100
  ).toFixed(1);

  return (
    <div className="academic-progress-page">
      <div className="progress-header">
        <h1>Academic Progress</h1>
        <p>Track your academic performance and study progress</p>
      </div>

      <div className="progress-summary">
        <div className="progress-card">
          <h3>Current GPA</h3>
          <h2>{progress.gpa} / 4.0</h2>
        </div>

        <div className="progress-card">
          <h3>Completed Hours</h3>
          <h2>{progress.completedHours}</h2>
        </div>

        <div className="progress-card">
          <h3>Completed Courses</h3>
          <h2>{progress.completedCourses}</h2>
        </div>
      </div>

      <div className="progress-details">
        <h2>Degree Completion</h2>

        <div className="progress-item">
          <div className="progress-label">
            <span>Credit Hours</span>
            <strong>
              {progress.completedHours} / {progress.totalHours}
            </strong>
          </div>

          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${hoursPercentage}%` }}
            ></div>
          </div>

          <p>{hoursPercentage}% Completed</p>
        </div>

        <div className="progress-item">
          <div className="progress-label">
            <span>Courses</span>
            <strong>
              {progress.completedCourses} / {progress.totalCourses}
            </strong>
          </div>

          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${coursesPercentage}%` }}
            ></div>
          </div>

          <p>{coursesPercentage}% Completed</p>
        </div>
      </div>

      <div className="progress-message">
        <h2>Keep Going!</h2>
        <p>
          You are making progress toward completing your degree.
          Keep working hard to achieve your academic goals.
        </p>
      </div>
    </div>
  );
}

export default AcademicProgress;