import { Navigate } from "react-router-dom";

function ProtectedRoute({ children, allowedRoles }) {
  let user = null;

  try {
    user = JSON.parse(
      localStorage.getItem("loggedInUser") || "null"
    );
  } catch {
    user = null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (
    allowedRoles &&
    !allowedRoles.includes(user.role)
  ) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default ProtectedRoute;