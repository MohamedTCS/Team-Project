import { createHash } from "node:crypto";
import mongoose from "mongoose";
import {
  USER_ROLE_MIGRATION_QUARANTINE_COLLECTION,
  USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION,
} from "../constants/userRoleMigration.js";

export const CLONE_TEST_DATABASE = "test_restore_20261207_2344";
export const ORIGINAL_DATABASE = "test";
export const ADVISOR_NORMALIZATION_DOCUMENT_ID =
  "6b0fa2454b81440b61b9547e";
export const ADVISOR_ACTOR_ID = "6b0f323b7b962ad60f8f8b6d";
export const MISSING_STUDENT_ID = "6b0f9d021a532242c9823873";
export const PARTIAL_MIGRATION_USER_COUNT = 12;

export const ORPHAN_QUARANTINE_SPECS = Object.freeze([
  ...[
    "6b0fa2454b81440b61b9547e",
    "6b0fa49e56853409107ab0a0",
    "6b0fa49f56853409107ab0a5",
  ].map((documentId) => ({
    collectionName: "enrollments",
    documentId,
    referenceField: "student",
  })),
  ...[
    "6b0fa49f56853409107ab0aa",
    "6b0fa4a056853409107ab0ad",
    "6b0fa4a156853409107ab0b0",
  ].map((documentId) => ({
    collectionName: "grades",
    documentId,
    referenceField: "student",
  })),
  ...[
    "6b0fa4a256853409107ab0b3",
    "6b0fa4a256853409107ab0b6",
    "6b0fa4a356853409107ab0b9",
    "6b0fa4a456853409107ab0bc",
    "6b0fa4a556853409107ab0bf",
    "6b0fa4a656853409107ab0c2",
    "6b0fa4a656853409107ab0c5",
    "6b0fa4a756853409107ab0c8",
    "6b0fa4a856853409107ab0cb",
    "6b0fa4a956853409107ab0ce",
    "6b0fa4a956853409107ab0d1",
    "6b0fa4aa56853409107ab0d4",
  ].map((documentId) => ({
    collectionName: "attendances",
    documentId,
    referenceField: "student",
  })),
  {
    collectionName: "alerts",
    documentId: "6b0fa4ac56853409107ab0dd",
    referenceField: "student",
  },
].map((spec) =>
  Object.freeze({
    ...spec,
    missingReferenceId: MISSING_STUDENT_ID,
  })
));

export async function loadQuarantineEntries(db) {
  return db
    .collection(USER_ROLE_MIGRATION_QUARANTINE_COLLECTION)
    .find({})
    .toArray();
}

function sortPlainObjectKeys(value) {
  if (value === null || typeof value !== "object") return value;
  if (
    Array.isArray(value) ||
    value instanceof Date ||
    Buffer.isBuffer(value) ||
    value instanceof RegExp ||
    value._bsontype
  ) {
    return Array.isArray(value) ? value.map(sortPlainObjectKeys) : value;
  }
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortPlainObjectKeys(value[key])])
  );
}

export function canonicalBsonHash(document, bsonEjson) {
  if (!bsonEjson || typeof bsonEjson.stringify !== "function") {
    throw new Error("BSON EJSON serializer is required.");
  }
  return createHash("sha256")
    .update(
      bsonEjson.stringify(sortPlainObjectKeys(document), { relaxed: false })
    )
    .digest("hex");
}

export function assertQuarantineSnapshotIntegrity(entry, bsonEjson) {
  const snapshotPrototype =
    entry?.originalDocument &&
    typeof entry.originalDocument === "object" &&
    Object.getPrototypeOf(entry.originalDocument);
  if (
    !entry ||
    !entry.originalDocument ||
    typeof entry.originalDocument !== "object" ||
    Array.isArray(entry.originalDocument) ||
    (snapshotPrototype !== Object.prototype && snapshotPrototype !== null) ||
    !Object.prototype.hasOwnProperty.call(entry.originalDocument, "_id")
  ) {
    throw new Error("Quarantine entry has a missing or malformed BSON snapshot.");
  }
  if (
    typeof entry.originalDocumentSnapshotHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(entry.originalDocumentSnapshotHash)
  ) {
    throw new Error("Quarantine entry has a missing or malformed snapshot hash.");
  }
  if (
    canonicalBsonHash(entry.originalDocument, bsonEjson) !==
    entry.originalDocumentSnapshotHash
  ) {
    throw new Error("Quarantine entry snapshot hash does not match its BSON snapshot.");
  }
}

