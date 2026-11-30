import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  createGrade,
  getGradeById,
  getGrades,
  updateGrade,
} from "../controllers/gradeController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/", authorizeRoles(ROLE.INSTRUCTOR), createGrade);

router.get(
  "/",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getGrades
);

router.get(
  "/:id",
  authorizeRoles(ROLE.STUDENT, ROLE.INSTRUCTOR, ROLE.ADVISOR),
  getGradeById
);

router.patch("/:id", authorizeRoles(ROLE.INSTRUCTOR), updateGrade);

export default router;
