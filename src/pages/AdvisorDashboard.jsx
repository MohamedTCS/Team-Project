import './AdvisorDashboard.css'

function AdvisorDashboard() {

  // Temporary data until Backend is ready
  const advisor = {
    name: 'Dr. Sarah',
    totalStudents: 85,
    studentsAtRisk: 12,
    pendingRequests: 8,
    averageProgress: 78
  }

  const students = [
    {
      id: 1,
      name: 'Mohamed Ali',
      studentId: '2024001',
      gpa: 2.1,
      attendance: 65,
      status: 'At Risk'
    },
    {
      id: 2,
      name: 'Omar Hassan',
      studentId: '2024002',
      gpa: 3.5,
      attendance: 95,
      status: 'Good'
    },
    {
      id: 3,
      name: 'Ali Ahmed',
      studentId: '2024003',
      gpa: 1.8,
      attendance: 55,
      status: 'At Risk'
    },
    {
      id: 4,
      name: 'Youssef Samir',
      studentId: '2024004',
      gpa: 3.2,
      attendance: 88,
      status: 'Good'
    }
  ]

  const requests = [
    {
      id: 1,
      student: 'Mohamed Ali',
      subject: 'Low Academic Performance',
      date: '2026-11-25'
    },
    {
      id: 2,
      student: 'Ali Ahmed',
      subject: 'Attendance Problem',
      date: '2026-11-27'
    },
    {
      id: 3,
      student: 'Omar Hassan',
      subject: 'Course Selection',
      date: '2026-11-28'
    }
  ]

  const alerts = [
    {
      id: 1,
      title: 'High Risk Students',
      message: '12 students need academic attention.',
      type: 'danger'
    },
    {
      id: 2,
      title: 'Pending Advising Requests',
      message: 'You have 8 requests waiting for review.',
      type: 'warning'
    }
  ]

  return (
    <div className="advisor-dashboard">

      {/* Header */}
      <header className="advisor-header">
        <div>
          <h2>Academic Progress</h2>
          <p>Advisor Dashboard</p>
        </div>

        <div className="advisor-info">
          <div className="advisor-avatar">S</div>
          <span>{advisor.name}</span>
        </div>
      </header>

      {/* Welcome */}
      <section className="advisor-welcome">
        <h1>Welcome back, {advisor.name}!</h1>
        <p>
          Monitor students' academic performance and manage advising requests.
        </p>
      </section>

      {/* Statistics */}
      <section className="advisor-stats">

        <div className="advisor-stat-card">
          <h3>Total Students</h3>
          <h2>{advisor.totalStudents}</h2>
          <p>Assigned Students</p>
        </div>

        <div className="advisor-stat-card">
          <h3>Students At Risk</h3>
          <h2>{advisor.studentsAtRisk}</h2>
          <p>Need Attention</p>
        </div>

        <div className="advisor-stat-card">
          <h3>Pending Requests</h3>
          <h2>{advisor.pendingRequests}</h2>
          <p>Waiting for Review</p>
        </div>

        <div className="advisor-stat-card">
          <h3>Average Progress</h3>
          <h2>{advisor.averageProgress}%</h2>
          <p>Academic Progress</p>
        </div>

      </section>

      {/* Students */}
      <section className="advisor-section">
        <h2>Students Overview</h2>

        <div className="advisor-table-wrapper">
          <table className="advisor-table">

            <thead>
              <tr>
                <th>Student Name</th>
                <th>Student ID</th>
                <th>GPA</th>
                <th>Attendance</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td>{student.name}</td>
                  <td>{student.studentId}</td>
                  <td>{student.gpa}</td>
                  <td>{student.attendance}%</td>
                  <td>
                    <span
                      className={`advisor-status ${
                        student.status === 'At Risk' ? 'risk' : 'good'
                      }`}
                    >
                      {student.status}
                    </span>
                  </td>
                </tr>
              ))}

            </tbody>
          </table>
        </div>
      </section>

      {/* Advising Requests */}
      <section className="advisor-section">
        <h2>Recent Advising Requests</h2>

        <div className="advisor-requests">
          {requests.map((request) => (
            <div className="advisor-request-card" key={request.id}>
              <div>
                <h3>{request.student}</h3>
                <p>{request.subject}</p>
              </div>

              <span>{request.date}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Alerts */}
      <section className="advisor-section">
        <h2>Academic Alerts</h2>

        <div className="advisor-alerts">
          {alerts.map((alert) => (
            <div
              className={`advisor-alert ${alert.type}`}
              key={alert.id}
            >
              <h3>{alert.title}</h3>
              <p>{alert.message}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="advisor-footer">
        Academic Progress System © 2026
      </footer>

    </div>
  )
}

export default AdvisorDashboard