import fs from "fs";
import path from "path";
import { ROLE, ROLES } from "../constants/roles.js";
import { PROFILE_UPLOADS_DIR } from "../middleware/uploadMiddleware.js";
import Student from "../models/Student.js";
import {
  changeUserEmail,
  createUserWithIdentity,
  findUserByEmail,
  findUserByRoleAndId,
  isEmailClaimed,
} from "../services/userRepository.js";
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

  if (typeof fullName !== "string" || fullName.trim().length === 0) {
    errors.push("Please enter your full name.");
  } else if (fullName.trim().length < 2) {
    errors.push("Full name must be at least 2 characters.");
  }

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    errors.push("Please enter a valid email address.");
  }

  if (typeof password !== "string" || password.length === 0) {
    errors.push("Please enter a password.");
  } else if (password.length < 6) {
    errors.push("Password must be at least 6 characters.");
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    errors.push("Passwords do not match.");
  }

  if (typeof role !== "string" || !ROLES.includes(role)) {
    errors.push("Please select a valid account type.");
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
    const existingEmail = await isEmailClaimed(normalizedEmail);

    if (existingEmail) {
      return res.status(409).json({
        status: "error",
        message: "This email address is already registered.",
      });
    }

    const normalizedStudentId =
      typeof studentId === "string" && studentId.trim() !== ""
        ? studentId.trim()
        : undefined;

    if (normalizedStudentId) {
      const existingStudentId = await Student.findOne({
        studentId: normalizedStudentId,
      });
      if (existingStudentId) {
        return res.status(409).json({
          status: "error",
          message: "Student ID is already registered.",
        });
      }
    }

    const user = await createUserWithIdentity({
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
      errors.push("Please enter a valid email address.");
    }

    if (typeof password !== "string" || password.length === 0) {
      errors.push("Please enter your password.");
    }

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: errors[0],
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await findUserByEmail(normalizedEmail, {
      includePassword: true,
    });

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        status: "error",
        message: "The email or password is incorrect.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        status: "error",
        message: "Your account is currently deactivated. Please contact support.",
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

const PROTECTED_PROFILE_FIELDS = [
  "role",
  "isActive",
  "password",
  "studentId",
  "_id",
  "id",
  "profileImage",
  "createdAt",
  "updatedAt",
];

export async function updateMe(req, res, next) {
  try {
    const body = req.body || {};

    const attemptedProtected = PROTECTED_PROFILE_FIELDS.filter(
      (field) => body[field] !== undefined
    );
    if (attemptedProtected.length > 0) {
      return res.status(400).json({
        status: "error",
        message: `Protected fields cannot be modified: ${attemptedProtected.join(", ")}.`,
      });
    }

    const hasFullName = body.fullName !== undefined;
    const hasEmail = body.email !== undefined;
    const hasDepartment = body.department !== undefined;
    const hasAcademicLevel = body.academicLevel !== undefined;

    if (!hasFullName && !hasEmail && !hasDepartment && !hasAcademicLevel) {
      return res.status(400).json({
        status: "error",
        message:
          "Provide at least one profile field to update: fullName, email, department, or academicLevel.",
      });
    }

    if (hasAcademicLevel && req.user.role !== ROLE.STUDENT) {
      return res.status(400).json({
        status: "error",
        message: "academicLevel is only applicable to Student accounts.",
      });
    }

    const errors = [];

    if (hasFullName) {
      if (
        typeof body.fullName !== "string" ||
        body.fullName.trim().length < 2 ||
        body.fullName.trim().length > 100
      ) {
        errors.push("fullName must be between 2 and 100 characters.");
      }
    }

    if (hasEmail) {
      if (typeof body.email !== "string" || !EMAIL_REGEX.test(body.email.trim())) {
        errors.push("A valid email address is required.");
      }
    }

    if (hasDepartment && typeof body.department !== "string") {
      errors.push("department must be a string.");
    }

    if (hasAcademicLevel && typeof body.academicLevel !== "string") {
      errors.push("academicLevel must be a string.");
    }

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    let normalizedEmail;
    if (hasEmail) {
      normalizedEmail = body.email.trim().toLowerCase();
      const existingEmail = await isEmailClaimed(normalizedEmail, {
        excludingRole: req.user.role,
        excludingUserId: req.user._id,
      });
      if (existingEmail) {
        return res.status(409).json({
          status: "error",
          message: "Email is already registered.",
        });
      }
    }

    if (hasFullName) {
      req.user.fullName = body.fullName.trim();
    }

    if (hasDepartment) {
      req.user.department = body.department.trim();
    }

    if (hasAcademicLevel) {
      req.user.academicLevel = body.academicLevel.trim();
    }

    if (hasEmail) {
      await changeUserEmail(req.user, normalizedEmail);
    } else {
      await req.user.save();
    }

    return res.status(200).json({
      status: "success",
      message: "Profile updated successfully.",
      user: formatUserResponse(req.user),
    });
  } catch (error) {
    return next(error);
  }
}

function removeStoredProfileFile(imagePath) {
  if (
    typeof imagePath !== "string" ||
    !imagePath.startsWith("/uploads/profiles/")
  ) {
    return;
  }

  const filename = path.basename(imagePath);
  const fullPath = path.resolve(PROFILE_UPLOADS_DIR, filename);
  if (!fullPath.startsWith(PROFILE_UPLOADS_DIR + path.sep)) return;

  fs.unlink(fullPath, (err) => {
    if (err && err.code !== "ENOENT") {
      console.warn("Could not delete old profile image:", err.message);
    }
  });
}

export async function updateMyProfileImage(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        status: "error",
        message: "Please select an image file to upload.",
      });
    }

    const previousImage = req.user.profileImage;
    req.user.profileImage = `/uploads/profiles/${req.file.filename}`;
    await req.user.save();

    if (previousImage && previousImage !== req.user.profileImage) {
      removeStoredProfileFile(previousImage);
    }

    return res.status(200).json({
      status: "success",
      message: "Profile image updated successfully.",
      user: formatUserResponse(req.user),
    });
  } catch (error) {
    if (req.file?.filename) {
      removeStoredProfileFile(`/uploads/profiles/${req.file.filename}`);
    }
    return next(error);
  }
}

