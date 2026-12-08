import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import { createUserSchema } from "./userSchema.js";

const Instructor =
  mongoose.models.Instructor ||
  mongoose.model(
    "Instructor",
    createUserSchema([ROLE.INSTRUCTOR]),
    "instructors"
  );

export default Instructor;
