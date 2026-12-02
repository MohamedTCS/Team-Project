import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AUTH_CHANGE_EVENT,
  clearAuthSession,
  getDashboardPath,
  getStoredToken,
  getStoredUser,
  normalizeRole,
  setAuthSession,
} from "../../utils/auth";
import { apiRequest } from "../../services/api";
import "./Navbar.css";

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());
  const navigate = useNavigate();

  useEffect(() => {
    const syncAuth = () => {
      setCurrentUser(getStoredUser());
    };

    window.addEventListener(AUTH_CHANGE_EVENT, syncAuth);
    window.addEventListener("storage", syncAuth);

    const token = getStoredToken();
    if (token) {
      apiRequest("/api/auth/me")
        .then((data) => {
          if (data?.user) {
            setAuthSession(data.user, token);
          }
        })
        .catch((err) => {
          if (err.status === 401) {
            clearAuthSession();
          }
        });
    }

    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  function handleLogout() {
    clearAuthSession();
    setMenuOpen(false);
    navigate("/login");
  }

  const role = normalizeRole(currentUser?.role);
  const isLoggedIn = Boolean(currentUser);

  let navLinks = [{ name: "Home", href: "/" }];

  if (isLoggedIn) {
    navLinks = [
      { name: "Home", href: "/" },
      { name: "Dashboard", href: getDashboardPath(role) },
    ];

    if (role !== "Admin") {
      navLinks.push({ name: "Courses", href: "/courses" });
    }

    if (role === "Student") {
      navLinks.push(
        { name: "Grades", href: "/grades" },
        { name: "Attendance", href: "/attendance" },
        { name: "Progress", href: "/academic-progress" }
      );
    } else if (role === "Advisor") {
      navLinks.push({ name: "Progress", href: "/academic-progress" });
    }

    navLinks.push({ name: "Profile", href: "/profile" });
  } else {
    navLinks.push({ name: "Login", href: "/login" });
  }

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <Link
          to="/"
          className="navbar-logo"
          onClick={() => setMenuOpen(false)}
        >
          Academic Portal
        </Link>

        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
        >
          ☰
        </button>

        <ul className={`navbar-links ${menuOpen ? "active" : ""}`}>
          {navLinks.map((link) => (
            <li key={link.name}>
              <Link to={link.href} onClick={() => setMenuOpen(false)}>
                {link.name}
              </Link>
            </li>
          ))}
        </ul>

        {!isLoggedIn ? (
          <Link
            to="/register"
            className="navbar-register"
            onClick={() => setMenuOpen(false)}
          >
            Register
          </Link>
        ) : (
          <button
            type="button"
            className="navbar-register"
            onClick={handleLogout}
          >
            Logout
          </button>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
