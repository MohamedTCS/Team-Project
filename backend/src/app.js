import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import { ROLES } from "./constants/roles.js";
import alertRoutes from "./routes/alertRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import enrollmentRoutes from "./routes/enrollmentRoutes.js";
import gradeRoutes from "./routes/gradeRoutes.js";
import progressRoutes from "./routes/progressRoutes.js";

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

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/grades", gradeRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/alerts", alertRoutes);

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handler
app.use((err, req, res, _next) => {
  if (err.name === "CastError") {
    return res.status(400).json({
      status: "error",
      message: "Invalid ID format.",
    });
  }

  if (err.name === "ValidationError") {
    const errors = Object.values(err.errors).map((item) => item.message);
    return res.status(400).json({
      status: "error",
      message: "Validation failed",
      errors,
    });
  }

  if (err.code === 11000) {
    const duplicateFields = Object.keys(err.keyPattern || {});
    const message =
      duplicateFields.length === 1
        ? `${duplicateFields[0]} is already registered.`
        : duplicateFields.length > 1
        ? `Duplicate record for ${duplicateFields.join(", ")}.`
        : "Duplicate record already exists.";

    return res.status(409).json({
      status: "error",
      message,
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    status: "error",
    message: err.message || "Internal server error",
  });
});

export default app;