export function assertCloneDatabase(db) {
  if (!db || db.databaseName === ORIGINAL_DATABASE) {
    throw new Error(
      'Clone-only operation refuses the original "test" database.'
    );
  }
  if (db.databaseName !== CLONE_TEST_DATABASE) {
    throw new Error(
      `Clone-only operation requires "${CLONE_TEST_DATABASE}".`
    );
  }
}

export function assertPartialMigrationDatabase({ cloneTestMode, db }) {
  if (!cloneTestMode) {
    throw new Error(
      "Partial user-role migration requires --clone-test."
    );
  }
  assertCloneDatabase(db);
}

function bsonDocumentsEqual(left, right, bsonEjson) {
  return (
    bsonEjson.stringify(sortPlainObjectKeys(left), { relaxed: false }) ===
    bsonEjson.stringify(sortPlainObjectKeys(right), { relaxed: false })
  );
}

export function extractObjectIdHex(value) {
  if (
    value &&
    typeof value === "object" &&
    value._bsontype === "ObjectId" &&
    typeof value.toHexString === "function"
  ) {
    return value.toHexString();
  }
  if (
    value &&
    typeof value === "object" &&
    typeof value.$oid === "string" &&
    /^[0-9a-fA-F]{24}$/.test(value.$oid)
  ) {
    return value.$oid.toLowerCase();
  }
  return null;
}

function quarantineSpecKey({ collectionName, documentId }) {
  return `${collectionName}:${documentId}`;
}

export async function assertMissingStudentAbsent(
  db,
  ObjectId = mongoose.Types.ObjectId
) {
  const missingStudentId = new ObjectId(MISSING_STUDENT_ID);
  for (const collectionName of [
    "users",
    "students",
    "instructors",
    "advisors",
    "admins",
  ]) {
    if (await db.collection(collectionName).findOne({ _id: missingStudentId })) {
      throw new Error(
        `Missing student ID unexpectedly exists in ${collectionName}; refusing quarantine validation.`
      );
    }
  }
}

