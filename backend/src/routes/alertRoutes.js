import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  evaluateAlerts,
  getAlertById,
  getAlerts,
  getAlertsSummary,
  updateAlert,
} from "../controllers/alertController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/evaluate", authorizeRoles(ROLE.ADVISOR), evaluateAlerts);
router.get("/summary", authorizeRoles(ROLE.ADVISOR), getAlertsSummary);

router.get("/", authorizeRoles(ROLE.STUDENT, ROLE.ADVISOR), getAlerts);
router.get("/:id", authorizeRoles(ROLE.STUDENT, ROLE.ADVISOR), getAlertById);
router.patch("/:id", authorizeRoles(ROLE.ADVISOR), updateAlert);

export default router;
