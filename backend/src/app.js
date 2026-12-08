import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import { ROLES } from "./constants/roles.js";
import {
  USER_ROLE_MIGRATION_LOCK_ID,
  USER_ROLE_MIGRATION_STATE_COLLECTION,
} from "./constants/userRoleMigration.js";
import { PROFILE_UPLOADS_DIR } from "./middleware/uploadMiddleware.js";
import adminRoutes from "./routes/adminRoutes.js";
import advisingPlanRoutes from "./routes/advisingPlanRoutes.js";
import alertRoutes from "./routes/alertRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import enrollmentRoutes from "./routes/enrollmentRoutes.js";
import gradeRoutes from "./routes/gradeRoutes.js";
import progressRoutes from "./routes/progressRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";

export { ROLES };

const DB_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

const app = express();

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  "/uploads/profiles",
  express.static(PROFILE_UPLOADS_DIR, {
    dotfiles: "ignore",
    index: false,
    setHeaders(res) {
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  })
);

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "academic-progress-backend",
    database: DB_STATES[mongoose.connection.readyState] || "unknown",
    roles: ROLES,
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", async (_req, res, next) => {
  const db = mongoose.connection.db;
  if (!db) return next();

  try {
    const migrationLock = await db
      .collection(USER_ROLE_MIGRATION_STATE_COLLECTION)
      .findOne({ _id: USER_ROLE_MIGRATION_LOCK_ID });
    if (migrationLock) {
      return res.status(503).json({
        status: "error",
        message: "The service is temporarily unavailable during database migration.",
      });
    }
    return next();
  } catch (error) {
    return next(error);
  }
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/grades", gradeRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/advising-plan", advisingPlanRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin", adminRoutes);

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

function mapDuplicateKeyMessage(err) {
  const duplicateFields = Object.keys(err.keyPattern || {});
  const keySet = new Set(duplicateFields);

  if (keySet.has("email")) {
    return "This email address is already registered. Please log in or use a different email.";
  }
  if (keySet.has("studentId")) {
    return "This Student ID is already registered.";
  }
  if (keySet.has("code")) {
    return "A course with this course code already exists.";
  }
  if (keySet.has("course") && keySet.has("student")) {
    return "You have already submitted a review for this course.";
  }
  if (keySet.has("enrollment") && keySet.has("date")) {
    return "Attendance has already been recorded for this student on the selected date.";
  }
  if (keySet.has("student") && keySet.has("semester")) {
    return "An active alert already exists for this student and semester.";
  }
  return "This record already exists. Please check for duplicate information.";
}

// Centralized error handler
app.use((err, req, res, _next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      status: "error",
      message: "Invalid request format. Please check your input and try again.",
    });
  }

  if (err.name === "CastError") {
    return res.status(400).json({
      status: "error",
      message: "The requested item ID is not valid. Please check and try again.",
    });
  }

  if (err.name === "ValidationError") {
    const errors = Object.values(err.errors).map((item) => item.message);
    return res.status(400).json({
      status: "error",
      message: errors[0] || "Please check your input and try again.",
      errors,
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      status: "error",
      message: mapDuplicateKeyMessage(err),
    });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error(`[Server Error] ${req.method} ${req.originalUrl}:`, err);
    return res.status(statusCode).json({
      status: "error",
      message: "Something went wrong on our side. Please try again in a moment.",
    });
  }

  return res.status(statusCode).json({
    status: "error",
    message: err.message || "Unable to complete your request. Please try again.",
  });
});

export default app;
