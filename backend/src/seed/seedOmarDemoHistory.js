/**
 * DEMO HISTORICAL DATA MIGRATION SCRIPT (NON-DESTRUCTIVE / IDEMPOTENT / DRY-RUN CAPABLE)
 *
 * Purpose:
 *   Adds DEMO historical academic records (Fall 2024, Spring 2025, Fall 2025,
 *   Spring 2026) ONLY for demo student Omar Khaled (student.omar@demo.edu)
 *   so the GPA Progress chart can be tested across multiple semesters.
 *
 * Usage:
 *   Preflight / Dry-run (read-only, zero writes):
 *     node src/seed/seedOmarDemoHistory.js --dry-run
 *   Live execution (requires explicit user approval):
 *     node src/seed/seedOmarDemoHistory.js
 *
 * Guarantees:
 *   - Connects strictly to the project's configured MONGO_URI in backend/.env.
 *   - Does NOT delete, update, or overwrite any existing records.
 *   - Preserves all existing Fall 2026 enrollments and grades untouched.
 *   - Does NOT modify any other student's records.
 *   - Fully idempotent and resumable after partial failures:
 *     each course, enrollment, and grade is checked independently before insert.
 *   - Reports any conflicting existing records and leaves them unmodified.
 *   - Uses Mongoose models (Course, Enrollment, Grade) so all schema rules,
 *     unique indexes, and pre-validate grade calculations are enforced.
 */

import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "node:path";
import { fileURLToPath } from "node:url";
import connectDB from "../config/db.js";
import { Advisor, Course, Enrollment, Grade, Instructor, Student } from "../models/index.js";

const currentFilePath = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFilePath);
const backendEnvPath = path.resolve(currentDir, "../../.env");

dotenv.config({ path: backendEnvPath });

const TARGET_STUDENT = Object.freeze({
  id: "6b0f323c7b962ad60f8f8b73",
  fullName: "Omar Khaled",
  email: "student.omar@demo.edu",
  studentId: "2024001",
});

// New catalog courses created only if their unique `code` does not already exist.
// Existing catalog courses (CS101, MATH201, CS202, IS201) are reused read-only.
const DEMO_HISTORICAL_COURSES = Object.freeze([
  {
    code: "MATH101",
    name: "Calculus I",
    instructorEmail: "instructor.mona@demo.edu",
    fallbackInstructorName: "Dr. Mona Youssef",
    creditHours: 4,
    semester: "Fall 2024",
    department: "Mathematics",
    category: "Foundation",
    description:
      "[DEMO] Differential and integral calculus of single-variable functions.",
    objectives: ["Differentiate and integrate elementary functions."],
    topics: ["Limits", "Derivatives", "Integrals", "Applications"],
    schedule: [{ day: "Sunday", time: "10:00 AM - 12:00 PM" }],
  },
  {
    code: "CS102",
    name: "Object-Oriented Programming",
    instructorEmail: "instructor.ahmed@demo.edu",
    fallbackInstructorName: "Dr. Ahmed Hassan",
    creditHours: 3,
    semester: "Spring 2025",
    department: "Computer Science",
    category: "Core",
    description:
      "[DEMO] Object-oriented design principles, encapsulation, inheritance, and polymorphism.",
    objectives: ["Design modular object-oriented software systems."],
    topics: ["Classes", "Inheritance", "Polymorphism", "Interfaces"],
    schedule: [{ day: "Monday", time: "09:00 AM - 11:00 AM" }],
  },
  {
    code: "CS203",
    name: "Operating Systems",
    instructorEmail: "instructor.ahmed@demo.edu",
    fallbackInstructorName: "Dr. Ahmed Hassan",
    creditHours: 3,
    semester: "Spring 2026",
    department: "Computer Science",
    category: "Core",
    description:
      "[DEMO] Process scheduling, concurrency, memory management, and file systems.",
    objectives: ["Understand OS abstractions and concurrency primitives."],
    topics: ["Processes", "Threads", "Scheduling", "Virtual Memory"],
    schedule: [{ day: "Tuesday", time: "10:00 AM - 12:00 PM" }],
  },
  {
    code: "CS204",
    name: "Computer Networks",
    instructorEmail: "instructor.mona@demo.edu",
    fallbackInstructorName: "Dr. Mona Youssef",
    creditHours: 3,
    semester: "Spring 2026",
    department: "Computer Science",
    category: "Core",
    description:
      "[DEMO] Network architectures, TCP/IP protocol suite, routing, and application protocols.",
    objectives: ["Analyze layered network protocols and socket communication."],
    topics: ["OSI & TCP/IP", "Routing", "TCP/UDP", "HTTP & DNS"],
    schedule: [{ day: "Thursday", time: "11:00 AM - 01:00 PM" }],
  },
]);

