import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import {
  ADVISOR_ACTOR_ID,
  ADVISOR_NORMALIZATION_DOCUMENT_ID,
  assertCloneDatabase,
  assertApprovedPartialMigrationPlan,
  assertPartialMigrationDatabase,
  assertPartialMigrationReady,
  assertQuarantineSnapshotIntegrity,
  canonicalBsonHash,
  CLONE_TEST_DATABASE,
  decideIncompleteMigrationRerun,
  getMigrationTerminalStatus,
  loadQuarantineEntries,
  MISSING_STUDENT_ID,
  ORPHAN_QUARANTINE_SPECS,
  partitionQuarantinedEnrollmentActorUpdates,
  rollbackAdvisorNormalization,
  validateAllQuarantineEntries,
} from "./userRoleMigrationQuarantine.js";
import {
  USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION,
  USER_ROLE_MIGRATION_QUARANTINE_COLLECTION,
} from "../constants/userRoleMigration.js";
import {
  getQuarantinedAcademicRecord,
  getStudentReferenceStatus,
  quarantinedWriteConflict,
} from "../services/quarantinedAcademicRecords.js";
import { formatAlertResponse } from "../controllers/alertController.js";
import { formatAttendanceResponse } from "../controllers/attendanceController.js";
import { formatEnrollmentResponse } from "../controllers/enrollmentController.js";
import { formatGradeResponse } from "../controllers/gradeController.js";
import {
  countUniqueKnownStudents,
  countUnresolvedStudentReferences,
} from "../../../src/utils/studentReferenceMetrics.js";
import { ensureAccountAndIdentity } from "./userRoleMigrationAccounts.js";
import {
  createUnresolvedStudentProgressError,
  summarizeUnresolvedAcademicRecords,
} from "../services/progressService.js";
import { summarizeAdvisorRiskAlerts } from "../services/riskService.js";

const BSON_EJSON = mongoose.mongo.BSON.EJSON;
const ObjectId = mongoose.Types.ObjectId;

function cloneBson(value) {
  return mongoose.mongo.BSON.deserialize(
    mongoose.mongo.BSON.serialize(value)
  );
}

function bsonEqual(left, right) {
  return (
    BSON_EJSON.stringify(left, { relaxed: false }) ===
    BSON_EJSON.stringify(right, { relaxed: false })
  );
}

function createDatabase(databaseName = CLONE_TEST_DATABASE) {
  const collections = new Map();
  const getCollection = (name) => {
    if (!collections.has(name)) collections.set(name, new Map());
    const records = collections.get(name);
    const findMatching = (filter) =>
      [...records.entries()].find(([, document]) =>
        Object.entries(filter).every(([key, expected]) =>
          bsonEqual(document[key], expected)
        )
      );

    return {
      find() {
        return {
          async toArray() {
            return [...records.values()].map(cloneBson);
          },
        };
      },
      async findOne(filter) {
        const found = findMatching(filter);
        return found ? cloneBson(found[1]) : null;
      },
      async replaceOne(filter, replacement) {
        const found = findMatching(filter);
        if (!found) return { matchedCount: 0, modifiedCount: 0 };
        records.delete(found[0]);
        records.set(String(replacement._id), cloneBson(replacement));
        return { matchedCount: 1, modifiedCount: 1 };
      },
      async updateOne(filter, update) {
        const found = findMatching(filter);
        if (!found) return { matchedCount: 0, modifiedCount: 0 };
        const changed = { ...found[1], ...cloneBson(update.$set) };
        records.set(found[0], changed);
        return { matchedCount: 1, modifiedCount: 1 };
      },
      insert(document) {
        records.set(String(document._id), cloneBson(document));
      },
    };
  };

  return {
    databaseName,
    collection: getCollection,
    collections,
    async startSession() {
      return {
        async withTransaction(operation) {
          const before = new Map();
          for (const [name, records] of collections) {
            before.set(
              name,
              new Map(
                [...records.entries()].map(([key, value]) => [
                  key,
                  cloneBson(value),
                ])
              )
            );
          }
          try {
            return await operation();
          } catch (error) {
            collections.clear();
            for (const [name, records] of before) {
              collections.set(name, records);
            }
            throw error;
          }
        },
        async endSession() {},
      };
    },
  };
}

