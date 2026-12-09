import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import Attendance, { ATTENDANCE_STATUSES } from "../models/Attendance.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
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
import { parseAndNormalizeUtcDate } from "../utils/dateUtils.js";

const STUDENT_SELECT = "fullName email studentId department academicLevel";
const COURSE_SELECT =
  "name code instructor instructorId creditHours semester";
const ENROLLMENT_SELECT = "status progress semester";
const RECORDED_BY_SELECT = "fullName email role";

const IMMUTABLE_ATTENDANCE_FIELDS = [
  "enrollment",
  "enrollmentId",
  "student",
  "studentId",
  "course",
  "courseId",
  "semester",
  "date",
  "recordedBy",
];

function getId(value) {
  if (!value) return undefined;
  return value._id ? String(value._id) : String(value);
}

export async function formatAttendanceResponse(record, db) {
  const student =
    record.student && record.student.fullName
      ? {
          id: record.student._id,
          fullName: record.student.fullName,
          email: record.student.email,
          studentId: record.student.studentId,
          department: record.student.department,
          academicLevel: record.student.academicLevel,
        }
      : record.student;

  const course =
    record.course && record.course.name
      ? {
          id: record.course._id,
          name: record.course.name,
          code: record.course.code,
          instructor: record.course.instructor,
          creditHours: record.course.creditHours,
          semester: record.course.semester,
        }
      : record.course;

  const enrollment =
    record.enrollment && record.enrollment.status
      ? {
          id: record.enrollment._id,
          status: record.enrollment.status,
          progress: record.enrollment.progress,
          semester: record.enrollment.semester,
        }
      : record.enrollment;

  const recordedBy =
    record.recordedBy && record.recordedBy.fullName
      ? {
          id: record.recordedBy._id,
          fullName: record.recordedBy.fullName,
          email: record.recordedBy.email,
          role: record.recordedBy.role,
        }
      : record.recordedBy;

  return {
    id: record._id,
    enrollment,
    student,
    studentReference: await getStudentReferenceStatus("attendances", record, db),
    course,
    semester: record.semester,
    date: record.date,
    status: record.status,
    notes: record.notes,
    recordedBy,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function computeAttendanceSummary(records) {
  let present = 0;
  let late = 0;
  let absent = 0;
  let excused = 0;

  for (const record of records) {
    if (record.status === "Present") present += 1;
    else if (record.status === "Late") late += 1;
    else if (record.status === "Absent") absent += 1;
    else if (record.status === "Excused") excused += 1;
  }

  const totalClasses = records.length;
  const attended = present + late;
  const denominator = totalClasses - excused;
  const attendanceRate =
    denominator <= 0 ? 0 : Number(((attended / denominator) * 100).toFixed(1));

  return {
    totalClasses,
    attended,
    absent,
    late,
    excused,
    attendanceRate,
  };
}

function computeByCourseBreakdown(records) {
  const groups = new Map();

  for (const record of records) {
    const courseId = getId(record.course);
    if (!courseId) continue;

    if (!groups.has(courseId)) {
      groups.set(courseId, {
        courseId,
        course: record.course?.name || "",
        code: record.course?.code || "",
        records: [],
      });
    }
    groups.get(courseId).records.push(record);
  }

  return Array.from(groups.values()).map((group) => ({
    courseId: group.courseId,
    course: group.course,
    code: group.code,
    ...computeAttendanceSummary(group.records),
  }));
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

async function insertAttendanceBatch(docsToInsert) {
  if (mongoose.connection.readyState === 1) {
    const session = await mongoose.startSession();
    try {
      let inserted = [];
      await session.withTransaction(async () => {
        inserted = await Attendance.insertMany(docsToInsert, {
          session,
          ordered: true,
        });
      });
      return inserted;
    } catch (error) {
      const isUnsupportedTxn =
        error.code === 20 ||
        /Transaction numbers are only allowed/i.test(error.message || "");
      if (!isUnsupportedTxn) {
        throw error;
      }
      return Attendance.insertMany(docsToInsert, { ordered: true });
    } finally {
      await session.endSession();
    }
  }

  return Attendance.insertMany(docsToInsert, { ordered: true });
}

export async function createAttendance(req, res, next) {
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

    const { date: normalizedDate, error: dateError } =
      parseAndNormalizeUtcDate(body.date, { rejectFuture: true });
    if (dateError) {
      return res.status(400).json({
        status: "error",
        message: dateError,
      });
    }

    if (
      typeof body.status !== "string" ||
      !ATTENDANCE_STATUSES.includes(body.status)
    ) {
      return res.status(400).json({
        status: "error",
        message: `status must be one of: ${ATTENDANCE_STATUSES.join(", ")}.`,
      });
    }

    if (body.notes !== undefined && typeof body.notes !== "string") {
      return res.status(400).json({
        status: "error",
        message: "notes must be a string.",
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

    if (enrollment.status !== "enrolled") {
      return res.status(400).json({
        status: "error",
        message:
          "Attendance can only be recorded for active 'enrolled' enrollments.",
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
          "Access denied. Instructors can only record attendance for courses they teach.",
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

    const existing = await Attendance.findOne({
      enrollment: enrollment._id,
      date: normalizedDate,
    });

    if (existing) {
      return res.status(409).json({
        status: "error",
        message:
          "Attendance already recorded for this enrollment on the selected date.",
      });
    }

    const normalizedNotes =
      typeof body.notes === "string" && body.notes.trim() !== ""
        ? body.notes.trim()
        : undefined;

    const created = await Attendance.create({
      enrollment: enrollment._id,
      student: getId(enrollment.student),
      course: getId(enrollment.course),
      semester: enrollment.semester,
      date: normalizedDate,
      status: body.status,
      notes: normalizedNotes,
      recordedBy: req.user._id,
    });

    const populated = await Attendance.findById(created._id)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("recordedBy", RECORDED_BY_SELECT);

    return res.status(201).json({
      status: "success",
      message: "Attendance recorded successfully.",
      record: await formatAttendanceResponse(populated || created),
    });
  } catch (error) {
    return next(error);
  }
}

export async function createBulkAttendance(req, res, next) {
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

    const { date: normalizedDate, error: dateError } =
      parseAndNormalizeUtcDate(body.date, { rejectFuture: true });
    if (dateError) {
      return res.status(400).json({
        status: "error",
        message: dateError,
      });
    }

    if (!Array.isArray(body.records) || body.records.length === 0) {
      return res.status(400).json({
        status: "error",
        message: "records must be a non-empty array.",
      });
    }

    const courseDoc = await Course.findById(courseId);
    if (!courseDoc) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    if (!isCourseTaughtByUser(courseDoc, req.user)) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only record attendance for courses they teach.",
      });
    }

    const validationErrors = [];
    const seenEnrollmentIds = new Set();
    const normalizedItems = [];

    body.records.forEach((item, index) => {
      if (!item || typeof item !== "object") {
        validationErrors.push(`records[${index}] must be an object.`);
        return;
      }

      const enrollmentId = item.enrollmentId ?? item.enrollment;
      if (
        typeof enrollmentId !== "string" ||
        !mongoose.isValidObjectId(enrollmentId)
      ) {
        validationErrors.push(
          `records[${index}].enrollmentId must be a valid MongoDB ObjectId.`
        );
        return;
      }

      if (seenEnrollmentIds.has(enrollmentId)) {
        validationErrors.push(
          `Duplicate enrollmentId in request: ${enrollmentId}.`
        );
        return;
      }
      seenEnrollmentIds.add(enrollmentId);

      if (
        typeof item.status !== "string" ||
        !ATTENDANCE_STATUSES.includes(item.status)
      ) {
        validationErrors.push(
          `records[${index}].status must be one of: ${ATTENDANCE_STATUSES.join(", ")}.`
        );
        return;
      }

      if (item.notes !== undefined && typeof item.notes !== "string") {
        validationErrors.push(`records[${index}].notes must be a string.`);
        return;
      }

      normalizedItems.push({
        enrollmentId,
        status: item.status,
        notes:
          typeof item.notes === "string" && item.notes.trim() !== ""
            ? item.notes.trim()
            : undefined,
      });
    });

    if (validationErrors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors: validationErrors,
      });
    }

    const enrollmentIds = normalizedItems.map((item) => item.enrollmentId);
    const enrollments = await Enrollment.find({ _id: { $in: enrollmentIds } });
    const enrollmentMap = new Map(
      enrollments.map((enrollment) => [String(enrollment._id), enrollment])
    );

    const missingIds = enrollmentIds.filter((id) => !enrollmentMap.has(id));
    if (missingIds.length > 0) {
      return res.status(404).json({
        status: "error",
        message: `Enrollments not found: ${missingIds.join(", ")}.`,
      });
    }

    const quarantinedEnrollments = (
      await Promise.all(
        enrollments.map(async (enrollment) => {
          const quarantine = await getQuarantinedAcademicRecord(
            "enrollments",
            enrollment
          );
          return quarantine
            ? {
                enrollmentId: String(enrollment._id),
                studentReference: {
                  id: quarantine.referenceId,
                  status: quarantine.status,
                  label: quarantine.label,
                },
              }
            : null;
        })
      )
    ).filter(Boolean);
    if (quarantinedEnrollments.length > 0) {
      return res.status(409).json({
        status: "error",
        code: "ACADEMIC_RECORD_QUARANTINED",
        message:
          "Attendance cannot be recorded for enrollments with unresolved student references.",
        quarantinedEnrollments,
      });
    }

    const enrollmentErrors = [];
    for (const item of normalizedItems) {
      const enrollment = enrollmentMap.get(item.enrollmentId);
      if (getId(enrollment.course) !== String(courseId)) {
        enrollmentErrors.push(
          `Enrollment ${item.enrollmentId} does not belong to course ${courseId}.`
        );
      } else if (enrollment.status !== "enrolled") {
        enrollmentErrors.push(
          `Enrollment ${item.enrollmentId} is '${enrollment.status}' and cannot receive attendance.`
        );
      }
    }

    if (enrollmentErrors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Enrollment validation failed",
        errors: enrollmentErrors,
      });
    }

    const existingRecords = await Attendance.find({
      enrollment: { $in: enrollmentIds },
      date: normalizedDate,
    });

    if (existingRecords.length > 0) {
      const conflictingIds = existingRecords.map((record) =>
        getId(record.enrollment)
      );
      return res.status(409).json({
        status: "error",
        message:
          "Attendance already recorded on this date for one or more enrollments.",
        conflictingEnrollmentIds: conflictingIds,
      });
    }

    const docsToInsert = normalizedItems.map((item) => {
      const enrollment = enrollmentMap.get(item.enrollmentId);
      return {
        enrollment: enrollment._id,
        student: getId(enrollment.student),
        course: getId(enrollment.course),
        semester: enrollment.semester,
        date: normalizedDate,
        status: item.status,
        notes: item.notes,
        recordedBy: req.user._id,
      };
    });

    const createdRecords = await insertAttendanceBatch(docsToInsert);
    const createdIds = createdRecords.map((record) => record._id);

    const populated = await Attendance.find({ _id: { $in: createdIds } })
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("recordedBy", RECORDED_BY_SELECT)
      .sort({ createdAt: 1 });

    const finalRecords =
      populated.length > 0 ? populated : createdRecords;

    return res.status(201).json({
      status: "success",
      message: "Bulk attendance recorded successfully.",
      count: finalRecords.length,
      records: await Promise.all(
        finalRecords.map((record) => formatAttendanceResponse(record))
      ),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAttendance(req, res, next) {
  try {
    const { semester, courseId, studentId, date, status } = req.query || {};
    const filter = {};

    if (typeof semester === "string" && semester.trim() !== "") {
      filter.semester = new RegExp(`^${escapeRegex(semester.trim())}$`, "i");
    }

    if (status !== undefined && String(status).trim() !== "") {
      const trimmedStatus = String(status).trim();
      if (!ATTENDANCE_STATUSES.includes(trimmedStatus)) {
        return res.status(400).json({
          status: "error",
          message: `status must be one of: ${ATTENDANCE_STATUSES.join(", ")}.`,
        });
      }
      filter.status = trimmedStatus;
    }

    if (date !== undefined && String(date).trim() !== "") {
      const { date: normalizedDate, error: dateError } =
        parseAndNormalizeUtcDate(String(date), { rejectFuture: false });
      if (dateError) {
        return res.status(400).json({
          status: "error",
          message: "Invalid date filter.",
        });
      }
      filter.date = normalizedDate;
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
          message: "Students can only view their own attendance.",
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
              "Access denied. Instructors can only view attendance for courses they teach.",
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

    const records = await Attendance.find(filter)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("recordedBy", RECORDED_BY_SELECT)
      .sort({ date: -1, createdAt: -1 });

    return res.status(200).json({
      status: "success",
      count: records.length,
      summary: computeAttendanceSummary(records),
      byCourse: computeByCourseBreakdown(records),
      records: await Promise.all(
        records.map((record) => formatAttendanceResponse(record))
      ),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAttendanceById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid attendance ID.",
      });
    }

    const record = await Attendance.findById(id)
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("recordedBy", RECORDED_BY_SELECT);

    if (!record) {
      return res.status(404).json({
        status: "error",
        message: "Attendance record not found.",
      });
    }

    if (
      req.user.role === ROLE.STUDENT &&
      getId(record.student) !== String(req.user._id)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Students can only view their own attendance.",
      });
    }

    if (
      req.user.role === ROLE.INSTRUCTOR &&
      !isCourseTaughtByUser(record.course, req.user)
    ) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only view attendance for courses they teach.",
      });
    }

    return res.status(200).json({
      status: "success",
      record: await formatAttendanceResponse(record),
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateAttendance(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid attendance ID.",
      });
    }

    const body = req.body || {};

    const attemptedImmutable = IMMUTABLE_ATTENDANCE_FIELDS.filter(
      (field) => body[field] !== undefined
    );
    if (attemptedImmutable.length > 0) {
      return res.status(400).json({
        status: "error",
        message: `Immutable fields cannot be modified: ${attemptedImmutable.join(", ")}.`,
      });
    }

    const existing = await Attendance.findById(id).populate(
      "course",
      COURSE_SELECT
    );

    if (!existing) {
      return res.status(404).json({
        status: "error",
        message: "Attendance record not found.",
      });
    }

    if (!isCourseTaughtByUser(existing.course, req.user)) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only update attendance for courses they teach.",
      });
    }

    const quarantine = await getQuarantinedAcademicRecord(
      "attendances",
      existing
    );
    const quarantineConflict = quarantinedWriteConflict(
      "attendance record",
      quarantine
    );
    if (quarantineConflict) {
      return res
        .status(quarantineConflict.statusCode)
        .json(quarantineConflict.body);
    }

    const hasStatus = body.status !== undefined;
    const hasNotes = body.notes !== undefined;

    if (!hasStatus && !hasNotes) {
      return res.status(400).json({
        status: "error",
        message: "Provide status and/or notes to update.",
      });
    }

    const setUpdate = { recordedBy: req.user._id };
    const unsetUpdate = {};

    if (hasStatus) {
      if (
        typeof body.status !== "string" ||
        !ATTENDANCE_STATUSES.includes(body.status)
      ) {
        return res.status(400).json({
          status: "error",
          message: `status must be one of: ${ATTENDANCE_STATUSES.join(", ")}.`,
        });
      }
      setUpdate.status = body.status;
    }

    if (hasNotes) {
      if (typeof body.notes !== "string") {
        return res.status(400).json({
          status: "error",
          message: "notes must be a string.",
        });
      }
      if (body.notes.trim() === "") {
        unsetUpdate.notes = "";
      } else {
        setUpdate.notes = body.notes.trim();
      }
    }

    const updateQuery =
      Object.keys(unsetUpdate).length > 0
        ? { $set: setUpdate, $unset: unsetUpdate }
        : { $set: setUpdate };

    const updated = await Attendance.findByIdAndUpdate(id, updateQuery, {
      new: true,
      runValidators: true,
    })
      .populate("student", STUDENT_SELECT)
      .populate("course", COURSE_SELECT)
      .populate("enrollment", ENROLLMENT_SELECT)
      .populate("recordedBy", RECORDED_BY_SELECT);

    return res.status(200).json({
      status: "success",
      message: "Attendance updated successfully.",
      record: await formatAttendanceResponse(updated),
    });
  } catch (error) {
    return next(error);
  }
}
