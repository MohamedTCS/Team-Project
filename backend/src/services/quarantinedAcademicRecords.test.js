import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { formatAlertResponse } from "../controllers/alertController.js";
import { formatAttendanceResponse } from "../controllers/attendanceController.js";
import { formatEnrollmentResponse } from "../controllers/enrollmentController.js";
import { formatGradeResponse } from "../controllers/gradeController.js";
import {
  getQuarantinedAcademicRecord,
  getStudentReferenceStatus,
  listQuarantinedAcademicRecords,
  quarantinedWriteConflict,
} from "./quarantinedAcademicRecords.js";

function createFakeDb(existingStudentIds = []) {
  const idSet = new Set(existingStudentIds.map((id) => String(id).toLowerCase()));
  return {
    collection(name) {
      if (name === "students") {
        return {
          async findOne(query) {
            const target = String(query?._id || "").toLowerCase();
            return idSet.has(target) ? { _id: query._id } : null;
          },
          find() {
            return {
              async toArray() {
                return Array.from(idSet).map((hex) => ({
                  _id: new mongoose.Types.ObjectId(hex),
                }));
              },
            };
          },
        };
      }
      return {
        find() {
          return {
            async toArray() {
              return name === "enrollments"
                ? [
                    {
                      _id: new mongoose.Types.ObjectId("6b0fa49e56853409107ab0a0"),
                      student: new mongoose.Types.ObjectId("6b0f9d021a532242c9823873"),
                      semester: "Fall 2026",
                    },
                  ]
                : [];
            },
          };
        },
      };
    },
  };
}

test("getStudentReferenceStatus returns unresolved when student is missing in students collection", async () => {
  const missingId = new mongoose.Types.ObjectId("6b0f9d021a532242c9823873");
  const fakeDb = createFakeDb([]);
  const doc = { _id: new mongoose.Types.ObjectId(), student: missingId };

  const status = await getStudentReferenceStatus("enrollments", doc, fakeDb);
  assert.deepEqual(status, {
    id: "6b0f9d021a532242c9823873",
    status: "unresolved",
    label: "Unresolved student",
  });
});

test("getStudentReferenceStatus returns null when student exists in students collection", async () => {
  const validId = new mongoose.Types.ObjectId("6b0f323c7b962ad60f8f8b73");
  const fakeDb = createFakeDb([validId]);
  const doc = { _id: new mongoose.Types.ObjectId(), student: validId };

  const status = await getStudentReferenceStatus("enrollments", doc, fakeDb);
  assert.equal(status, null);
});

test("getQuarantinedAcademicRecord blocks writes with 409 for missing students and permits existing students", async () => {
  const missingId = new mongoose.Types.ObjectId("6b0f9d021a532242c9823873");
  const validId = new mongoose.Types.ObjectId("6b0f323c7b962ad60f8f8b73");
  const fakeDb = createFakeDb([validId]);

  const blocked = await getQuarantinedAcademicRecord(
    "grades",
    { _id: new mongoose.Types.ObjectId(), student: missingId },
    fakeDb
  );
  const conflict = quarantinedWriteConflict("grade", blocked);
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.body.code, "ACADEMIC_RECORD_QUARANTINED");

  const allowed = await getQuarantinedAcademicRecord(
    "grades",
    { _id: new mongoose.Types.ObjectId(), student: validId },
    fakeDb
  );
  assert.equal(allowed, null);
});

test("all four academic API formatters expose unresolved studentReference when student is missing", async () => {
  const missingId = new mongoose.Types.ObjectId("6b0f9d021a532242c9823873");
  const fakeDb = createFakeDb([]);
  const baseDoc = {
    _id: new mongoose.Types.ObjectId(),
    student: null,
    populated: (field) => (field === "student" ? missingId : undefined),
    course: new mongoose.Types.ObjectId(),
    semester: "Fall 2026",
  };

  const formatted = await Promise.all([
    formatEnrollmentResponse(baseDoc, fakeDb),
    formatGradeResponse(baseDoc, fakeDb),
    formatAttendanceResponse(baseDoc, fakeDb),
    formatAlertResponse(baseDoc, fakeDb),
  ]);

  for (const item of formatted) {
    assert.deepEqual(item.studentReference, {
      id: "6b0f9d021a532242c9823873",
      status: "unresolved",
      label: "Unresolved student",
    });
  }
});

test("listQuarantinedAcademicRecords finds unresolved student records directly from academic collections", async () => {
  const validId = new mongoose.Types.ObjectId("6b0f323c7b962ad60f8f8b73");
  const fakeDb = createFakeDb([validId]);

  const list = await listQuarantinedAcademicRecords({ db: fakeDb });
  assert.equal(list.length, 1);
  assert.equal(list[0].collectionName, "enrollments");
  assert.equal(list[0].studentReferenceId, "6b0f9d021a532242c9823873");
});
