import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  addCourseToMyPlan,
  getMyAdvisingPlan,
  removeCourseFromMyPlan,
} from "../controllers/advisingPlanController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles(ROLE.STUDENT));

router.get("/", getMyAdvisingPlan);
router.post("/courses", addCourseToMyPlan);
router.delete("/courses/:courseId", removeCourseFromMyPlan);

export default router;
