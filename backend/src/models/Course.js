import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";

const scheduleItemSchema = new mongoose.Schema(
  {
    day: {
      type: String,
      required: [true, "Schedule day is required"],
      trim: true,
    },
    time: {
      type: String,
      required: [true, "Schedule time is required"],
      trim: true,
    },
  },
  { _id: false }
);

const courseSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Course name is required"],
      trim: true,
      minlength: [2, "Course name must be at least 2 characters"],
      maxlength: [150, "Course name must not exceed 150 characters"],
    },
    code: {
      type: String,
      required: [true, "Course code is required"],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [2, "Course code must be at least 2 characters"],
      maxlength: [20, "Course code must not exceed 20 characters"],
    },
    instructor: {
      type: String,
      required: [true, "Instructor name is required"],
      trim: true,
      minlength: [2, "Instructor name must be at least 2 characters"],
      maxlength: [100, "Instructor name must not exceed 100 characters"],
    },
    instructorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Instructor",
    },
    creditHours: {
      type: Number,
      required: [true, "Credit hours are required"],
      min: [1, "Credit hours must be at least 1"],
      max: [12, "Credit hours must not exceed 12"],
    },
    semester: {
      type: String,
      trim: true,
    },
    department: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    objectives: {
      type: [String],
      default: [],
    },
    topics: {
      type: [String],
      default: [],
    },
    schedule: {
      type: [scheduleItemSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "createdByModel",
    },
    createdByModel: {
      type: String,
      enum: [ROLE.INSTRUCTOR, ROLE.ADVISOR],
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

courseSchema.index({ instructorId: 1 });
courseSchema.index({ createdAt: -1 });

courseSchema.pre("validate", function normalizeOptionalStrings() {
  for (const field of ["semester", "department", "category", "description"]) {
    if (typeof this[field] === "string" && this[field].trim() === "") {
      this[field] = undefined;
    }
  }
});

const Course = mongoose.model("Course", courseSchema);

export default Course;
