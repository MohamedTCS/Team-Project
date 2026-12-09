import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import Course from "../models/Course.js";
import Enrollment, { ENROLLMENT_STATUSES } from "../models/Enrollment.js";
import Student from "../models/Student.js";
import {
  getQuarantinedAcademicRecord,
  getStudentReferenceStatus,
  quarantinedWriteConflict,
} from "../services/quarantinedAcademicRecords.js";
import {
  escapeRegex,
  getInstructorCourseIds,
  isCourseTaughtByUser,
} from "../utils/courseAccess.js";

const STUDENT_SELECT = "fullName email studentId department academicLevel";
const COURSE_SELECT =
  "name code instructor instructorId creditHours semester";

function getId(value) {
  if (!value) return undefined;
  return value._id ? String(value._id) : String(value);
}

export async function formatEnrollmentResponse(enrollment, db) {
  const student =
    enrollment.student && enrollment.student.fullName
      ? {
          id: enrollment.student._id,
          fullName: enrollment.student.fullName,
          email: enrollment.student.email,
          studentId: enrollment.student.studentId,
          department: enrollment.student.department,
          academicLevel: enrollment.student.academicLevel,
        }
      : enrollment.student;

  const course =
    enrollment.course && enrollment.course.name
      ? {
          id: enrollment.course._id,
          name: enrollment.course.name,
          code: enrollment.course.code,
          instructor: enrollment.course.instructor,
          creditHours: enrollment.course.creditHours,
          semester: enrollment.course.semester,
        }
      : enrollment.course;

  return {
    id: enrollment._id,
    student,
    studentReference: await getStudentReferenceStatus("enrollments", enrollment, db),
    course,
    semester: enrollment.semester,
    status: enrollment.status,
    progress: enrollment.progress,
    enrolledBy: enrollment.enrolledBy,
    enrolledAt: enrollment.enrolledAt,
    createdAt: enrollment.createdAt,
    updatedAt: enrollment.updatedAt,
  };
}

async function resolveTargetStudent(body, currentUser) {
  const rawStudent = body.student;
  const rawStudentId = body.studentId;

  if (currentUser.role === ROLE.STUDENT) {
    if (
      rawStudent !== undefined &&
      String(rawStudent).trim() !== String(currentUser._id)
    ) {
      return {
        error: { status: 403, message: "Students can only enroll themselves." },
      };
    }

    if (rawStudentId !== undefined) {
      const trimmed = String(rawStudentId).trim();
      const matchesOwnObjectId = trimmed === String(currentUser._id);
      const matchesOwnStudentId =
        currentUser.studentId && trimmed === currentUser.studentId;

      if (!matchesOwnObjectId && !matchesOwnStudentId) {
        return {
          error: {
            status: 403,
            message: "Students can only enroll themselves.",
          },
        };
      }
    }

    return { studentDoc: currentUser };
  }

  // Advisor enrolling a student
  if (rawStudent !== undefined) {
    if (
      typeof rawStudent !== "string" ||
      !mongoose.isValidObjectId(rawStudent)
    ) {
      return {
        error: {
          status: 400,
          message: "student must be a valid MongoDB ObjectId.",
        },
      };
    }
    const studentDoc = await Student.findById(rawStudent);
    if (!studentDoc) {
      return { error: { status: 404, message: "Student not found." } };
    }
    return { studentDoc };
  }

  if (rawStudentId !== undefined) {
    if (typeof rawStudentId !== "string" || rawStudentId.trim() === "") {
      return {
        error: { status: 400, message: "studentId must be a non-empty string." },
      };
    }
    const trimmed = rawStudentId.trim();
    const studentDoc = mongoose.isValidObjectId(trimmed)
      ? await Student.findById(trimmed)
      : await Student.findOne({ studentId: trimmed });

    if (!studentDoc) {
      return { error: { status: 404, message: "Student not found." } };
    }
    return { studentDoc };
  }

  return {
    error: {
      status: 400,
      message: "student or studentId is required when enrolling as an Advisor.",
    },
  };
}

