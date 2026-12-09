import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import Enrollment from "../models/Enrollment.js";
import Grade, { calculateLetterGrade, PASSING_SCORE } from "../models/Grade.js";
import {
  getQuarantinedAcademicRecord,
  getStudentReferenceStatus,
  quarantinedWriteConflict,
} from "../services/quarantinedAcademicRecords.js";
import { evaluateGradeRisk } from "../services/gradeRiskEvaluation.js";
import {
  escapeRegex,
  getInstructorCourseIds,
  isCourseTaughtByUser,
} from "../utils/courseAccess.js";

const STUDENT_SELECT = "fullName email studentId department academicLevel";
const COURSE_SELECT =
  "name code instructor instructorId creditHours semester";
const ENROLLMENT_SELECT = "status progress semester";
const GRADED_BY_SELECT = "fullName email role";

const IMMUTABLE_GRADE_FIELDS = [
  "enrollment",
  "enrollmentId",
  "student",
  "studentId",
  "course",
  "courseId",
  "semester",
  "gradedBy",
];

function getId(value) {
  if (!value) return undefined;
  return value._id ? String(value._id) : String(value);
}

function parseScoreField(rawValue, fieldName, errors) {
  if (
    rawValue === null ||
    typeof rawValue === "boolean" ||
    (typeof rawValue === "string" && rawValue.trim() === "")
  ) {
    errors.push(`${fieldName} must be a number between 0 and 100.`);
    return undefined;
  }

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    errors.push(`${fieldName} must be a number between 0 and 100.`);
    return undefined;
  }

  return parsed;
}

export async function formatGradeResponse(gradeDoc, db) {
  const student =
    gradeDoc.student && gradeDoc.student.fullName
      ? {
          id: gradeDoc.student._id,
          fullName: gradeDoc.student.fullName,
          email: gradeDoc.student.email,
          studentId: gradeDoc.student.studentId,
          department: gradeDoc.student.department,
          academicLevel: gradeDoc.student.academicLevel,
        }
      : gradeDoc.student;

  const course =
    gradeDoc.course && gradeDoc.course.name
      ? {
          id: gradeDoc.course._id,
          name: gradeDoc.course.name,
          code: gradeDoc.course.code,
          instructor: gradeDoc.course.instructor,
          creditHours: gradeDoc.course.creditHours,
          semester: gradeDoc.course.semester,
        }
      : gradeDoc.course;

  const enrollment =
    gradeDoc.enrollment && gradeDoc.enrollment.status
      ? {
          id: gradeDoc.enrollment._id,
          status: gradeDoc.enrollment.status,
          progress: gradeDoc.enrollment.progress,
          semester: gradeDoc.enrollment.semester,
        }
      : gradeDoc.enrollment;

  const gradedBy =
    gradeDoc.gradedBy && gradeDoc.gradedBy.fullName
      ? {
          id: gradeDoc.gradedBy._id,
          fullName: gradeDoc.gradedBy.fullName,
          email: gradeDoc.gradedBy.email,
          role: gradeDoc.gradedBy.role,
        }
      : gradeDoc.gradedBy;

  return {
    id: gradeDoc._id,
    enrollment,
    student,
    studentReference: await getStudentReferenceStatus("grades", gradeDoc, db),
    course,
    semester: gradeDoc.semester,
    assignments: gradeDoc.assignments,
    midterm: gradeDoc.midterm,
    final: gradeDoc.final,
    total: gradeDoc.total,
    grade: gradeDoc.grade,
    gradedBy,
    createdAt: gradeDoc.createdAt,
    updatedAt: gradeDoc.updatedAt,
  };
}

function computeGradesSummary(grades) {
  const totalCourses = grades.length;
  const averageScore =
    totalCourses === 0
      ? 0
      : Number(
          (
            grades.reduce((sum, item) => sum + Number(item.total || 0), 0) /
            totalCourses
          ).toFixed(1)
        );
  const passedCourses = grades.filter(
    (item) => Number(item.total || 0) >= PASSING_SCORE
  ).length;

  return {
    totalCourses,
    averageScore,
    passedCourses,
  };
}

