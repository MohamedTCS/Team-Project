import express from "express";
import { ROLE } from "../constants/roles.js";
import { deleteReview, updateReview } from "../controllers/reviewController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.patch("/:id", authorizeRoles(ROLE.STUDENT), updateReview);
router.delete(
  "/:id",
  authorizeRoles(ROLE.STUDENT, ROLE.ADVISOR),
  deleteReview
);

export default router;
