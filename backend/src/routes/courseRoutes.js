import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  createCourse,
  deleteCourse,
  getCourseById,
  getCourses,
  updateCourse,
} from "../controllers/courseController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get(
  "/",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getCourses
);

router.get(
  "/:id",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getCourseById
);

router.post("/", authorizeRoles(ROLE.INSTRUCTOR, ROLE.ADVISOR), createCourse);

router.put(
  "/:id",
  authorizeRoles(ROLE.INSTRUCTOR, ROLE.ADVISOR),
  updateCourse
);

router.patch(
  "/:id",
  authorizeRoles(ROLE.INSTRUCTOR, ROLE.ADVISOR),
  updateCourse
);

router.delete("/:id", authorizeRoles(ROLE.ADVISOR), deleteCourse);

export default router;
