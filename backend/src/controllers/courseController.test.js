import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ROLE } from "../constants/roles.js";
import Course from "../models/Course.js";
import {
  createCourse,
  getCourseById,
  getCourses,
  updateCourse,
} from "./courseController.js";

const originalMethods = {
  find: Course.find,
  findById: Course.findById,
  findByIdAndUpdate: Course.findByIdAndUpdate,
  findOne: Course.findOne,
};

afterEach(() => {
  Object.assign(Course, originalMethods);
});

function responseHarness() {
  const state = { statusCode: 200, body: null };
  return {
    state,
    res: {
      status(statusCode) {
        state.statusCode = statusCode;
        return this;
      },
      json(body) {
        state.body = body;
        return this;
      },
    },
  };
}

async function callController(handler, req) {
  const { state, res } = responseHarness();
  let nextError;
  await handler(req, res, (error) => {
    nextError = error;
  });
  if (nextError) throw nextError;
  return state;
}

test("course list API returns only each instructor's assigned courses", async () => {
  const assignedCourses = [
    {
      _id: "course-1",
      instructorId: "64a000000000000000000001",
      name: "Course One",
      code: "C101",
    },
    {
      _id: "course-2",
      instructorId: "64a000000000000000000002",
      name: "Course Two",
      code: "C202",
    },
  ];
  Course.find = (filter) => ({
    sort: async () =>
      assignedCourses.filter(
        (course) => String(course.instructorId) === String(filter.instructorId)
      ),
  });

  const first = await callController(getCourses, {
    user: { _id: "64a000000000000000000001", role: ROLE.INSTRUCTOR },
    query: {},
  });
  const second = await callController(getCourses, {
    user: { _id: "64a000000000000000000002", role: ROLE.INSTRUCTOR },
    query: {},
  });

  assert.deepEqual(first.body.courses.map((course) => course.code), ["C101"]);
  assert.deepEqual(second.body.courses.map((course) => course.code), ["C202"]);
});

test("instructor cannot fetch another instructor's course by ID", async () => {
  Course.findById = async () => ({
    _id: "64a000000000000000000002",
    instructorId: "64a000000000000000000002",
    name: "Course Two",
    code: "C202",
  });

  const result = await callController(getCourseById, {
    params: { id: "64a000000000000000000002" },
    user: { _id: "64a000000000000000000001", role: ROLE.INSTRUCTOR },
  });

  assert.equal(result.statusCode, 403);
});

test("instructor cannot create a course assigned to another instructor", async () => {
  let lookedUpDuplicate = false;
  Course.findOne = async () => {
    lookedUpDuplicate = true;
    return null;
  };

  const result = await callController(createCourse, {
    body: {
      name: "Course Two",
      code: "C202",
      instructor: "Instructor Two",
      instructorId: "64a000000000000000000002",
      creditHours: 3,
    },
    user: {
      _id: "64a000000000000000000001",
      role: ROLE.INSTRUCTOR,
    },
  });

  assert.equal(result.statusCode, 403);
  assert.equal(lookedUpDuplicate, false);
});

test("instructor cannot update a course assigned to another instructor", async () => {
  let updateCalled = false;
  Course.findById = async () => ({
    _id: "64a000000000000000000002",
    instructorId: "64a000000000000000000002",
  });
  Course.findByIdAndUpdate = async () => {
    updateCalled = true;
  };

  const result = await callController(updateCourse, {
    params: { id: "64a000000000000000000002" },
    body: { description: "Unauthorized update" },
    user: {
      _id: "64a000000000000000000001",
      role: ROLE.INSTRUCTOR,
    },
  });

  assert.equal(result.statusCode, 403);
  assert.equal(updateCalled, false);
});
