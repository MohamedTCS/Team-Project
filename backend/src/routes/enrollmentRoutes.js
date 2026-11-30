import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  createEnrollment,
  getEnrollmentById,
  getEnrollments,
  updateEnrollment,
} from "../controllers/enrollmentController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/", authorizeRoles(ROLE.STUDENT, ROLE.ADVISOR), createEnrollment);

router.get(
  "/",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getEnrollments
);

router.get(
  "/:id",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getEnrollmentById
);

router.patch(
  "/:id",
  authorizeRoles(ROLE.STUDENT, ROLE.ADVISOR),
  updateEnrollment
);

export default router;
