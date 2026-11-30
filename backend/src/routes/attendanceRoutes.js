import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  createAttendance,
  createBulkAttendance,
  getAttendance,
  getAttendanceById,
  updateAttendance,
} from "../controllers/attendanceController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/", authorizeRoles(ROLE.INSTRUCTOR), createAttendance);
router.post("/bulk", authorizeRoles(ROLE.INSTRUCTOR), createBulkAttendance);

router.get(
  "/",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getAttendance
);

router.get(
  "/:id",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getAttendanceById
);

router.patch("/:id", authorizeRoles(ROLE.INSTRUCTOR), updateAttendance);

export default router;
