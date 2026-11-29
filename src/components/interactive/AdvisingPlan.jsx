import React, { useState } from "react";
import "./AdvisingPlan.css";

function AdvisingPlan() {
  const availableCourses = [
    {
      id: 1,
      code: "CS201",
      name: "Data Structures",
      instructor: "Dr. Ahmed",
      credits: 3,
    },
    {
      id: 2,
      code: "CS202",
      name: "Database Systems",
      instructor: "Dr. Sara",
      credits: 3,
    },
    {
      id: 3,
      code: "MATH201",
      name: "Linear Algebra",
      instructor: "Dr. Mohamed",
      credits: 4,
    },
    {
      id: 4,
      code: "CS203",
      name: "Object Oriented Programming",
      instructor: "Dr. Ali",
      credits: 3,
    },
  ];

  const [plan, setPlan] = useState([]);

  const addCourse = (course) => {
    const alreadyAdded = plan.some(
      (item) => item.id === course.id
    );

    if (alreadyAdded) {
      alert("This course is already in your plan.");
      return;
    }

    setPlan([...plan, course]);
  };

  const removeCourse = (courseId) => {
    setPlan(plan.filter((course) => course.id !== courseId));
  };

  const totalCredits = plan.reduce(
    (total, course) => total + course.credits,
    0
  );

  return (
    <div className="advising-container">
      <h2>Academic Advising Plan</h2>
      <p className="advising-description">
        Select courses and organize your semester plan.
      </p>

      <section className="available-courses">
        <h3>Available Courses</h3>

        <div className="advising-courses-grid">
          {availableCourses.map((course) => (
            <div className="advising-course-card" key={course.id}>
              <h4>{course.name}</h4>

              <p>
                <strong>Code:</strong> {course.code}
              </p>

              <p>
                <strong>Instructor:</strong> {course.instructor}
              </p>

              <p>
                <strong>Credits:</strong> {course.credits}
              </p>

              <button
                onClick={() => addCourse(course)}
                disabled={plan.some((item) => item.id === course.id)}
              >
                {plan.some((item) => item.id === course.id)
                  ? "Added"
                  : "Add to Plan"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="selected-plan">
        <h3>My Advising Plan</h3>

        {plan.length === 0 ? (
          <p className="empty-plan">
            No courses added yet. Choose courses above.
          </p>
        ) : (
          <div className="plan-list">
            {plan.map((course) => (
              <div className="plan-item" key={course.id}>
                <div>
                  <h4>{course.name}</h4>
                  <p>
                    {course.code} | {course.credits} Credit Hours
                  </p>
                </div>

                <button
                  className="remove-course"
                  onClick={() => removeCourse(course.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="plan-summary">
          <div>
            <span>Total Courses</span>
            <strong>{plan.length}</strong>
          </div>

          <div>
            <span>Total Credit Hours</span>
            <strong>{totalCredits}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}

export default AdvisingPlan;