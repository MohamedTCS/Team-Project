import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { ROLE, ROLES } from "../constants/roles.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: [2, "Full name must be at least 2 characters"],
      maxlength: [100, "Full name must not exceed 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, "Please provide a valid email address"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false,
    },
    role: {
      type: String,
      required: [true, "Role is required"],
      enum: {
        values: ROLES,
        message: "Role must be Student, Instructor, or Advisor",
      },
    },
    studentId: {
      type: String,
      trim: true,
      validate: {
        validator(value) {
          if (value === undefined) return true;
          return this.role === ROLE.STUDENT;
        },
        message: "studentId is only applicable to Student accounts",
      },
    },
    department: {
      type: String,
      trim: true,
    },
    academicLevel: {
      type: String,
      trim: true,
      validate: {
        validator(value) {
          if (value === undefined) return true;
          return this.role === ROLE.STUDENT;
        },
        message: "academicLevel is only applicable to Student accounts",
      },
    },
    profileImage: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Partial unique index so staff accounts without studentId do not collide.
userSchema.index(
  { studentId: 1 },
  {
    unique: true,
    partialFilterExpression: { studentId: { $type: "string" } },
  }
);
userSchema.index({ role: 1, isActive: 1, fullName: 1 });

// Normalize empty optional strings to undefined so they are omitted when not provided.
userSchema.pre("validate", function normalizeOptionalFields() {
  if (typeof this.studentId === "string" && this.studentId.trim() === "") {
    this.studentId = undefined;
  }
  if (typeof this.department === "string" && this.department.trim() === "") {
    this.department = undefined;
  }
  if (
    typeof this.academicLevel === "string" &&
    this.academicLevel.trim() === ""
  ) {
    this.academicLevel = undefined;
  }
  if (
    typeof this.profileImage === "string" &&
    this.profileImage.trim() === ""
  ) {
    this.profileImage = undefined;
  }
});

// Hash password using bcryptjs before saving if it was created or modified.
userSchema.pre("save", async function hashPassword() {
  if (!this.isModified("password")) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function comparePassword(
  candidatePassword
) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
