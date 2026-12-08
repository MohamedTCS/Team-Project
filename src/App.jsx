import { Routes, Route, useLocation } from "react-router-dom";

import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";

import ProtectedRoute from "./components/auth/ProtectedRoute";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Profile from "./pages/Profile";

import StudentDashboard from "./pages/StudentDashboard";
import InstructorDashboard from "./pages/InstructorDashboard";
import AdvisorDashboard from "./pages/AdvisorDashboard";
import AdminDashboard from "./pages/AdminDashboard";

import CoursesList from "./pages/CoursesList";
import CourseDetails from "./pages/CourseDetails";
import GradesDisplay from "./pages/GradesDisplay";
import AttendanceDisplay from "./pages/AttendanceDisplay";
import AcademicProgress from "./pages/AcademicProgress";
import AcademicAlerts from "./pages/AcademicAlerts";

import "./App.css";
import "./styles/gradeColors.css";

function App() {
  const location = useLocation();
  const isAuthPage =
    location.pathname === "/login" || location.pathname === "/register";

  return (
    <div className={`app-layout ${isAuthPage ? "auth-layout" : ""}`}>
      {!isAuthPage && <Navbar />}

      <main className="app-main">
        <Routes>
          {/* Public Pages */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected Pages */}
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />

          {/* Student Pages */}
          <Route
            path="/student-dashboard"
            element={
              <ProtectedRoute allowedRoles={["Student"]}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/courses"
            element={
              <ProtectedRoute>
                <CoursesList />
              </ProtectedRoute>
            }
          />

          <Route
            path="/courses/:courseId"
            element={
              <ProtectedRoute>
                <CourseDetails />
              </ProtectedRoute>
            }
          />

          <Route
            path="/grades"
            element={
              <ProtectedRoute allowedRoles={["Student"]}>
                <GradesDisplay />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance"
            element={
              <ProtectedRoute allowedRoles={["Student"]}>
                <AttendanceDisplay />
              </ProtectedRoute>
            }
          />

          <Route
            path="/academic-progress"
            element={
              <ProtectedRoute allowedRoles={["Student", "Advisor"]}>
                <AcademicProgress />
              </ProtectedRoute>
            }
          />

          <Route
            path="/academic-alerts"
            element={
              <ProtectedRoute allowedRoles={["Student", "Advisor"]}>
                <AcademicAlerts />
              </ProtectedRoute>
            }
          />

          <Route
            path="/academic-alerts/:alertId"
            element={
              <ProtectedRoute allowedRoles={["Student", "Advisor"]}>
                <AcademicAlerts />
              </ProtectedRoute>
            }
          />

          {/* Instructor Pages */}
          <Route
            path="/instructor-dashboard"
            element={
              <ProtectedRoute allowedRoles={["Instructor"]}>
                <InstructorDashboard />
              </ProtectedRoute>
            }
          />

          {/* Advisor Pages */}
          <Route
            path="/advisor-dashboard"
            element={
              <ProtectedRoute allowedRoles={["Advisor"]}>
                <AdvisorDashboard />
              </ProtectedRoute>
            }
          />

          {/* Admin Pages */}
          <Route
            path="/admin-dashboard"
            element={
              <ProtectedRoute allowedRoles={["Admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>

      {!isAuthPage && <Footer />}
    </div>
  );
}

export default App;
