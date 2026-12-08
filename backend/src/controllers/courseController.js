import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import Attendance from "../models/Attendance.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Grade from "../models/Grade.js";
import Instructor from "../models/Instructor.js";
import { isCourseTaughtByUser } from "../utils/courseAccess.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function resolveCreditHoursInput(body) {
  if (body.creditHours !== undefined) {
    return { provided: true, rawValue: body.creditHours };
  }
  if (body.hours !== undefined) {
    return { provided: true, rawValue: body.hours };
  }
  if (body.credits !== undefined) {
    return { provided: true, rawValue: body.credits };
  }
  return { provided: false, rawValue: undefined };
}

function validateStringArray(value, fieldName, errors) {
  if (!Array.isArray(value)) {
    errors.push(`${fieldName} must be an array of strings.`);
    return undefined;
  }

  const normalized = [];
  for (const item of value) {
    if (typeof item !== "string" || item.trim() === "") {
      errors.push(`${fieldName} items must be non-empty strings.`);
      return undefined;
    }
    normalized.push(item.trim());
  }
  return normalized;
}

function validateScheduleArray(value, errors) {
  if (!Array.isArray(value)) {
    errors.push("schedule must be an array of { day, time } objects.");
    return undefined;
  }

  const normalized = [];
  for (const entry of value) {
    if (
      !entry ||
      typeof entry !== "object" ||
      typeof entry.day !== "string" ||
      entry.day.trim() === "" ||
      typeof entry.time !== "string" ||
      entry.time.trim() === ""
    ) {
      errors.push(
        "Each schedule item must include non-empty day and time strings."
      );
      return undefined;
    }
    normalized.push({
      day: entry.day.trim(),
      time: entry.time.trim(),
    });
  }
  return normalized;
}

function validateCoursePayload(body, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};
  const unsetFields = {};

  if (!isUpdate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2) {
      errors.push("name is required and must be at least 2 characters.");
    } else {
      data.name = body.name.trim();
    }
  }

  if (!isUpdate || body.code !== undefined) {
    if (typeof body.code !== "string" || body.code.trim().length < 2) {
      errors.push("code is required and must be at least 2 characters.");
    } else {
      data.code = body.code.trim().toUpperCase();
    }
  }

  if (!isUpdate || body.instructor !== undefined) {
    if (
      typeof body.instructor !== "string" ||
      body.instructor.trim().length < 2
    ) {
      errors.push("instructor is required and must be at least 2 characters.");
    } else {
      data.instructor = body.instructor.trim();
    }
  }

  const { provided: hasCreditHours, rawValue: rawCreditHours } =
    resolveCreditHoursInput(body);

  if (!isUpdate || hasCreditHours) {
    const parsedHours =
      typeof rawCreditHours === "string" && rawCreditHours.trim() === ""
        ? NaN
        : Number(rawCreditHours);

    if (
      rawCreditHours === null ||
      typeof rawCreditHours === "boolean" ||
      !Number.isFinite(parsedHours) ||
      parsedHours < 1 ||
      parsedHours > 12
    ) {
      errors.push("creditHours must be a number between 1 and 12.");
    } else {
      data.creditHours = parsedHours;
    }
  }

  for (const field of ["semester", "department", "category", "description"]) {
    if (body[field] !== undefined) {
      if (typeof body[field] !== "string") {
        errors.push(`${field} must be a string.`);
      } else if (body[field].trim() !== "") {
        data[field] = body[field].trim();
      } else if (isUpdate) {
        unsetFields[field] = "";
      }
    }
  }

  if (body.instructorId !== undefined) {
    if (
      isUpdate &&
      (body.instructorId === null ||
        (typeof body.instructorId === "string" &&
          body.instructorId.trim() === ""))
    ) {
      unsetFields.instructorId = "";
    } else if (
      typeof body.instructorId !== "string" ||
      !mongoose.isValidObjectId(body.instructorId.trim())
    ) {
      errors.push("instructorId must be a valid MongoDB ObjectId.");
    } else {
      data.instructorId = body.instructorId.trim();
    }
  }

  if (body.objectives !== undefined) {
    const objectives = validateStringArray(
      body.objectives,
      "objectives",
      errors
    );
    if (objectives !== undefined) data.objectives = objectives;
  }

  if (body.topics !== undefined) {
    const topics = validateStringArray(body.topics, "topics", errors);
    if (topics !== undefined) data.topics = topics;
  }

  if (body.schedule !== undefined) {
    const schedule = validateScheduleArray(body.schedule, errors);
    if (schedule !== undefined) data.schedule = schedule;
  }

  return { errors, data, unsetFields };
}

async function validateActiveInstructor(instructorId) {
  const instructorUser = await Instructor.findById(instructorId);
  if (!instructorUser) {
    return { status: 404, message: "Instructor not found." };
  }
  if (instructorUser.role !== ROLE.INSTRUCTOR || !instructorUser.isActive) {
    return {
      status: 400,
      message: "instructorId must reference an active Instructor account.",
    };
  }
  return null;
}

function formatCourseResponse(course) {
  return {
    id: course._id,
    name: course.name,
    code: course.code,
    instructor: course.instructor,
    instructorId: course.instructorId,
    creditHours: course.creditHours,
    semester: course.semester,
    department: course.department,
    category: course.category,
    description: course.description,
    objectives: course.objectives,
    topics: course.topics,
    schedule: course.schedule,
    createdBy: course.createdBy,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
  };
}

