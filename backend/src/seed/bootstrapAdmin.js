import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { ROLE } from "../constants/roles.js";
import User from "../models/User.js";

dotenv.config();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function bootstrapAdmin() {
  const fullName = (process.env.ADMIN_FULL_NAME || "").trim();
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";

  if (!fullName || fullName.length < 2) {
    console.error("Bootstrap aborted: ADMIN_FULL_NAME must be at least 2 characters.");
    process.exit(1);
  }

  if (!EMAIL_REGEX.test(email)) {
    console.error("Bootstrap aborted: ADMIN_EMAIL must be a valid email address.");
    process.exit(1);
  }

  if (password.length < 6) {
    console.error("Bootstrap aborted: ADMIN_PASSWORD must be at least 6 characters.");
    process.exit(1);
  }

  const conn = await connectDB();
  if (!conn) {
    console.error("Bootstrap aborted: MONGO_URI is not configured.");
    process.exit(1);
  }

  try {
    const existingAdmin = await User.exists({ role: ROLE.ADMIN });
    if (existingAdmin) {
      console.error("Bootstrap refused: an Admin account already exists.");
      process.exitCode = 1;
      return;
    }

    const existingEmail = await User.exists({ email });
    if (existingEmail) {
      console.error("Bootstrap refused: an account with ADMIN_EMAIL already exists.");
      process.exitCode = 1;
      return;
    }

    await User.create({
      fullName,
      email,
      password,
      role: ROLE.ADMIN,
    });

    console.log("Initial Admin account created successfully.");
  } finally {
    await mongoose.disconnect();
  }
}

bootstrapAdmin().catch((err) => {
  console.error("Admin bootstrap failed:", err.message);
  process.exit(1);
});
