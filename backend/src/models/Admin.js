import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import { createUserSchema } from "./userSchema.js";

const Admin =
  mongoose.models.Admin ||
  mongoose.model("Admin", createUserSchema([ROLE.ADMIN]), "admins");

export default Admin;
