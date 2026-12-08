import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ROLE } from "../constants/roles.js";
import Attendance from "../models/Attendance.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Grade from "../models/Grade.js";
import { createAttendance, createBulkAttendance } from "./attendanceController.js";
import { createGrade, updateGrade } from "./gradeController.js";

const originalMethods = {
  Attendance: {
    create: Attendance.create,
    find: Attendance.find,
    findById: Attendance.findById,
    findOne: Attendance.findOne,
    insertMany: Attendance.insertMany,
  },
  Course: {
    findById: Course.findById,
  },
  Enrollment: {
    find: Enrollment.find,
    findById: Enrollment.findById,
  },
  Grade: {
    create: Grade.create,
    findById: Grade.findById,
    findByIdAndUpdate: Grade.findByIdAndUpdate,
    findOne: Grade.findOne,
  },
};

afterEach(() => {
  Object.assign(Attendance, originalMethods.Attendance);
  Object.assign(Course, originalMethods.Course);
  Object.assign(Enrollment, originalMethods.Enrollment);
  Object.assign(Grade, originalMethods.Grade);
});

function queryResult(value) {
  return {
    populate() {
      return this;
    },
    sort() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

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

function makeEnrollment({
  id = "64b000000000000000000001",
  courseId = "64c000000000000000000001",
  instructorId = "64a000000000000000000001",
} = {}) {
  return {
    _id: id,
    student: null,
    course: {
      _id: courseId,
      instructorId,
      name: "Assigned Course",
      code: "C101",
    },
    semester: "Fall 2026",
    status: "enrolled",
  };
}

const instructor = {
  _id: "64a000000000000000000001",
  role: ROLE.INSTRUCTOR,
};

test("grade creation uses the selected course and selected student's enrollment", async () => {
  const enrollment = makeEnrollment();
  let createdDocument;
  Enrollment.findById = () => queryResult(enrollment);
  Grade.findOne = async () => null;
  Grade.create = async (data) => {
    createdDocument = {
      ...data,
      _id: "64d000000000000000000001",
      student: null,
      course: enrollment.course,
      enrollment,
      gradedBy: null,
    };
    return { _id: createdDocument._id };
  };
  Grade.findById = () => queryResult(createdDocument);

  const result = await callController(createGrade, {
    body: {
      courseId: String(enrollment.course._id),
      enrollmentId: String(enrollment._id),
      assignments: 20,
      midterm: 20,
      final: 20,
    },
    user: instructor,
  });

  assert.equal(result.statusCode, 201);
  assert.equal(String(createdDocument.course._id), String(enrollment.course._id));
  assert.equal(createdDocument.total, 60);
});

test("grade creation rejects an enrollment outside the selected course", async () => {
  const enrollment = makeEnrollment({ courseId: "64c000000000000000000002" });
  let gradeLookupCalled = false;
  Enrollment.findById = () => queryResult(enrollment);
  Grade.findOne = async () => {
    gradeLookupCalled = true;
    return null;
  };

  const result = await callController(createGrade, {
    body: {
      courseId: "64c000000000000000000001",
      enrollmentId: String(enrollment._id),
      assignments: 20,
      midterm: 20,
      final: 20,
    },
    user: instructor,
  });

  assert.equal(result.statusCode, 400);
  assert.equal(gradeLookupCalled, false);
});

test("grade updates work for an existing grade in an assigned course", async () => {
  const enrollment = makeEnrollment();
  const existingGrade = {
    _id: "64d000000000000000000002",
    course: enrollment.course,
    enrollment,
    student: null,
    assignments: 10,
    midterm: 10,
    final: 10,
  };
  let updateQuery;
  Grade.findById = () => queryResult(existingGrade);
  Grade.findByIdAndUpdate = (_id, update) => {
    updateQuery = update;
    return queryResult({
      ...existingGrade,
      ...update.$set,
      student: null,
      gradedBy: null,
    });
  };

  const result = await callController(updateGrade, {
    params: { id: String(existingGrade._id) },
    body: { assignments: 25, midterm: 25, final: 25 },
    user: instructor,
  });

  assert.equal(result.statusCode, 200);
  assert.equal(updateQuery.$set.total, 75);
  assert.equal(updateQuery.$set.grade, "B");
});

test("single attendance creation rejects an enrollment outside the selected course", async () => {
  const enrollment = makeEnrollment({ courseId: "64c000000000000000000002" });
  let attendanceLookupCalled = false;
  Enrollment.findById = () => queryResult(enrollment);
  Attendance.findOne = async () => {
    attendanceLookupCalled = true;
    return null;
  };

  const result = await callController(createAttendance, {
    body: {
      courseId: "64c000000000000000000001",
      enrollmentId: String(enrollment._id),
      date: "2026-12-01",
      status: "Present",
    },
    user: instructor,
  });

  assert.equal(result.statusCode, 400);
  assert.equal(attendanceLookupCalled, false);
});

test("single attendance creation saves against the selected course enrollment", async () => {
  const enrollment = makeEnrollment();
  let createdDocument;
  Enrollment.findById = () => queryResult(enrollment);
  Attendance.findOne = async () => null;
  Attendance.create = async (data) => {
    createdDocument = data;
    return { _id: "64e000000000000000000001" };
  };
  Attendance.findById = () =>
    queryResult({
      ...createdDocument,
      _id: "64e000000000000000000001",
      student: null,
      course: enrollment.course,
      enrollment,
      recordedBy: null,
    });

  const result = await callController(createAttendance, {
    body: {
      courseId: String(enrollment.course._id),
      enrollmentId: String(enrollment._id),
      date: "2026-12-01",
      status: "Present",
    },
    user: instructor,
  });

  assert.equal(result.statusCode, 201);
  assert.equal(String(createdDocument.course), String(enrollment.course._id));
  assert.equal(String(createdDocument.enrollment), String(enrollment._id));
  assert.equal(createdDocument.status, "Present");
});

test("bulk attendance rejects enrollments outside the selected course", async () => {
  const selectedCourse = {
    _id: "64c000000000000000000001",
    instructorId: instructor._id,
  };
  const wrongEnrollment = makeEnrollment({
    courseId: "64c000000000000000000002",
  });
  let attendanceLookupCalled = false;
  Course.findById = async () => selectedCourse;
  Enrollment.find = async () => [wrongEnrollment];
  Attendance.find = () => {
    attendanceLookupCalled = true;
    return Promise.resolve([]);
  };

  const result = await callController(createBulkAttendance, {
    body: {
      courseId: String(selectedCourse._id),
      date: "2026-12-01",
      records: [
        {
          enrollmentId: String(wrongEnrollment._id),
          status: "Present",
        },
      ],
    },
    user: instructor,
  });

  assert.equal(result.statusCode, 400);
  assert.equal(attendanceLookupCalled, false);
});

test("bulk attendance saves records for enrolled students in the selected course", async () => {
  const selectedCourse = {
    _id: "64c000000000000000000001",
    instructorId: instructor._id,
  };
  const enrollment = makeEnrollment();
  let insertedDocuments;
  Course.findById = async () => selectedCourse;
  Enrollment.find = async () => [enrollment];
  Attendance.find = () => queryResult([]);
  Attendance.insertMany = async (documents) => {
    insertedDocuments = documents.map((document, index) => ({
      ...document,
      _id: `64e00000000000000000000${index + 2}`,
    }));
    return insertedDocuments;
  };

  const result = await callController(createBulkAttendance, {
    body: {
      courseId: String(selectedCourse._id),
      date: "2026-12-01",
      records: [
        {
          enrollmentId: String(enrollment._id),
          status: "Late",
        },
      ],
    },
    user: instructor,
  });

  assert.equal(result.statusCode, 201);
  assert.equal(result.body.count, 1);
  assert.equal(insertedDocuments.length, 1);
  assert.equal(String(insertedDocuments[0].course), String(selectedCourse._id));
  assert.equal(String(insertedDocuments[0].enrollment), String(enrollment._id));
  assert.equal(insertedDocuments[0].status, "Late");
});

test("bulk attendance rejects duplicate enrollment IDs in one request", async () => {
  const selectedCourse = {
    _id: "64c000000000000000000001",
    instructorId: instructor._id,
  };
  const enrollment = makeEnrollment();
  let enrollmentLookupCalled = false;
  Course.findById = async () => selectedCourse;
  Enrollment.find = async () => {
    enrollmentLookupCalled = true;
    return [enrollment];
  };

  const result = await callController(createBulkAttendance, {
    body: {
      courseId: String(selectedCourse._id),
      date: "2026-12-01",
      records: [
        { enrollmentId: String(enrollment._id), status: "Present" },
        { enrollmentId: String(enrollment._id), status: "Absent" },
      ],
    },
    user: instructor,
  });

  assert.equal(result.statusCode, 400);
  assert.equal(enrollmentLookupCalled, false);
});
