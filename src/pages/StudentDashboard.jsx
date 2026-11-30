import { useNavigate } from 'react-router-dom';
import './StudentDashboard.css';

function StudentDashboard() {
  const navigate = useNavigate();

  // Temporary data until Backend is ready
  const student = {
    name: 'Mohamed',
    studentId: '2024001',
    gpa: 3.4,
    attendance: 92,
    coursesCount: 5,
    completedCourses: 3
  };

  const courses = [
    {
      id: 1,
      name: 'Database Systems',
      code: 'CS301',
      grade: 'A',
      progress: 85
    },
    {
      id: 2,
      name: 'Web Development',
      code: 'CS302',
      grade: 'B+',
      progress: 70
    },
    {
      id: 3,
      name: 'Data Structures',
      code: 'CS303',
      grade: 'B',
      progress: 60
    }
  ];

  const alerts = [
    {
      id: 1,
      title: 'Academic Performance',
      message: 'Your Database Systems performance is good.',
      type: 'success'
    },
    {
      id: 2,
      title: 'Attendance Reminder',
      message: 'Keep maintaining your attendance.',
      type: 'warning'
    }
  ];

  return (
    <div className="student-dashboard">

      <header className="student-header">
        <div>
          <h2>Academic Progress</h2>
          <p>Student Dashboard</p>
        </div>

        <div className="student-info">
          <div className="student-avatar">M</div>
          <span>{student.name}</span>
        </div>
      </header>

      <section className="student-welcome">
        <h1>Welcome back, {student.name}!</h1>
        <p>
          Here is an overview of your academic performance.
        </p>
      </section>

      <section className="student-stats">

        <div className="stat-card">
          <h3>Total Courses</h3>
          <h2>{student.coursesCount}</h2>
          <p>Enrolled Courses</p>
        </div>

        <div className="stat-card">
          <h3>Current GPA</h3>
          <h2>{student.gpa}</h2>
          <p>Out of 4.0</p>
        </div>

        <div className="stat-card">
          <h3>Attendance</h3>
          <h2>{student.attendance}%</h2>
          <p>Overall Attendance</p>
        </div>

        <div className="stat-card">
          <h3>Completed</h3>
          <h2>{student.completedCourses}</h2>
          <p>Completed Courses</p>
        </div>

      </section>

      <section className="student-section">

        <h2>My Courses</h2>

        <div className="courses-grid">

          {courses.map((course) => (
            <div className="course-card" key={course.id}>

              <span className="course-code">
                {course.code}
              </span>

              <h3>{course.name}</h3>

              <p>Current Grade: {course.grade}</p>

              <div className="progress-info">
                <span>Progress</span>
                <span>{course.progress}%</span>
              </div>

              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${course.progress}%` }}
                ></div>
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

      <section className="student-section">

        <h2>Academic Alerts</h2>

        <div className="alerts-list">

          {alerts.map((alert) => (
            <div
              className={`alert-card ${alert.type}`}
              key={alert.id}
            >
              <div>
                <h3>{alert.title}</h3>
                <p>{alert.message}</p>
              </div>
            </div>
          ))}

        </div>

      </section>

      <footer className="student-footer">
        Academic Progress System © 2026
      </footer>

    </div>
  );
}

export default StudentDashboard;