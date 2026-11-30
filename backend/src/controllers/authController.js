import { ROLE, ROLES } from "../constants/roles.js";
import User from "../models/User.js";
import { generateToken } from "../utils/jwt.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatUserResponse(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    studentId: user.studentId,
    department: user.department,
    academicLevel: user.academicLevel,
    profileImage: user.profileImage,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function validateRegistrationInput(body) {
  const {
    fullName,
    email,
    password,
    confirmPassword,
    role,
    studentId,
    department,
    academicLevel,
    profileImage,
  } = body;

  const errors = [];

  if (typeof fullName !== "string" || fullName.trim().length < 2) {
    errors.push("fullName is required and must be at least 2 characters.");
  }

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    errors.push("A valid email address is required.");
  }

  if (typeof password !== "string" || password.length < 6) {
    errors.push("password is required and must be at least 6 characters.");
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    errors.push("Passwords do not match.");
  }

  if (typeof role !== "string" || !ROLES.includes(role)) {
    errors.push(`role is required and must be one of: ${ROLES.join(", ")}.`);
  }

  const optionalStringFields = {
    studentId,
    department,
    academicLevel,
    profileImage,
  };
  for (const [field, value] of Object.entries(optionalStringFields)) {
    if (value !== undefined && typeof value !== "string") {
      errors.push(`${field} must be a string.`);
    }
  }

  return errors;
}

export async function register(req, res, next) {
  try {
    const body = req.body || {};
    const validationErrors = validateRegistrationInput(body);

    if (validationErrors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors: validationErrors,
      });
    }

    const {
      fullName,
      email,
      password,
      role,
      studentId,
      department,
      academicLevel,
      profileImage,
    } = body;

    // Public self-registration is restricted to Student accounts.
    if (role !== ROLE.STUDENT) {
      return res.status(403).json({
        status: "error",
        message:
          "Staff accounts (Instructor, Advisor) cannot be created via public registration.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingEmail = await User.findOne({ email: normalizedEmail });

    if (existingEmail) {
      return res.status(409).json({
        status: "error",
        message: "Email is already registered.",
      });
    }

    const normalizedStudentId =
      typeof studentId === "string" && studentId.trim() !== ""
        ? studentId.trim()
        : undefined;

    if (normalizedStudentId) {
      const existingStudentId = await User.findOne({
        studentId: normalizedStudentId,
      });
      if (existingStudentId) {
        return res.status(409).json({
          status: "error",
          message: "Student ID is already registered.",
        });
      }
    }

    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password,
      role,
      studentId: normalizedStudentId,
      department,
      academicLevel,
      profileImage,
    });

    return res.status(201).json({
      status: "success",
      message: "User registered successfully.",
      user: formatUserResponse(user),
    });
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    const errors = [];

    if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      errors.push("A valid email address is required.");
    }

    if (typeof password !== "string" || password.length === 0) {
      errors.push("password is required.");
    }

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select(
      "+password"
    );

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        status: "error",
        message: "Account is deactivated.",
      });
    }

    const token = generateToken({
      id: user._id.toString(),
      role: user.role,
    });

    return res.status(200).json({
      status: "success",
      message: "Login successful.",
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMe(req, res) {
  return res.status(200).json({
    status: "success",
    user: formatUserResponse(req.user),
  });
}
