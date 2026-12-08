import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import Alert from "../models/Alert.js";
import {
  assessStudentRiskFromProgress,
  buildRiskFactorDetails,
  getRiskRelevantCourses,
  syncStudentAlert,
} from "./riskService.js";

const originalMethods = {
  findOne: Alert.findOne,
  create: Alert.create,
  findByIdAndUpdate: Alert.findByIdAndUpdate,
};

afterEach(() => {
  Object.assign(Alert, originalMethods);
});

test("the alert schema uniquely constrains active alerts per student and semester", () => {
  const activeAlertIndex = Alert.schema.indexes().find(
    ([keys, options]) =>
      keys.student === 1 &&
      keys.semester === 1 &&
      options.unique === true &&
      options.partialFilterExpression?.status?.$in?.includes("open") &&
      options.partialFilterExpression.status.$in.includes("in_review")
  );

  assert.ok(activeAlertIndex);
});

test("a failing grade assessment identifies low academic performance", () => {
  const assessment = assessStudentRiskFromProgress({
    summary: {
      totalEnrolledCourses: 1,
      completedCourses: 0,
      gradedCourses: 1,
      averageScore: 35,
      gpa: 0,
      attendance: { attendanceRate: 100, totalClasses: 1, excused: 0 },
    },
    courses: [{ grade: { total: 35 } }],
  });

  assert.equal(assessment.isAtRisk, true);
  assert.equal(assessment.riskType, "LOW_PERFORMANCE");
  assert.ok(assessment.reasons.includes("FAILING_COURSE"));
});

test("risk factor details explain the saved metrics against configured thresholds", () => {
  const details = buildRiskFactorDetails(
    ["LOW_AVERAGE_SCORE", "FAILING_COURSE", "UNKNOWN_FACTOR"],
    { averageScore: 42, failingCourses: 2 },
    {
      minAverageScore: 60,
      passingScore: 50,
    }
  );

  assert.deepEqual(details, [
    {
      code: "LOW_AVERAGE_SCORE",
      description:
        "The assessment recorded an average score of 42%; the current configured minimum is 60%.",
    },
    {
      code: "FAILING_COURSE",
      description:
        "The assessment recorded 2 course(s) below the current configured passing score of 50%.",
    },
    {
      code: "UNKNOWN_FACTOR",
      description: "No detailed system explanation is available for this factor.",
    },
  ]);
});

test("risk details include course names and only relevant available grade data", () => {
  const courses = getRiskRelevantCourses(
    [
      {
        course: { id: "course-1", name: "Data Structures", code: "CS201" },
        grade: { assignments: 10, midterm: 10, final: 15, total: 35, grade: "F" },
        attendance: {
          attendanceRate: 80,
          totalClasses: 10,
          attended: 8,
          absent: 2,
          excused: 0,
        },
      },
      {
        course: { id: "course-2", name: "Database Systems", code: "CS202" },
        grade: { total: 70, grade: "C" },
        attendance: {
          attendanceRate: 60,
          totalClasses: 10,
          attended: 6,
          absent: 4,
          excused: 0,
        },
      },
      {
        course: { id: "course-3", name: "Dropped Course", code: "CS203" },
        enrollmentStatus: "dropped",
        grade: { total: 10, grade: "F" },
        attendance: {
          attendanceRate: 0,
          totalClasses: 0,
          attended: 0,
          absent: 0,
          excused: 0,
        },
      },
    ],
    ["FAILING_COURSE", "LOW_ATTENDANCE"],
    { passingScore: 50, minAttendanceRate: 75 }
  );

  assert.deepEqual(
    courses.map(({ id, name, factors, grade, attendance }) => ({
      id,
      name,
      factors,
      total: grade.total,
      attendanceRate: attendance.attendanceRate,
    })),
    [
      {
        id: "course-1",
        name: "Data Structures",
        factors: ["FAILING_COURSE"],
        total: 35,
        attendanceRate: 80,
      },
      {
        id: "course-2",
        name: "Database Systems",
        factors: ["LOW_ATTENDANCE"],
        total: 70,
        attendanceRate: 60,
      },
    ]
  );
});