function createRollbackFixture({ databaseName, mutateLive } = {}) {
  const db = createDatabase(databaseName);
  const originalDocument = {
    _id: new ObjectId(ADVISOR_NORMALIZATION_DOCUMENT_ID),
    student: new ObjectId(MISSING_STUDENT_ID),
    enrolledBy: { $oid: ADVISOR_ACTOR_ID },
    progress: 65,
    status: "enrolled",
  };
  const receipt = {
    _id: `enrollments:${ADVISOR_NORMALIZATION_DOCUMENT_ID}`,
    scope: "clone-only",
    status: "normalized",
    collectionName: "enrollments",
    documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID,
    field: "enrolledBy",
    modelField: "enrolledByModel",
    normalizedActorId: ADVISOR_ACTOR_ID,
    normalizedModel: "Advisor",
    originalDocument: originalDocument,
    originalDocumentSnapshotHash: canonicalBsonHash(
      originalDocument,
      BSON_EJSON
    ),
    originalEnrolledBy: originalDocument.enrolledBy,
    originalEnrolledByModel: null,
  };
  const liveDocument = {
    ...originalDocument,
    enrolledBy: new ObjectId(ADVISOR_ACTOR_ID),
    enrolledByModel: "Advisor",
  };
  if (mutateLive) mutateLive(liveDocument);

  db.collection("enrollments").insert(liveDocument);
  db
    .collection(USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION)
    .insert(receipt);

  return { db, originalDocument, receipt, liveDocument };
}

function rollback(fixture, assertDatabase = () =>
  assertCloneDatabase(fixture.db)) {
  return rollbackAdvisorNormalization({
    db: fixture.db,
    startSession: () => fixture.db.startSession(),
    assertDatabase,
    ObjectId,
    bsonEjson: BSON_EJSON,
    roleAdvisor: "Advisor",
  });
}

function createQuarantineFixture() {
  const db = createDatabase();
  const entries = [];
  const liveHashes = new Map();
  const ObjectId = mongoose.Types.ObjectId;

  for (const spec of ORPHAN_QUARANTINE_SPECS) {
    const originalDocument = {
      _id: new ObjectId(spec.documentId),
      student: new ObjectId(MISSING_STUDENT_ID),
      value: spec.documentId,
    };
    const liveDocument = cloneBson(originalDocument);
    if (
      spec.collectionName === "enrollments" &&
      spec.documentId === ADVISOR_NORMALIZATION_DOCUMENT_ID
    ) {
      originalDocument.enrolledBy = { $oid: ADVISOR_ACTOR_ID };
      delete originalDocument.value;
      liveDocument.enrolledBy = new ObjectId(ADVISOR_ACTOR_ID);
      liveDocument.enrolledByModel = "Advisor";
      delete liveDocument.value;

      const originalDocumentSnapshotHash = canonicalBsonHash(
        originalDocument,
        BSON_EJSON
      );
      db
        .collection(USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION)
        .insert({
          _id: `receipt:${spec.documentId}`,
          scope: "clone-only",
          status: "normalized",
          collectionName: "enrollments",
          documentId: spec.documentId,
          field: "enrolledBy",
          modelField: "enrolledByModel",
          normalizedActorId: ADVISOR_ACTOR_ID,
          normalizedModel: "Advisor",
          originalDocument,
          originalDocumentSnapshotHash,
          originalEnrolledBy: originalDocument.enrolledBy,
          originalEnrolledByModel: null,
        });
    }

    const originalDocumentSnapshotHash = canonicalBsonHash(
      originalDocument,
      BSON_EJSON
    );
    const entry = {
      _id: `${spec.collectionName}:${spec.documentId}`,
      scope: "clone-only",
      status: "unresolved",
      collectionName: spec.collectionName,
      documentId: spec.documentId,
      referenceField: spec.referenceField,
      missingReferenceId: spec.missingReferenceId,
      originalDocument,
      originalDocumentSnapshotHash,
    };
    entries.push(entry);
    db.collection(spec.collectionName).insert(liveDocument);
    db.collection(USER_ROLE_MIGRATION_QUARANTINE_COLLECTION).insert(entry);
    liveHashes.set(
      `${spec.collectionName}:${spec.documentId}`,
      canonicalBsonHash(liveDocument, BSON_EJSON)
    );
  }
  return { db, entries, liveHashes };
}

