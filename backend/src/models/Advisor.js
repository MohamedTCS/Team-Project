import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import { createUserSchema } from "./userSchema.js";

const Advisor =
  mongoose.models.Advisor ||
  mongoose.model("Advisor", createUserSchema([ROLE.ADVISOR]), "advisors");

export default Advisor;
