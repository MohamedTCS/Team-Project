import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ROLE } from "../constants/roles.js";
import Course from "../models/Course.js";
import {
  getInstructorCourseIds,
  isCourseTaughtByUser,
} from "./courseAccess.js";

const originalFind = Course.find;

afterEach(() => {
  Course.find = originalFind;
});

test("instructors receive different course IDs from their exact assignments", async () => {
  const assignedCourses = [
    { _id: "course-1", instructorId: "instructor-1" },
    { _id: "course-2", instructorId: "instructor-2" },
    { _id: "legacy-course", instructor: "Instructor One" },
  ];
  const filters = [];
  Course.find = async (filter) => {
    filters.push(filter);
    return assignedCourses.filter(
      (course) => String(course.instructorId) === String(filter.instructorId)
    );
  };

  const instructorOne = {
    _id: "instructor-1",
    fullName: "Instructor One",
    role: ROLE.INSTRUCTOR,
  };
  const instructorTwo = {
    _id: "instructor-2",
    fullName: "Instructor Two",
    role: ROLE.INSTRUCTOR,
  };

  assert.deepEqual(await getInstructorCourseIds(instructorOne), ["course-1"]);
  assert.deepEqual(await getInstructorCourseIds(instructorTwo), ["course-2"]);
  assert.deepEqual(filters, [
    { instructorId: "instructor-1" },
    { instructorId: "instructor-2" },
  ]);
});

test("course ownership never falls back to matching instructor names", () => {
  assert.equal(
    isCourseTaughtByUser(
      { instructor: "Instructor One" },
      {
        _id: "instructor-1",
        fullName: "Instructor One",
        role: ROLE.INSTRUCTOR,
      }
    ),
    false
  );
  assert.equal(
    isCourseTaughtByUser(
      { instructorId: "instructor-2" },
      {
        _id: "instructor-1",
        role: ROLE.INSTRUCTOR,
      }
    ),
    false
  );
  assert.equal(
    isCourseTaughtByUser(
      { instructorId: "instructor-1" },
      {
        _id: "instructor-1",
        role: ROLE.ADVISOR,
      }
    ),
    false
  );
});
