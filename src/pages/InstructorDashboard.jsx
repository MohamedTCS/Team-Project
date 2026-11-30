import { useNavigate } from 'react-router-dom';
import './InstructorDashboard.css';

function InstructorDashboard() {
  const navigate = useNavigate();

  const instructor = {
    name: 'Dr. Ahmed',
    coursesCount: 4,
    studentsCount: 120,
    averageRating: 4.5,
    pendingReviews: 8
  };

  const courses = [
    {
      id: 1,
      name: 'Database Systems',
      code: 'CS301',
      students: 35,
      progress: 85
    },
    {
      id: 2,
      name: 'Web Development',
      code: 'CS302',
      students: 40,
      progress: 70
    },
    {
      id: 3,
      name: 'Data Structures',
      code: 'CS303',
      students: 25,
      progress: 60
    },
    {
      id: 4,
      name: 'Software Engineering',
      code: 'CS304',
      students: 20,
      progress: 75
    }
  ];

  const students = [
    { id: 1, name: 'Mohamed Ali', course: 'Database Systems', grade: 'A' },
    { id: 2, name: 'Omar Hassan', course: 'Web Development', grade: 'B+' },
    { id: 3, name: 'Ali Ahmed', course: 'Data Structures', grade: 'B' },
    { id: 4, name: 'Youssef Samir', course: 'Software Engineering', grade: 'A-' }
  ];

  const alerts = [
    {
      id: 1,
      title: 'Pending Reviews',
      message: 'You have 8 student reviews waiting for feedback.',
      type: 'warning'
    },
    {
      id: 2,
      title: 'Course Progress',
      message: 'Database Systems is progressing well.',
      type: 'success'
    }
  ];

  return (
    <div className="instructor-dashboard">

      <header className="instructor-header">
        <div>
          <h2>Academic Progress</h2>
          <p>Instructor Dashboard</p>
        </div>

        <div className="instructor-info">
          <div className="instructor-avatar">A</div>
          <span>{instructor.name}</span>
        </div>
      </header>

      <section className="instructor-welcome">
        <h1>Welcome back, {instructor.name}!</h1>
        <p>Manage your courses and monitor your students' performance.</p>
      </section>

      <section className="instructor-stats">

        <div className="instructor-stat-card">
          <h3>My Courses</h3>
          <h2>{instructor.coursesCount}</h2>
          <p>Active Courses</p>
        </div>

        <div className="instructor-stat-card">
          <h3>Total Students</h3>
          <h2>{instructor.studentsCount}</h2>
          <p>Enrolled Students</p>
        </div>

        <div className="instructor-stat-card">
          <h3>Average Rating</h3>
          <h2>{instructor.averageRating}/5</h2>
          <p>Student Feedback</p>
        </div>

        <div className="instructor-stat-card">
          <h3>Pending Reviews</h3>
          <h2>{instructor.pendingReviews}</h2>
          <p>Need Your Attention</p>
        </div>

      </section>

      <section className="instructor-section">
        <h2>My Courses</h2>

        <div className="instructor-courses-grid">
          {courses.map((course) => (
            <div className="instructor-course-card" key={course.id}>
              <span className="instructor-course-code">
                {course.code}
              </span>

              <h3>{course.name}</h3>

              <p>Students: {course.students}</p>

              <div className="instructor-progress-info">
                <span>Course Progress</span>
                <span>{course.progress}%</span>
              </div>

              <div className="instructor-progress-bar">
                <div
                  className="instructor-progress-fill"
                  style={{ width: `${course.progress}%` }}
                />
              </div>

              <button
                type="button"
                onClick={() => navigate(`/courses/${course.id}`)}
              >
                View Details
              </button>

            </div>
          ))}
        </div>
      </section>

      <section className="instructor-section">
        <h2>Student Performance</h2>

        <div className="instructor-table-wrapper">
          <table className="instructor-table">
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Course</th>
                <th>Grade</th>
              </tr>
            </thead>

            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td>{student.name}</td>
                  <td>{student.course}</td>
                  <td>
                    <span className="instructor-grade">
                      {student.grade}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="instructor-section">
        <h2>Academic Alerts</h2>

        <div className="instructor-alerts">
          {alerts.map((alert) => (
            <div
              className={`instructor-alert ${alert.type}`}
              key={alert.id}
            >
              <h3>{alert.title}</h3>
              <p>{alert.message}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="instructor-footer">
        Academic Progress System © 2026
      </footer>

    </div>
  );
}

export default InstructorDashboard;