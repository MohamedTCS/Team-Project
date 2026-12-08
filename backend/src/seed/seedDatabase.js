import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "node:path";
import { fileURLToPath } from "node:url";
import connectDB from "../config/db.js";
import { ROLE } from "../constants/roles.js";
import {
  Alert,
  Attendance,
  Course,
  Enrollment,
  ensureDatabaseIndexes,
  Grade,
  UserIdentity,
} from "../models/index.js";
import { evaluateStudentRisk } from "../services/riskService.js";
import {
  createUserWithIdentity,
  USER_MODEL_BY_ROLE,
} from "../services/userRepository.js";

dotenv.config();

const DEMO_SEMESTER = "Fall 2026";
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "Demo@1234";

function daysAgoUtc(days) {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days)
  );
}

const DEMO_USERS = [
  {
    key: "advisor1",
    fullName: "Dr. Sarah Mansour",
    email: "advisor.sarah@demo.edu",
    role: ROLE.ADVISOR,
    department: "Computer Science",
  },
  {
    key: "instructor1",
    fullName: "Dr. Ahmed Hassan",
    email: "instructor.ahmed@demo.edu",
    role: ROLE.INSTRUCTOR,
    department: "Computer Science",
  },
  {
    key: "instructor2",
    fullName: "Dr. Mona Youssef",
    email: "instructor.mona@demo.edu",
    role: ROLE.INSTRUCTOR,
    department: "Information Systems",
  },
  {
    key: "studentGood",
    fullName: "Omar Khaled",
    email: "student.omar@demo.edu",
    role: ROLE.STUDENT,
    studentId: "2024001",
    department: "Computer Science",
    academicLevel: "Level 3",
  },
  {
    key: "studentLowAtt",
    fullName: "Nourhan Adel",
    email: "student.nourhan@demo.edu",
    role: ROLE.STUDENT,
    studentId: "2024002",
    department: "Computer Science",
    academicLevel: "Level 2",
  },
  {
    key: "studentLowPerf",
    fullName: "Youssef Samir",
    email: "student.youssef@demo.edu",
    role: ROLE.STUDENT,
    studentId: "2024003",
    department: "Information Systems",
    academicLevel: "Level 2",
  },
  {
    key: "studentMultiRisk",
    fullName: "Ali Mahmoud",
    email: "student.ali@demo.edu",
    role: ROLE.STUDENT,
    studentId: "2024004",
    department: "Computer Science",
    academicLevel: "Level 1",
  },
];