async function decidePartialRerun(fixture, stateOverrides = {}, planOverrides = {}) {
  const entries = await loadQuarantineEntries(fixture.db);
  const validatedEntries = await validateAllQuarantineEntries({
    db: fixture.db,
    entries,
    bsonEjson: BSON_EJSON,
    ObjectId,
    roleAdvisor: "Advisor",
  });
  const plan = {
    sourceUsers: 12,
    sourceFingerprint: "fixture-source-fingerprint",
    quarantinedReferences: validatedEntries.map(({ spec }) => ({
      collectionName: spec.collectionName,
      documentId: spec.documentId,
      field: spec.referenceField,
      referenceId: spec.missingReferenceId,
    })),
    validatedQuarantineEntryCount: validatedEntries.length,
    fullReferentialIntegrity: false,
    conflicts: [],
    inserts: 0,
    alreadyCopied: 12,
    identitiesToInsert: 0,
    identitiesToActivate: 0,
    courseActorUpdates: [],
    enrollmentActorUpdates: [],
    ...planOverrides,
  };
  const state = {
    status: "incomplete_with_quarantines",
    phase: "incomplete_with_quarantines",
    sourceFingerprint: plan.sourceFingerprint,
    sourceUserCount: plan.sourceUsers,
    fullReferentialIntegrity: false,
    quarantinedReferenceCount: validatedEntries.length,
    ...stateOverrides,
  };
  return decideIncompleteMigrationRerun(state, plan);
}

test("rejects a snapshot whose stored hash does not match", () => {
  const snapshot = { _id: new ObjectId(), value: "before" };
  assert.throws(
    () =>
      assertQuarantineSnapshotIntegrity(
        {
          originalDocument: snapshot,
          originalDocumentSnapshotHash: "0".repeat(64),
        },
        BSON_EJSON
      ),
    /snapshot hash does not match/
  );
});

test("rejects a tampered snapshot even when the stored hash is unchanged", () => {
  const snapshot = { _id: new ObjectId(), value: "before" };
  const hash = canonicalBsonHash(snapshot, BSON_EJSON);
  assert.throws(
    () =>
      assertQuarantineSnapshotIntegrity(
        {
          originalDocument: { ...snapshot, value: "tampered" },
          originalDocumentSnapshotHash: hash,
        },
        BSON_EJSON
      ),
    /snapshot hash does not match/
  );
});

test("rejects missing and malformed snapshot documents", () => {
  for (const originalDocument of [undefined, [], { value: "no _id" }]) {
    assert.throws(
      () =>
        assertQuarantineSnapshotIntegrity(
          {
            originalDocument,
            originalDocumentSnapshotHash: "0".repeat(64),
          },
          BSON_EJSON
        ),
      /missing or malformed BSON snapshot/
    );
  }
});

test("accepts all 19 expected quarantine snapshot fixtures", () => {
  assert.equal(ORPHAN_QUARANTINE_SPECS.length, 19);
  for (const spec of ORPHAN_QUARANTINE_SPECS) {
    const originalDocument = {
      _id: new ObjectId(spec.documentId),
      [spec.referenceField]: new ObjectId(spec.missingReferenceId),
    };
    assert.doesNotThrow(() =>
      assertQuarantineSnapshotIntegrity(
        {
          originalDocument,
          originalDocumentSnapshotHash: canonicalBsonHash(
            originalDocument,
            BSON_EJSON
          ),
        },
        BSON_EJSON
      )
    );
  }
});

test("rolls Advisor normalization back and marks its receipt restored", async () => {
  const fixture = createRollbackFixture();
  assert.equal(await rollback(fixture), "restored");

  const live = await fixture.db
    .collection("enrollments")
    .findOne({ _id: fixture.originalDocument._id });
  const receipt = await fixture.db
    .collection(USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION)
    .findOne({ documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID });
  assert.equal(canonicalBsonHash(live, BSON_EJSON), receipt.originalDocumentSnapshotHash);
  assert.equal(receipt.status, "restored");
});