export async function createEnrollment(req, res, next) {
  try {
    const body = req.body || {};

    if (
      body.course !== undefined &&
      body.courseId !== undefined &&
      String(body.course) !== String(body.courseId)
    ) {
      return res.status(400).json({
        status: "error",
        message: "Conflicting course and courseId values.",
      });
    }

    const courseId = body.courseId ?? body.course;
    if (typeof courseId !== "string" || !mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        status: "error",
        message: "A valid courseId is required.",
      });
    }

    const { studentDoc, error: studentError } = await resolveTargetStudent(
      body,
      req.user
    );
    if (studentError) {
      return res.status(studentError.status).json({
        status: "error",
        message: studentError.message,
      });
    }

    if (studentDoc.role !== ROLE.STUDENT) {
      return res.status(400).json({
        status: "error",
        message: "Only Student accounts can be enrolled in courses.",
      });
    }

    if (!studentDoc.isActive) {
      return res.status(400).json({
        status: "error",
        message: "Inactive student accounts cannot be enrolled.",
      });
    }

    const courseDoc = await Course.findById(courseId);
    if (!courseDoc) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    if (body.semester !== undefined && typeof body.semester !== "string") {
      return res.status(400).json({
        status: "error",
        message: "semester must be a string.",
      });
    }

    const resolvedSemester =
      typeof body.semester === "string" && body.semester.trim() !== ""
        ? body.semester.trim()
        : typeof courseDoc.semester === "string"
        ? courseDoc.semester.trim()
        : "";

    if (!resolvedSemester) {
      return res.status(400).json({
        status: "error",
        message: "semester is required.",
      });
    }

    const existingEnrollment = await Enrollment.findOne({
      student: studentDoc._id,
      course: courseDoc._id,
      semester: new RegExp(`^${escapeRegex(resolvedSemester)}$`, "i"),
    });

    if (existingEnrollment) {
      return res.status(409).json({
        status: "error",
        message:
          "Student is already enrolled in this course for the selected semester.",
      });
    }

    const created = await Enrollment.create({
      student: studentDoc._id,
      course: courseDoc._id,
      semester: resolvedSemester,
      status: "enrolled",
      progress: 0,
      enrolledBy: req.user._id,
      enrolledByModel: req.user.role,
    });

    const populated = await Enrollment.findById(created._id)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT);

    return res.status(201).json({
      status: "success",
      message: "Enrolled in course successfully.",
      enrollment: await formatEnrollmentResponse(populated || created),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getEnrollments(req, res, next) {
  try {
    const { semester, status, courseId, studentId } = req.query || {};
    const filter = {};

    if (typeof semester === "string" && semester.trim() !== "") {
      filter.semester = new RegExp(`^${escapeRegex(semester.trim())}$`, "i");
    }

    if (typeof status === "string" && status.trim() !== "") {
      const normalizedStatus = status.trim().toLowerCase();
      if (!ENROLLMENT_STATUSES.includes(normalizedStatus)) {
        return res.status(400).json({
          status: "error",
          message: `status must be one of: ${ENROLLMENT_STATUSES.join(", ")}.`,
        });
      }
      filter.status = normalizedStatus;
    }

    if (courseId !== undefined && String(courseId).trim() !== "") {
      if (!mongoose.isValidObjectId(String(courseId))) {
        return res.status(400).json({
          status: "error",
          message: "Invalid courseId filter.",
        });
      }
      filter.course = String(courseId);
    }

    if (req.user.role === ROLE.STUDENT) {
      if (
        studentId !== undefined &&
        String(studentId).trim() !== "" &&
        String(studentId).trim() !== String(req.user._id)
      ) {
        return res.status(403).json({
          status: "error",
          message: "Students can only view their own enrollments.",
        });
      }
      filter.student = req.user._id;
    } else if (req.user.role === ROLE.INSTRUCTOR) {
      const instructorCourseIds = await getInstructorCourseIds(req.user);
      const allowedIds = instructorCourseIds.map((id) => String(id));

      if (filter.course) {
        if (!allowedIds.includes(String(filter.course))) {
          return res.status(403).json({
            status: "error",
            message:
              "Access denied. Instructors can only view enrollments for courses they teach.",
          });
        }
      } else {
        filter.course = { $in: instructorCourseIds };
      }

      if (studentId !== undefined && String(studentId).trim() !== "") {
        if (!mongoose.isValidObjectId(String(studentId))) {
          return res.status(400).json({
            status: "error",
            message: "Invalid studentId filter.",
          });
        }
        filter.student = String(studentId);
      }
    } else if (studentId !== undefined && String(studentId).trim() !== "") {
      if (!mongoose.isValidObjectId(String(studentId))) {
        return res.status(400).json({
          status: "error",
          message: "Invalid studentId filter.",
        });
      }
      filter.student = String(studentId);
    }

    const enrollments = await Enrollment.find(filter)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .sort({ createdAt: -1 });

    return res.status(200).json({
      status: "success",
      count: enrollments.length,
      enrollments: await Promise.all(
        enrollments.map((enrollment) => formatEnrollmentResponse(enrollment))
      ),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getEnrollmentById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid enrollment ID.",
      });
    }

    const enrollment = await Enrollment.findById(id)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT);

    if (!enrollment) {
      return res.status(404).json({
        status: "error",
        message: "Enrollment not found.",
      });
    }

    if (
      req.user.role === ROLE.STUDENT &&
      getId(enrollment.student) !== String(req.user._id)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Students can only view their own enrollments.",
      });
    }

    if (
      req.user.role === ROLE.INSTRUCTOR &&
      !isCourseTaughtByUser(enrollment.course, req.user)
    ) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only view enrollments for courses they teach.",
      });
    }

    return res.status(200).json({
      status: "success",
      enrollment: await formatEnrollmentResponse(enrollment),
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateEnrollment(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid enrollment ID.",
      });
    }

    const enrollment = await Enrollment.findById(id);
    if (!enrollment) {
      return res.status(404).json({
        status: "error",
        message: "Enrollment not found.",
      });
    }

    const body = req.body || {};

    if (req.user.role === ROLE.STUDENT) {
      if (getId(enrollment.student) !== String(req.user._id)) {
        return res.status(403).json({
          status: "error",
          message: "Access denied. Students can only drop their own enrollments.",
        });
      }

      const quarantine = await getQuarantinedAcademicRecord(
        "enrollments",
        enrollment
      );
      const quarantineConflict = quarantinedWriteConflict(
        "enrollment",
        quarantine
      );
      if (quarantineConflict) {
        return res
          .status(quarantineConflict.statusCode)
          .json(quarantineConflict.body);
      }

      if (body.progress !== undefined || body.status !== "dropped") {
        return res.status(403).json({
          status: "error",
          message:
            "Students can only drop their own enrollment by setting status to 'dropped'.",
        });
      }

      if (enrollment.status !== "enrolled") {
        return res.status(400).json({
          status: "error",
          message: "Only enrollments with status 'enrolled' can be dropped.",
        });
      }

      const updated = await Enrollment.findByIdAndUpdate(
        id,
        { $set: { status: "dropped" } },
        { new: true, runValidators: true }
      )
        .populate("student", STUDENT_SELECT)
        .populate("course", COURSE_SELECT);

      return res.status(200).json({
        status: "success",
        message: "Enrollment dropped successfully.",
        enrollment: await formatEnrollmentResponse(updated),
      });
    }

    const quarantine = await getQuarantinedAcademicRecord(
      "enrollments",
      enrollment
    );
    const quarantineConflict = quarantinedWriteConflict(
      "enrollment",
      quarantine
    );
    if (quarantineConflict) {
      return res
        .status(quarantineConflict.statusCode)
        .json(quarantineConflict.body);
    }

    // Advisor update (status and/or progress)
    const errors = [];
    const updateData = {};

    if (body.status !== undefined) {
      if (
        typeof body.status !== "string" ||
        !ENROLLMENT_STATUSES.includes(body.status)
      ) {
        errors.push(
          `status must be one of: ${ENROLLMENT_STATUSES.join(", ")}.`
        );
      } else {
        updateData.status = body.status;
      }
    }

    if (body.progress !== undefined) {
      const parsedProgress =
        typeof body.progress === "string" && body.progress.trim() === ""
          ? NaN
          : Number(body.progress);

      if (
        body.progress === null ||
        typeof body.progress === "boolean" ||
        !Number.isFinite(parsedProgress) ||
        parsedProgress < 0 ||
        parsedProgress > 100
      ) {
        errors.push("progress must be a number between 0 and 100.");
      } else {
        updateData.progress = parsedProgress;
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        status: "error",
        message: "Provide status and/or progress to update.",
      });
    }

    const updated = await Enrollment.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    )
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT);

    return res.status(200).json({
      status: "success",
      message:
        updateData.status === "dropped"
          ? "Enrollment dropped successfully."
          : "Enrollment updated successfully.",
      enrollment: await formatEnrollmentResponse(updated),
    });
  } catch (error) {
    return next(error);
  }
}
