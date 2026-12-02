import express from "express";
import {
  changeMyPassword,
  getMe,
  login,
  register,
  removeMyProfileImage,
  updateMe,
  updateMyProfileImage,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { uploadProfileImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);
router.patch("/me", protect, updateMe);
router.patch("/me/password", protect, changeMyPassword);
router.post("/me/image", protect, uploadProfileImage, updateMyProfileImage);
router.delete("/me/image", protect, removeMyProfileImage);

export default router;
