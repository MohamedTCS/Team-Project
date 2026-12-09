import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  AUTH_CHANGE_EVENT,
  getDashboardPath,
  getStoredUser,
} from "../utils/auth";
import cairoScienceImg from "../assets/cairo-university-faculty-of-science.jpg";
import "./Home.css";

const FEATURES_BY_ROLE = {
  Student: [
    {
      icon: BookOpen,
      title: "Your courses",
      description: "See the courses you are taking and keep your learning organized.",
      to: "/courses",
      action: "Explore courses",
    },
    {
      icon: FileText,
      title: "Grades and attendance",
      description: "Review your course results and attendance records in one place.",
      to: "/grades",
      action: "View grades",
    },
    {
      icon: TrendingUp,
      title: "Academic progress",
      description: "Follow your GPA, completed courses, and term-by-term progress.",
      to: "/academic-progress",
      action: "View progress",
    },
  ],
  Advisor: [
    {
      icon: LayoutDashboard,
      title: "Advisor workspace",
      description: "Open your dashboard to review student needs and advising activity.",
      to: "/advisor-dashboard",
      action: "Open dashboard",
    },
    {
      icon: TrendingUp,
      title: "Student progress",
      description: "Review academic progress and identify where guidance is needed.",
      to: "/academic-progress",
      action: "Review progress",
    },
    {
      icon: BookOpen,
      title: "Course catalogue",
      description: "Browse the courses available across the portal.",
      to: "/courses",
      action: "Explore courses",
    },
  ],
  Instructor: [
    {
      icon: LayoutDashboard,
      title: "Instructor workspace",
      description: "Open your teaching dashboard and manage your academic work.",
      to: "/instructor-dashboard",
      action: "Open dashboard",
    },
    {
      icon: BookOpen,
      title: "Course catalogue",
      description: "Browse course information from the portal.",
      to: "/courses",
      action: "Explore courses",
    },
    {
      icon: UserRound,
      title: "Your profile",
      description: "Keep your account information up to date.",
      to: "/profile",
      action: "View profile",
    },
  ],
  Admin: [
    {
      icon: LayoutDashboard,
      title: "Administration",
      description: "Manage staff accounts and review platform account information.",
      to: "/admin-dashboard",
      action: "Open dashboard",
    },
    {
      icon: BookOpen,
      title: "Course catalogue",
      description: "Browse course information from the portal.",
      to: "/courses",
      action: "Explore courses",
    },
    {
      icon: UserRound,
      title: "Your profile",
      description: "Keep your account information up to date.",
      to: "/profile",
      action: "View profile",
    },
  ],
};

const GUEST_FEATURES = [
  {
    icon: BookOpen,
    title: "Courses in one place",
    description: "Keep course information easy to find and follow.",
    to: "/login",
    action: "Sign in to explore",
  },
  {
    icon: FileText,
    title: "A clearer view of results",
    description: "Access grades and attendance records from your student account.",
    to: "/login",
    action: "Sign in to continue",
  },
  {
    icon: TrendingUp,
    title: "Progress you can follow",
    description: "See your academic progress and GPA trends in one dashboard.",
    to: "/register",
    action: "Create an account",
  },
];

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

  const features =
    (currentUser && FEATURES_BY_ROLE[currentUser.role]) || GUEST_FEATURES;

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-hero-title">
        <img
          src={cairoScienceImg}
          alt="Cairo University Faculty of Science campus"
          className="home-hero-bg"
        />
        <div className="home-hero-overlay" aria-hidden="true" />
        <div className="home-hero-glow" aria-hidden="true" />

        <div className="home-hero-inner">
          <div className="home-hero-copy">
            <p className="home-eyebrow">
              <span className="home-eyebrow-icon">
                <GraduationCap size={18} aria-hidden="true" />
              </span>
              Academic Progress Portal
            </p>
            <h1 id="home-hero-title">
              Academic <span>Progress</span>
            </h1>
            <p className="home-hero-subtitle">
              Your Academic Journey, Organized and Empowered.
            </p>
            <p className="home-hero-description">
              Monitor your performance, manage courses and grades, and follow
              your academic progress with a clear view of what comes next.
            </p>

            <div className="home-hero-actions">
              <Link to="/login" className="home-primary-btn">
                <span>Login</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/register" className="home-secondary-btn">
                <span>Register</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              {currentUser && (
                <Link
                  to={getDashboardPath(currentUser.role)}
                  className="home-dashboard-link"
                >
                  Go to dashboard
                </Link>
              )}
            </div>
          </div>

          <aside className="home-hero-aside" aria-label="Portal highlights">
            <span className="home-aside-kicker">A connected view</span>
            <h2>Everything important, together.</h2>
            <ul className="home-aside-list">
              <li>
                <span className="home-aside-icon">
                  <BookOpen size={17} aria-hidden="true" />
                </span>
                <span>Courses and learning</span>
              </li>
              <li>
                <span className="home-aside-icon">
                  <CalendarCheck size={17} aria-hidden="true" />
                </span>
                <span>Grades and attendance</span>
              </li>
              <li>
                <span className="home-aside-icon">
                  <TrendingUp size={17} aria-hidden="true" />
                </span>
                <span>Academic progress</span>
              </li>
            </ul>
          </aside>
        </div>
      </section>

      <div className="home-main-content">
        <section className="home-feature-section" aria-labelledby="home-features-title">
          <div className="home-section-heading">
            <div>
              <span className="home-section-kicker">Explore the portal</span>
              <h2 id="home-features-title">Tools for your academic journey</h2>
            </div>
            <p>
              Go directly to the resources that help you stay informed,
              organized, and on track.
            </p>
          </div>

          <div className="home-feature-grid">
            {features.map(({ icon: Icon, title, description, to, action }) => (
              <Link className="home-feature-card" key={title} to={to}>
                <span className="home-feature-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="home-feature-action">
                  {action} <ArrowRight size={15} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="home-progress-banner" aria-labelledby="home-banner-title">
          <div>
            <span className="home-section-kicker">Make every step count</span>
            <h2 id="home-banner-title">Your next step starts here.</h2>
            <p>
              Bring your courses, results, attendance, and progress into one
              organized academic experience.
            </p>
          </div>
          <Link
            to={currentUser ? getDashboardPath(currentUser.role) : "/register"}
            className="home-banner-link"
          >
            {currentUser ? "Open your dashboard" : "Get started"}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>
      </div>

      <footer className="home-footer">
        <div className="home-footer-main">
          <div className="home-footer-brand">
            <span className="home-footer-mark">
              <GraduationCap size={20} aria-hidden="true" />
            </span>
            <div>
              <strong>Academic Progress</strong>
              <p>Your academic journey, organized and empowered.</p>
            </div>
          </div>
          <nav className="home-footer-links" aria-label="Footer navigation">
            <Link to="/">Home</Link>
            <Link to="/courses">Courses</Link>
            <Link
              to={currentUser ? getDashboardPath(currentUser.role) : "/login"}
            >
              {currentUser ? "Dashboard" : "Login"}
            </Link>
            <Link to="/register">Register</Link>
          </nav>
        </div>
        <div className="home-footer-requests">
          <strong>Instructor &amp; Advisor Account Requests</strong>
          <p>
            Want to create an Instructor or Advisor account? Contact the
            Administrator:{" "}
            <a href="mailto:samkafishy@gmail.com">samkafishy@gmail.com</a>
          </p>
        </div>
        <div className="home-footer-bottom">
          <span>Academic Progress Portal</span>
          <span>© {new Date().getFullYear()} Academic Progress</span>
        </div>
      </footer>
    </div>
  );
}

export default Home;