test("repeated active risk evaluations update one alert instead of creating duplicates", async () => {
  const state = { active: null, createCount: 0, updates: [] };
  Alert.findOne = (filter) => {
    if (filter.status === "dismissed") {
      return { sort: async () => null };
    }
    return Promise.resolve(state.active);
  };
  Alert.create = async (document) => {
    state.createCount += 1;
    state.active = { ...document, _id: "alert-id" };
    return state.active;
  };
  Alert.findByIdAndUpdate = async (_id, update) => {
    state.updates.push(update);
    Object.assign(state.active, update.$set);
    return state.active;
  };

  const input = {
    studentId: "student-id",
    semesterKey: "Fall 2026",
    assessment: {
      isAtRisk: true,
      riskType: "LOW_PERFORMANCE",
      severity: "warning",
      title: "Low Academic Performance",
      message: "Academic performance needs attention.",
      reasons: ["FAILING_COURSE"],
      metrics: { averageScore: 35, failingCourses: 1 },
    },
  };

  const first = await syncStudentAlert(input);
  const second = await syncStudentAlert(input);

  assert.equal(first.outcome, "created");
  assert.equal(second.outcome, "updated");
  assert.equal(state.createCount, 1);
  assert.equal(state.active.status, "open");
});

test("updating an in-review alert preserves its status", async () => {
  const state = {
    active: {
      _id: "alert-id",
      status: "in_review",
      riskType: "LOW_ATTENDANCE",
    },
    updates: [],
  };
  Alert.findOne = (filter) => {
    if (filter.status === "dismissed") {
      return { sort: async () => null };
    }
    return Promise.resolve(state.active);
  };
  Alert.findByIdAndUpdate = async (_id, update) => {
    state.updates.push(update);
    Object.assign(state.active, update.$set);
    return state.active;
  };

  const result = await syncStudentAlert({
    studentId: "student-id",
    semesterKey: "Fall 2026",
    assessment: {
      isAtRisk: true,
      riskType: "LOW_PERFORMANCE",
      severity: "warning",
      title: "Low Academic Performance",
      message: "Academic performance needs attention.",
      reasons: ["FAILING_COURSE"],
      metrics: { averageScore: 35, failingCourses: 1 },
    },
  });

  assert.equal(result.outcome, "updated");
  assert.equal(state.active.status, "in_review");
  assert.equal(Object.hasOwn(state.updates[0].$set, "status"), false);
});

test("dismissed alerts remain suppressed without creating another active alert", async () => {
  const dismissed = {
    _id: "dismissed-id",
    status: "dismissed",
    suppressedUntilCleared: true,
  };
  let createCount = 0;
  Alert.findOne = (filter) => {
    if (filter.status === "dismissed") {
      return { sort: async () => dismissed };
    }
    return Promise.resolve(null);
  };
  Alert.create = async () => {
    createCount += 1;
  };

  const result = await syncStudentAlert({
    studentId: "student-id",
    semesterKey: "Fall 2026",
    assessment: {
      isAtRisk: true,
      riskType: "LOW_ATTENDANCE",
      severity: "warning",
      title: "Low Attendance Warning",
      message: "Attendance needs attention.",
      reasons: ["LOW_ATTENDANCE"],
      metrics: { attendanceRate: 37.5 },
    },
  });

  assert.equal(result.outcome, "suppressed");
  assert.equal(createCount, 0);
  assert.equal(dismissed.status, "dismissed");
});

test("creating a current alert does not alter resolved history", async () => {
  const historical = {
    _id: "resolved-id",
    status: "resolved",
    riskType: "LOW_ATTENDANCE",
  };
  let created;
  Alert.findOne = (filter) => {
    if (filter.status === "dismissed") {
      return { sort: async () => null };
    }
    return Promise.resolve(null);
  };
  Alert.create = async (document) => {
    created = { ...document, _id: "new-alert-id" };
    return created;
  };

  const result = await syncStudentAlert({
    studentId: "student-id",
    semesterKey: "Fall 2026",
    assessment: {
      isAtRisk: true,
      riskType: "LOW_PERFORMANCE",
      severity: "warning",
      title: "Low Academic Performance",
      message: "Academic performance needs attention.",
      reasons: ["FAILING_COURSE"],
      metrics: { averageScore: 35, failingCourses: 1 },
    },
  });

  assert.equal(result.outcome, "created");
  assert.equal(created.status, "open");
  assert.equal(historical.status, "resolved");
});
