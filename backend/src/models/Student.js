import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import { createUserSchema } from "./userSchema.js";

const Student =
  mongoose.models.Student ||
  mongoose.model("Student", createUserSchema([ROLE.STUDENT]), "students");

export default Student;