function hasEnrollmentConflict(body, enrollmentDoc) {
  const enrollmentStudentId = getId(enrollmentDoc.student);
  const enrollmentCourseId = getId(enrollmentDoc.course);

  if (
    body.student !== undefined &&
    String(body.student).trim() !== enrollmentStudentId
  ) {
    return true;
  }

  if (body.studentId !== undefined) {
    const rawStudentId = String(body.studentId).trim();
    const matchesObjectId = rawStudentId === enrollmentStudentId;
    const matchesUnivId =
      enrollmentDoc.student?.studentId &&
      rawStudentId === enrollmentDoc.student.studentId;
    if (!matchesObjectId && !matchesUnivId) {
      return true;
    }
  }

  if (
    body.course !== undefined &&
    String(body.course).trim() !== enrollmentCourseId
  ) {
    return true;
  }

  if (
    body.courseId !== undefined &&
    String(body.courseId).trim() !== enrollmentCourseId
  ) {
    return true;
  }

  if (
    body.semester !== undefined &&
    String(body.semester).trim().toLowerCase() !==
      String(enrollmentDoc.semester || "").trim().toLowerCase()
  ) {
    return true;
  }

  return false;
}

export async function createGrade(req, res, next) {
  try {
    const body = req.body || {};
    const courseId = body.courseId ?? body.course;

    if (
      typeof courseId !== "string" ||
      !mongoose.isValidObjectId(courseId)
    ) {
      return res.status(400).json({
        status: "error",
        message: "A valid courseId is required.",
      });
    }

    if (
      body.enrollment !== undefined &&
      body.enrollmentId !== undefined &&
      String(body.enrollment) !== String(body.enrollmentId)
    ) {
      return res.status(400).json({
        status: "error",
        message: "Conflicting enrollment and enrollmentId values.",
      });
    }

    const enrollmentId = body.enrollmentId ?? body.enrollment;
    if (
      typeof enrollmentId !== "string" ||
      !mongoose.isValidObjectId(enrollmentId)
    ) {
      return res.status(400).json({
        status: "error",
        message: "A valid enrollmentId is required.",
      });
    }

    const enrollment = await Enrollment.findById(enrollmentId)
      .populate("course", COURSE_SELECT)
      .populate("student", STUDENT_SELECT);

    if (!enrollment) {
      return res.status(404).json({
        status: "error",
        message: "Enrollment not found.",
      });
    }

    if (enrollment.status === "dropped") {
      return res.status(400).json({
        status: "error",
        message: "Cannot assign a grade to a dropped enrollment.",
      });
    }

    if (!enrollment.course || typeof enrollment.course !== "object") {
      return res.status(404).json({
        status: "error",
        message: "Associated course not found.",
      });
    }

    if (!isCourseTaughtByUser(enrollment.course, req.user)) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only assign grades for courses they teach.",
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

    if (hasEnrollmentConflict(body, enrollment)) {
      return res.status(400).json({
        status: "error",
        message:
          "Provided student, course, or semester conflicts with the enrollment.",
      });
    }

    const errors = [];
    const assignments =
      body.assignments !== undefined
        ? parseScoreField(body.assignments, "assignments", errors)
        : 0;
    const midterm =
      body.midterm !== undefined
        ? parseScoreField(body.midterm, "midterm", errors)
        : 0;
    const finalScore =
      body.final !== undefined
        ? parseScoreField(body.final, "final", errors)
        : 0;

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    const total = Number((assignments + midterm + finalScore).toFixed(2));
    if (total > 100) {
      return res.status(400).json({
        status: "error",
        message:
          "The sum of assignments, midterm, and final must not exceed 100.",
      });
    }

    const existingGrade = await Grade.findOne({ enrollment: enrollment._id });
    if (existingGrade) {
      return res.status(409).json({
        status: "error",
        message: "Grade record already exists for this enrollment.",
      });
    }

    const letterGrade = calculateLetterGrade(total);

    const created = await Grade.create({
      enrollment: enrollment._id,
      student: getId(enrollment.student),
      course: getId(enrollment.course),
      semester: enrollment.semester,
      assignments,
      midterm,
      final: finalScore,
      total,
      grade: letterGrade,
      gradedBy: req.user._id,
    });

    const populated = await Grade.findById(created._id)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("gradedBy", GRADED_BY_SELECT);
    const responseGrade = populated || created;

    return res.status(201).json({
      status: "success",
      message: "Grade created successfully.",
      grade: await formatGradeResponse(responseGrade),
      riskEvaluation: await evaluateGradeRisk(responseGrade),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getGrades(req, res, next) {
  try {
    const { semester, courseId, studentId } = req.query || {};
    const filter = {};

    if (typeof semester === "string" && semester.trim() !== "") {
      filter.semester = new RegExp(`^${escapeRegex(semester.trim())}$`, "i");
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
          message: "Students can only view their own grades.",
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
              "Access denied. Instructors can only view grades for courses they teach.",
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

    const grades = await Grade.find(filter)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("gradedBy", GRADED_BY_SELECT)
      .sort({ createdAt: -1 });

    return res.status(200).json({
      status: "success",
      count: grades.length,
      summary: computeGradesSummary(grades),
      grades: await Promise.all(
        grades.map((grade) => formatGradeResponse(grade))
      ),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getGradeById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid grade ID.",
      });
    }

    const gradeDoc = await Grade.findById(id)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("gradedBy", GRADED_BY_SELECT);

    if (!gradeDoc) {
      return res.status(404).json({
        status: "error",
        message: "Grade record not found.",
      });
    }

    if (
      req.user.role === ROLE.STUDENT &&
      getId(gradeDoc.student) !== String(req.user._id)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Students can only view their own grades.",
      });
    }

    if (
      req.user.role === ROLE.INSTRUCTOR &&
      !isCourseTaughtByUser(gradeDoc.course, req.user)
    ) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only view grades for courses they teach.",
      });
    }

    return res.status(200).json({
      status: "success",
      grade: await formatGradeResponse(gradeDoc),
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateGrade(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid grade ID.",
      });
    }

    const body = req.body || {};

    const attemptedImmutable = IMMUTABLE_GRADE_FIELDS.filter(
      (field) => body[field] !== undefined
    );
    if (attemptedImmutable.length > 0) {
      return res.status(400).json({
        status: "error",
        message: `Immutable fields cannot be modified: ${attemptedImmutable.join(", ")}.`,
      });
    }

    const existingGrade = await Grade.findById(id)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT);

    if (!existingGrade) {
      return res.status(404).json({
        status: "error",
        message: "Grade record not found.",
      });
    }

    if (!isCourseTaughtByUser(existingGrade.course, req.user)) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only update grades for courses they teach.",
      });
    }

    const quarantine = await getQuarantinedAcademicRecord("grades", existingGrade);
    const quarantineConflict = quarantinedWriteConflict("grade", quarantine);
    if (quarantineConflict) {
      return res
        .status(quarantineConflict.statusCode)
        .json(quarantineConflict.body);
    }

    if (existingGrade.enrollment?.status === "dropped") {
      return res.status(400).json({
        status: "error",
        message: "Cannot update grades for a dropped enrollment.",
      });
    }

    const errors = [];
    const hasAssignments = body.assignments !== undefined;
    const hasMidterm = body.midterm !== undefined;
    const hasFinal = body.final !== undefined;

    if (!hasAssignments && !hasMidterm && !hasFinal) {
      return res.status(400).json({
        status: "error",
        message:
          "Provide at least one score field to update: assignments, midterm, or final.",
      });
    }

    const nextAssignments = hasAssignments
      ? parseScoreField(body.assignments, "assignments", errors)
      : existingGrade.assignments;
    const nextMidterm = hasMidterm
      ? parseScoreField(body.midterm, "midterm", errors)
      : existingGrade.midterm;
    const nextFinal = hasFinal
      ? parseScoreField(body.final, "final", errors)
      : existingGrade.final;

    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    const nextTotal = Number(
      (nextAssignments + nextMidterm + nextFinal).toFixed(2)
    );
    if (nextTotal > 100) {
      return res.status(400).json({
        status: "error",
        message:
          "The sum of assignments, midterm, and final must not exceed 100.",
      });
    }

    const nextLetterGrade = calculateLetterGrade(nextTotal);

    const updated = await Grade.findByIdAndUpdate(
      id,
      {
        $set: {
          assignments: nextAssignments,
          midterm: nextMidterm,
          final: nextFinal,
          total: nextTotal,
          grade: nextLetterGrade,
          gradedBy: req.user._id,
        },
      },
      { new: true, runValidators: true }
    )
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("gradedBy", GRADED_BY_SELECT);

    return res.status(200).json({
      status: "success",
      message: "Grade updated successfully.",
      grade: await formatGradeResponse(updated),
      riskEvaluation: await evaluateGradeRisk(updated),
    });
  } catch (error) {
    return next(error);
  }
}