test("rollback restores the original enrolledBy value and model absence", async () => {
  const fixture = createRollbackFixture();
  await rollback(fixture);

  const live = await fixture.db
    .collection("enrollments")
    .findOne({ _id: fixture.originalDocument._id });
  assert.deepEqual(live.enrolledBy, { $oid: ADVISOR_ACTOR_ID });
  assert.equal(
    Object.prototype.hasOwnProperty.call(live, "enrolledByModel"),
    false
  );
});

test("refuses unexpected live changes without modifying the enrollment", async () => {
  const fixture = createRollbackFixture({
    mutateLive(document) {
      document.progress = 66;
    },
  });
  await assert.rejects(rollback(fixture), /unexpected live changes/);

  const live = await fixture.db
    .collection("enrollments")
    .findOne({ _id: fixture.originalDocument._id });
  const receipt = await fixture.db
    .collection(USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION)
    .findOne({ documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID });
  assert.equal(live.progress, 66);
  assert.equal(live.enrolledByModel, "Advisor");
  assert.equal(receipt.status, "normalized");
});

test("rollback is idempotent and refuses conflicting repeated rollback", async () => {
  const fixture = createRollbackFixture();
  assert.equal(await rollback(fixture), "restored");
  assert.equal(await rollback(fixture), "already-restored");

  const live = await fixture.db
    .collection("enrollments")
    .findOne({ _id: fixture.originalDocument._id });
  live.progress = 67;
  fixture.db.collection("enrollments").insert(live);
  await assert.rejects(rollback(fixture), /differs from its original snapshot/);
});

test("rejects the original test database before creating a session", async () => {
  const fixture = createRollbackFixture({ databaseName: "test" });
  let sessionStarted = false;
  await assert.rejects(
    rollbackAdvisorNormalization({
      db: fixture.db,
      startSession: async () => {
        sessionStarted = true;
        return fixture.db.startSession();
      },
      assertDatabase: () => assertCloneDatabase(fixture.db),
      ObjectId,
      bsonEjson: BSON_EJSON,
      roleAdvisor: "Advisor",
    }),
    /original "test" database/
  );
  assert.equal(sessionStarted, false);
});

test("checks the database guard before every rollback write", async () => {
  const fixture = createRollbackFixture();
  let guardCalls = 0;
  await rollback(fixture, () => {
    guardCalls += 1;
    assertCloneDatabase(fixture.db);
    if (guardCalls === 4) {
      throw new Error("simulated database guard rejection");
    }
  }).then(
    () => assert.fail("Expected guard failure"),
    (error) => assert.match(error.message, /simulated database guard rejection/)
  );

  const live = await fixture.db
    .collection("enrollments")
    .findOne({ _id: fixture.originalDocument._id });
  const receipt = await fixture.db
    .collection(USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION)
    .findOne({ documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID });
  assert.equal(live.enrolledByModel, "Advisor");
  assert.equal(receipt.status, "normalized");
});

test("partial migration status never reports complete while quarantines remain", () => {
  const plan = {
    sourceUsers: 12,
    quarantinedReferences: ORPHAN_QUARANTINE_SPECS.map((spec) => ({
      collectionName: spec.collectionName,
      documentId: spec.documentId,
      field: spec.referenceField,
      referenceId: spec.missingReferenceId,
    })),
    fullReferentialIntegrity: false,
    conflicts: [],
    inserts: 0,
    alreadyCopied: 12,
    identitiesToInsert: 0,
    identitiesToActivate: 0,
    courseActorUpdates: [],
    enrollmentActorUpdates: [],
  };
  assertPartialMigrationReady(plan);
  assert.equal(getMigrationTerminalStatus(plan), "incomplete_with_quarantines");
  assert.throws(
    () => assertPartialMigrationReady({ ...plan, sourceUsers: 11 }),
    /exactly 12 valid users/
  );
  assert.throws(
    () =>
      assertPartialMigrationReady({
        ...plan,
        fullReferentialIntegrity: true,
      }),
    /must not claim full referential integrity/
  );
  assert.throws(
    () =>
      assertPartialMigrationReady({
        ...plan,
        quarantinedReferences: plan.quarantinedReferences.slice(1),
      }),
    /exact validated quarantine set/
  );
  assert.throws(
    () =>
      assertApprovedPartialMigrationPlan({
        ...plan,
        conflicts: ["new unregistered orphan reference"],
      }),
    /non-quarantined conflicts/
  );
});

