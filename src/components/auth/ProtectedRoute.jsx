import { Navigate } from "react-router-dom";
import { getDashboardPath, getStoredUser, normalizeRole } from "../../utils/auth";

function ProtectedRoute({ children, allowedRoles }) {
  const user = getStoredUser();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles) {
    const normalizedAllowed = allowedRoles.map(normalizeRole);
    const userRole = normalizeRole(user.role);
    if (!normalizedAllowed.includes(userRole)) {
      return <Navigate to={getDashboardPath(userRole)} replace />;
    }
  }

  return children;
}

export default ProtectedRoute;
