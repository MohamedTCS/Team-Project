import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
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
        <div className="home-hero-card">
          {/* Cairo University Image */}
          <div className="home-image-frame">
            <img
              src="https://media.alayamegy.com/2025/10/large/38/7/844.jpg"
              alt="Cairo University Main Building"
              className="home-hero-image"
            />
          </div>

          <div className="home-hero-text">
            <h1>Welcome to Academic Progress System</h1>

            <p>
              Monitor your academic performance, track attendance, view grades,
              and stay updated with academic alerts.
            </p>

            {currentUser && (
              <div className="home-buttons">
                <Link
                  to={getDashboardPath(currentUser.role)}
                  className="home-login-btn"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight size={17} />
                </Link>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default Home;