export async function removeMyProfileImage(req, res, next) {
  try {
    const previousImage = req.user.profileImage;
    req.user.profileImage = undefined;
    await req.user.save();

    if (previousImage) {
      removeStoredProfileFile(previousImage);
    }

    return res.status(200).json({
      status: "success",
      message: "Profile image removed successfully.",
      user: formatUserResponse(req.user),
    });
  } catch (error) {
    return next(error);
  }
}

export async function changeMyPassword(req, res, next) {
  try {
    const body = req.body || {};
    const { currentPassword, newPassword, confirmNewPassword } = body;
    const errors = [];

    if (typeof currentPassword !== "string" || currentPassword.length === 0) {
      errors.push("Please enter your current password.");
    }

    if (typeof newPassword !== "string" || newPassword.length === 0) {
      errors.push("Please enter a new password.");
    } else if (newPassword.length < 6) {
      errors.push("New password must be at least 6 characters.");
    }

    if (typeof confirmNewPassword !== "string" || confirmNewPassword.length === 0) {
      errors.push("Please confirm your new password.");
    } else if (
      typeof newPassword === "string" &&
      newPassword !== confirmNewPassword
    ) {
      errors.push("New password and confirmation do not match.");
    }

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: errors[0],
        errors,
      });
    }

    const user = await findUserByRoleAndId(req.user.role, req.user._id, {
      includePassword: true,
    });
    if (!user) {
      return res.status(404).json({
        status: "error",
        message: "User account not found.",
      });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        status: "error",
        message: "Your current password is incorrect.",
      });
    }

    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      status: "success",
      message: "Password changed successfully.",
    });
  } catch (error) {
    return next(error);
  }
}
