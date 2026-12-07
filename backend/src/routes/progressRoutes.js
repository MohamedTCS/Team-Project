import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  getMyCourseProgress,
  getMyProgress,
  getProgressOverview,
  getStudentCourseProgressById,
  getStudentProgressById,
} from "../controllers/progressController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get("/me", authorizeRoles(ROLE.STUDENT), getMyProgress);
router.get(
  "/me/courses/:courseId",
  authorizeRoles(ROLE.STUDENT),
  getMyCourseProgress
);

router.get(
  "/student/:studentId",
  authorizeRoles(ROLE.ADVISOR),
  getStudentProgressById
);
router.get(
  "/student/:studentId/courses/:courseId",
  authorizeRoles(ROLE.ADVISOR),
  getStudentCourseProgressById
);

router.get("/overview", authorizeRoles(ROLE.ADVISOR), getProgressOverview);

export default router;
