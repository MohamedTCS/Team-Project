import assert from "node:assert/strict";
import test from "node:test";
import { getActiveAlertNotifications } from "./alertNotifications.js";

test("deduplicates active notifications only for the same student, risk, and semester", () => {
  const alerts = [
    {
      id: "older",
      student: { id: "student-1" },
      riskType: "LOW_ATTENDANCE",
      semester: "Fall 2026",
      status: "open",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "latest",
      student: { id: "student-1" },
      riskType: "LOW_ATTENDANCE",
      semester: "fall 2026",
      status: "in_review",
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
    {
      id: "other-semester",
      student: { id: "student-1" },
      riskType: "LOW_ATTENDANCE",
      semester: "Spring 2026",
      status: "open",
      updatedAt: "2026-01-03T00:00:00.000Z",
    },
    {
      id: "other-risk",
      student: { id: "student-1" },
      riskType: "LOW_PERFORMANCE",
      semester: "Fall 2026",
      status: "open",
      updatedAt: "2026-01-04T00:00:00.000Z",
    },
  ];

  assert.deepEqual(
    getActiveAlertNotifications(alerts).map((alert) => alert.id),
    ["other-risk", "other-semester", "latest"]
  );
});

test("does not display resolved or dismissed alerts as notifications", () => {
  const alerts = [
    { id: "resolved", status: "resolved" },
    { id: "dismissed", status: "dismissed" },
  ];

  assert.deepEqual(getActiveAlertNotifications(alerts), []);
});

test("alerts without a student reference are not incorrectly collapsed", () => {
  const alerts = [
    { id: "alert-1", riskType: "LOW_ATTENDANCE", semester: "Fall 2026" },
    { id: "alert-2", riskType: "LOW_ATTENDANCE", semester: "Fall 2026" },
  ];

  assert.deepEqual(
    getActiveAlertNotifications(alerts).map((alert) => alert.id),
    ["alert-1", "alert-2"]
  );
});
