import mongoose from "mongoose";
import { createUserSchema } from "./userSchema.js";

const User =
  mongoose.models.User ||
  mongoose.model("User", createUserSchema(), "users");

export default User;