test("partial migration refuses the original test database", () => {
  assert.throws(
    () =>
      assertPartialMigrationDatabase({
        cloneTestMode: true,
        db: { databaseName: "test" },
      }),
    /original "test" database/
  );
  assert.throws(
    () =>
      assertPartialMigrationDatabase({
        cloneTestMode: false,
        db: { databaseName: CLONE_TEST_DATABASE },
      }),
    /requires --clone-test/
  );
  assert.doesNotThrow(() =>
    assertPartialMigrationDatabase({
      cloneTestMode: true,
      db: { databaseName: CLONE_TEST_DATABASE },
    })
  );
});

test("partial state requires all 12 accounts and identities exactly once", () => {
  const plan = {
    sourceUsers: 12,
    quarantinedReferences: ORPHAN_QUARANTINE_SPECS.map((spec) => ({
      collectionName: spec.collectionName,
      documentId: spec.documentId,
      field: spec.referenceField,
      referenceId: spec.missingReferenceId,
    })),
    fullReferentialIntegrity: false,
    conflicts: [],
    inserts: 0,
    alreadyCopied: 12,
    identitiesToInsert: 0,
    identitiesToActivate: 0,
    courseActorUpdates: [],
    enrollmentActorUpdates: [],
  };
  assert.doesNotThrow(() => assertPartialMigrationReady(plan));
  assert.equal(getMigrationTerminalStatus(plan), "incomplete_with_quarantines");
  assert.throws(
    () => assertPartialMigrationReady({ ...plan, inserts: 1 }),
    /12 copied users, active identities/
  );
  assert.throws(
    () => assertPartialMigrationReady({ ...plan, identitiesToInsert: 1 }),
    /12 copied users, active identities/
  );
});

test("production incomplete rerun decision validates the full registry without writes", async () => {
  const valid = createQuarantineFixture();
  const registryCollection =
    valid.db.collections.get(USER_ROLE_MIGRATION_QUARANTINE_COLLECTION);
  const beforeRegistry = [...registryCollection.entries()].map(
    ([key, entry]) => [key, canonicalBsonHash(entry, BSON_EJSON)]
  );
  assert.equal(await decidePartialRerun(valid), "skip");
  assert.deepEqual(
    [...registryCollection.entries()].map(([key, entry]) => [
      key,
      canonicalBsonHash(entry, BSON_EJSON),
    ]),
    beforeRegistry
  );
  for (const spec of ORPHAN_QUARANTINE_SPECS) {
    const live = await valid.db
      .collection(spec.collectionName)
      .findOne({ _id: new ObjectId(spec.documentId) });
    assert.equal(
      canonicalBsonHash(live, BSON_EJSON),
      valid.liveHashes.get(`${spec.collectionName}:${spec.documentId}`)
    );
  }

  await assert.rejects(
    decidePartialRerun(valid, {
      fullReferentialIntegrity: true,
    }),
    /must explicitly retain fullReferentialIntegrity=false/
  );
  await assert.rejects(
    decidePartialRerun(valid, {
      quarantinedReferenceCount: 18,
    }),
    /does not match the validated quarantine registry/
  );

  const extraInactive = createQuarantineFixture();
  extraInactive.db
    .collection(USER_ROLE_MIGRATION_QUARANTINE_COLLECTION)
    .insert({
      _id: "unexpected:inactive-entry",
      scope: "archived",
      status: "restored",
      collectionName: "unregistered",
      documentId: "111111111111111111111111",
      referenceField: "student",
      missingReferenceId: MISSING_STUDENT_ID,
    });
  await assert.rejects(decidePartialRerun(extraInactive), /expected 19/);

  const missing = createQuarantineFixture();
  missing.db.collections
    .get(USER_ROLE_MIGRATION_QUARANTINE_COLLECTION)
    .delete(String(missing.entries[0]._id));
  await assert.rejects(decidePartialRerun(missing), /expected 19/);

  await assert.rejects(
    decidePartialRerun(valid, {
      status: "in_progress",
    }),
    /missing or malformed/
  );
  await assert.rejects(
    decidePartialRerun(valid, {
      phase: "verify",
    }),
    /missing or malformed/
  );
});

