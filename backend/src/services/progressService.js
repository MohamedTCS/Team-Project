import Attendance from "../models/Attendance.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Grade, { PASSING_SCORE } from "../models/Grade.js";
import Student from "../models/Student.js";
import { findUsersById } from "./userRepository.js";
import { listQuarantinedAcademicRecords } from "./quarantinedAcademicRecords.js";
import { escapeRegex } from "../utils/courseAccess.js";

/**
 * Temporary project-demo GPA scale (not an official Cairo University policy).
 */
export const GRADE_POINTS = Object.freeze({
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  D: 1.0,
  F: 0.0,
});

function getId(value) {
  if (!value) return undefined;
  return value._id ? String(value._id) : String(value);
}

function roundOneDecimal(value) {
  return Number(value.toFixed(1));
}

function roundTwoDecimals(value) {
  return Number(value.toFixed(2));
}

export function summarizeUnresolvedAcademicRecords(records) {
  const byCollection = {
    enrollments: 0,
    grades: 0,
    attendances: 0,
    alerts: 0,
  };
  for (const record of records) {
    if (Object.prototype.hasOwnProperty.call(byCollection, record.collectionName)) {
      byCollection[record.collectionName] += 1;
    }
  }
  return {
    total: records.length,
    byCollection,
    records,
  };
}

export function createUnresolvedStudentProgressError(studentId, unresolvedRecords) {
  const matches = unresolvedRecords.filter(
    (record) => record.studentReferenceId === String(studentId).toLowerCase()
  );
  if (matches.length === 0) return null;
  return {
    error: {
      status: 409,
      code: "STUDENT_REFERENCE_UNRESOLVED",
      message:
        "This student ID has quarantined academic records but no student account.",
      referenceId: String(studentId),
      unresolvedRecords: matches,
    },
  };
}

async function unresolvedStudentResult(studentId, semester) {
  const unresolvedRecords = await listQuarantinedAcademicRecords({ semester });
  return createUnresolvedStudentProgressError(studentId, unresolvedRecords);
}

export function getValidCreditHours(rawHours) {
  if (typeof rawHours !== "number" || !Number.isFinite(rawHours) || rawHours <= 0) {
    return 0;
  }
  return rawHours;
}

export function calculateAttendanceMetrics(records) {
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
    denominator <= 0 ? 0 : roundOneDecimal((attended / denominator) * 100);

  return {
    totalClasses,
    attended,
    absent,
    late,
    excused,
    attendanceRate,
  };
}

export function isSuccessfullyCompletedCourse(enrollment, gradeDoc, courseDoc) {
  if (!enrollment || enrollment.status !== "completed") return false;
  if (!gradeDoc || typeof gradeDoc.total !== "number") return false;
  if (gradeDoc.total < PASSING_SCORE) return false;
  return getValidCreditHours(courseDoc?.creditHours) > 0;
}

function resolveCourseProgressValue(enrollment, successfullyCompleted) {
  if (successfullyCompleted) return 100;
  const raw = enrollment?.progress;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0;
  if (raw < 0) return 0;
  if (raw > 100) return 100;
  return roundOneDecimal(raw);
}

/**
 * Compute full student academic progress from enrollments, grades, and attendance.
 * Expects enrollments already filtered by optional semester.
 */