const DEMO_COURSES = [
  {
    code: "CS101",
    name: "Programming Fundamentals",
    instructorKey: "instructor1",
    creditHours: 3,
    semester: DEMO_SEMESTER,
    department: "Computer Science",
    category: "Core",
    description: "Introduction to structured programming and problem solving.",
    objectives: [
      "Understand variables, loops, and functions.",
      "Write modular and testable programs.",
    ],
    topics: ["Variables", "Control Flow", "Functions", "Arrays"],
    schedule: [{ day: "Sunday", time: "09:00 AM - 11:00 AM" }],
  },
  {
    code: "CS201",
    name: "Data Structures",
    instructorKey: "instructor1",
    creditHours: 3,
    semester: DEMO_SEMESTER,
    department: "Computer Science",
    category: "Core",
    description: "Core linear and hierarchical data structures and complexity.",
    objectives: [
      "Implement lists, stacks, queues, and trees.",
      "Analyze time and space complexity.",
    ],
    topics: ["Linked Lists", "Stacks", "Queues", "Trees", "Graphs"],
    schedule: [
      { day: "Monday", time: "10:00 AM - 12:00 PM" },
      { day: "Wednesday", time: "10:00 AM - 12:00 PM" },
    ],
  },
  {
    code: "CS202",
    name: "Database Systems",
    instructorKey: "instructor2",
    creditHours: 3,
    semester: DEMO_SEMESTER,
    department: "Computer Science",
    category: "Core",
    description: "Relational modeling, SQL, normalization, and transactions.",
    objectives: [
      "Design normalized database schemas.",
      "Write complex queries and manage indexes.",
    ],
    topics: ["ER Modeling", "Relational Algebra", "SQL", "Normalization"],
    schedule: [
      { day: "Tuesday", time: "12:00 PM - 02:00 PM" },
      { day: "Thursday", time: "12:00 PM - 02:00 PM" },
    ],
  },
  {
    code: "CS301",
    name: "Algorithms",
    instructorKey: "instructor1",
    creditHours: 3,
    semester: DEMO_SEMESTER,
    department: "Computer Science",
    category: "Major",
    description: "Algorithm design paradigms and asymptotic analysis.",
    objectives: [
      "Apply divide-and-conquer, greedy, and dynamic programming.",
    ],
    topics: ["Sorting", "Greedy Algorithms", "Dynamic Programming", "Graphs"],
    schedule: [{ day: "Wednesday", time: "02:00 PM - 04:00 PM" }],
  },
  {
    code: "IS201",
    name: "Systems Analysis and Design",
    instructorKey: "instructor2",
    creditHours: 3,
    semester: DEMO_SEMESTER,
    department: "Information Systems",
    category: "Core",
    description: "Requirements engineering, UML modeling, and SDLC.",
    objectives: ["Model system requirements and workflows."],
    topics: ["SDLC", "Use Cases", "UML", "System Architecture"],
    schedule: [{ day: "Monday", time: "01:00 PM - 03:00 PM" }],
  },
  {
    code: "MATH201",
    name: "Linear Algebra",
    instructorKey: "instructor2",
    creditHours: 4,
    semester: DEMO_SEMESTER,
    department: "Mathematics",
    category: "Foundation",
    description: "Matrices, vector spaces, eigenvalues, and linear systems.",
    objectives: ["Solve linear systems and understand transformations."],
    topics: ["Matrices", "Determinants", "Vector Spaces", "Eigenvalues"],
    schedule: [{ day: "Sunday", time: "12:00 PM - 02:00 PM" }],
  },
];

async function cleanPreviousDemoData() {
  const demoEmails = DEMO_USERS.map((u) => u.email);
  const demoStudentIds = DEMO_USERS.filter((u) => u.studentId).map(
    (u) => u.studentId
  );
  const demoCourseCodes = DEMO_COURSES.map((c) => c.code);

  const userFilter = {
    $or: [{ email: { $in: demoEmails } }, { studentId: { $in: demoStudentIds } }],
  };
  const usersByRole = await Promise.all(
    Object.values(USER_MODEL_BY_ROLE).map((UserModel) =>
      UserModel.find(userFilter).select("_id email")
    )
  );
  const existingUsers = usersByRole.flat();
  const existingCourses = await Course.find({
    code: { $in: demoCourseCodes },
  }).select("_id");

  const userIds = existingUsers.map((u) => u._id);
  const courseIds = existingCourses.map((c) => c._id);

  if (userIds.length > 0 || courseIds.length > 0) {
    const scopeFilter = {
      $or: [
        ...(userIds.length > 0 ? [{ student: { $in: userIds } }] : []),
        ...(courseIds.length > 0 ? [{ course: { $in: courseIds } }] : []),
      ],
    };

    await Promise.all([
      Attendance.deleteMany(scopeFilter),
      Grade.deleteMany(scopeFilter),
      Enrollment.deleteMany(scopeFilter),
      ...(userIds.length > 0
        ? [Alert.deleteMany({ student: { $in: userIds } })]
        : []),
    ]);

    await Promise.all([
      ...(courseIds.length > 0
        ? [Course.deleteMany({ _id: { $in: courseIds } })]
        : []),
      ...Object.values(USER_MODEL_BY_ROLE).map((UserModel) =>
        UserModel.deleteMany({ _id: { $in: userIds } })
      ),
    ]);
  }

  await UserIdentity.deleteMany({ email: { $in: demoEmails } });
}

