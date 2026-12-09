import mongoose from "mongoose";
import { escapeRegex } from "../utils/courseAccess.js";

const ACADEMIC_COLLECTIONS = Object.freeze([
  "enrollments",
  "grades",
  "attendances",
  "alerts",
]);

function objectIdString(value) {
  if (typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value)) {
    return value.toLowerCase();
  }
  if (
    value &&
    typeof value === "object" &&
    value._bsontype === "ObjectId" &&
    typeof value.toHexString === "function"
  ) {
    return value.toHexString().toLowerCase();
  }
  return null;
}

export function getOriginalStudentReferenceId(document) {
  const populatedValue = document?.populated?.("student");
  const value = populatedValue ?? document?.student;
  return objectIdString(value?._id ?? value);
}

function publicReference(referenceId, status = "unresolved") {
  return {
    id: referenceId,
    status,
    label: "Unresolved student",
  };
}

function resolveDb(db) {
  if (db && typeof db === "object" && typeof db.collection === "function") {
    return db;
  }
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    return mongoose.connection.db;
  }
  return null;
}

async function studentExistsInDb(referenceId, database) {
  if (!database || !referenceId || !mongoose.isValidObjectId(referenceId)) {
    return false;
  }
  const found = await database
    .collection("students")
    .findOne(
      { _id: new mongoose.Types.ObjectId(referenceId) },
      { projection: { _id: 1 } }
    );
  return Boolean(found);
}

function hasPopulatedStudentObject(document) {
  return Boolean(
    document?.student &&
      typeof document.student === "object" &&
      (document.student.fullName || document.student.email)
  );
}

export function quarantinedWriteConflict(resourceLabel, unresolvedRecord) {
  if (!unresolvedRecord) return null;
  return {
    statusCode: 409,
    body: {
      status: "error",
      code: "ACADEMIC_RECORD_QUARANTINED",
      message: `This ${resourceLabel} is read-only while its student reference is unresolved.`,
      studentReference: {
        id: unresolvedRecord.referenceId,
        status: unresolvedRecord.status,
        label: unresolvedRecord.label,
      },
    },
  };
}

export async function getStudentReferenceStatus(
  _collectionName,
  document,
  db = undefined
) {
  const referenceId = getOriginalStudentReferenceId(document);
  if (!referenceId) return null;

  if (hasPopulatedStudentObject(document)) {
    return null;
  }

  const database = resolveDb(db);
  if (database) {
    const exists = await studentExistsInDb(referenceId, database);
    if (exists) return null;
    return publicReference(referenceId, "unresolved");
  }

  // Unit-test fallback when no live DB connection exists and student failed to populate.
  if (!document?.student) {
    return publicReference(referenceId, "unresolved");
  }

  return null;
}

export async function getQuarantinedAcademicRecord(
  collectionName,
  document,
  db = undefined
) {
  const referenceId = getOriginalStudentReferenceId(document);
  if (!referenceId) return null;

  const database = resolveDb(db);
  if (database) {
    const exists = await studentExistsInDb(referenceId, database);
    if (exists) return null;
    return {
      collectionName,
      documentId: objectIdString(document?._id),
      referenceId,
      status: "unresolved",
      label: "Unresolved student",
    };
  }

  if (!hasPopulatedStudentObject(document) && !document?.student) {
    return {
      collectionName,
      documentId: objectIdString(document?._id),
      referenceId,
      status: "unresolved",
      label: "Unresolved student",
    };
  }

  return null;
}

export async function listQuarantinedAcademicRecords({
  semester,
  db = undefined,
} = {}) {
  const database = resolveDb(db);
  if (!database) return [];

  const studentDocs = await database
    .collection("students")
    .find({}, { projection: { _id: 1 } })
    .toArray();
  const validStudentIds = studentDocs.map((doc) => doc._id);

  const filter = { student: { $nin: validStudentIds } };
  if (typeof semester === "string" && semester.trim() !== "") {
    filter.semester = new RegExp(`^${escapeRegex(semester.trim())}$`, "i");
  }

  const results = [];
  for (const collectionName of ACADEMIC_COLLECTIONS) {
    const docs = await database
      .collection(collectionName)
      .find(filter, { projection: { _id: 1, student: 1, semester: 1 } })
      .toArray();

    for (const doc of docs) {
      results.push({
        collectionName,
        documentId: objectIdString(doc._id),
        studentReferenceId: objectIdString(doc.student),
        semester: doc.semester ?? null,
      });
    }
  }

  return results;
}