test("migrates 12 role accounts and identities exactly once across a safe rerun", async () => {
  const collections = new Map();
  const makeCollection = (mapKey, field) => ({
    async findOne(filter) {
      const document = [...collections.get(mapKey).values()].find(
        (item) => String(item[field]) === String(filter[field])
      );
      return document ? cloneBson(document) : null;
    },
    async insertOne(document) {
      const records = collections.get(mapKey);
      records.set(String(document[field]), cloneBson(document));
      return { insertedId: document._id };
    },
    async updateOne(filter, update) {
      const records = collections.get(mapKey);
      const key = String(filter[field]);
      const current = records.get(key);
      if (!current || current.status !== filter.status) {
        return { matchedCount: 0 };
      }
      records.set(key, {
        ...current,
        ...cloneBson(update.$set),
      });
      return { matchedCount: 1 };
    },
  });
  const roleCollections = Object.fromEntries(
    ["Student", "Advisor", "Instructor", "Admin"].map((role) => {
      collections.set(`account:${role}`, new Map());
      return [role, makeCollection(`account:${role}`, "_id")];
    })
  );
  collections.set("email", new Map());
  const identityCollection = makeCollection("email", "email");
  const plans = Array.from({ length: 12 }, (_, index) => {
    const role = ["Student", "Instructor", "Advisor", "Admin"][index % 4];
    const user = {
      _id: new ObjectId(),
      role,
      email: `member-${index}@example.test`,
      password: `hash-${index}`,
    };
    return {
      role,
      user,
      email: user.email,
      exists: false,
    };
  });
  const writeDependencies = {
    roleCollections,
    identityCollection,
    documentsEqual: bsonEqual,
    now: () => new Date("2026-12-08T00:00:00.000Z"),
  };

  for (const plan of plans) {
    await ensureAccountAndIdentity(plan, writeDependencies);
  }
  for (const plan of plans) {
    await ensureAccountAndIdentity(plan, writeDependencies);
  }

  const accountCount = ["Student", "Advisor", "Instructor", "Admin"].reduce(
    (count, role) => count + collections.get(`account:${role}`).size,
    0
  );
  assert.equal(accountCount, 12);
  assert.equal(collections.get("email").size, 12);
  for (const identity of collections.get("email").values()) {
    assert.equal(identity.status, "active");
  }
});

test("defers actor-tag updates for quarantined enrollments only", () => {
  const quarantinedEnrollment = ORPHAN_QUARANTINE_SPECS.find(
    (spec) => spec.collectionName === "enrollments"
  );
  const updates = [
    { _id: new ObjectId(quarantinedEnrollment.documentId), modelName: "Advisor" },
    { _id: new ObjectId(), modelName: "Advisor" },
  ];
  const partition = partitionQuarantinedEnrollmentActorUpdates(updates, [
    {
      collectionName: quarantinedEnrollment.collectionName,
      documentId: quarantinedEnrollment.documentId,
    },
  ]);
  assert.equal(partition.safeUpdates.length, 1);
  assert.equal(partition.deferred.length, 1);
  assert.equal(
    String(partition.deferred[0]._id),
    quarantinedEnrollment.documentId
  );
});

test("validates all 19 quarantine entries without changing their live documents", async () => {
  const fixture = createQuarantineFixture();
  assert.equal(fixture.entries.length, 19);
  await validateAllQuarantineEntries({
    db: fixture.db,
    entries: fixture.entries,
    bsonEjson: BSON_EJSON,
    ObjectId,
    roleAdvisor: "Advisor",
  });

  for (const spec of ORPHAN_QUARANTINE_SPECS) {
    const live = await fixture.db
      .collection(spec.collectionName)
      .findOne({ _id: new ObjectId(spec.documentId) });
    assert.equal(
      canonicalBsonHash(live, BSON_EJSON),
      fixture.liveHashes.get(`${spec.collectionName}:${spec.documentId}`)
    );
  }
});

