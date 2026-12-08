import mongoose from "mongoose";
import {
  CLONE_TEST_DATABASE,
  MISSING_STUDENT_ID,
  ORPHAN_QUARANTINE_SPECS,
  extractObjectIdHex,
  validateAllQuarantineEntries,
  validateQuarantineEntry,
} from "../seed/userRoleMigrationQuarantine.js";
import { USER_ROLE_MIGRATION_QUARANTINE_COLLECTION } from "../constants/userRoleMigration.js";

const BSON_EJSON = mongoose.mongo.BSON.EJSON;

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

function publicReference(referenceId, status) {
  return {
    id: referenceId,
    status,
    label: "Unresolved student",
  };
}

export function quarantinedWriteConflict(resourceLabel, quarantine) {
  if (!quarantine) return null;
  return {
    statusCode: 409,
    body: {
      status: "error",
      code: "ACADEMIC_RECORD_QUARANTINED",
      message: `This ${resourceLabel} is read-only while its student reference is unresolved.`,
      studentReference: {
        id: quarantine.referenceId,
        status: quarantine.status,
        label: quarantine.label,
      },
    },
  };
}

function quarantineSpec(collectionName, documentId) {
  return ORPHAN_QUARANTINE_SPECS.find(
    (spec) =>
      spec.collectionName === collectionName &&
      spec.documentId === documentId
  );
}

async function findAndValidateEntry({ collectionName, document, db }) {
  const documentId = objectIdString(document?._id);
  if (!documentId) return null;

  const expectedSpec = quarantineSpec(collectionName, documentId);
  const entry = await db
    .collection(USER_ROLE_MIGRATION_QUARANTINE_COLLECTION)
    .findOne({ collectionName, documentId });
  if (!entry) {
    const referenceId = getOriginalStudentReferenceId(document);
    if (expectedSpec || referenceId === MISSING_STUDENT_ID) {
      throw new Error(
        `Quarantine registry entry is missing for ${collectionName}/${documentId}.`
      );
    }
    return null;
  }

  const { spec } = await validateQuarantineEntry({
    db,
    entry,
    bsonEjson: BSON_EJSON,
    ObjectId: mongoose.Types.ObjectId,
    checkMissingStudentAbsent: true,
  });
  return {
    collectionName: spec.collectionName,
    documentId: spec.documentId,
    referenceId: spec.missingReferenceId,
    status: "quarantined",
    label: "Unresolved student",
  };
}

export async function getStudentReferenceStatus(
  collectionName,
  document,
  db = mongoose.connection.db
) {
  const referenceId = getOriginalStudentReferenceId(document);
  if (db?.databaseName === CLONE_TEST_DATABASE) {
    const documentId = objectIdString(document?._id);
    if (quarantineSpec(collectionName, documentId)) {
      const quarantine = await findAndValidateEntry({
        collectionName,
        document,
        db,
      });
      return publicReference(quarantine.referenceId, quarantine.status);
    }
  }
  if (!referenceId || document?.student) return null;

  if (db?.databaseName === CLONE_TEST_DATABASE) {
    const quarantine = await findAndValidateEntry({
      collectionName,
      document,
      db,
    });
    if (quarantine) {
      return publicReference(quarantine.referenceId, quarantine.status);
    }
  }

  return publicReference(referenceId, "unresolved");
}

export async function getQuarantinedAcademicRecord(
  collectionName,
  document,
  db = mongoose.connection.db
) {
  if (db?.databaseName !== CLONE_TEST_DATABASE) return null;
  return findAndValidateEntry({ collectionName, document, db });
}

export async function listQuarantinedAcademicRecords({
  semester,
  db = mongoose.connection.db,
} = {}) {
  if (db?.databaseName !== CLONE_TEST_DATABASE) return [];

  const entries = await db
    .collection(USER_ROLE_MIGRATION_QUARANTINE_COLLECTION)
    .find({ scope: "clone-only", status: "unresolved" })
    .toArray();
  if (entries.length === 0) {
    for (const spec of ORPHAN_QUARANTINE_SPECS) {
      const document = await db
        .collection(spec.collectionName)
        .findOne({ _id: new mongoose.Types.ObjectId(spec.documentId) });
      if (
        document &&
        extractObjectIdHex(document[spec.referenceField]) ===
          MISSING_STUDENT_ID
      ) {
        throw new Error(
          `Quarantine registry entry is missing for ${spec.collectionName}/${spec.documentId}.`
        );
      }
    }
    return [];
  }

  const validatedEntries = await validateAllQuarantineEntries({
    db,
    entries,
    bsonEjson: BSON_EJSON,
    ObjectId: mongoose.Types.ObjectId,
  });

  const records = [];
  for (const { spec, document } of validatedEntries) {
    if (
      typeof semester === "string" &&
      semester.trim() !== "" &&
      String(document.semester || "").toLowerCase() !==
        semester.trim().toLowerCase()
    ) {
      continue;
    }
    records.push({
      collectionName: spec.collectionName,
      documentId: spec.documentId,
      studentReferenceId: spec.missingReferenceId,
      status: "quarantined",
    });
  }
  return records;
}