// DEMO historical enrollments & grades ONLY for Omar Khaled (Fall 2024 -> Spring 2026).
const DEMO_HISTORICAL_RECORDS = Object.freeze([
  // Fall 2024 -> (3.3*3 + 3.0*4) / 7 = 3.13
  {
    semester: "Fall 2024",
    courseCode: "CS101", // Reused existing course (3 cr)
    enrolledAt: "2024-09-15T09:00:00.000Z",
    assignments: 23,
    midterm: 22,
    final: 36, // total = 81 -> B+ (3.3)
  },
  {
    semester: "Fall 2024",
    courseCode: "MATH101", // New demo course (4 cr)
    enrolledAt: "2024-09-15T09:00:00.000Z",
    assignments: 21,
    midterm: 20,
    final: 35, // total = 76 -> B (3.0)
  },

  // Spring 2025 -> (3.7*3 + 3.3*4) / 7 = 3.47
  {
    semester: "Spring 2025",
    courseCode: "CS102", // New demo course (3 cr)
    enrolledAt: "2025-02-10T09:00:00.000Z",
    assignments: 26,
    midterm: 24,
    final: 37, // total = 87 -> A- (3.7)
  },
  {
    semester: "Spring 2025",
    courseCode: "MATH201", // Reused existing course (4 cr)
    enrolledAt: "2025-02-10T09:00:00.000Z",
    assignments: 24,
    midterm: 23,
    final: 36, // total = 83 -> B+ (3.3)
  },

  // Fall 2025 -> (4.0*3 + 3.3*3) / 6 = 3.65
  {
    semester: "Fall 2025",
    courseCode: "CS202", // Reused existing course (3 cr)
    enrolledAt: "2025-09-15T09:00:00.000Z",
    assignments: 27,
    midterm: 26,
    final: 39, // total = 92 -> A (4.0)
  },
  {
    semester: "Fall 2025",
    courseCode: "IS201", // Reused existing course (3 cr)
    enrolledAt: "2025-09-15T09:00:00.000Z",
    assignments: 24,
    midterm: 22,
    final: 35, // total = 81 -> B+ (3.3)
  },

  // Spring 2026 -> (3.7*3 + 4.0*3) / 6 = 3.85
  {
    semester: "Spring 2026",
    courseCode: "CS203", // New demo course (3 cr)
    enrolledAt: "2026-02-10T09:00:00.000Z",
    assignments: 25,
    midterm: 25,
    final: 37, // total = 87 -> A- (3.7)
  },
  {
    semester: "Spring 2026",
    courseCode: "CS204", // New demo course (3 cr)
    enrolledAt: "2026-02-10T09:00:00.000Z",
    assignments: 27,
    midterm: 26,
    final: 38, // total = 91 -> A (4.0)
  },
]);

function formatCourseSnapshot(courseDoc) {
  return {
    id: String(courseDoc._id),
    code: courseDoc.code,
    name: courseDoc.name,
    creditHours: courseDoc.creditHours,
    department: courseDoc.department ?? null,
    semester: courseDoc.semester ?? null,
    instructor: courseDoc.instructor,
  };
}