test("rejects altered, missing, duplicate, or unregistered quarantine entries", async () => {
  const altered = createQuarantineFixture();
  const alteredDocument = await altered.db
    .collection("grades")
    .findOne({ _id: new ObjectId(ORPHAN_QUARANTINE_SPECS[3].documentId) });
  alteredDocument.student = new ObjectId();
  altered.db
    .collection("grades")
    .insert(alteredDocument);
  await assert.rejects(
    validateAllQuarantineEntries({
      db: altered.db,
      entries: altered.entries,
      bsonEjson: BSON_EJSON,
      ObjectId,
      roleAdvisor: "Advisor",
    }),
    /exact missing reference/
  );

  const changedSnapshot = createQuarantineFixture();
  const changedDocument = await changedSnapshot.db
    .collection("grades")
    .findOne({ _id: new ObjectId(ORPHAN_QUARANTINE_SPECS[3].documentId) });
  changedDocument.value = "changed";
  changedSnapshot.db.collection("grades").insert(changedDocument);
  await assert.rejects(
    validateAllQuarantineEntries({
      db: changedSnapshot.db,
      entries: changedSnapshot.entries,
      bsonEjson: BSON_EJSON,
      ObjectId,
      roleAdvisor: "Advisor",
    }),
    /changed from its snapshot/
  );

  const missing = createQuarantineFixture();
  await assert.rejects(
    validateAllQuarantineEntries({
      db: missing.db,
      entries: missing.entries.slice(1),
      bsonEjson: BSON_EJSON,
      ObjectId,
      roleAdvisor: "Advisor",
    }),
    /expected 19/
  );

  const extra = createQuarantineFixture();
  await assert.rejects(
    validateAllQuarantineEntries({
      db: extra.db,
      entries: [...extra.entries, { ...extra.entries[0] }],
      bsonEjson: BSON_EJSON,
      ObjectId,
      roleAdvisor: "Advisor",
    }),
    /expected 19/
  );

  const duplicate = createQuarantineFixture();
  await assert.rejects(
    validateAllQuarantineEntries({
      db: duplicate.db,
      entries: [...duplicate.entries.slice(0, -1), duplicate.entries[0]],
      bsonEjson: BSON_EJSON,
      ObjectId,
      roleAdvisor: "Advisor",
    }),
    /duplicate quarantine entry/
  );

  const unregistered = createQuarantineFixture();
  const unknownDocument = {
    _id: new ObjectId(),
    student: new ObjectId(MISSING_STUDENT_ID),
  };
  await assert.rejects(
    getQuarantinedAcademicRecord("grades", unknownDocument, unregistered.db),
    /Quarantine registry entry is missing/
  );
});

test("refuses quarantine validation if the missing account appears in a role collection", async () => {
  const fixture = createQuarantineFixture();
  fixture.db.collection("students").insert({
    _id: new ObjectId(MISSING_STUDENT_ID),
    role: "Student",
  });
  await assert.rejects(
    validateAllQuarantineEntries({
      db: fixture.db,
      entries: fixture.entries,
      bsonEjson: BSON_EJSON,
      ObjectId,
      roleAdvisor: "Advisor",
    }),
    /unexpectedly exists in students/
  );
});

test("API reference metadata preserves the missing ID without exposing snapshots", async () => {
  const fixture = createQuarantineFixture();
  const spec = ORPHAN_QUARANTINE_SPECS.find(
    (candidate) => candidate.collectionName === "grades"
  );
  const document = {
    _id: new ObjectId(spec.documentId),
    student: null,
    populated: () => new ObjectId(MISSING_STUDENT_ID),
  };
  const reference = await getStudentReferenceStatus(
    "grades",
    document,
    fixture.db
  );
  assert.deepEqual(reference, {
    id: MISSING_STUDENT_ID,
    status: "quarantined",
    label: "Unresolved student",
  });
  assert.deepEqual(Object.keys(reference).sort(), ["id", "label", "status"]);
});

test("all four academic API formatters expose the unresolved student reference", async () => {
  const fixture = createQuarantineFixture();
  const documents = {
    enrollments: ORPHAN_QUARANTINE_SPECS.find(
      (spec) => spec.collectionName === "enrollments" &&
        spec.documentId !== ADVISOR_NORMALIZATION_DOCUMENT_ID
    ),
    grades: ORPHAN_QUARANTINE_SPECS.find(
      (spec) => spec.collectionName === "grades"
    ),
    attendances: ORPHAN_QUARANTINE_SPECS.find(
      (spec) => spec.collectionName === "attendances"
    ),
    alerts: ORPHAN_QUARANTINE_SPECS.find(
      (spec) => spec.collectionName === "alerts"
    ),
  };
  const makeDocument = (spec) => ({
    _id: new ObjectId(spec.documentId),
    student: null,
    populated: () => new ObjectId(MISSING_STUDENT_ID),
  });
  const formatted = await Promise.all([
    formatEnrollmentResponse(makeDocument(documents.enrollments), fixture.db),
    formatGradeResponse(makeDocument(documents.grades), fixture.db),
    formatAttendanceResponse(makeDocument(documents.attendances), fixture.db),
    formatAlertResponse(makeDocument(documents.alerts), fixture.db),
  ]);
  for (const response of formatted) {
    assert.deepEqual(response.studentReference, {
      id: MISSING_STUDENT_ID,
      status: "quarantined",
      label: "Unresolved student",
    });
  }
});