export async function validateQuarantineEntry({
  db,
  entry,
  bsonEjson = mongoose.mongo.BSON.EJSON,
  ObjectId = mongoose.Types.ObjectId,
  roleAdvisor = "Advisor",
  checkMissingStudentAbsent = false,
}) {
  if (checkMissingStudentAbsent) {
    await assertMissingStudentAbsent(db, ObjectId);
  }
  const spec = ORPHAN_QUARANTINE_SPECS.find(
    (candidate) =>
      candidate.collectionName === entry?.collectionName &&
      candidate.documentId === entry?.documentId
  );
  if (
    !spec ||
    entry.scope !== "clone-only" ||
    entry.status !== "unresolved" ||
    entry.referenceField !== spec.referenceField ||
    entry.missingReferenceId !== spec.missingReferenceId
  ) {
    throw new Error(
      `Unexpected or mismatched quarantine entry ${entry?._id}; refusing validation.`
    );
  }
  assertQuarantineSnapshotIntegrity(entry, bsonEjson);
  if (extractObjectIdHex(entry.originalDocument._id) !== spec.documentId) {
    throw new Error(
      `Quarantine snapshot identity does not match ${spec.collectionName}/${spec.documentId}.`
    );
  }

  const document = await db.collection(spec.collectionName).findOne({
    _id: new ObjectId(spec.documentId),
  });
  if (!document) {
    throw new Error(
      `Quarantined document ${spec.collectionName}/${spec.documentId} disappeared.`
    );
  }
  if (
    extractObjectIdHex(document[spec.referenceField]) !==
    spec.missingReferenceId
  ) {
    throw new Error(
      `Quarantined document ${spec.collectionName}/${spec.documentId} no longer has the exact missing reference.`
    );
  }

  if (
    spec.collectionName === "enrollments" &&
    spec.documentId === ADVISOR_NORMALIZATION_DOCUMENT_ID
  ) {
    const receipt = await db
      .collection(USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION)
      .findOne({ documentId: spec.documentId });
    if (
      !receipt ||
      receipt.status !== "normalized" ||
      receipt.scope !== "clone-only" ||
      receipt.collectionName !== "enrollments" ||
      receipt.documentId !== spec.documentId ||
      receipt.field !== "enrolledBy" ||
      receipt.modelField !== "enrolledByModel" ||
      receipt.normalizedActorId !== ADVISOR_ACTOR_ID ||
      receipt.normalizedModel !== roleAdvisor ||
      extractObjectIdHex(document.enrolledBy) !== ADVISOR_ACTOR_ID ||
      document.enrolledByModel !== roleAdvisor ||
      !receipt.originalDocument ||
      receipt.originalDocumentSnapshotHash !==
        entry.originalDocumentSnapshotHash
    ) {
      throw new Error(
        "The enrollment Advisor normalization and rollback receipt cannot be verified."
      );
    }
    assertQuarantineSnapshotIntegrity(
      {
        originalDocument: receipt.originalDocument,
        originalDocumentSnapshotHash:
          receipt.originalDocumentSnapshotHash,
      },
      bsonEjson
    );

    const restoredView = {
      ...document,
      enrolledBy: receipt.originalEnrolledBy,
    };
    if (receipt.originalEnrolledByModel == null) {
      delete restoredView.enrolledByModel;
    } else {
      restoredView.enrolledByModel = receipt.originalEnrolledByModel;
    }
    if (
      canonicalBsonHash(restoredView, bsonEjson) !==
      entry.originalDocumentSnapshotHash
    ) {
      throw new Error(
        `Quarantined document ${spec.collectionName}/${spec.documentId} changed outside the documented Advisor normalization.`
      );
    }
  } else if (
    canonicalBsonHash(document, bsonEjson) !==
    entry.originalDocumentSnapshotHash
  ) {
    throw new Error(
      `Quarantined document ${spec.collectionName}/${spec.documentId} changed from its snapshot.`
    );
  }

  return { spec, document };
}

export async function validateAllQuarantineEntries({
  db,
  entries,
  bsonEjson = mongoose.mongo.BSON.EJSON,
  ObjectId = mongoose.Types.ObjectId,
  roleAdvisor = "Advisor",
}) {
  if (
    !Array.isArray(entries) ||
    entries.length !== ORPHAN_QUARANTINE_SPECS.length
  ) {
    throw new Error(
      `Quarantine registry has ${Array.isArray(entries) ? entries.length : 0} entries; expected ${ORPHAN_QUARANTINE_SPECS.length}.`
    );
  }
  await assertMissingStudentAbsent(db, ObjectId);

  const specKeys = new Set(ORPHAN_QUARANTINE_SPECS.map(quarantineSpecKey));
  const entryKeys = new Set();
  const validatedEntries = [];
  for (const entry of entries) {
    const key = quarantineSpecKey(entry);
    if (!specKeys.has(key) || entryKeys.has(key)) {
      throw new Error(
        `Unexpected or duplicate quarantine entry ${entry?._id}; refusing validation.`
      );
    }
    entryKeys.add(key);
    validatedEntries.push(await validateQuarantineEntry({
      db,
      entry,
      bsonEjson,
      ObjectId,
      roleAdvisor,
    }));
  }
  if (entryKeys.size !== specKeys.size) {
    throw new Error("Quarantine registry does not contain every expected entry.");
  }
  return validatedEntries;
}

export function partitionQuarantinedEnrollmentActorUpdates(
  updates,
  quarantinedReferences
) {
  const quarantinedIds = new Set(
    quarantinedReferences
      .filter((reference) => reference.collectionName === "enrollments")
      .map((reference) => reference.documentId)
  );
  return {
    safeUpdates: updates.filter(
      (update) => !quarantinedIds.has(String(update._id))
    ),
    deferred: updates.filter((update) =>
      quarantinedIds.has(String(update._id))
    ),
  };
}