export async function runPreflightCheck() {
  const student = await Student.findOne({
    _id: TARGET_STUDENT.id,
    email: TARGET_STUDENT.email,
    studentId: TARGET_STUDENT.studentId,
  }).lean();

  if (!student) {
    throw new Error(
      `Target student ${TARGET_STUDENT.fullName} (${TARGET_STUDENT.email} / ${TARGET_STUDENT.id}) was not found.`
    );
  }

  const newCourseSpecsByCode = new Map(
    DEMO_HISTORICAL_COURSES.map((spec) => [spec.code, spec])
  );
  const allNeededCodes = [
    ...new Set([
      ...DEMO_HISTORICAL_COURSES.map((c) => c.code),
      ...DEMO_HISTORICAL_RECORDS.map((r) => r.courseCode),
    ]),
  ];

  const [existingCourses, existingEnrollments, existingGrades] =
    await Promise.all([
      Course.find({ code: { $in: allNeededCodes } }).lean(),
      Enrollment.find({ student: student._id })
        .populate("course", "code name creditHours department semester")
        .lean(),
      Grade.find({ student: student._id }).lean(),
    ]);

  const existingCourseByCode = new Map(
    existingCourses.map((c) => [c.code, c])
  );
  const existingEnrollmentByKey = new Map(
    existingEnrollments.map((e) => [
      `${String(e.course?._id || e.course)}::${e.semester}`,
      e,
    ])
  );
  const existingGradeByEnrollmentId = new Map(
    existingGrades.map((g) => [String(g.enrollment), g])
  );
  const existingGradeByCompositeKey = new Map(
    existingGrades.map((g) => [`${String(g.course)}::${g.semester}`, g])
  );

  const reusedCourses = [];
  const coursesToCreate = [];
  const coursesSkipped = [];
  const conflicts = [];

  for (const code of allNeededCodes) {
    const existing = existingCourseByCode.get(code);
    const newSpec = newCourseSpecsByCode.get(code);

    if (newSpec) {
      if (existing) {
        coursesSkipped.push({
          code,
          reason: "Course already exists in courses collection",
          existing: formatCourseSnapshot(existing),
        });
        if (
          existing.creditHours !== newSpec.creditHours ||
          existing.name !== newSpec.name
        ) {
          conflicts.push({
            type: "course_mismatch",
            code,
            message: `Existing course ${code} differs from planned demo spec (${existing.name}, ${existing.creditHours} cr vs ${newSpec.name}, ${newSpec.creditHours} cr). Existing course will NOT be modified.`,
          });
        }
      } else {
        coursesToCreate.push({
          code: newSpec.code,
          name: newSpec.name,
          creditHours: newSpec.creditHours,
          department: newSpec.department,
          semester: newSpec.semester,
        });
      }
    } else {
      if (!existing) {
        conflicts.push({
          type: "missing_reused_course",
          code,
          message: `Expected existing course ${code} was not found in database.`,
        });
      } else {
        reusedCourses.push(formatCourseSnapshot(existing));
      }
    }
  }

  const enrollmentsToCreate = [];
  const enrollmentsToSkip = [];
  const gradesToCreate = [];
  const gradesToSkip = [];

  for (const entry of DEMO_HISTORICAL_RECORDS) {
    const courseDoc = existingCourseByCode.get(entry.courseCode) || null;
    const enrollmentDoc = courseDoc
      ? existingEnrollmentByKey.get(
          `${String(courseDoc._id)}::${entry.semester}`
        ) || null
      : null;

    if (!enrollmentDoc) {
      enrollmentsToCreate.push({
        semester: entry.semester,
        courseCode: entry.courseCode,
        status: "completed",
        progress: 100,
        enrolledAt: entry.enrolledAt,
      });
    } else {
      enrollmentsToSkip.push({
        enrollmentId: String(enrollmentDoc._id),
        semester: entry.semester,
        courseCode: entry.courseCode,
        existingStatus: enrollmentDoc.status,
      });

      if (enrollmentDoc.status !== "completed") {
        conflicts.push({
          type: "enrollment_status_conflict",
          semester: entry.semester,
          courseCode: entry.courseCode,
          enrollmentId: String(enrollmentDoc._id),
          message: `Existing enrollment has status "${enrollmentDoc.status}" instead of "completed". Will skip without modifying.`,
        });
      }
    }

    const gradeByEnr = enrollmentDoc
      ? existingGradeByEnrollmentId.get(String(enrollmentDoc._id)) || null
      : null;
    const gradeByComposite = courseDoc
      ? existingGradeByCompositeKey.get(
          `${String(courseDoc._id)}::${entry.semester}`
        ) || null
      : null;
    const existingGrade = gradeByEnr || gradeByComposite;

    if (!existingGrade) {
      gradesToCreate.push({
        semester: entry.semester,
        courseCode: entry.courseCode,
        assignments: entry.assignments,
        midterm: entry.midterm,
        final: entry.final,
      });
    } else {
      gradesToSkip.push({
        gradeId: String(existingGrade._id),
        semester: entry.semester,
        courseCode: entry.courseCode,
        existingTotal: existingGrade.total,
        existingGrade: existingGrade.grade,
      });

      const marksDiffer =
        existingGrade.assignments !== entry.assignments ||
        existingGrade.midterm !== entry.midterm ||
        existingGrade.final !== entry.final;
      const enrollmentMismatch =
        enrollmentDoc &&
        String(existingGrade.enrollment) !== String(enrollmentDoc._id);

      if (marksDiffer || enrollmentMismatch) {
        conflicts.push({
          type: "grade_conflict",
          semester: entry.semester,
          courseCode: entry.courseCode,
          gradeId: String(existingGrade._id),
          message:
            "Existing grade conflicts with proposed demo marks or enrollment link. Will skip without modifying.",
        });
      }
    }
  }

  const preservedExistingRecords = existingEnrollments
    .filter((e) => e.semester === "Fall 2026")
    .map((e) => {
      const g = existingGradeByEnrollmentId.get(String(e._id)) || null;
      return {
        enrollmentId: String(e._id),
        courseCode: e.course?.code ?? null,
        courseName: e.course?.name ?? null,
        semester: e.semester,
        status: e.status,
        gradeId: g ? String(g._id) : null,
        total: g?.total ?? null,
        grade: g?.grade ?? null,
      };
    });

  return {
    database: {
      host: mongoose.connection.host,
      name: mongoose.connection.name,
      envSource: backendEnvPath,
    },
    targetStudent: {
      id: String(student._id),
      fullName: student.fullName,
      email: student.email,
      studentId: student.studentId,
      totalExistingEnrollments: existingEnrollments.length,
      totalExistingGrades: existingGrades.length,
    },
    preservedFall2026Records: preservedExistingRecords,
    reusedCourses,
    coursesToCreate,
    coursesSkipped,
    enrollmentsToCreate,
    enrollmentsToSkip,
    gradesToCreate,
    gradesToSkip,
    conflicts,
  };
}