export function computeStudentProgressData({
  student,
  enrollments,
  grades,
  attendanceRecords,
  semester = null,
}) {
  const gradeByEnrollmentId = new Map(
    grades.map((g) => [getId(g.enrollment), g])
  );

  const attendanceByEnrollmentId = new Map();
  for (const record of attendanceRecords) {
    const enrollmentId = getId(record.enrollment);
    if (!enrollmentId) continue;
    if (!attendanceByEnrollmentId.has(enrollmentId)) {
      attendanceByEnrollmentId.set(enrollmentId, []);
    }
    attendanceByEnrollmentId.get(enrollmentId).push(record);
  }

  let activeCourses = 0;
  let droppedCourses = 0;
  let completedEnrollments = 0;
  let completedCourses = 0;
  let totalCreditHours = 0;
  let completedCreditHours = 0;
  let courseProgressSum = 0;

  let gpaWeightedSum = 0;
  let gpaEligibleHours = 0;

  const nonDroppedGrades = [];
  const nonDroppedAttendance = [];
  const courseItems = [];

  for (const enrollment of enrollments) {
    if (enrollment.status === "dropped") {
      droppedCourses += 1;
      continue;
    }

    const enrollmentId = getId(enrollment);
    const courseDoc =
      enrollment.course && typeof enrollment.course === "object"
        ? enrollment.course
        : null;
    const creditHours = getValidCreditHours(courseDoc?.creditHours);
    const gradeDoc = gradeByEnrollmentId.get(enrollmentId) || null;
    const courseAttendanceRecords =
      attendanceByEnrollmentId.get(enrollmentId) || [];

    if (enrollment.status === "enrolled") {
      activeCourses += 1;
    } else if (enrollment.status === "completed") {
      completedEnrollments += 1;
    }

    totalCreditHours += creditHours;

    const successfullyCompleted = isSuccessfullyCompletedCourse(
      enrollment,
      gradeDoc,
      courseDoc
    );

    if (successfullyCompleted) {
      completedCourses += 1;
      completedCreditHours += creditHours;

      const points = GRADE_POINTS[gradeDoc.grade];
      if (typeof points === "number") {
        gpaWeightedSum += points * creditHours;
        gpaEligibleHours += creditHours;
      }
    }

    if (gradeDoc && typeof gradeDoc.total === "number") {
      nonDroppedGrades.push(gradeDoc);
    }

    for (const att of courseAttendanceRecords) {
      nonDroppedAttendance.push(att);
    }

    const progressValue = resolveCourseProgressValue(
      enrollment,
      successfullyCompleted
    );
    courseProgressSum += progressValue;

    const attendanceSummary = calculateAttendanceMetrics(courseAttendanceRecords);

    courseItems.push({
      enrollmentId,
      course: courseDoc
        ? {
            id: courseDoc._id,
            name: courseDoc.name,
            code: courseDoc.code,
            instructor: courseDoc.instructor,
            creditHours: courseDoc.creditHours,
            semester: courseDoc.semester,
          }
        : enrollment.course,
      semester: enrollment.semester,
      enrollmentStatus: enrollment.status,
      successfullyCompleted,
      progress: progressValue,
      grade: gradeDoc
        ? {
            id: gradeDoc._id,
            assignments: gradeDoc.assignments,
            midterm: gradeDoc.midterm,
            final: gradeDoc.final,
            total: gradeDoc.total,
            grade: gradeDoc.grade,
            passed: gradeDoc.total >= PASSING_SCORE,
          }
        : null,
      attendance: attendanceSummary,
    });
  }

  const totalEnrolledCourses = activeCourses + completedEnrollments;
  const enrollmentProgress =
    totalCreditHours === 0
      ? 0
      : roundOneDecimal((completedCreditHours / totalCreditHours) * 100);
  const averageCourseProgress =
    totalEnrolledCourses === 0
      ? 0
      : roundOneDecimal(courseProgressSum / totalEnrolledCourses);

  const gradedCourses = nonDroppedGrades.length;
  const passedCourses = nonDroppedGrades.filter(
    (g) => g.total >= PASSING_SCORE
  ).length;
  const averageScore =
    gradedCourses === 0
      ? 0
      : roundOneDecimal(
          nonDroppedGrades.reduce((sum, g) => sum + g.total, 0) / gradedCourses
        );

  const gpa =
    gpaEligibleHours === 0
      ? 0
      : roundTwoDecimals(gpaWeightedSum / gpaEligibleHours);

  const attendanceSummary = calculateAttendanceMetrics(nonDroppedAttendance);

  return {
    student: student
      ? {
          id: student._id,
          fullName: student.fullName,
          email: student.email,
          studentId: student.studentId,
          department: student.department,
          academicLevel: student.academicLevel,
        }
      : null,
    semester: semester || "All",
    summary: {
      totalEnrolledCourses,
      activeCourses,
      completedEnrollments,
      completedCourses,
      droppedCourses,
      totalCreditHours,
      completedCreditHours,
      enrollmentProgress,
      averageCourseProgress,
      gradedCourses,
      passedCourses,
      averageScore,
      gpa,
      attendance: attendanceSummary,
      degreeProgress: null,
    },
    courses: courseItems,
  };
}

