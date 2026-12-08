import assert from "node:assert/strict";
import test from "node:test";
import { createMigrationState } from "./userRoleMigrationState.js";

test("createMigrationState returns the inserted state after a successful insert", async () => {
  const inserted = [];
  const sourceFingerprint = "source-fingerprint";
  const sourceUsers = 12;
  const now = new Date("2026-12-08T00:00:00.000Z");
  const state = await createMigrationState(
    {
      async insertOne(document) {
        inserted.push(document);
      },
    },
    { sourceFingerprint, sourceUsers },
    { id: "split-users-v1", safetyVersion: 3, now }
  );

  assert.equal(inserted.length, 1);
  assert.strictEqual(state, inserted[0]);
  assert.equal(state.phase, "users");
  assert.equal(state.status, "in_progress");
  assert.equal(state.sourceFingerprint, sourceFingerprint);
  assert.equal(state.sourceUserCount, sourceUsers);
  assert.equal(state.safetyVersion, 3);
  assert.strictEqual(state.startedAt, now);
  assert.strictEqual(state.updatedAt, now);
});

test("createMigrationState propagates insert failures", async () => {
  const error = new Error("insert failed");

  await assert.rejects(
    createMigrationState(
      {
        async insertOne() {
          throw error;
        },
      },
      { sourceFingerprint: "source-fingerprint", sourceUsers: 12 },
      { id: "split-users-v1", safetyVersion: 3 }
    ),
    error
  );
});
