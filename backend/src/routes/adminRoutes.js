import express from "express";
import { ROLE } from "../constants/roles.js";
import {
  createStaffAccount,
  listAllUsers,
  listStaff,
  resetUserPassword,
} from "../controllers/adminController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles(ROLE.ADMIN));

router.get("/staff", listStaff);
router.post("/staff", createStaffAccount);
router.get("/users", listAllUsers);
router.patch("/users/:id/password", resetUserPassword);

export default router;
