import mongoose from "mongoose";
import { ROLES } from "../constants/roles.js";

const userIdentitySchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true,
    },
    role: {
      type: String,
      required: true,
      enum: ROLES,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["pending", "active"],
      default: "pending",
    },
  },
  { timestamps: true, collection: "user_email_registry" }
);

// Email changes temporarily retain the old and pending identities for one account.

const UserIdentity =
  mongoose.models.UserIdentity ||
  mongoose.model("UserIdentity", userIdentitySchema);

export default UserIdentity;