export function assertApprovedPartialMigrationPlan(plan) {
  if (plan.sourceUsers !== PARTIAL_MIGRATION_USER_COUNT) {
    throw new Error(
      `Partial migration requires exactly ${PARTIAL_MIGRATION_USER_COUNT} valid users; found ${plan.sourceUsers}.`
    );
  }
  if (
    plan.quarantinedReferences?.length !== ORPHAN_QUARANTINE_SPECS.length ||
    plan.fullReferentialIntegrity !== false
  ) {
    throw new Error(
      "Partial migration requires the exact validated quarantine set and must not claim full referential integrity."
    );
  }

  const expected = new Set(
    ORPHAN_QUARANTINE_SPECS.map(
      ({ collectionName, documentId, referenceField, missingReferenceId }) =>
        `${collectionName}:${documentId}:${referenceField}:${missingReferenceId}`
    )
  );
  const observed = new Set(
    plan.quarantinedReferences.map(
      ({ collectionName, documentId, field, referenceId }) =>
        `${collectionName}:${documentId}:${field}:${referenceId}`
    )
  );
  if (
    observed.size !== expected.size ||
    [...expected].some((key) => !observed.has(key))
  ) {
    throw new Error(
      "Partial migration quarantines differ from the exact approved set."
    );
  }
  if (plan.conflicts.length > 0) {
    throw new Error(
      "Partial migration cannot proceed while any non-quarantined conflicts remain."
    );
  }
}

export function assertPartialMigrationReady(plan) {
  assertApprovedPartialMigrationPlan(plan);
  if (
    plan.inserts !== 0 ||
    plan.alreadyCopied !== PARTIAL_MIGRATION_USER_COUNT ||
    plan.identitiesToInsert !== 0 ||
    plan.identitiesToActivate !== 0 ||
    plan.courseActorUpdates.length > 0 ||
    plan.enrollmentActorUpdates.length > 0
  ) {
    throw new Error(
      "Partial migration verification failed; expected 12 copied users, active identities, no conflicts, and no remaining safe actor tags."
    );
  }
}

export function assertIncompleteMigrationState(state, plan) {
  if (
    !state ||
    state.status !== "incomplete_with_quarantines" ||
    state.phase !== "incomplete_with_quarantines"
  ) {
    throw new Error(
      "Persisted partial migration state is missing or malformed."
    );
  }
  if (state.fullReferentialIntegrity !== false) {
    throw new Error(
      "Persisted partial migration state must explicitly retain fullReferentialIntegrity=false."
    );
  }
  if (
    !Number.isInteger(plan?.validatedQuarantineEntryCount) ||
    plan.validatedQuarantineEntryCount !== ORPHAN_QUARANTINE_SPECS.length
  ) {
    throw new Error(
      `Validated quarantine registry must contain exactly ${ORPHAN_QUARANTINE_SPECS.length} entries.`
    );
  }
  if (
    !Number.isInteger(state.quarantinedReferenceCount) ||
    state.quarantinedReferenceCount !== plan.validatedQuarantineEntryCount
  ) {
    throw new Error(
      "Persisted quarantined reference count does not match the validated quarantine registry."
    );
  }
  assertPartialMigrationReady(plan);
}

export function decideIncompleteMigrationRerun(state, plan) {
  assertIncompleteMigrationState(state, plan);
  if (
    state.sourceFingerprint !== plan.sourceFingerprint ||
    state.sourceUserCount !== plan.sourceUsers
  ) {
    throw new Error(
      "The legacy users collection changed after this migration started. No changes were applied; investigate before resuming."
    );
  }
  return "skip";
}

export function getMigrationTerminalStatus(plan) {
  return plan.quarantinedReferences?.length > 0
    ? "incomplete_with_quarantines"
    : "complete";
}