export async function seedDatabase({ quiet = false } = {}) {
  await ensureDatabaseIndexes();
  await cleanPreviousDemoData();

  // Create users sequentially so the role-specific password hooks run.
  const usersByKey = {};
  for (const spec of DEMO_USERS) {
    const userDoc = await createUserWithIdentity({
      fullName: spec.fullName,
      email: spec.email,
      password: DEMO_PASSWORD,
      role: spec.role,
      studentId: spec.studentId,
      department: spec.department,
      academicLevel: spec.academicLevel,
      isActive: true,
    });
    usersByKey[spec.key] = userDoc;
  }

  const advisor = usersByKey.advisor1;
  const coursesByCode = {};
  for (const spec of DEMO_COURSES) {
    const instructorUser = usersByKey[spec.instructorKey];
    const courseDoc = await Course.create({
      name: spec.name,
      code: spec.code,
      instructor: instructorUser.fullName,
      instructorId: instructorUser._id,
      creditHours: spec.creditHours,
      semester: spec.semester,
      department: spec.department,
      category: spec.category,
      description: spec.description,
      objectives: spec.objectives,
      topics: spec.topics,
      schedule: spec.schedule,
      createdBy: advisor._id,
      createdByModel: advisor.role,
    });
    coursesByCode[spec.code] = courseDoc;
  }

  const enrollmentSpecs = [
    // 1. Omar Khaled — Good Performance (GPA 4.0, 100% attendance)
    {
      key: "omar_cs201",
      studentKey: "studentGood",
      courseCode: "CS201",
      status: "completed",
      progress: 100,
      enrolledBy: advisor._id,
      grade: { assignments: 28, midterm: 28, final: 38, gradedBy: "instructor1" },
      attendance: ["Present", "Present", "Present", "Present"],
    },
    {
      key: "omar_cs301",
      studentKey: "studentGood",
      courseCode: "CS301",
      status: "enrolled",
      progress: 85,
      enrolledBy: advisor._id,
      grade: { assignments: 25, midterm: 24, final: 38, gradedBy: "instructor1" },
      attendance: ["Present", "Present", "Late", "Present"],
    },

    // 2. Nourhan Adel — Low Attendance Warning (good grades, 40% attendance)
    {
      key: "nourhan_cs201",
      studentKey: "studentLowAtt",
      courseCode: "CS201",
      status: "completed",
      progress: 100,
      enrolledBy: advisor._id,
      grade: { assignments: 24, midterm: 24, final: 34, gradedBy: "instructor1" },
      attendance: ["Present", "Absent", "Absent", "Late"],
    },
    {
      key: "nourhan_cs202",
      studentKey: "studentLowAtt",
      courseCode: "CS202",
      status: "enrolled",
      progress: 60,
      enrolledBy: advisor._id,
      grade: { assignments: 22, midterm: 23, final: 32, gradedBy: "instructor2" },
      attendance: ["Present", "Absent", "Absent", "Absent"],
    },

    // 3. Youssef Samir — Low Academic Performance Warning (low GPA + failing course, 100% attendance)
    {
      key: "youssef_is201",
      studentKey: "studentLowPerf",
      courseCode: "IS201",
      status: "completed",
      progress: 100,
      enrolledBy: advisor._id,
      grade: { assignments: 14, midterm: 15, final: 23, gradedBy: "instructor2" },
      attendance: ["Present", "Present", "Present", "Present"],
    },
    {
      key: "youssef_cs202",
      studentKey: "studentLowPerf",
      courseCode: "CS202",
      status: "enrolled",
      progress: 45,
      enrolledBy: advisor._id,
      grade: { assignments: 10, midterm: 12, final: 20, gradedBy: "instructor2" },
      attendance: ["Present", "Present", "Late", "Present"],
    },

    // 4. Ali Mahmoud — Multiple Risks Danger (failing grades + very low attendance + 1 dropped course)
    {
      key: "ali_cs202",
      studentKey: "studentMultiRisk",
      courseCode: "CS202",
      status: "enrolled",
      progress: 30,
      enrolledBy: advisor._id,
      grade: { assignments: 8, midterm: 10, final: 18, gradedBy: "instructor2" },
      attendance: ["Present", "Absent", "Absent", "Absent", "Absent"],
    },
    {
      key: "ali_math201",
      studentKey: "studentMultiRisk",
      courseCode: "MATH201",
      status: "enrolled",
      progress: 25,
      enrolledBy: advisor._id,
      grade: { assignments: 10, midterm: 12, final: 19, gradedBy: "instructor2" },
      attendance: ["Late", "Absent", "Absent", "Absent"],
    },
    {
      key: "ali_cs101_dropped",
      studentKey: "studentMultiRisk",
      courseCode: "CS101",
      status: "dropped",
      progress: 10,
      enrolledBy: advisor._id,
      grade: null,
      attendance: ["Absent"],
    },
  ];

  let enrollmentCount = 0;
  let gradeCount = 0;
  let attendanceCount = 0;

  for (const spec of enrollmentSpecs) {
    const student = usersByKey[spec.studentKey];
    const course = coursesByCode[spec.courseCode];

    const enrollment = await Enrollment.create({
      student: student._id,
      course: course._id,
      semester: DEMO_SEMESTER,
      status: spec.status,
      progress: spec.progress,
      enrolledBy: spec.enrolledBy,
      enrolledByModel: advisor.role,
    });
    enrollmentCount += 1;

    if (spec.grade) {
      await Grade.create({
        enrollment: enrollment._id,
        student: student._id,
        course: course._id,
        semester: DEMO_SEMESTER,
        assignments: spec.grade.assignments,
        midterm: spec.grade.midterm,
        final: spec.grade.final,
        gradedBy: usersByKey[spec.grade.gradedBy]._id,
      });
      gradeCount += 1;
    }

    for (let idx = 0; idx < spec.attendance.length; idx += 1) {
      const sessionDate = daysAgoUtc((spec.attendance.length - idx) * 2);
      await Attendance.create({
        enrollment: enrollment._id,
        student: student._id,
        course: course._id,
        semester: DEMO_SEMESTER,
        date: sessionDate,
        status: spec.attendance[idx],
        recordedBy: course.instructorId,
      });
      attendanceCount += 1;
    }
  }

  // Generate early-warning alerts using the production risk evaluation service.
  const studentKeys = [
    "studentGood",
    "studentLowAtt",
    "studentLowPerf",
    "studentMultiRisk",
  ];
  const alertsByStudentKey = {};
  for (const key of studentKeys) {
    const evalResult = await evaluateStudentRisk(usersByKey[key]._id, {
      semester: DEMO_SEMESTER,
      persist: true,
    });
    if (evalResult.data?.alert) {
      alertsByStudentKey[key] = evalResult.data.alert;
    }
  }

  // Mark the low-attendance alert as in_review by advisor to demonstrate workflow states.
  if (alertsByStudentKey.studentLowAtt) {
    await Alert.findByIdAndUpdate(
      alertsByStudentKey.studentLowAtt._id,
      {
        $set: {
          status: "in_review",
          assignedAdvisor: advisor._id,
          reviewedBy: advisor._id,
          reviewedAt: new Date(),
          advisorNotes: "Scheduled advising check-in for attendance drop.",
        },
        $push: {
          actions: {
            action: "assigned",
            note: `Assigned to ${advisor.fullName} for attendance follow-up.`,
            recordedBy: advisor._id,
            recordedAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true }
    );
  }

  const alertCount = await Alert.countDocuments({
    student: { $in: studentKeys.map((k) => usersByKey[k]._id) },
  });

  const summary = {
    semester: DEMO_SEMESTER,
    users: Object.keys(usersByKey).length,
    courses: Object.keys(coursesByCode).length,
    enrollments: enrollmentCount,
    grades: gradeCount,
    attendanceRecords: attendanceCount,
    alerts: alertCount,
  };

  if (!quiet) {
    console.log("Seed completed successfully:", summary);
  }

  return summary;
}

async function runCli() {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required to run the seed script.");
    process.exit(1);
  }

  try {
    await connectDB(process.env.MONGO_URI);
    await seedDatabase();
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error("Seed failed:", error.message);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(1);
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli();
}
