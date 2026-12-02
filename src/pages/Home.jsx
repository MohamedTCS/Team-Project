import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  AUTH_CHANGE_EVENT,
  getDashboardPath,
  getStoredUser,
} from "../utils/auth";
import "./Home.css";

function Home() {
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());

  useEffect(() => {
    const syncAuth = () => setCurrentUser(getStoredUser());
    window.addEventListener(AUTH_CHANGE_EVENT, syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  return (
    <div className="home-container">
      <main className="home-content">
        {/* Cairo University Image */}
        <img
          src="https://media.alayamegy.com/2025/10/large/38/7/844.jpg"
          alt="Cairo University Main Building"
          style={{
            width: "100%",
            maxWidth: "900px",
            height: "350px",
            objectFit: "cover",
            borderRadius: "20px",
            boxShadow: "0 5px 20px rgba(0,0,0,0.15)",
            marginBottom: "25px",
          }}
        />

        <h1>Welcome to Academic Progress System</h1>

        <p>
          Monitor your academic performance, track attendance, view grades, and
          stay updated with academic alerts.
        </p>

        {currentUser && (
          <div className="home-buttons">
            <Link
              to={getDashboardPath(currentUser.role)}
              className="home-login-btn"
            >
              Go to Dashboard
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

export default Home;