function sortEnrollmentsLatestFirst(enrollments) {
  return [...enrollments].sort((a, b) => {
    const enrolledDiff =
      new Date(b.enrolledAt || b.createdAt || 0).getTime() -
      new Date(a.enrolledAt || a.createdAt || 0).getTime();
    if (enrolledDiff !== 0) return enrolledDiff;

    const createdDiff =
      new Date(b.createdAt || 0).getTime() -
      new Date(a.createdAt || 0).getTime();
    if (createdDiff !== 0) return createdDiff;

    return String(b._id || "").localeCompare(String(a._id || ""));
  });
}

async function fetchGradesAndAttendanceForEnrollments(enrollments) {
  if (enrollments.length === 0) {
    return { grades: [], attendanceRecords: [] };
  }

  const enrollmentIds = enrollments.map((enrollment) => enrollment._id);
  const [grades, attendanceRecords] = await Promise.all([
    Grade.find({ enrollment: { $in: enrollmentIds } }),
    Attendance.find({ enrollment: { $in: enrollmentIds } }),
  ]);

  return { grades, attendanceRecords };
}

async function fetchStudentAcademicRecords(studentId, semester) {
  const filter = { student: studentId };
  if (semester) {
    filter.semester = new RegExp(`^${escapeRegex(semester)}$`, "i");
  }

  const enrollments = await Enrollment.find(filter)
    .populate("course", "name code instructor creditHours semester")
    .sort({ enrolledAt: -1, createdAt: -1 });

  const { grades, attendanceRecords } =
    await fetchGradesAndAttendanceForEnrollments(enrollments);

  return { enrollments, grades, attendanceRecords };
}

export async function getStudentProgress(studentId, { semester } = {}) {
  const student = await Student.findById(studentId);
  if (!student) {
    const unresolved = await unresolvedStudentResult(studentId, semester);
    if (unresolved) return unresolved;
    const matchingAccounts = await findUsersById(studentId);
    if (matchingAccounts.length > 0) {
      return {
        error: {
          status: 400,
          message: "Academic progress is only available for Student accounts.",
        },
      };
    }
    return { error: { status: 404, message: "Student not found." } };
  }

  const normalizedSemester =
    typeof semester === "string" && semester.trim() !== ""
      ? semester.trim()
      : null;

  const { enrollments, grades, attendanceRecords } =
    await fetchStudentAcademicRecords(student._id, normalizedSemester);

  const data = computeStudentProgressData({
    student,
    enrollments,
    grades,
    attendanceRecords,
    semester: normalizedSemester,
  });

  return { data };
}

export async function getStudentCourseProgress(
  studentId,
  courseId,
  { semester } = {}
) {
  const student = await Student.findById(studentId);
  if (!student) {
    const unresolved = await unresolvedStudentResult(studentId, semester);
    if (unresolved) return unresolved;
    const matchingAccounts = await findUsersById(studentId);
    if (matchingAccounts.length > 0) {
      return {
        error: {
          status: 400,
          message: "Academic progress is only available for Student accounts.",
        },
      };
    }
    return { error: { status: 404, message: "Student not found." } };
  }

  const course = await Course.findById(courseId);
  if (!course) {
    return { error: { status: 404, message: "Course not found." } };
  }

  const normalizedSemester =
    typeof semester === "string" && semester.trim() !== ""
      ? semester.trim()
      : null;

  const filter = {
    student: student._id,
    course: course._id,
    status: { $ne: "dropped" },
  };
  if (normalizedSemester) {
    filter.semester = new RegExp(`^${escapeRegex(normalizedSemester)}$`, "i");
  }

  const matchingEnrollments = await Enrollment.find(filter)
    .populate("course", "name code instructor creditHours semester")
    .sort({ enrolledAt: -1, createdAt: -1 });

  const nonDropped = matchingEnrollments.filter(
    (item) => item.status !== "dropped"
  );

  if (nonDropped.length === 0) {
    return {
      error: {
        status: 404,
        message: "No active or completed enrollment found for this course.",
      },
    };
  }

  // Ordered latest-first by enrolledAt desc, then createdAt desc.
  const latestEnrollment = sortEnrollmentsLatestFirst(nonDropped)[0];

  const [grades, attendanceRecords] = await Promise.all([
    Grade.find({ enrollment: latestEnrollment._id }),
    Attendance.find({ enrollment: latestEnrollment._id }),
  ]);

  const progressResult = computeStudentProgressData({
    student,
    enrollments: [latestEnrollment],
    grades,
    attendanceRecords,
    semester: latestEnrollment.semester,
  });

  return {
    data: {
      student: progressResult.student,
      semester: latestEnrollment.semester,
      attemptsCount: nonDropped.length,
      courseProgress: progressResult.courses[0],
    },
  };
}

