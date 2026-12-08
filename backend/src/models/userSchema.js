import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { ROLE, ROLES } from "../constants/roles.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createUserSchema(allowedRoles = ROLES) {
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
          values: allowedRoles,
          message: `Role must be one of: ${allowedRoles.join(", ")}`,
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

  if (allowedRoles.includes(ROLE.STUDENT)) {
    userSchema.index(
      { studentId: 1 },
      {
        unique: true,
        partialFilterExpression: { studentId: { $type: "string" } },
      }
    );
  }

  if (allowedRoles.length > 1) {
    userSchema.index({ role: 1, isActive: 1, fullName: 1 });
  } else {
    userSchema.index({ isActive: 1, fullName: 1 });
  }

  userSchema.pre("validate", function normalizeOptionalFields() {
    for (const field of [
      "studentId",
      "department",
      "academicLevel",
      "profileImage",
    ]) {
      if (typeof this[field] === "string" && this[field].trim() === "") {
        this[field] = undefined;
      }
    }
  });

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

  return userSchema;
}
