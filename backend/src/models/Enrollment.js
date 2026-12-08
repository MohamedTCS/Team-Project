import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";

export const ENROLLMENT_STATUSES = Object.freeze([
  "enrolled",
  "completed",
  "dropped",
]);

const enrollmentSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: [true, "Student reference is required"],
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: [true, "Course reference is required"],
    },
    semester: {
      type: String,
      required: [true, "Semester is required"],
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ENROLLMENT_STATUSES,
        message: "Status must be enrolled, completed, or dropped",
      },
      default: "enrolled",
    },
    progress: {
      type: Number,
      required: true,
      min: [0, "Progress cannot be less than 0"],
      max: [100, "Progress cannot exceed 100"],
      default: 0,
    },
    enrolledBy: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "enrolledByModel",
    },
    enrolledByModel: {
      type: String,
      enum: [ROLE.STUDENT, ROLE.ADVISOR],
    },
    enrolledAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate enrollment for the same student, course, and semester.
enrollmentSchema.index(
  { student: 1, course: 1, semester: 1 },
  { unique: true }
);
enrollmentSchema.index({ student: 1, status: 1 });
enrollmentSchema.index({ course: 1, semester: 1 });

const Enrollment = mongoose.model("Enrollment", enrollmentSchema);

export default Enrollment;
