import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import {
  createUserWithIdentity,
  findUsersById,
  isEmailClaimed,
  USER_MODEL_BY_ROLE,
} from "../services/userRepository.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STAFF_ROLES = Object.freeze([ROLE.INSTRUCTOR, ROLE.ADVISOR]);

function formatStaffUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    department: user.department,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function listStaff(_req, res, next) {
  try {
    const [instructors, advisors] = await Promise.all([
      USER_MODEL_BY_ROLE[ROLE.INSTRUCTOR].find({}),
      USER_MODEL_BY_ROLE[ROLE.ADVISOR].find({}),
    ]);
    const staff = [...instructors, ...advisors].sort(
      (a, b) => b.createdAt - a.createdAt
    );

    return res.status(200).json({
      status: "success",
      count: staff.length,
      staff: staff.map(formatStaffUser),
    });
  } catch (error) {
    return next(error);
  }
}

export async function createStaffAccount(req, res, next) {
  try {
    const body = req.body || {};
    const { fullName, email, password, role, department } = body;
    const errors = [];

    if (typeof fullName !== "string" || fullName.trim().length === 0) {
      errors.push("Please enter the staff member's full name.");
    } else if (fullName.trim().length < 2 || fullName.trim().length > 100) {
      errors.push("Full name must be between 2 and 100 characters.");
    }

    if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      errors.push("Please enter a valid email address.");
    }

    if (typeof password !== "string" || password.length === 0) {
      errors.push("Please enter a password.");
    } else if (password.length < 6) {
      errors.push("Password must be at least 6 characters.");
    }

    if (typeof role !== "string" || !STAFF_ROLES.includes(role)) {
      errors.push("Role must be either Instructor or Advisor.");
    }

    if (department !== undefined && typeof department !== "string") {
      errors.push("Department must be a text value.");
    }

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: errors[0],
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await isEmailClaimed(normalizedEmail);
    if (existing) {
      return res.status(409).json({
        status: "error",
        message: "This email address is already registered.",
      });
    }

    const created = await createUserWithIdentity({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password,
      role,
      department:
        typeof department === "string" && department.trim() !== ""
          ? department.trim()
          : undefined,
    });

    return res.status(201).json({
      status: "success",
      message: `${role} account created successfully.`,
      user: formatStaffUser(created),
    });
  } catch (error) {
    return next(error);
  }
}

export async function listAllUsers(_req, res, next) {
  try {
    const usersByRole = await Promise.all(
      Object.values(USER_MODEL_BY_ROLE).map((UserModel) =>
        UserModel.find({})
      )
    );
    const users = usersByRole.flat().sort((a, b) =>
      a.fullName.localeCompare(b.fullName)
    );

    return res.status(200).json({
      status: "success",
      count: users.length,
      users: users.map(formatStaffUser),
    });
  } catch (error) {
    return next(error);
  }
}

export async function resetUserPassword(req, res, next) {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const { newPassword, confirmNewPassword } = body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "The requested user ID is not valid.",
      });
    }

    const errors = [];
    if (typeof newPassword !== "string" || newPassword.length === 0) {
      errors.push("Please enter a new password.");
    } else if (newPassword.length < 6) {
      errors.push("New password must be at least 6 characters.");
    }

    if (
      typeof confirmNewPassword !== "string" ||
      confirmNewPassword.length === 0
    ) {
      errors.push("Please confirm the new password.");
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

    const matches = await findUsersById(id);
    if (matches.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "User account not found.",
      });
    }
    if (matches.length > 1) {
      return res.status(409).json({
        status: "error",
        message: "User ID matches more than one role collection.",
      });
    }

    const targetUser = matches[0].user;

    targetUser.password = newPassword;
    await targetUser.save();

    return res.status(200).json({
      status: "success",
      message: `Password reset successfully for ${targetUser.fullName}.`,
      user: formatStaffUser(targetUser),
    });
  } catch (error) {
    return next(error);
  }
}
