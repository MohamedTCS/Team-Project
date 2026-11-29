import React from "react";
import { useParams, useNavigate } from "react-router-dom";
import "./CourseDetails.css";

function CourseDetails() {
  const { courseId } = useParams();
  const navigate = useNavigate();

  const courses = [
    {
      id: 1,
      name: "Programming",
      code: "CS101",
      instructor: "Ahmed Mohamed",
      creditHours: 3,
      semester: "First Semester",
      description: "Learn programming fundamentals and problem solving.",
      objectives: [
        "Understand programming basics.",
        "Learn variables and control structures.",
        "Write and debug programs."
      ],
      topics: [
        "Introduction to Programming",
        "Variables and Data Types",
        "Conditions and Loops",
        "Functions",
        "Object Oriented Programming"
      ],
      schedule: [
        { day: "Sunday", time: "10:00 AM - 12:00 PM" },
        { day: "Tuesday", time: "12:00 PM - 2:00 PM" }
      ]
    },
    {
      id: 2,
      name: "Database",
      code: "CS202",
      instructor: "Mohamed Ali",
      creditHours: 3,
      semester: "Second Semester",
      description: "Learn database concepts and SQL.",
      objectives: [
        "Understand database systems.",
        "Design relational databases.",
        "Write SQL queries."
      ],
      topics: [
        "Database Introduction",
        "ER Diagrams",
        "Relational Model",
        "SQL",
        "Database Relationships"
      ],
      schedule: [
        { day: "Monday", time: "10:00 AM - 12:00 PM" },
        { day: "Wednesday", time: "12:00 PM - 2:00 PM" }
      ]
    },
    {
      id: 3,
      name: "Mathematics",
      code: "MA101",
      instructor: "Sara Ahmed",
      creditHours: 4,
      semester: "First Semester",
      description: "Study fundamental mathematical concepts.",
      objectives: [
        "Understand mathematical principles.",
        "Develop analytical thinking.",
        "Solve mathematical problems."
      ],
      topics: [
        "Algebra",
        "Calculus",
        "Linear Algebra",
        "Functions"
      ],
      schedule: [
        { day: "Sunday", time: "12:00 PM - 2:00 PM" },
        { day: "Thursday", time: "10:00 AM - 12:00 PM" }
      ]
    },
    {
      id: 4,
      name: "Data Structures",
      code: "CS203",
      instructor: "Omar Hassan",
      creditHours: 3,
      semester: "Second Semester",
      description: "Study fundamental data structures and algorithms.",
      objectives: [
        "Understand basic data structures.",
        "Implement arrays, linked lists, stacks and queues.",
        "Analyze algorithms and their complexity."
      ],
      topics: [
        "Introduction to Data Structures",
        "Arrays and Linked Lists",
        "Stacks and Queues",
        "Trees and Graphs",
        "Searching and Sorting"
      ],
      schedule: [
        { day: "Sunday", time: "10:00 AM - 12:00 PM" },
        { day: "Tuesday", time: "12:00 PM - 2:00 PM" }
      ]
    }
  ];

  const course = courses.find(
    (item) => item.id === Number(courseId)
  );

  if (!course) {
    return (
      <div className="course-details-page">
        <h1>Course Not Found</h1>
        <button
          className="back-courses-btn"
          onClick={() => navigate("/courses")}
        >
          Back to Courses
        </button>
      </div>
    );
  }

  return (
    <div className="course-details-page">

      <div className="course-details-header">
        <h1>Course Details</h1>
        <p>View complete information about your course</p>
      </div>

      <div className="course-info-card">
        <h2>{course.name}</h2>
        <p>{course.description}</p>

        <div className="course-meta">
          <span><strong>Course Code:</strong> {course.code}</span>
          <span><strong>Instructor:</strong> {course.instructor}</span>
          <span><strong>Credit Hours:</strong> {course.creditHours}</span>
          <span><strong>Semester:</strong> {course.semester}</span>
        </div>
      </div>

      <div className="details-section">
        <h2>Course Objectives</h2>
        <ul>
          {course.objectives.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      </div>

      <div className="details-section">
        <h2>Course Topics</h2>
        <ul>
          {course.topics.map((topic, index) => (
            <li key={index}>{topic}</li>
          ))}
        </ul>
      </div>

      <div className="details-section">
        <h2>Course Schedule</h2>
        <div className="schedule-list">
          {course.schedule.map((item, index) => (
            <div className="schedule-item" key={index}>
              <strong>{item.day}</strong>
              <span>{item.time}</span>
            </div>
          ))}
        </div>
      </div>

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