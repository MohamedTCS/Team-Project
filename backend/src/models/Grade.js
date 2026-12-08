import mongoose from "mongoose";

export const PASSING_SCORE = 50;

export const LETTER_GRADES = Object.freeze([
  "A",
  "A-",
  "B+",
  "B",
  "B-",
  "C+",
  "C",
  "C-",
  "D",
  "F",
]);

/**
 * Temporary project grading scale (demo rules, not official university policy).
 */
export function calculateLetterGrade(total) {
  if (total >= 90) return "A";
  if (total >= 85) return "A-";
  if (total >= 80) return "B+";
  if (total >= 75) return "B";
  if (total >= 70) return "B-";
  if (total >= 65) return "C+";
  if (total >= 60) return "C";
  if (total >= 55) return "C-";
  if (total >= 50) return "D";
  return "F";
}

const gradeSchema = new mongoose.Schema(
  {
    enrollment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Enrollment",
      required: [true, "Enrollment reference is required"],
      unique: true,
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
    assignments: {
      type: Number,
      required: [true, "Assignments score is required"],
      min: [0, "Assignments score cannot be less than 0"],
      max: [100, "Assignments score cannot exceed 100"],
      default: 0,
    },
    midterm: {
      type: Number,
      required: [true, "Midterm score is required"],
      min: [0, "Midterm score cannot be less than 0"],
      max: [100, "Midterm score cannot exceed 100"],
      default: 0,
    },
    final: {
      type: Number,
      required: [true, "Final score is required"],
      min: [0, "Final score cannot be less than 0"],
      max: [100, "Final score cannot exceed 100"],
      default: 0,
    },
    total: {
      type: Number,
      required: true,
      min: [0, "Total score cannot be less than 0"],
      max: [100, "Total score cannot exceed 100"],
    },
    grade: {
      type: String,
      required: true,
      enum: {
        values: LETTER_GRADES,
        message: "Invalid letter grade",
      },
    },
    gradedBy: {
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

gradeSchema.index({ student: 1, course: 1, semester: 1 }, { unique: true });
gradeSchema.index({ course: 1, semester: 1 });
gradeSchema.index({ student: 1, createdAt: -1 });

// Always compute total and letter grade server-side from component scores.
gradeSchema.pre("validate", function computeTotalAndGrade() {
  const assignments = Number(this.assignments ?? 0);
  const midterm = Number(this.midterm ?? 0);
  const finalScore = Number(this.final ?? 0);

  if (
    !Number.isFinite(assignments) ||
    !Number.isFinite(midterm) ||
    !Number.isFinite(finalScore)
  ) {
    this.invalidate("total", "Component scores must be valid numbers");
    return;
  }

  const sum = Number((assignments + midterm + finalScore).toFixed(2));
  if (sum < 0 || sum > 100) {
    this.invalidate(
      "total",
      "The sum of assignments, midterm, and final must not exceed 100"
    );
    return;
  }

  this.total = sum;
  this.grade = calculateLetterGrade(sum);
});

const Grade = mongoose.model("Grade", gradeSchema);

export default Grade;
