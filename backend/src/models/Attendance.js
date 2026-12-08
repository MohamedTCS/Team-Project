import mongoose from "mongoose";
import { parseAndNormalizeUtcDate } from "../utils/dateUtils.js";

export const ATTENDANCE_STATUSES = Object.freeze([
  "Present",
  "Absent",
  "Late",
  "Excused",
]);

const attendanceSchema = new mongoose.Schema(
  {
    enrollment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Enrollment",
      required: [true, "Enrollment reference is required"],
    },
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
    date: {
      type: Date,
      required: [true, "Session date is required"],
    },
    status: {
      type: String,
      required: [true, "Attendance status is required"],
      enum: {
        values: ATTENDANCE_STATUSES,
        message: "Status must be Present, Absent, Late, or Excused",
      },
    },
    notes: {
      type: String,
      trim: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Instructor",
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

attendanceSchema.index({ enrollment: 1, date: 1 }, { unique: true });
attendanceSchema.index({ student: 1, course: 1, semester: 1 });
attendanceSchema.index({ course: 1, date: 1 });
attendanceSchema.index({ student: 1, date: -1, createdAt: -1 });

attendanceSchema.pre("validate", function normalizeAttendanceFields() {
  if (typeof this.notes === "string" && this.notes.trim() === "") {
    this.notes = undefined;
  }

  if (this.date !== undefined) {
    const { date, error } = parseAndNormalizeUtcDate(this.date, {
      rejectFuture: true,
    });
    if (error) {
      this.invalidate("date", error);
      return;
    }
    this.date = date;
  }
});

const Attendance = mongoose.model("Attendance", attendanceSchema);

export default Attendance;
