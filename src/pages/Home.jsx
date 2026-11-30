import { Link } from 'react-router-dom'
import './Home.css'

function Home() {
  return (
    <div className="home-container">

      <nav className="home-navbar">
        <h2>Academic Progress</h2>

        <div className="home-nav-links">
          <Link to="/login">Login</Link>
          <Link to="/register">Register</Link>
        </div>
      </nav>

      <main className="home-content">

        {/* Cairo University Image */}
        <img
          src="https://media.alayamegy.com/2025/10/large/38/7/844.jpg"
          alt="Cairo University Main Building"
          style={{
            width: '100%',
            maxWidth: '900px',
            height: '350px',
            objectFit: 'cover',
            borderRadius: '20px',
            boxShadow: '0 5px 20px rgba(0,0,0,0.15)',
            marginBottom: '25px'
          }}
        />

        <h1>
          Welcome to Academic Progress System
        </h1>

        <p>
          Monitor your academic performance,
          track attendance, view grades,
          and stay updated with academic alerts.
        </p>

        <div className="home-buttons">
          <Link to="/login" className="home-login-btn">
            Login
          </Link>

          <Link to="/register" className="home-register-btn">
            Get Started
          </Link>
        </div>

      </main>

    </div>
  )
}

export default Home