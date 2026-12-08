import assert from "node:assert/strict";
import test from "node:test";
import {
  getActiveCourseEnrollments,
  getUnrecordedCourseEnrollments,
  getUngradedCourseEnrollments,
  hasAttendanceForEnrollmentOnDate,
} from "./instructorRecordFilters.js";

const enrollments = [
  {
    id: "enrollment-1",
    course: { id: "course-1" },
    student: { fullName: "Student One" },
    status: "enrolled",
  },
  {
    id: "enrollment-2",
    course: "course-1",
    student: { fullName: "Student Two" },
    status: "completed",
  },
  {
    id: "enrollment-3",
    course: { id: "course-2" },
    student: { fullName: "Student Three" },
    status: "enrolled",
  },
  {
    id: "enrollment-dropped",
    course: { id: "course-1" },
    status: "dropped",
  },
  {
    id: "enrollment-quarantined",
    course: { id: "course-1" },
    status: "enrolled",
    studentReference: { id: "unresolved-id" },
  },
];

test("course selection limits grade candidates to that course's ungraded enrollments", () => {
  const candidates = getUngradedCourseEnrollments(
    enrollments,
    [{ enrollment: { id: "enrollment-1" } }],
    "course-1"
  );

  assert.deepEqual(
    candidates.map((enrollment) => enrollment.id),
    ["enrollment-2"]
  );
  assert.deepEqual(getUngradedCourseEnrollments(enrollments, [], ""), []);
});

test("attendance candidates are active enrollments for only the selected course", () => {
  assert.deepEqual(
    getActiveCourseEnrollments(enrollments, "course-1").map(
      (enrollment) => enrollment.id
    ),
    ["enrollment-1"]
  );
});

test("bulk candidates omit students already recorded on the selected date", () => {
  const candidates = getUnrecordedCourseEnrollments(
    enrollments,
    [
      {
        enrollment: { id: "enrollment-1" },
        course: { id: "course-1" },
        date: "2026-12-08T00:00:00.000Z",
      },
    ],
    "course-1",
    "2026-12-08"
  );

  assert.deepEqual(candidates, []);
  assert.equal(
    hasAttendanceForEnrollmentOnDate(
      [
        {
          enrollment: "enrollment-1",
          date: "2026-12-08T00:00:00.000Z",
        },
      ],
      "enrollment-1",
      "2026-12-08"
    ),
    true
  );
});
