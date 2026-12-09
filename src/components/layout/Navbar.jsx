import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  ChevronDown,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Search,
  TrendingUp,
  User,
  UserPlus,
  X,
} from "lucide-react";
import {
  AUTH_CHANGE_EVENT,
  clearAuthSession,
  getDashboardPath,
  getStoredToken,
  getStoredUser,
  normalizeRole,
  setAuthSession,
} from "../../utils/auth";
import { apiRequest, resolveAssetUrl } from "../../services/api";
import { getActiveAlertNotifications } from "../../utils/alertNotifications";
import "./Navbar.css";

const NAV_ICONS = {
  Home,
  Dashboard: LayoutDashboard,
  Courses: BookOpen,
  Grades: FileText,
  Attendance: CalendarCheck,
  Progress: TrendingUp,
  Profile: User,
  Login: LogIn,
};

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());
  const [searchQuery, setSearchQuery] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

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

  const role = normalizeRole(currentUser?.role);
  const isLoggedIn = Boolean(currentUser);

  // Fetch real alerts for notification bell (Student and Advisor roles have /api/alerts access)
  useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (!token || (role !== "Student" && role !== "Advisor")) {
      return undefined;
    }

    Promise.all([
      apiRequest("/api/alerts"),
      role === "Student"
        ? apiRequest("/api/notifications").catch(() => ({ notifications: [] }))
        : Promise.resolve({ notifications: [] }),
    ])
      .then(([alertsData, notificationsData]) => {
        if (!active) return;
        setAlerts(getActiveAlertNotifications(alertsData?.alerts || []));
        setNotifications(
          (notificationsData?.notifications || []).filter((n) => !n.read)
        );
      })
      .catch(() => {
        if (active) {
          setAlerts([]);
          setNotifications([]);
        }
      });

    return () => {
      active = false;
    };
  }, [role, location.pathname]);

  function handleLogout() {
    clearAuthSession();
    setMenuOpen(false);
    setNotifOpen(false);
    setAlerts([]);
    setNotifications([]);
    navigate("/login");
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!isLoggedIn) {
      navigate("/login");
      return;
    }
    if (role === "Admin") {
      navigate("/admin-dashboard");
      return;
    }
    navigate(q ? `/courses?search=${encodeURIComponent(q)}` : "/courses");
  }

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

  const isLinkActive = (href) => {
    if (href === "/") return location.pathname === "/";
    if (href === "/courses") return location.pathname.startsWith("/courses");
    return location.pathname === href;
  };

  const userInitial = (currentUser?.fullName || currentUser?.email || "U")
    .charAt(0)
    .toUpperCase();
  const avatarUrl = resolveAssetUrl(currentUser?.profileImage);
  const combinedNotifications = [
    ...notifications.map((n) => ({
      id: `notif-${n.id}`,
      notificationId: n.id,
      alertId: n.alert,
      title: n.title,
      message: n.message,
      semester: n.semester,
      status: n.type === "alert_resolved" ? "resolved" : "dismissed",
    })),
    ...alerts.map((a) => ({
      id: `alert-${a.id}`,
      alertId: a.id,
      title: a.title,
      message: a.message,
      semester: a.semester,
      status: a.status || "open",
    })),
  ];
  const unreadAlertsCount = isLoggedIn ? combinedNotifications.length : 0;

  return (
    <>
      {menuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`app-sidebar ${menuOpen ? "open" : ""}`}
        aria-label="Sidebar navigation"
      >
        <div className="sidebar-brand-row">
          <Link
            to="/"
            className="navbar-logo"
            onClick={() => setMenuOpen(false)}
          >
            <span className="navbar-logo-icon">
              <GraduationCap size={26} />
            </span>
            <span className="navbar-logo-text">
              <span>Academic</span>
              <span>Progress</span>
            </span>
          </Link>

          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <ul className="navbar-links">
            {navLinks.map((link) => {
              const Icon = NAV_ICONS[link.name] || Home;
              const active = isLinkActive(link.href);
              return (
                <li key={link.name}>
                  <Link
                    to={link.href}
                    className={`sidebar-link ${active ? "active" : ""}`}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon size={18} />
                    <span>{link.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar-footer">
          {!isLoggedIn ? (
            <Link
              to="/register"
              className="navbar-register sidebar-action-btn"
              onClick={() => setMenuOpen(false)}
            >
              <UserPlus size={17} />
              <span>Register</span>
            </Link>
          ) : (
            <button
              type="button"
              className="sidebar-logout-link"
              onClick={handleLogout}
            >
              <LogOut size={18} />
              <span>Logout</span>
            </button>
          )}

          {/* Subtle academic illustration matching Midnight Dark sidebar */}
          <div className="sidebar-illustration" aria-hidden="true">
            <svg viewBox="0 0 140 90" width="120" height="76" fill="none">
              <ellipse cx="70" cy="82" rx="52" ry="6" fill="rgba(59,130,246,0.18)" />
              <rect x="28" y="64" width="84" height="14" rx="4" fill="#2563EB" />
              <rect x="33" y="67" width="74" height="8" rx="2" fill="#93C5FD" />
              <rect x="34" y="49" width="72" height="15" rx="4" fill="#7C3AED" />
              <rect x="40" y="52" width="60" height="8" rx="2" fill="#DDD6FE" />
              <path d="M70 18L108 32L70 46L32 32L70 18Z" fill="#3B82F6" />
              <path d="M46 37V47C46 50 56.7 54 70 54C83.3 54 94 50 94 47V37L70 46L46 37Z" fill="#1D4ED8" />
              <path d="M100 35V49" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="100" cy="51" r="3" fill="#F59E0B" />
            </svg>
          </div>
        </div>
      </aside>

      <header className="app-topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <Link
            to="/"
            className="topbar-mobile-brand"
            onClick={() => setMenuOpen(false)}
          >
            <GraduationCap size={20} />
            <span>Academic Progress</span>
          </Link>

          <form className="topbar-search" onSubmit={handleSearchSubmit}>
            <Search size={17} className="topbar-search-icon" />
            <input
              type="search"
              placeholder="Search anything... (e.g. courses, grades)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search courses and academic content"
            />
          </form>
        </div>

        <div className="topbar-right">
          {isLoggedIn ? (
            <>
              <div className="topbar-notif-wrapper">
                <button
                  type="button"
                  className="topbar-bell-btn"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Academic notifications"
                  aria-expanded={notifOpen}
                >
                  <Bell size={19} />
                  {unreadAlertsCount > 0 && (
                    <span className="topbar-bell-badge">
                      {unreadAlertsCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="topbar-notif-dropdown">
                    <div className="topbar-notif-header">
                      <strong>Academic Alerts</strong>
                      <span>{unreadAlertsCount}</span>
                    </div>
                    {combinedNotifications.length === 0 ? (
                      <p className="topbar-notif-empty">
                        No active alerts.
                      </p>
                    ) : (
                      <ul className="topbar-notif-list">
                        {combinedNotifications.slice(0, 6).map((item) => (
                          <li key={item.id}>
                            <Link
                              to={
                                item.alertId
                                  ? `/academic-alerts/${item.alertId}`
                                  : "/academic-alerts"
                              }
                              onClick={() => {
                                setNotifOpen(false);
                                if (item.notificationId) {
                                  apiRequest(
                                    `/api/notifications/${item.notificationId}/read`,
                                    { method: "PATCH" }
                                  ).catch(() => {});
                                  setNotifications((prev) =>
                                    prev.filter(
                                      (n) => n.id !== item.notificationId
                                    )
                                  );
                                }
                              }}
                            >
                              <Award size={15} />
                              <div>
                                <strong>{item.title}</strong>
                                <span>{item.message}</span>
                                <span className="topbar-notif-meta">
                                  {item.semester || "All semesters"} ·{" "}
                                  {item.status}
                                </span>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                    {combinedNotifications.length > 0 && (
                      <Link
                        className="topbar-notif-all"
                        to="/academic-alerts"
                        onClick={() => setNotifOpen(false)}
                      >
                        View all alerts
                      </Link>
                    )}
                  </div>
                )}
              </div>

              <Link to="/profile" className="topbar-profile-pill">
                <span className="topbar-avatar">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={currentUser?.fullName || "User"} />
                  ) : (
                    userInitial
                  )}
                </span>
                <span className="topbar-profile-text">
                  <span className="topbar-user-name">
                    {currentUser?.fullName || "User"}
                  </span>
                  <span className="topbar-user-role">
                    {role} <ChevronDown size={13} />
                  </span>
                </span>
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className="topbar-ghost-link">
                <LogIn size={16} />
                <span>Login</span>
              </Link>
              <Link to="/register" className="topbar-action-btn">
                <UserPlus size={16} />
                <span>Register</span>
              </Link>
            </>
          )}
        </div>
      </header>
    </>
  );
}

export default Navbar;
