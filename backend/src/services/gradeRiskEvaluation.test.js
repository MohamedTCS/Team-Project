import assert from "node:assert/strict";
import test from "node:test";
import { evaluateGradeRisk } from "./gradeRiskEvaluation.js";

test("evaluates a saved student's grade for that grade's semester", async () => {
  const calls = [];
  const result = await evaluateGradeRisk(
    {
      student: { _id: "student-id", fullName: "Example Student" },
      semester: "Fall 2026",
    },
    async (...args) => {
      calls.push(args);
      return {
        data: {
          outcome: "created",
          alert: { _id: "alert-id" },
          assessment: { riskType: "LOW_PERFORMANCE" },
        },
      };
    }
  );

  assert.deepEqual(calls, [["student-id", { semester: "Fall 2026" }]]);
  assert.deepEqual(result, {
    status: "completed",
    outcome: "created",
    alertId: "alert-id",
    riskType: "LOW_PERFORMANCE",
  });
});

test("does not evaluate a grade with an unresolved student reference", async () => {
  let called = false;
  const result = await evaluateGradeRisk(
    { student: null, semester: "Fall 2026" },
    async () => {
      called = true;
      return { data: {} };
    }
  );

  assert.equal(called, false);
  assert.deepEqual(result, {
    status: "skipped",
    reason: "unresolved_student_reference",
  });
});

test("does not create alerts when progress reports an unresolved student", async () => {
  const result = await evaluateGradeRisk(
    {
      student: { _id: "student-id", fullName: "Example Student" },
      semester: "Fall 2026",
    },
    async () => ({
      error: {
        code: "STUDENT_REFERENCE_UNRESOLVED",
        status: 409,
        message: "Student reference is unresolved.",
      },
    })
  );

  assert.deepEqual(result, {
    status: "skipped",
    reason: "unresolved_student_reference",
  });
});

test("returns risk evaluation failures explicitly", async () => {
  const result = await evaluateGradeRisk(
    {
      student: { _id: "student-id", fullName: "Example Student" },
      semester: "Fall 2026",
    },
    async () => ({
      error: { status: 503, message: "Risk service unavailable." },
    })
  );

  assert.deepEqual(result, {
    status: "failed",
    message: "Risk service unavailable.",
  });
});

test("reports thrown evaluation errors without hiding the saved grade result", async () => {
  const result = await evaluateGradeRisk(
    {
      student: { _id: "student-id", fullName: "Example Student" },
      semester: "Fall 2026",
    },
    async () => {
      throw new Error("Risk database unavailable.");
    }
  );

  assert.deepEqual(result, {
    status: "failed",
    message: "Risk database unavailable.",
  });
});

test("reports an empty evaluation response as a failure", async () => {
  const result = await evaluateGradeRisk(
    {
      student: { _id: "student-id", fullName: "Example Student" },
      semester: "Fall 2026",
    },
    async () => ({})
  );

  assert.deepEqual(result, {
    status: "failed",
    message: "Academic risk evaluation returned no result.",
  });
});
