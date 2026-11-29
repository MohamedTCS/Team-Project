import React from "react";
import "./SingleRecordDetails.css";

function SingleRecordDetails() {
  const course = {
    id: 1,
    name: "Data Structures",
    code: "CS203",
    instructor: "Dr. Ahmed Mohamed",
    hours: 3,
    semester: "Fall 2026",
    department: "Computer Science",
    description:
      "This course introduces students to fundamental data structures and algorithms used in computer science.",
    topics: [
      "Arrays",
      "Linked Lists",
      "Stacks and Queues",
      "Trees",
      "Graphs",
      "Searching and Sorting"
    ]
  };

  return (
    <div className="single-record-container">
      <div className="single-record-header">
        <h1>Course Details</h1>
        <p>View complete information about this course</p>
      </div>

      <div className="single-record-card">
        <div className="single-record-title">
          <h2>{course.name}</h2>
          <span>{course.code}</span>
        </div>

        <div className="single-record-info">
          <div>
            <strong>Course ID:</strong>
            <span>{course.id}</span>
          </div>

          <div>
            <strong>Instructor:</strong>
            <span>{course.instructor}</span>
          </div>

          <div>
            <strong>Credit Hours:</strong>
            <span>{course.hours}</span>
          </div>

          <div>
            <strong>Semester:</strong>
            <span>{course.semester}</span>
          </div>

          <div>
            <strong>Department:</strong>
            <span>{course.department}</span>
          </div>
        </div>

        <div className="single-record-description">
          <h3>Course Description</h3>
          <p>{course.description}</p>
        </div>

        <div className="single-record-topics">
          <h3>Course Topics</h3>

          <ul>
            {course.topics.map((topic, index) => (
              <li key={index}>{topic}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default SingleRecordDetails;