export function computeAdvisorOverviewData({
  activeStudents,
  enrollments,
  grades,
  attendanceRecords,
  semester = null,
}) {
  const enrollmentsByStudent = new Map();
  const gradesByStudent = new Map();
  const attendanceByStudent = new Map();

  for (const e of enrollments) {
    const sid = getId(e.student);
    if (!sid) continue;
    if (!enrollmentsByStudent.has(sid)) enrollmentsByStudent.set(sid, []);
    enrollmentsByStudent.get(sid).push(e);
  }

  for (const g of grades) {
    const sid = getId(g.student);
    if (!sid) continue;
    if (!gradesByStudent.has(sid)) gradesByStudent.set(sid, []);
    gradesByStudent.get(sid).push(g);
  }

  for (const a of attendanceRecords) {
    const sid = getId(a.student);
    if (!sid) continue;
    if (!attendanceByStudent.has(sid)) attendanceByStudent.set(sid, []);
    attendanceByStudent.get(sid).push(a);
  }

  const studentSummaries = [];
  let progressSum = 0;

  for (const student of activeStudents) {
    const sid = getId(student);
    const result = computeStudentProgressData({
      student,
      enrollments: enrollmentsByStudent.get(sid) || [],
      grades: gradesByStudent.get(sid) || [],
      attendanceRecords: attendanceByStudent.get(sid) || [],
      semester,
    });

    progressSum += result.summary.averageCourseProgress;

    studentSummaries.push({
      student: result.student,
      totalEnrolledCourses: result.summary.totalEnrolledCourses,
      completedCourses: result.summary.completedCourses,
      totalCreditHours: result.summary.totalCreditHours,
      completedCreditHours: result.summary.completedCreditHours,
      gpa: result.summary.gpa,
      averageScore: result.summary.averageScore,
      attendanceRate: result.summary.attendance.attendanceRate,
      averageCourseProgress: result.summary.averageCourseProgress,
      enrollmentProgress: result.summary.enrollmentProgress,
    });
  }

  const totalStudents = activeStudents.length;
  const averageProgress =
    totalStudents === 0 ? 0 : roundOneDecimal(progressSum / totalStudents);

  return {
    semester: semester || "All",
    totalStudents,
    averageProgress,
    students: studentSummaries,
  };
}

export async function getAdvisorProgressOverview({ semester } = {}) {
  const normalizedSemester =
    typeof semester === "string" && semester.trim() !== ""
      ? semester.trim()
      : null;

  const activeStudents = await Student.find({ isActive: true }).sort({
    fullName: 1,
  });
  const quarantinedRecords = await listQuarantinedAcademicRecords({
    semester: normalizedSemester,
  });
  const unresolvedAcademicRecords =
    summarizeUnresolvedAcademicRecords(quarantinedRecords);

  if (activeStudents.length === 0) {
    return {
      data: {
        semester: normalizedSemester || "All",
        totalStudents: 0,
        averageProgress: 0,
        students: [],
        unresolvedAcademicRecords,
      },
    };
  }

  const studentIds = activeStudents.map((s) => s._id);
  const recordFilter = { student: { $in: studentIds } };
  if (normalizedSemester) {
    recordFilter.semester = new RegExp(
      `^${escapeRegex(normalizedSemester)}$`,
      "i"
    );
  }

  const enrollments = await Enrollment.find(recordFilter).populate(
    "course",
    "name code instructor creditHours semester"
  );

  const { grades, attendanceRecords } =
    await fetchGradesAndAttendanceForEnrollments(enrollments);

  const data = computeAdvisorOverviewData({
    activeStudents,
    enrollments,
    grades,
    attendanceRecords,
    semester: normalizedSemester,
  });

  return {
    data: {
      ...data,
      unresolvedAcademicRecords,
    },
  };
}
