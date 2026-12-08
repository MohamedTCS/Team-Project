import mongoose from "mongoose";

export const RISK_TYPES = Object.freeze([
  "LOW_PERFORMANCE",
  "LOW_ATTENDANCE",
  "MULTIPLE_RISKS",
]);

export const ALERT_SEVERITIES = Object.freeze(["warning", "danger"]);

export const ALERT_STATUSES = Object.freeze([
  "open",
  "in_review",
  "resolved",
  "dismissed",
]);

export const ACTIVE_ALERT_STATUSES = Object.freeze(["open", "in_review"]);

const alertActionSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: [true, "Action name is required"],
      trim: true,
    },
    note: {
      type: String,
      trim: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Advisor",
    },
    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const alertSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: [true, "Student reference is required"],
    },
    semester: {
      type: String,
      required: [true, "Semester is required"],
      trim: true,
    },
    riskType: {
      type: String,
      required: [true, "Risk type is required"],
      enum: {
        values: RISK_TYPES,
        message:
          "riskType must be LOW_PERFORMANCE, LOW_ATTENDANCE, or MULTIPLE_RISKS",
      },
    },
    severity: {
      type: String,
      required: [true, "Severity is required"],
      enum: {
        values: ALERT_SEVERITIES,
        message: "severity must be warning or danger",
      },
    },
    title: {
      type: String,
      required: [true, "Alert title is required"],
      trim: true,
    },
    message: {
      type: String,
      required: [true, "Alert message is required"],
      trim: true,
    },
    reasons: {
      type: [String],
      required: true,
      default: [],
    },
    metrics: {
      gpa: { type: Number },
      averageScore: { type: Number },
      attendanceRate: { type: Number },
      failingCourses: { type: Number },
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ALERT_STATUSES,
        message: "status must be open, in_review, resolved, or dismissed",
      },
      default: "open",
    },
    suppressedUntilCleared: {
      type: Boolean,
      required: true,
      default: false,
    },
    assignedAdvisor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Advisor",
    },
    advisorNotes: {
      type: String,
      trim: true,
    },
    actions: {
      type: [alertActionSchema],
      default: [],
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Advisor",
    },
    reviewedAt: {
      type: Date,
    },
    resolvedAt: {
      type: Date,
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

// At most one active alert (open or in_review) per student per semester.
alertSchema.index(
  { student: 1, semester: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["open", "in_review"] } },
  }
);
alertSchema.index({ student: 1, status: 1 });
alertSchema.index({ status: 1, severity: 1 });
alertSchema.index({ assignedAdvisor: 1, status: 1 });
alertSchema.index({ student: 1, createdAt: -1 });
alertSchema.index({ createdAt: -1 });

alertSchema.pre("validate", function normalizeOptionalStrings() {
  if (typeof this.advisorNotes === "string" && this.advisorNotes.trim() === "") {
    this.advisorNotes = undefined;
  }
});

const Alert = mongoose.model("Alert", alertSchema);

export default Alert;