export async function rollbackAdvisorNormalization({
  db,
  startSession,
  assertDatabase,
  ObjectId,
  bsonEjson,
  roleAdvisor,
}) {
  assertCloneDatabase(db);
  assertDatabase();
  const session = await startSession();
  let outcome;

  try {
    await session.withTransaction(async () => {
      assertCloneDatabase(db);
      assertDatabase();

      const receiptCollection = db.collection(
        USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION
      );
      const enrollmentCollection = db.collection("enrollments");
      const receipt = await receiptCollection.findOne(
        { documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID },
        { session }
      );
      if (!receipt) {
        throw new Error("Advisor normalization receipt was not found.");
      }

      assertQuarantineSnapshotIntegrity(
        {
          originalDocument: receipt.originalDocument,
          originalDocumentSnapshotHash:
            receipt.originalDocumentSnapshotHash,
        },
        bsonEjson
      );
      const originalDocument = receipt.originalDocument;
      if (
        receipt.scope !== "clone-only" ||
        receipt.collectionName !== "enrollments" ||
        receipt.documentId !== ADVISOR_NORMALIZATION_DOCUMENT_ID ||
        receipt.field !== "enrolledBy" ||
        receipt.modelField !== "enrolledByModel" ||
        receipt.normalizedActorId !== ADVISOR_ACTOR_ID ||
        receipt.normalizedModel !== roleAdvisor ||
        extractObjectIdHex(receipt.originalEnrolledBy) !== ADVISOR_ACTOR_ID ||
        !bsonDocumentsEqual(
          receipt.originalEnrolledBy,
          originalDocument.enrolledBy,
          bsonEjson
        ) ||
        Object.prototype.hasOwnProperty.call(
          originalDocument,
          "enrolledByModel"
        ) ||
        receipt.originalEnrolledByModel !== null
      ) {
        throw new Error("Advisor normalization receipt is inconsistent.");
      }

      const liveDocument = await enrollmentCollection.findOne(
        { _id: new ObjectId(ADVISOR_NORMALIZATION_DOCUMENT_ID) },
        { session }
      );
      if (!liveDocument) {
        throw new Error("Advisor normalization enrollment was not found.");
      }

      if (receipt.status === "restored") {
        if (
          canonicalBsonHash(liveDocument, bsonEjson) !==
          receipt.originalDocumentSnapshotHash
        ) {
          throw new Error(
            "Restored Advisor enrollment differs from its original snapshot."
          );
        }
        outcome = "already-restored";
        return;
      }
      if (receipt.status !== "normalized") {
        throw new Error(
          `Advisor normalization receipt has unsupported status "${receipt.status}".`
        );
      }

      const expectedNormalizedDocument = {
        ...originalDocument,
        enrolledBy: new ObjectId(ADVISOR_ACTOR_ID),
        enrolledByModel: roleAdvisor,
      };
      if (
        canonicalBsonHash(liveDocument, bsonEjson) !==
        canonicalBsonHash(expectedNormalizedDocument, bsonEjson)
      ) {
        throw new Error(
          "Advisor enrollment has unexpected live changes; rollback refused."
        );
      }

      assertCloneDatabase(db);
      assertDatabase();
      const replacement = await enrollmentCollection.replaceOne(
        {
          _id: liveDocument._id,
          enrolledBy: liveDocument.enrolledBy,
          enrolledByModel: roleAdvisor,
        },
        originalDocument,
        { session }
      );
      if (replacement.matchedCount !== 1 || replacement.modifiedCount !== 1) {
        throw new Error("Advisor enrollment was not restored exactly once.");
      }

      const restoredDocument = await enrollmentCollection.findOne(
        { _id: liveDocument._id },
        { session }
      );
      if (
        !restoredDocument ||
        canonicalBsonHash(restoredDocument, bsonEjson) !==
          receipt.originalDocumentSnapshotHash
      ) {
        throw new Error(
          "Restored Advisor enrollment failed original snapshot verification."
        );
      }

      assertCloneDatabase(db);
      assertDatabase();
      const receiptUpdate = await receiptCollection.updateOne(
        {
          _id: receipt._id,
          status: "normalized",
          originalDocumentSnapshotHash:
            receipt.originalDocumentSnapshotHash,
        },
        {
          $set: {
            status: "restored",
            restoredAt: new Date(),
          },
        },
        { session }
      );
      if (receiptUpdate.matchedCount !== 1) {
        throw new Error(
          "Advisor normalization receipt could not be marked restored."
        );
      }

      const restoredReceipt = await receiptCollection.findOne(
        { _id: receipt._id },
        { session }
      );
      if (!restoredReceipt || restoredReceipt.status !== "restored") {
        throw new Error(
          "Advisor normalization receipt restoration could not be verified."
        );
      }
      outcome = "restored";
    });
  } finally {
    await session.endSession();
  }

  assertCloneDatabase(db);
  assertDatabase();
  return outcome;
}