export async function getCourses(req, res, next) {
  try {
    const { search, category, department, semester } = req.query || {};
    const filter = {};

    if (req.user?.role === ROLE.INSTRUCTOR) {
      filter.instructorId = req.user._id;
    }

    if (typeof search === "string" && search.trim() !== "") {
      const pattern = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ name: pattern }, { code: pattern }, { instructor: pattern }];
    }

    if (
      typeof category === "string" &&
      category.trim() !== "" &&
      category.trim().toLowerCase() !== "all"
    ) {
      filter.category = new RegExp(`^${escapeRegex(category.trim())}$`, "i");
    }

    if (typeof department === "string" && department.trim() !== "") {
      filter.department = new RegExp(
        `^${escapeRegex(department.trim())}$`,
        "i"
      );
    }

    if (typeof semester === "string" && semester.trim() !== "") {
      filter.semester = new RegExp(`^${escapeRegex(semester.trim())}$`, "i");
    }

    const courses = await Course.find(filter).sort({ createdAt: -1 });

    return res.status(200).json({
      status: "success",
      count: courses.length,
      courses: courses.map(formatCourseResponse),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getCourseById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    if (
      req.user?.role === ROLE.INSTRUCTOR &&
      !isCourseTaughtByUser(course, req.user)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Instructors can only view courses assigned to them.",
      });
    }

    return res.status(200).json({
      status: "success",
      course: formatCourseResponse(course),
    });
  } catch (error) {
    return next(error);
  }
}

export async function createCourse(req, res, next) {
  try {
    const body = req.body || {};
    const { errors, data } = validateCoursePayload(body, { isUpdate: false });

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    if (
      req.user?.role === ROLE.INSTRUCTOR &&
      data.instructorId &&
      String(data.instructorId) !== String(req.user._id)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Instructors can only assign courses to themselves.",
      });
    }

    if (req.user?.role === ROLE.INSTRUCTOR) {
      data.instructorId = req.user._id;
    }

    if (data.instructorId) {
      const instructorError = await validateActiveInstructor(data.instructorId);
      if (instructorError) {
        return res.status(instructorError.status).json({
          status: "error",
          message: instructorError.message,
        });
      }
    }

    const existingCourse = await Course.findOne({ code: data.code });
    if (existingCourse) {
      return res.status(409).json({
        status: "error",
        message: "Course code is already registered.",
      });
    }

    if (req.user?._id) {
      data.createdBy = req.user._id;
      data.createdByModel = req.user.role;
    }

    const course = await Course.create(data);

    return res.status(201).json({
      status: "success",
      message: "Course created successfully.",
      course: formatCourseResponse(course),
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateCourse(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid course ID.",
      });
    }

    const existingCourse = await Course.findById(id);
    if (!existingCourse) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    if (
      req.user?.role === ROLE.INSTRUCTOR &&
      !isCourseTaughtByUser(existingCourse, req.user)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Instructors can only update courses assigned to them.",
      });
    }

    const body = req.body || {};
    const { errors, data, unsetFields } = validateCoursePayload(body, {
      isUpdate: true,
    });

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    if (
      req.user?.role === ROLE.INSTRUCTOR &&
      (unsetFields.instructorId !== undefined ||
        (data.instructorId &&
          String(data.instructorId) !== String(req.user._id)))
    ) {
      return res.status(403).json({
        status: "error",
        message: "Instructors cannot reassign or unassign a course.",
      });
    }

    if (
      Object.keys(data).length === 0 &&
      Object.keys(unsetFields).length === 0
    ) {
      return res.status(400).json({
        status: "error",
        message: "At least one valid field is required to update.",
      });
    }

    if (data.instructorId) {
      const instructorError = await validateActiveInstructor(data.instructorId);
      if (instructorError) {
        return res.status(instructorError.status).json({
          status: "error",
          message: instructorError.message,
        });
      }
    }

    if (data.code) {
      const existingCourse = await Course.findOne({
        code: data.code,
        _id: { $ne: id },
      });
      if (existingCourse) {
        return res.status(409).json({
          status: "error",
          message: "Course code is already registered.",
        });
      }
    }

    const updateQuery = {};
    if (Object.keys(data).length > 0) {
      updateQuery.$set = data;
    }
    if (Object.keys(unsetFields).length > 0) {
      updateQuery.$unset = unsetFields;
    }

    const updatedCourse = await Course.findByIdAndUpdate(id, updateQuery, {
      new: true,
      runValidators: true,
    });

    if (!updatedCourse) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Course updated successfully.",
      course: formatCourseResponse(updatedCourse),
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteCourse(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid course ID.",
      });
    }

    const existingCourse = await Course.findById(id);
    if (!existingCourse) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    if (
      req.user?.role === ROLE.INSTRUCTOR &&
      !isCourseTaughtByUser(existingCourse, req.user)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Instructors can only manage courses assigned to them.",
      });
    }

    const [hasEnrollments, hasGrades, hasAttendance] = await Promise.all([
      Enrollment.exists({ course: id }),
      Grade.exists({ course: id }),
      Attendance.exists({ course: id }),
    ]);

    if (hasEnrollments || hasGrades || hasAttendance) {
      return res.status(409).json({
        status: "error",
        message:
          "Cannot delete course with existing enrollments, grades, or attendance records.",
      });
    }

    const deletedCourse = await Course.findByIdAndDelete(id);

    if (!deletedCourse) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Course deleted successfully.",
    });
  } catch (error) {
    return next(error);
  }
}