test("quarantine write guard blocks quarantined records but permits normal records", async () => {
  const fixture = createQuarantineFixture();
  const spec = ORPHAN_QUARANTINE_SPECS.find(
    (candidate) => candidate.collectionName === "grades"
  );
  const quarantined = await fixture.db
    .collection("grades")
    .findOne({ _id: new ObjectId(spec.documentId) });
  const result = await getQuarantinedAcademicRecord(
    "grades",
    quarantined,
    fixture.db
  );
  assert.equal(result.status, "quarantined");
  const conflict = quarantinedWriteConflict("grade", result);
  assert.equal(conflict.statusCode, 409);
  assert.equal(
    conflict.body.studentReference.id,
    MISSING_STUDENT_ID
  );

  const normal = {
    _id: new ObjectId(),
    student: new ObjectId(),
  };
  assert.equal(
    await getQuarantinedAcademicRecord("grades", normal, fixture.db),
    null
  );
  assert.equal(quarantinedWriteConflict("grade", null), null);
});

test("dashboard metrics separate unresolved records from known students", () => {
  const records = [
    { student: { id: "student-one" } },
    { student: { id: "student-one" } },
    {
      student: null,
      studentReference: {
        id: MISSING_STUDENT_ID,
        status: "quarantined",
      },
    },
    { student: null, studentReference: { id: "other", status: "unresolved" } },
  ];
  assert.equal(countUniqueKnownStudents(records), 1);
  assert.equal(countUnresolvedStudentReferences(records), 2);
});

test("progress summary separates unresolved records by collection", () => {
  const summary = summarizeUnresolvedAcademicRecords([
    { collectionName: "enrollments" },
    { collectionName: "grades" },
    { collectionName: "grades" },
    { collectionName: "alerts" },
  ]);
  assert.equal(summary.total, 4);
  assert.deepEqual(summary.byCollection, {
    enrollments: 1,
    grades: 2,
    attendances: 0,
    alerts: 1,
  });
});

test("progress requests for the missing student return explicit quarantined record IDs", () => {
  const result = createUnresolvedStudentProgressError(MISSING_STUDENT_ID, [
    {
      collectionName: "grades",
      documentId: "grade-one",
      studentReferenceId: MISSING_STUDENT_ID,
      status: "quarantined",
    },
  ]);
  assert.equal(result.error.status, 409);
  assert.equal(result.error.code, "STUDENT_REFERENCE_UNRESOLVED");
  assert.equal(result.error.referenceId, MISSING_STUDENT_ID);
  assert.equal(result.error.unresolvedRecords[0].documentId, "grade-one");
});

test("risk summary never counts an unresolved alert as a known student", () => {
  const known = {
    _id: "alert-known",
    status: "open",
    severity: "danger",
    student: { _id: "student-one" },
  };
  const unresolvedActive = {
    _id: "alert-orphan",
    status: "open",
    severity: "warning",
    student: null,
  };
  const unresolvedResolved = {
    _id: "alert-old-orphan",
    status: "resolved",
    severity: "warning",
    student: null,
  };
  const result = summarizeAdvisorRiskAlerts(
    [known, unresolvedActive, unresolvedResolved],
    new Map([
      ["alert-orphan", { id: MISSING_STUDENT_ID, status: "quarantined" }],
      ["alert-old-orphan", { id: MISSING_STUDENT_ID, status: "quarantined" }],
    ])
  );
  assert.equal(result.studentsAtRisk, 1);
  assert.equal(result.unresolvedAlerts.total, 2);
  assert.equal(result.unresolvedAlerts.active, 1);
  assert.equal(result.statusCounts.open, 2);
});
