import { getUserModel } from "../services/userRepository.js";
import { verifyToken } from "../utils/jwt.js";

export async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        status: "error",
        message: "Not authorized. Missing authentication token.",
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        status: "error",
        message: "Not authorized. Missing authentication token.",
      });
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (error) {
      if (
        error.name === "JsonWebTokenError" ||
        error.name === "TokenExpiredError"
      ) {
        return res.status(401).json({
          status: "error",
          message: "Not authorized. Invalid or expired token.",
        });
      }
      return next(error);
    }

    const UserModel = getUserModel(decoded.role);
    if (!UserModel) {
      return res.status(401).json({
        status: "error",
        message: "Not authorized. Invalid or expired token.",
      });
    }

    const user = await UserModel.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        status: "error",
        message: "Not authorized. User no longer exists.",
      });
    }

    if (user.role !== decoded.role) {
      return res.status(401).json({
        status: "error",
        message: "Not authorized. Invalid or expired token.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        status: "error",
        message: "Account is deactivated.",
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: "error",
        message: "Not authorized.",
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Insufficient permissions.",
      });
    }

    return next();
  };
}