export async function seedOmarDemoHistory({ dryRun = false } = {}) {
  const preflight = await runPreflightCheck();

  const missingReused = preflight.conflicts.filter(
    (c) => c.type === "missing_reused_course"
  );
  if (missingReused.length > 0) {
    throw new Error(
      `Preflight failed: missing reused course(s): ${missingReused
        .map((c) => c.code)
        .join(", ")}`
    );
  }

  if (dryRun) {
    return {
      mode: "dry-run",
      writesExecuted: 0,
      ...preflight,
    };
  }

  const student = await Student.findOne({
    _id: TARGET_STUDENT.id,
    email: TARGET_STUDENT.email,
    studentId: TARGET_STUDENT.studentId,
  });

  if (!student) {
    throw new Error(
      `Target student ${TARGET_STUDENT.fullName} (${TARGET_STUDENT.email} / ${TARGET_STUDENT.id}) was not found.`
    );
  }

  const [advisor, instructors] = await Promise.all([
    Advisor.findOne({}).sort({ createdAt: 1 }),
    Instructor.find({}),
  ]);

  const instructorByEmail = new Map(
    instructors.map((inst) => [inst.email.toLowerCase(), inst])
  );

  const summary = {
    mode: "execute",
    database: preflight.database,
    coursesCreated: 0,
    coursesReused: 0,
    enrollmentsCreated: 0,
    enrollmentsSkipped: 0,
    gradesCreated: 0,
    gradesSkipped: 0,
    conflictsSkipped: [],
  };

  const courseByCode = new Map();

  // 1. Ensure new demo courses exist (never modify existing courses).
  for (const spec of DEMO_HISTORICAL_COURSES) {
    let courseDoc = await Course.findOne({ code: spec.code });
    if (courseDoc) {
      courseByCode.set(spec.code, courseDoc);
      summary.coursesReused += 1;
      continue;
    }

    const instructorDoc =
      instructorByEmail.get(spec.instructorEmail.toLowerCase()) ||
      instructors[0] ||
      null;

    courseDoc = await Course.create({
      name: spec.name,
      code: spec.code,
      instructor: instructorDoc?.fullName || spec.fallbackInstructorName,
      instructorId: instructorDoc?._id,
      creditHours: spec.creditHours,
      semester: spec.semester,
      department: spec.department,
      category: spec.category,
      description: spec.description,
      objectives: spec.objectives,
      topics: spec.topics,
      schedule: spec.schedule,
      createdBy: advisor?._id,
      createdByModel: advisor?.role,
    });

    courseByCode.set(spec.code, courseDoc);
    summary.coursesCreated += 1;
  }

  // Load reused existing courses read-only.
  for (const entry of DEMO_HISTORICAL_RECORDS) {
    if (courseByCode.has(entry.courseCode)) continue;
    const existingCourse = await Course.findOne({ code: entry.courseCode });
    if (!existingCourse) {
      throw new Error(
        `Required existing course "${entry.courseCode}" was not found in the courses collection.`
      );
    }
    courseByCode.set(entry.courseCode, existingCourse);
    summary.coursesReused += 1;
  }

  // 2. Idempotently insert historical enrollments and grades for Omar Khaled only.
  for (const entry of DEMO_HISTORICAL_RECORDS) {
    const courseDoc = courseByCode.get(entry.courseCode);

    let enrollmentDoc = await Enrollment.findOne({
      student: student._id,
      course: courseDoc._id,
      semester: entry.semester,
    });

    if (!enrollmentDoc) {
      enrollmentDoc = await Enrollment.create({
        student: student._id,
        course: courseDoc._id,
        semester: entry.semester,
        status: "completed",
        progress: 100,
        enrolledBy: advisor?._id,
        enrolledByModel: advisor?.role,
        enrolledAt: new Date(entry.enrolledAt),
      });
      summary.enrollmentsCreated += 1;
    } else {
      summary.enrollmentsSkipped += 1;
    }

    const existingGradeByEnr = await Grade.findOne({
      enrollment: enrollmentDoc._id,
    });
    const existingGradeByComposite = await Grade.findOne({
      student: student._id,
      course: courseDoc._id,
      semester: entry.semester,
    });
    const existingGrade = existingGradeByEnr || existingGradeByComposite;

    if (!existingGrade) {
      await Grade.create({
        enrollment: enrollmentDoc._id,
        student: student._id,
        course: courseDoc._id,
        semester: entry.semester,
        assignments: entry.assignments,
        midterm: entry.midterm,
        final: entry.final,
        gradedBy: courseDoc.instructorId || instructors[0]?._id,
      });
      summary.gradesCreated += 1;
    } else {
      summary.gradesSkipped += 1;
      if (String(existingGrade.enrollment) !== String(enrollmentDoc._id)) {
        summary.conflictsSkipped.push({
          type: "grade_enrollment_mismatch",
          semester: entry.semester,
          courseCode: entry.courseCode,
          existingGradeId: String(existingGrade._id),
        });
      }
    }
  }

  return summary;
}

const entryFilePath = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isDirectRun =
  entryFilePath !== "" &&
  currentFilePath.toLowerCase() === entryFilePath.toLowerCase();

if (isDirectRun) {
  const dryRun = process.argv.includes("--dry-run");

  connectDB()
    .then(async (conn) => {
      if (!conn) {
        throw new Error("MONGO_URI is required to run this migration script.");
      }
      const result = await seedOmarDemoHistory({ dryRun });
      console.log(JSON.stringify(result, null, 2));
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error("Demo historical migration failed:", error.message);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    });
}
