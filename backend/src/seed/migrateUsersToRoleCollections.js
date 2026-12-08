import dotenv from "dotenv";
import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { hostname } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROLE, ROLES } from "../constants/roles.js";
import {
  USER_ROLE_MIGRATION_LOCK_ID,
  USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION,
  USER_ROLE_MIGRATION_QUARANTINE_COLLECTION,
  USER_ROLE_MIGRATION_STATE_COLLECTION,
} from "../constants/userRoleMigration.js";
import {
  ADVISOR_ACTOR_ID,
  ADVISOR_NORMALIZATION_DOCUMENT_ID,
  canonicalBsonHash as hashCanonicalBson,
  CLONE_TEST_DATABASE,
  MISSING_STUDENT_ID,
  ORIGINAL_DATABASE,
  ORPHAN_QUARANTINE_SPECS,
  assertApprovedPartialMigrationPlan,
  assertPartialMigrationDatabase,
  assertPartialMigrationReady,
  decideIncompleteMigrationRerun,
  getMigrationTerminalStatus,
  loadQuarantineEntries,
  partitionQuarantinedEnrollmentActorUpdates,
  rollbackAdvisorNormalization,
  validateAllQuarantineEntries,
} from "./userRoleMigrationQuarantine.js";
import { ensureAccountAndIdentity as writeAccountAndIdentity } from "./userRoleMigrationAccounts.js";
import { createMigrationState } from "./userRoleMigrationState.js";
import connectDB from "../config/db.js";
import AdvisingPlan from "../models/AdvisingPlan.js";
import Admin from "../models/Admin.js";
import Advisor from "../models/Advisor.js";
import Alert from "../models/Alert.js";
import Attendance from "../models/Attendance.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Grade from "../models/Grade.js";
import Instructor from "../models/Instructor.js";
import Review from "../models/Review.js";
import Student from "../models/Student.js";
import User from "../models/User.js";
import UserIdentity from "../models/UserIdentity.js";

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
dotenv.config({ path: path.join(backendDir, ".env") });

const ROLE_MODELS = Object.freeze({
  [ROLE.STUDENT]: Student,
  [ROLE.ADVISOR]: Advisor,
  [ROLE.INSTRUCTOR]: Instructor,
  [ROLE.ADMIN]: Admin,
});
const ROLE_COLLECTIONS = Object.freeze(
  Object.fromEntries(
    Object.entries(ROLE_MODELS).map(([role, model]) => [role, model.collection])
  )
);
const MIGRATION_MODELS = Object.freeze([
  User,
  ...Object.values(ROLE_MODELS),
  UserIdentity,
  AdvisingPlan,
  Alert,
  Attendance,
  Course,
  Enrollment,
  Grade,
  Review,
]);
const CLONE_TEST_MODE = process.argv.includes("--clone-test");
const MIGRATION_DATABASE = CLONE_TEST_MODE
  ? CLONE_TEST_DATABASE
  : ORIGINAL_DATABASE;
const MIGRATION_STATE_ID = "split-users-v1";
const MIGRATION_SAFETY_VERSION = 3;
const MIGRATION_IN_PROGRESS_PHASES = new Set([
  "users",
  "courses",
  "enrollments",
  "verify",
]);
const ALLOWED_ACTORS = Object.freeze({
  course: new Set([ROLE.INSTRUCTOR, ROLE.ADVISOR]),
  enrollment: new Set([ROLE.STUDENT, ROLE.ADVISOR]),
});
const APPLY = process.argv.includes("--apply");
const CONFIRM_MAINTENANCE = process.argv.includes("--confirm-maintenance");
const IMPLEMENT_CLONE_QUARANTINE = process.argv.includes(
  "--implement-clone-quarantine"
);
const ROLLBACK_CLONE_NORMALIZATION = process.argv.includes(
  "--rollback-clone-normalization"
);
const UNKNOWN_ARGS = process.argv
  .slice(2)
  .filter(
    (arg) =>
      ![
        "--apply",
        "--confirm-maintenance",
        "--clone-test",
        "--implement-clone-quarantine",
        "--rollback-clone-normalization",
      ].includes(arg)
  );

const BSON_EJSON = mongoose.mongo.BSON.EJSON;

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

function bsonSerialize(value) {
  return BSON_EJSON.stringify(sortPlainObjectKeys(value), { relaxed: false });
}

function bsonDocumentsEqual(left, right) {
  return bsonSerialize(left) === bsonSerialize(right);
}

function canonicalBsonHash(document) {
  return hashCanonicalBson(document, BSON_EJSON);
}

function validateCloneTestUri(uri) {
  if (typeof uri !== "string" || uri.length === 0 || uri !== uri.trim()) {
    throw new Error(
      "Clone-only mode requires a valid MONGO_CLONE_TEST_URI; MONGO_URI is not used."
    );
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error(
      "Clone-only mode requires a valid MONGO_CLONE_TEST_URI; MONGO_URI is not used."
    );
  }

  if (
    !["mongodb:", "mongodb+srv:"].includes(parsed.protocol) ||
    !parsed.hostname ||
    parsed.hash
  ) {
    throw new Error(
      "Clone-only mode requires a valid MongoDB URI without a fragment."
    );
  }

  if (parsed.pathname.startsWith("//")) {
    throw new Error("Clone-only URI has an invalid database path.");
  }

  let uriDatabase;
  try {
    uriDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    throw new Error("Clone-only URI has an invalid database path.");
  }
  if (uriDatabase && uriDatabase !== CLONE_TEST_DATABASE) {
    throw new Error(
      `Clone-only mode refuses URI database "${uriDatabase}"; use only "${CLONE_TEST_DATABASE}" or omit the database path.`
    );
  }

  const authSources = [...parsed.searchParams.entries()]
    .filter(([name]) => name.toLowerCase() === "authsource")
    .map(([, value]) => value);
  if (
    authSources.some(
      (source) => source.toLowerCase() === ORIGINAL_DATABASE
    )
  ) {
    throw new Error(
      'Clone-only mode refuses authSource "test" to prevent authentication against the original database.'
    );
  }
}

function assertMigrationDatabase() {
  const connection = mongoose.connection;
  const actualDatabase =
    connection.db?.databaseName || connection.name || "none";

  if (
    CLONE_TEST_MODE &&
    (connection.name === ORIGINAL_DATABASE ||
      actualDatabase === ORIGINAL_DATABASE)
  ) {
    throw new Error(
      'Clone-only mode refuses to connect to or modify the original "test" database.'
    );
  }
  if (
    connection.readyState !== 1 ||
    connection.name !== MIGRATION_DATABASE ||
    actualDatabase !== MIGRATION_DATABASE
  ) {
    throw new Error(
      `Refusing to migrate: expected database "${MIGRATION_DATABASE}", connected to "${actualDatabase}".`
    );
  }

  const disconnectedModels = MIGRATION_MODELS.filter(
    (Model) => Model.db !== connection
  );
  if (disconnectedModels.length > 0) {
    throw new Error(
      `Refusing to migrate: model connections differ from the selected "${MIGRATION_DATABASE}" database.`
    );
  }
}

function objectIdKey(value) {
  if (
    !value ||
    typeof value !== "object" ||
    value._bsontype !== "ObjectId" ||
    typeof value.toHexString !== "function"
  ) {
    return null;
  }
  return value.toHexString();
}

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

function normalizeForFingerprint(value) {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return { $date: value.toISOString() };
  if (Buffer.isBuffer(value)) return { $binary: value.toString("base64") };
  if (Array.isArray(value)) return value.map(normalizeForFingerprint);
  if (value._bsontype) {
    return {
      $bsonType: value._bsontype,
      value: normalizeForFingerprint(
        typeof value.toJSON === "function" ? value.toJSON() : value.toString()
      ),
    };
  }
  if (value instanceof RegExp) {
    return { $regex: value.source, $options: value.flags };
  }

  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, normalizeForFingerprint(value[key])])
  );
}

function fingerprintSourceUsers(users) {
  const hash = createHash("sha256");
  const orderedUsers = [...users].sort((a, b) =>
    String(a._id).localeCompare(String(b._id))
  );
  for (const user of orderedUsers) {
    hash.update(JSON.stringify(normalizeForFingerprint(user)));
    hash.update("\n");
  }
  return hash.digest("hex");
}

function validateSourceUsers(users) {
  const errors = [];
  const emailOwners = new Map();
  const studentIdOwners = new Map();
  const ids = new Set();
  const roleById = new Map();

  for (const user of users) {
    const userId = String(user._id);
    const userObjectId = objectIdKey(user._id);
    const email =
      typeof user.email === "string" ? user.email.trim().toLowerCase() : "";

    if (!userObjectId || !ROLES.includes(user.role)) {
      errors.push(
        `User ${userId} must have an ObjectId and a supported role.`
      );
      continue;
    }
    if (!email) {
      errors.push(`User ${userId} has no email address.`);
    } else if (emailOwners.has(email)) {
      errors.push(
        `Email ${email} is shared by source user IDs ${emailOwners.get(email)} and ${userId}.`
      );
    } else {
      emailOwners.set(email, userId);
    }
    if (user.role === ROLE.STUDENT && typeof user.studentId === "string") {
      const studentId = user.studentId.trim();
      if (studentIdOwners.has(studentId)) {
        errors.push(
          `Student ID ${studentId} is shared by source user IDs ${studentIdOwners.get(studentId)} and ${userId}.`
        );
      } else {
        studentIdOwners.set(studentId, userId);
      }
    }
    if (ids.has(userId)) {
      errors.push(`Source user ID ${userId} appears more than once.`);
    }
    ids.add(userId);
    roleById.set(userObjectId, user.role);
  }

  return { errors, roleById };
}

function referencedRole(id, sourceRoleById, targetRoleIds) {
  const key = objectIdKey(id);
  if (!key) return { key: null, role: null, roles: [] };

  const roles = new Set();
  const sourceRole = sourceRoleById.get(key);
  if (sourceRole) roles.add(sourceRole);
  for (const role of ROLES) {
    if (targetRoleIds.get(role)?.has(key)) roles.add(role);
  }
  return {
    key,
    role: roles.size === 1 ? [...roles][0] : null,
    roles: [...roles],
  };
}

function checkUserReference({
  document,
  collectionName,
  field,
  id,
  required = false,
  expectedRole,
  allowedRoles,
  modelName,
  sourceRoleById,
  targetRoleIds,
  requireTargetAccounts,
  errors,
}) {
  if (id == null) {
    if (required) {
      errors.push(`${collectionName} ${document._id} is missing required ${field}.`);
    }
    return null;
  }

  const resolved = referencedRole(id, sourceRoleById, targetRoleIds);
  if (!resolved.key) {
    errors.push(`${collectionName} ${document._id} has a non-ObjectId ${field} reference.`);
    return null;
  }
  if (resolved.roles.length === 0) {
    errors.push(
      `${collectionName} ${document._id} has orphaned ${field} reference ${id}.`
    );
    return null;
  }
  if (resolved.roles.length > 1) {
    errors.push(
      `${collectionName} ${document._id} has ambiguous ${field} reference ${id} across roles ${resolved.roles.join(", ")}.`
    );
    return null;
  }

  const role = resolved.role;
  if (expectedRole && role !== expectedRole) {
    errors.push(
      `${collectionName} ${document._id} ${field} points to ${role}, expected ${expectedRole}.`
    );
  }
  if (allowedRoles && !allowedRoles.has(role)) {
    errors.push(
      `${collectionName} ${document._id} ${field} points to disallowed role ${role}.`
    );
  }
  if (modelName && modelName !== role) {
    errors.push(
      `${collectionName} ${document._id} ${field} discriminator ${modelName} conflicts with account role ${role}.`
    );
  }
  if (
    requireTargetAccounts &&
    (expectedRole || role) &&
    !targetRoleIds.get(expectedRole || role)?.has(resolved.key)
  ) {
    errors.push(
      `${collectionName} ${document._id} ${field} references ${role} account ${id}, which is absent from its role collection.`
    );
  }
  return role;
}

function planActorModelUpdates(
  documents,
  sourceRoleById,
  targetRoleIds,
  actorType,
  field,
  modelField,
  requireTargetAccounts
) {
  const allowedRoles = ALLOWED_ACTORS[actorType];
  const updates = [];
  const errors = [];

  for (const document of documents) {
    const actorId = document[field];
    if (actorId == null) {
      if (document[modelField] != null) {
        errors.push(
          `${actorType} ${document._id} has ${modelField} without a ${field} reference.`
        );
      }
      continue;
    }

    const existingRole = document[modelField];
    const role = checkUserReference({
      document,
      collectionName: actorType,
      field,
      id: actorId,
      allowedRoles,
      modelName: existingRole,
      sourceRoleById,
      targetRoleIds,
      requireTargetAccounts,
      errors,
    });
    const modelName = role || existingRole;
    if (!modelName || !allowedRoles.has(modelName)) {
      if (actorId != null) {
        errors.push(
          `${actorType} ${document._id} has no resolvable ${modelField}.`
        );
      }
    } else if (existingRole !== modelName) {
      updates.push({ _id: document._id, modelName });
    }
  }

  return { updates, errors };
}

function auditUserReferences({
  courses,
  enrollments,
  grades,
  attendances,
  alerts,
  reviews,
  advisingPlans,
  sourceRoleById,
  targetRoleIds,
  requireTargetAccounts,
  quarantineEntries = [],
}) {
  const errors = [];
  const quarantinedReferences = [];
  const quarantineByKey = new Map(
    quarantineEntries.map((entry) => [
      quarantineMapKey(
        entry.collectionName,
        entry.documentId,
        entry.referenceField,
        entry.missingReferenceId
      ),
      entry,
    ])
  );
  const directReferences = [
    { records: courses, collectionName: "courses", field: "instructorId", role: ROLE.INSTRUCTOR },
    { records: enrollments, collectionName: "enrollments", field: "student", role: ROLE.STUDENT, required: true },
    { records: grades, collectionName: "grades", field: "student", role: ROLE.STUDENT, required: true },
    { records: grades, collectionName: "grades", field: "gradedBy", role: ROLE.INSTRUCTOR },
    { records: attendances, collectionName: "attendances", field: "student", role: ROLE.STUDENT, required: true },
    { records: attendances, collectionName: "attendance", field: "recordedBy", role: ROLE.INSTRUCTOR },
    { records: alerts, collectionName: "alerts", field: "student", role: ROLE.STUDENT, required: true },
    { records: alerts, collectionName: "alerts", field: "assignedAdvisor", role: ROLE.ADVISOR },
    { records: alerts, collectionName: "alerts", field: "reviewedBy", role: ROLE.ADVISOR },
    { records: reviews, collectionName: "reviews", field: "student", role: ROLE.STUDENT, required: true },
    { records: advisingPlans, collectionName: "advising plans", field: "student", role: ROLE.STUDENT, required: true },
  ];

  for (const reference of directReferences) {
    for (const document of reference.records) {
      const quarantineKeyForReference = quarantineMapKey(
        reference.collectionName,
        String(document._id),
        reference.field,
        String(document[reference.field] ?? "")
      );
      if (quarantineByKey.has(quarantineKeyForReference)) {
        quarantinedReferences.push({
          collectionName: reference.collectionName,
          documentId: String(document._id),
          field: reference.field,
          referenceId: String(document[reference.field]),
          status: "quarantined",
        });
        continue;
      }
      checkUserReference({
        ...reference,
        document,
        id: document[reference.field],
        expectedRole: reference.role,
        sourceRoleById,
        targetRoleIds,
        requireTargetAccounts,
        errors,
      });
    }
  }

  const courseActors = planActorModelUpdates(
    courses,
    sourceRoleById,
    targetRoleIds,
    "course",
    "createdBy",
    "createdByModel",
    requireTargetAccounts
  );
  const enrollmentActors = planActorModelUpdates(
    enrollments,
    sourceRoleById,
    targetRoleIds,
    "enrollment",
    "enrolledBy",
    "enrolledByModel",
    requireTargetAccounts
  );
  errors.push(...courseActors.errors, ...enrollmentActors.errors);
  const {
    safeUpdates: enrollmentActorUpdates,
    deferred: deferredEnrollmentActorUpdates,
  } = partitionQuarantinedEnrollmentActorUpdates(
    enrollmentActors.updates,
    quarantinedReferences
  );

  for (const document of alerts) {
    if (document.actions == null) continue;
    if (!Array.isArray(document.actions)) {
      errors.push(`alerts ${document._id} has a non-array actions field.`);
      continue;
    }
    document.actions.forEach((action, index) => {
      checkUserReference({
        document,
        collectionName: "alerts",
        field: `actions[${index}].recordedBy`,
        id: action?.recordedBy,
        expectedRole: ROLE.ADVISOR,
        sourceRoleById,
        targetRoleIds,
        requireTargetAccounts,
        errors,
      });
    });
  }

  return {
    courseActorUpdates: courseActors.updates,
    enrollmentActorUpdates,
    deferredEnrollmentActorUpdates,
    errors,
    quarantinedReferences,
  };
}

async function buildMigrationPlan({
  session = null,
  requireTargetAccounts = false,
} = {}) {
  assertMigrationDatabase();
  const db = mongoose.connection.db;

  const options = sessionOptions(session);
  const sourceUsers = await User.collection.find({}, options).toArray();
  const { errors: sourceErrors, roleById } = validateSourceUsers(sourceUsers);
  if (sourceErrors.length > 0) {
    throw new Error(`Source validation failed:\n- ${sourceErrors.join("\n- ")}`);
  }

  const plans = [];
  const conflicts = [];
  const byRole = new Map(ROLES.map((role) => [role, []]));
  const sourceByEmail = new Map();
  for (const user of sourceUsers) byRole.get(user.role).push(user);
  for (const user of sourceUsers) {
    sourceByEmail.set(user.email.trim().toLowerCase(), user);
  }

  const targetAccountsByRole = new Map();
  const targetEmailOwners = new Map();
  const targetIdOwners = new Map();
  const targetStudentIdOwners = new Map();
  for (const role of ROLES) {
    const users = byRole.get(role);
    const targetCollection = ROLE_MODELS[role].collection;
    const allTargetAccounts = await targetCollection.find({}, options).toArray();
    targetAccountsByRole.set(role, allTargetAccounts);
    const existing = users.length
      ? await targetCollection
          .find({ _id: { $in: users.map((user) => user._id) } }, options)
          .toArray()
      : [];
    const existingById = new Map(existing.map((user) => [String(user._id), user]));

    for (const targetUser of allTargetAccounts) {
      if (targetUser.role !== role) {
        conflicts.push(
          `${role} target account ${targetUser._id} contains role ${targetUser.role}.`
        );
      }

      const idOwner = targetIdOwners.get(String(targetUser._id));
      if (idOwner && idOwner !== role) {
        conflicts.push(
          `Target account ID ${targetUser._id} appears in both ${idOwner} and ${role} collections.`
        );
      } else {
        targetIdOwners.set(String(targetUser._id), role);
      }

      const email =
        typeof targetUser.email === "string"
          ? targetUser.email.trim().toLowerCase()
          : "";
      if (!email) {
        conflicts.push(
          `${role} target account ${targetUser._id} has no email address.`
        );
        continue;
      }

      const owner = targetEmailOwners.get(email);
      if (
        owner &&
        (owner.role !== role ||
          String(owner.userId) !== String(targetUser._id))
      ) {
        conflicts.push(
          `Target role collections contain duplicate email ${email}.`
        );
      } else {
        targetEmailOwners.set(email, { role, userId: targetUser._id });
      }

      if (role === ROLE.STUDENT && typeof targetUser.studentId === "string") {
        const studentId = targetUser.studentId.trim();
        const studentOwner = targetStudentIdOwners.get(studentId);
        if (
          studentOwner &&
          String(studentOwner) !== String(targetUser._id)
        ) {
          conflicts.push(`Student target collection contains duplicate ID ${studentId}.`);
        } else {
          targetStudentIdOwners.set(studentId, targetUser._id);
        }
      }
    }

    for (const user of users) {
      const current = existingById.get(String(user._id));
      if (current && current.role !== role) {
        conflicts.push(
          `${role} target account ${user._id} contains a conflicting role value.`
        );
      }
      if (current && !bsonDocumentsEqual(current, user)) {
        conflicts.push(
          `${role} target account ${user._id} differs from its legacy source document.`
        );
      }
      plans.push({
        role,
        user,
        targetUser: current || null,
        exists: Boolean(current),
      });
    }
  }

  const targetRoleIds = new Map(
    ROLES.map((role) => [
      role,
      new Set(
        targetAccountsByRole
          .get(role)
          .map((account) => objectIdKey(account._id))
          .filter(Boolean)
      ),
    ])
  );

  for (const user of sourceUsers) {
    const targetIdOwner = targetIdOwners.get(String(user._id));
    if (targetIdOwner && targetIdOwner !== user.role) {
      conflicts.push(
        `Source account ID ${user._id} exists in the wrong ${targetIdOwner} collection.`
      );
    }

    const owner = targetEmailOwners.get(user.email.trim().toLowerCase());
    if (
      owner &&
      (owner.role !== user.role || String(owner.userId) !== String(user._id))
    ) {
      conflicts.push(
        `Target account for ${user.email} does not match source role or ID.`
      );
    }

    if (user.role === ROLE.STUDENT && typeof user.studentId === "string") {
      const studentId = user.studentId.trim();
      const targetOwner = targetStudentIdOwners.get(studentId);
      if (targetOwner && String(targetOwner) !== String(user._id)) {
        conflicts.push(
          `Target Student ID ${studentId} belongs to a different account.`
        );
      }
    }
  }

  const identities = await UserIdentity.collection.find({}, options).toArray();
  const identityByEmail = new Map();
  const identityAccounts = new Map();
  for (const identity of identities) {
    if (typeof identity.email !== "string" || identity.email.trim() === "") {
      conflicts.push(`Email registry entry ${identity._id} has no email address.`);
      continue;
    }

    const email = String(identity.email).trim().toLowerCase();
    if (identity.email !== email) {
      conflicts.push(`Email registry entry ${identity._id} is not normalized.`);
    }
    const existing = identityByEmail.get(email);
    if (existing) {
      conflicts.push(`Email registry contains duplicate normalized email ${email}.`);
    } else {
      identityByEmail.set(email, identity);
    }

    const accountKey = `${identity.role}:${identity.userId}`;
    if (identityAccounts.has(accountKey)) {
      conflicts.push(
        `Email registry contains more than one entry for ${accountKey}.`
      );
    } else {
      identityAccounts.set(accountKey, identity);
    }
    if (!ROLES.includes(identity.role) || !["active", "pending"].includes(identity.status)) {
      conflicts.push(`Email registry entry for ${email} has an invalid role or status.`);
    }
    if (!objectIdKey(identity.userId)) {
      conflicts.push(
        `Email registry entry for ${email} has a non-ObjectId account reference.`
      );
    }
  }

  for (const plan of plans) {
    const { role, user, targetUser } = plan;
    const sourceEmail = user.email.trim().toLowerCase();
    const targetEmail = targetUser
      ? String(targetUser.email).trim().toLowerCase()
      : sourceEmail;
    const existing = identityByEmail.get(targetEmail);
    if (
      targetUser &&
      targetEmail !== sourceEmail &&
      (!existing ||
        existing.role !== role ||
        String(existing.userId) !== String(user._id))
    ) {
      conflicts.push(
        `Existing ${role} account ${user._id} has a changed email without a matching identity registry entry.`
      );
    }

    plan.email = targetEmail;
    if (
      existing &&
      (existing.role !== role ||
        String(existing.userId) !== String(user._id) ||
        existing.email !== targetEmail ||
        !["active", "pending"].includes(existing.status))
    ) {
      conflicts.push(
        `Email registry entry for ${targetEmail} belongs to a different or invalid account.`
      );
    }
  }

  for (const [role, targetAccounts] of targetAccountsByRole) {
    for (const targetUser of targetAccounts) {
      const email = String(targetUser.email).trim().toLowerCase();
      const identity = identityByEmail.get(email);
      const sourceUser = sourceByEmail.get(email);
      const isSourceCopy =
        sourceUser &&
        sourceUser.role === role &&
        String(sourceUser._id) === String(targetUser._id);
      if (
        !identity &&
        !isSourceCopy
      ) {
        conflicts.push(
          `${role} target account ${targetUser._id} has no email registry entry.`
        );
      } else if (
        identity &&
        (identity.role !== role ||
          String(identity.userId) !== String(targetUser._id))
      ) {
        conflicts.push(
          `Email registry entry for ${email} does not match its ${role} account.`
        );
      }
    }
  }

  const planByAccount = new Map(
    plans.map((plan) => [`${plan.role}:${plan.user._id}`, plan])
  );
  for (const identity of identities) {
    const email = String(identity.email).trim().toLowerCase();
    const sourceUser = sourceByEmail.get(email);
    const targetOwner = targetEmailOwners.get(email);
    const sourcePlan = sourceUser
      ? planByAccount.get(`${sourceUser.role}:${sourceUser._id}`)
      : null;
    if (
      sourcePlan &&
      (sourcePlan.email !== email ||
        identity.role !== sourcePlan.role ||
        String(identity.userId) !== String(sourcePlan.user._id))
    ) {
      conflicts.push(
        `Email registry entry for ${email} is stale or mismatched for source account ${sourcePlan.user._id}.`
      );
    }
    if (
      !sourceUser &&
      (!targetOwner ||
        targetOwner.role !== identity.role ||
        String(targetOwner.userId) !== String(identity.userId))
    ) {
      conflicts.push(
        `Email registry entry for ${email} does not match a role-specific account.`
      );
    }
  }

  const [courses, enrollments, grades, attendances, alerts, reviews, advisingPlans] =
    await Promise.all([
    Course.collection.find({}, options).toArray(),
    Enrollment.collection.find({}, options).toArray(),
    Grade.collection.find({}, options).toArray(),
    Attendance.collection.find({}, options).toArray(),
    Alert.collection.find({}, options).toArray(),
    Review.collection.find({}, options).toArray(),
    AdvisingPlan.collection.find({}, options).toArray(),
  ]);
  const quarantineEntries = CLONE_TEST_MODE
    ? await loadQuarantineEntries(db)
    : [];
  if (CLONE_TEST_MODE) {
    await validateQuarantineEntries(db, quarantineEntries);
  }
  const referenceAudit = auditUserReferences({
    courses,
    enrollments,
    grades,
    attendances,
    alerts,
    reviews,
    advisingPlans,
    sourceRoleById: roleById,
    targetRoleIds,
    requireTargetAccounts,
    quarantineEntries,
  });
  conflicts.push(...referenceAudit.errors);

  return {
    sourceUsers: sourceUsers.length,
    sourceFingerprint: fingerprintSourceUsers(sourceUsers),
    existingRoleAccountCount: [...targetAccountsByRole.values()].reduce(
      (count, accounts) => count + accounts.length,
      0
    ),
    registryEntryCount: identities.length,
    inserts: plans.filter((plan) => !plan.exists).length,
    alreadyCopied: plans.filter((plan) => plan.exists).length,
    identitiesToInsert: plans.filter(({ email }) => !identityByEmail.has(email))
      .length,
    identitiesToActivate: plans.filter(
      ({ email }) => identityByEmail.get(email)?.status === "pending"
    ).length,
    courseActorUpdates: referenceAudit.courseActorUpdates,
    enrollmentActorUpdates: referenceAudit.enrollmentActorUpdates,
    deferredEnrollmentActorUpdates:
      referenceAudit.deferredEnrollmentActorUpdates,
    quarantinedReferences: referenceAudit.quarantinedReferences,
    validatedQuarantineEntryCount: quarantineEntries.length,
    fullReferentialIntegrity:
      referenceAudit.quarantinedReferences.length === 0 &&
      conflicts.length === 0 &&
      referenceAudit.errors.length === 0,
    conflicts,
    plans,
    identityByEmail,
  };
}

function assertNoConflicts(plan) {
  if (plan.conflicts.length > 0) {
    throw new Error(`Migration conflicts found:\n- ${plan.conflicts.join("\n- ")}`);
  }
}

function assertSourceMatchesState(plan, state) {
  if (
    plan.sourceFingerprint !== state.sourceFingerprint ||
    plan.sourceUsers !== state.sourceUserCount
  ) {
    throw new Error(
      "The legacy users collection changed after this migration started. No changes were applied; investigate before resuming."
    );
  }
}

function assertCompleteMigration(plan, state) {
  assertSourceMatchesState(plan, state);
  const problems = [...plan.conflicts];
  if (plan.quarantinedReferences.length > 0) {
    problems.push(
      `${plan.quarantinedReferences.length} reference(s) remain quarantined; full referential integrity is unresolved.`
    );
  }
  if (plan.inserts !== 0) {
    problems.push(`${plan.inserts} source account(s) are missing from role collections.`);
  }
  if (plan.identitiesToInsert !== 0) {
    problems.push(`${plan.identitiesToInsert} account identity(ies) are missing.`);
  }
  if (plan.identitiesToActivate !== 0) {
    problems.push(`${plan.identitiesToActivate} account identity(ies) remain pending.`);
  }
  if (plan.courseActorUpdates.length !== 0) {
    problems.push(`${plan.courseActorUpdates.length} course actor reference(s) are untagged.`);
  }
  if (plan.enrollmentActorUpdates.length !== 0) {
    problems.push(
      `${plan.enrollmentActorUpdates.length} enrollment actor reference(s) are untagged.`
    );
  }
  if (problems.length > 0) {
    throw new Error(
      `Migration reconciliation failed; no repair or reinsertion was attempted:\n- ${problems.join("\n- ")}`
    );
  }
}

function isTransactionUnsupported(error) {
  return (
    [20, 263].includes(error.code) ||
    ["IllegalOperation", "OperationNotSupportedInTransaction"].includes(
      error.codeName
    ) ||
    /transactions? (are|is) not supported|transaction numbers are only allowed|not running with --replSet|transactions? are only allowed on/i.test(
      error.message || ""
    )
  );
}

async function detectTransactionSupport(db) {
  let hello;
  try {
    hello = await db.admin().command({ hello: 1 });
  } catch (error) {
    if (error.code !== 59 && error.codeName !== "CommandNotFound") throw error;
    hello = await db.admin().command({ isMaster: 1 });
  }
  if (!hello.setName && hello.msg !== "isdbgrid") return false;

  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await User.collection.findOne({}, { session });
    await session.abortTransaction();
    return true;
  } catch (error) {
    try {
      await session.abortTransaction();
    } catch {
      // The transaction may not have started on deployments that do not support it.
    }
    if (isTransactionUnsupported(error)) return false;
    throw error;
  } finally {
    await session.endSession();
  }
}

async function runWriteUnit(useTransactions, operation, verifyLock) {
  if (!useTransactions) {
    await verifyLock(null);
    const result = await operation(null);
    await verifyLock(null);
    return result;
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await verifyLock(session);
    const result = await operation(session);
    await verifyLock(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    try {
      await session.abortTransaction();
    } catch (abortError) {
      error.abortTransactionError = abortError;
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

function sessionOptions(session) {
  return session ? { session } : {};
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

async function acquireMigrationLock(stateCollection) {
  const lock = {
    _id: USER_ROLE_MIGRATION_LOCK_ID,
    ownerId: randomUUID(),
    hostname: hostname(),
    pid: process.pid,
    acquiredAt: new Date(),
  };

  try {
    await stateCollection.insertOne(lock);
    return lock;
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const existing = await stateCollection.findOne({
    _id: USER_ROLE_MIGRATION_LOCK_ID,
  });
  if (!existing) {
    try {
      await stateCollection.insertOne(lock);
      return lock;
    } catch (error) {
      if (error.code === 11000) {
        throw new Error("Another migration process acquired the run lock.");
      }
      throw error;
    }
  }
  if (existing.hostname !== hostname()) {
    throw new Error(
      `Migration lock belongs to host ${existing.hostname}; recover it on that host after verifying its process has stopped.`
    );
  }
  if (isProcessAlive(existing.pid)) {
    throw new Error(
      `Migration is already running under process ${existing.pid} on ${existing.hostname}.`
    );
  }

  const staleLock = await stateCollection.deleteOne({
    _id: USER_ROLE_MIGRATION_LOCK_ID,
    ownerId: existing.ownerId,
    hostname: existing.hostname,
    pid: existing.pid,
  });
  if (staleLock.deletedCount !== 1) {
    throw new Error("Stale migration lock changed while recovery was attempted.");
  }

  try {
    await stateCollection.insertOne(lock);
    return lock;
  } catch (error) {
    if (error.code === 11000) {
      throw new Error("Another migration process acquired the run lock.");
    }
    throw error;
  }
}

async function assertMigrationLock(stateCollection, lock, session = null) {
  const existing = await stateCollection.findOne(
    { _id: USER_ROLE_MIGRATION_LOCK_ID, ownerId: lock.ownerId },
    sessionOptions(session)
  );
  if (!existing) {
    throw new Error("Migration run lock was lost; refusing further writes.");
  }
}

async function releaseMigrationLock(stateCollection, lock) {
  const result = await stateCollection.deleteOne({
    _id: USER_ROLE_MIGRATION_LOCK_ID,
    ownerId: lock.ownerId,
  });
  if (result.deletedCount !== 1) {
    throw new Error("Migration run lock could not be released by its owner.");
  }
}

async function checkpointState(stateCollection, state, fields, session) {
  const result = await stateCollection.updateOne(
    {
      _id: MIGRATION_STATE_ID,
      status: "in_progress",
      sourceFingerprint: state.sourceFingerprint,
    },
    { $set: { ...fields, updatedAt: new Date() } },
    sessionOptions(session)
  );
  if (result.matchedCount !== 1) {
    throw new Error("Migration checkpoint could not be saved; migration is not complete.");
  }
  Object.assign(state, fields);
}

async function ensureAccountAndIdentity(plan, session) {
  await writeAccountAndIdentity(plan, {
    roleCollections: ROLE_COLLECTIONS,
    identityCollection: UserIdentity.collection,
    session,
    documentsEqual: bsonDocumentsEqual,
  });
}

async function applyActorTag(collection, field, modelField, update, session) {
  const options = sessionOptions(session);
  const document = await collection.findOne({ _id: update._id }, options);
  if (!document) {
    throw new Error(`Referenced record ${update._id} disappeared during migration.`);
  }
  if (document[modelField] && document[modelField] !== update.modelName) {
    throw new Error(
      `Record ${update._id} has a conflicting ${modelField}; refusing to overwrite it.`
    );
  }

  if (document[field] == null) {
    throw new Error(`Record ${update._id} no longer has the expected ${field} reference.`);
  }
  if (document[modelField] !== update.modelName) {
    const result = await collection.updateOne(
      { _id: update._id },
      { $set: { [modelField]: update.modelName } },
      options
    );
    if (result.matchedCount !== 1) {
      throw new Error(`Could not tag reference on record ${update._id}.`);
    }
  }

  const verified = await collection.findOne({ _id: update._id }, options);
  if (!verified || verified[modelField] !== update.modelName) {
    throw new Error(`Reference tag verification failed for record ${update._id}.`);
  }
}

async function advancePhase(stateCollection, state, phase, lock) {
  await assertMigrationLock(stateCollection, lock);
  const fields = { phase, updatedAt: new Date() };
  if (phase === "courses") fields.lastCourseId = null;
  if (phase === "enrollments") fields.lastEnrollmentId = null;
  if (phase === "verify") {
    fields.lastCourseId = null;
    fields.lastEnrollmentId = null;
  }
  const result = await stateCollection.updateOne(
    {
      _id: MIGRATION_STATE_ID,
      status: "in_progress",
      sourceFingerprint: state.sourceFingerprint,
    },
    { $set: fields }
  );
  if (result.matchedCount !== 1) {
    throw new Error(`Could not advance migration checkpoint to ${phase}.`);
  }
  Object.assign(state, fields);
  await assertMigrationLock(stateCollection, lock);
}

async function markCurrentUser(stateCollection, state, userId, lock) {
  await assertMigrationLock(stateCollection, lock);
  const result = await stateCollection.updateOne(
    {
      _id: MIGRATION_STATE_ID,
      safetyVersion: MIGRATION_SAFETY_VERSION,
      status: "in_progress",
      phase: "users",
      sourceFingerprint: state.sourceFingerprint,
      currentUserId: null,
    },
    { $set: { currentUserId: userId, updatedAt: new Date() } }
  );
  if (result.matchedCount !== 1) {
    throw new Error(
      `Could not persist the start marker for account ${userId}; refusing an ambiguous retry.`
    );
  }
  state.currentUserId = userId;
  await assertMigrationLock(stateCollection, lock);
}

function assertRecoverableUserProgress(plan, state) {
  const orderedPlans = [...plan.plans].sort((a, b) =>
    String(a.user._id).localeCompare(String(b.user._id))
  );
  const nextPlan = orderedPlans.find(
    ({ user }) =>
      !state.lastUserId ||
      String(user._id).localeCompare(state.lastUserId) > 0
  );

  if (state.currentUserId && !nextPlan) {
    throw new Error(
      "Migration state names an in-progress account after all source accounts were checkpointed."
    );
  }
  if (
    state.currentUserId &&
    String(nextPlan.user._id) !== state.currentUserId
  ) {
    throw new Error(
      "Migration state has an ambiguous in-progress account marker; refusing to continue."
    );
  }

  for (const accountPlan of orderedPlans) {
    const userId = String(accountPlan.user._id);
    const checkpointed =
      state.lastUserId && userId.localeCompare(state.lastUserId) <= 0;
    const isInProgress = state.currentUserId === userId;
    if (checkpointed && !accountPlan.exists) {
      throw new Error(
        `Checkpointed account ${userId} is missing from its role collection; refusing to recreate a deleted account.`
      );
    }
    if (!checkpointed && accountPlan.exists && !isInProgress) {
      throw new Error(
        `Uncheckpointed account ${userId} exists without an in-progress receipt; refusing an ambiguous migration state.`
      );
    }
    if (isInProgress && !accountPlan.exists) {
      throw new Error(
        `Account ${userId} has an in-progress receipt but is missing from its role collection; unable to distinguish interruption from deletion.`
      );
    }
  }
  return orderedPlans;
}

async function applyMigration(plan, state, stateCollection, useTransactions, lock) {
  if (state.phase === "users") {
    const orderedPlans = assertRecoverableUserProgress(plan, state);
    for (const accountPlan of orderedPlans) {
      const userId = String(accountPlan.user._id);
      if (state.lastUserId && userId.localeCompare(state.lastUserId) <= 0) {
        continue;
      }
      if (!useTransactions && state.currentUserId !== userId) {
        await markCurrentUser(stateCollection, state, userId, lock);
      }
      await runWriteUnit(useTransactions, async (session) => {
        await ensureAccountAndIdentity(accountPlan, session);
        await checkpointState(
          stateCollection,
          state,
          { lastUserId: userId, currentUserId: null },
          session
        );
      }, (session) => assertMigrationLock(stateCollection, lock, session));
      state.lastUserId = userId;
      state.currentUserId = null;
    }
    await advancePhase(stateCollection, state, "courses", lock);
  }

  if (state.phase === "courses") {
    const orderedUpdates = [...plan.courseActorUpdates].sort((a, b) =>
      String(a._id).localeCompare(String(b._id))
    );
    for (const update of orderedUpdates) {
      const id = String(update._id);
      if (state.lastCourseId && id.localeCompare(state.lastCourseId) <= 0) {
        continue;
      }
      await runWriteUnit(useTransactions, async (session) => {
        await applyActorTag(
          Course.collection,
          "createdBy",
          "createdByModel",
          update,
          session
        );
        await checkpointState(
          stateCollection,
          state,
          { lastCourseId: id },
          session
        );
      }, (session) => assertMigrationLock(stateCollection, lock, session));
      state.lastCourseId = id;
    }
    await advancePhase(stateCollection, state, "enrollments", lock);
  }

  if (state.phase === "enrollments") {
    const orderedUpdates = [...plan.enrollmentActorUpdates].sort((a, b) =>
      String(a._id).localeCompare(String(b._id))
    );
    for (const update of orderedUpdates) {
      const id = String(update._id);
      if (
        state.lastEnrollmentId &&
        id.localeCompare(state.lastEnrollmentId) <= 0
      ) {
        continue;
      }
      await runWriteUnit(useTransactions, async (session) => {
        await applyActorTag(
          Enrollment.collection,
          "enrolledBy",
          "enrolledByModel",
          update,
          session
        );
        await checkpointState(
          stateCollection,
          state,
          { lastEnrollmentId: id },
          session
        );
      }, (session) => assertMigrationLock(stateCollection, lock, session));
      state.lastEnrollmentId = id;
    }
    await advancePhase(stateCollection, state, "verify", lock);
  }

  if (state.phase !== "verify") {
    throw new Error(`Invalid migration phase: ${state.phase}`);
  }

  await finalizeMigration(state, stateCollection, useTransactions, lock);
}

async function finalizeMigration(state, stateCollection, useTransactions, lock) {
  const finalize = async (session) => {
    await assertMigrationLock(stateCollection, lock, session);
    const verifiedPlan = await buildMigrationPlan({
      session,
      requireTargetAccounts: true,
    });
    assertNoConflicts(verifiedPlan);
    const hasQuarantines = verifiedPlan.quarantinedReferences.length > 0;
    if (hasQuarantines) {
      assertPartialMigrationDatabase({
        cloneTestMode: CLONE_TEST_MODE,
        db: mongoose.connection.db,
      });
      assertPartialMigrationReady(verifiedPlan);
    } else {
      assertCompleteMigration(verifiedPlan, state);
    }

    const finalizedAt = new Date();
    const terminalStatus = getMigrationTerminalStatus(verifiedPlan);
    const result = await stateCollection.updateOne(
      {
        _id: MIGRATION_STATE_ID,
        status: "in_progress",
        phase: "verify",
        sourceFingerprint: state.sourceFingerprint,
      },
      {
        $set: {
          status: terminalStatus,
          phase: terminalStatus,
          ...(hasQuarantines
            ? {
                incompleteAt: finalizedAt,
                quarantinedReferenceCount:
                  verifiedPlan.quarantinedReferences.length,
                fullReferentialIntegrity: false,
              }
            : { completedAt: finalizedAt }),
          updatedAt: finalizedAt,
        },
      },
      sessionOptions(session)
    );
    if (result.matchedCount !== 1) {
      throw new Error(
        "Final completion checkpoint was not saved; migration is not complete."
      );
    }
    const finalState = await stateCollection.findOne(
      { _id: MIGRATION_STATE_ID },
      sessionOptions(session)
    );
    if (
      !finalState ||
      finalState.status !== terminalStatus ||
      finalState.phase !== terminalStatus ||
      (hasQuarantines && finalState.fullReferentialIntegrity !== false)
    ) {
      throw new Error("Final migration state marker could not be verified.");
    }
  };

  if (useTransactions) {
    await runWriteUnit(
      true,
      finalize,
      (session) => assertMigrationLock(stateCollection, lock, session)
    );
    return;
  }

  await assertMigrationLock(stateCollection, lock);
  await finalize(null);
  await assertMigrationLock(stateCollection, lock);
}

async function ensureCollectionExists(db, collectionName) {
  try {
    await db.createCollection(collectionName);
  } catch (error) {
    if (error.code !== 48 && error.codeName !== "NamespaceExists") throw error;
  }
}

async function initializeApplyCollections(db) {
  for (const Model of [...Object.values(ROLE_MODELS), UserIdentity]) {
    await ensureCollectionExists(db, Model.collection.collectionName);
    await Model.createIndexes();
  }
  await ensureCollectionExists(db, USER_ROLE_MIGRATION_STATE_COLLECTION);
}

function quarantineKey(spec) {
  return `${spec.collectionName}:${spec.documentId}`;
}

function quarantineMapKey(collectionName, documentId, field, referenceId) {
  return `${collectionName}:${documentId}:${field}:${referenceId}`;
}

function extractObjectIdHex(value) {
  if (objectIdKey(value)) return objectIdKey(value);
  if (
    value &&
    typeof value === "object" &&
    typeof value.$oid === "string"
  ) {
    return /^[0-9a-fA-F]{24}$/.test(value.$oid) ? value.$oid : null;
  }
  return null;
}

async function validateQuarantineEntries(db, entries) {
  assertMigrationDatabase();
  await validateAllQuarantineEntries({
    db,
    entries,
    bsonEjson: BSON_EJSON,
    ObjectId: mongoose.Types.ObjectId,
    roleAdvisor: ROLE.ADVISOR,
  });
}

async function implementCloneQuarantine(db) {
  assertMigrationDatabase();
  if (!CLONE_TEST_MODE || APPLY) {
    throw new Error(
      "Quarantine implementation requires --clone-test and never --apply."
    );
  }

  const useTransactions = await detectTransactionSupport(db);
  if (!useTransactions) {
    throw new Error(
      "Clone quarantine implementation requires MongoDB transactions; no writes were performed."
    );
  }

  await ensureCollectionExists(
    db,
    USER_ROLE_MIGRATION_QUARANTINE_COLLECTION
  );
  await ensureCollectionExists(
    db,
    USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION
  );

  const quarantineCollection = db.collection(
    USER_ROLE_MIGRATION_QUARANTINE_COLLECTION
  );
  await quarantineCollection.createIndex(
    { collectionName: 1, documentId: 1 },
    {
      name: "collectionName_1_documentId_1",
      unique: true,
    }
  );

  const normalizationCollection = db.collection(
    USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION
  );
  await normalizationCollection.createIndex(
    { documentId: 1 },
    {
      name: "documentId_1",
      unique: true,
    }
  );

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      assertMigrationDatabase();
      const missingStudent = new mongoose.Types.ObjectId(MISSING_STUDENT_ID);
      if (await db.collection("users").findOne({ _id: missingStudent }, { session })) {
        throw new Error(
          "Missing student unexpectedly exists; refusing quarantine writes."
        );
      }

      for (const spec of ORPHAN_QUARANTINE_SPECS) {
        assertMigrationDatabase();
        const document = await db.collection(spec.collectionName).findOne(
          { _id: new mongoose.Types.ObjectId(spec.documentId) },
          { session }
        );
        if (!document) {
          throw new Error(
            `Affected document ${spec.collectionName}/${spec.documentId} not found.`
          );
        }
        if (
          extractObjectIdHex(document[spec.referenceField]) !==
          spec.missingReferenceId
        ) {
          throw new Error(
            `Affected document ${spec.collectionName}/${spec.documentId} has unexpected ${spec.referenceField} reference.`
          );
        }

        const snapshotHash = canonicalBsonHash(document);
        const existing = await quarantineCollection.findOne(
          {
            collectionName: spec.collectionName,
            documentId: spec.documentId,
          },
          { session }
        );
        if (existing) {
          let snapshotMatches = snapshotHash === existing.originalDocumentSnapshotHash;
          if (
            spec.collectionName === "enrollments" &&
            spec.documentId === ADVISOR_NORMALIZATION_DOCUMENT_ID
          ) {
            const receipt = await normalizationCollection.findOne(
              { documentId: spec.documentId },
              { session }
            );
            if (receipt?.originalDocument) {
              const restoredView = {
                ...document,
                enrolledBy: receipt.originalEnrolledBy,
              };
              if (receipt.originalEnrolledByModel == null) {
                delete restoredView.enrolledByModel;
              } else {
                restoredView.enrolledByModel =
                  receipt.originalEnrolledByModel;
              }
              snapshotMatches =
                canonicalBsonHash(restoredView) ===
                existing.originalDocumentSnapshotHash;
            } else {
              snapshotMatches = false;
            }
          }
          if (
            existing.scope !== "clone-only" ||
            existing.status !== "unresolved" ||
            existing.referenceField !== spec.referenceField ||
            existing.missingReferenceId !== spec.missingReferenceId ||
            !snapshotMatches
          ) {
            throw new Error(
              `Existing quarantine entry ${spec.collectionName}/${spec.documentId} is inconsistent.`
            );
          }
          continue;
        }

        const now = new Date();
        await quarantineCollection.insertOne(
          {
            _id: quarantineKey(spec),
            scope: "clone-only",
            collectionName: spec.collectionName,
            documentId: spec.documentId,
            referenceField: spec.referenceField,
            missingReferenceId: spec.missingReferenceId,
            reason: "unrecoverable_missing_student_reference",
            status: "unresolved",
            originalDocument: document,
            originalDocumentSnapshotHash: snapshotHash,
            quarantineCreatedAt: now,
            restoredAt: null,
            restorationNote: null,
          },
          { session }
        );
      }

      const advisorCollection = db.collection("enrollments");
      const advisorDocument = await advisorCollection.findOne(
        { _id: new mongoose.Types.ObjectId(ADVISOR_NORMALIZATION_DOCUMENT_ID) },
        { session }
      );
      if (!advisorDocument) {
        throw new Error("Advisor normalization document disappeared.");
      }

      const actorId = extractObjectIdHex(advisorDocument.enrolledBy);
      if (
        actorId !== ADVISOR_ACTOR_ID ||
        advisorDocument.enrolledByModel != null
      ) {
        if (
          actorId !== ADVISOR_ACTOR_ID ||
          advisorDocument.enrolledByModel !== ROLE.ADVISOR
        ) {
          throw new Error(
            "Advisor normalization document is not in the verified pre-normalization state."
          );
        }
      }

      const actorUser = await db.collection("users").findOne(
        { _id: new mongoose.Types.ObjectId(ADVISOR_ACTOR_ID) },
        { session }
      );
      if (!actorUser || actorUser.role !== ROLE.ADVISOR) {
        throw new Error(
          "Confirmed Advisor account could not be verified; normalization aborted."
        );
      }

      const existingReceipt = await normalizationCollection.findOne(
        { documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID },
        { session }
      );
      const normalizedLiveState =
        actorId === ADVISOR_ACTOR_ID &&
        advisorDocument.enrolledByModel === ROLE.ADVISOR &&
        objectIdKey(advisorDocument.enrolledBy);

      if (existingReceipt) {
        if (
          existingReceipt.scope !== "clone-only" ||
          existingReceipt.status !== "normalized" ||
          existingReceipt.collectionName !== "enrollments" ||
          existingReceipt.field !== "enrolledBy" ||
          existingReceipt.modelField !== "enrolledByModel" ||
          existingReceipt.normalizedActorId !== ADVISOR_ACTOR_ID ||
          existingReceipt.normalizedModel !== ROLE.ADVISOR ||
          !normalizedLiveState
        ) {
          throw new Error(
            "Existing Advisor normalization receipt is inconsistent with the live document."
          );
        }
      } else {
        if (
          actorId !== ADVISOR_ACTOR_ID ||
          advisorDocument.enrolledByModel === ROLE.ADVISOR
        ) {
          throw new Error(
            "Advisor normalization would not have a valid pre-normalization state."
          );
        }

        const receipt = {
          _id: `enrollments:${ADVISOR_NORMALIZATION_DOCUMENT_ID}`,
          scope: "clone-only",
          status: "normalized",
          collectionName: "enrollments",
          documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID,
          field: "enrolledBy",
          modelField: "enrolledByModel",
          normalizedActorId: ADVISOR_ACTOR_ID,
          normalizedModel: ROLE.ADVISOR,
          originalDocument: advisorDocument,
          originalDocumentSnapshotHash: canonicalBsonHash(advisorDocument),
          originalEnrolledBy: advisorDocument.enrolledBy,
          originalEnrolledByModel: advisorDocument.enrolledByModel ?? null,
          normalizedAt: new Date(),
          restoredAt: null,
        };

        await normalizationCollection.insertOne(receipt, { session });
        const updateResult = await advisorCollection.updateOne(
          {
            _id: advisorDocument._id,
            enrolledByModel: { $exists: false },
          },
          {
            $set: {
              enrolledBy: new mongoose.Types.ObjectId(ADVISOR_ACTOR_ID),
              enrolledByModel: ROLE.ADVISOR,
            },
          },
          { session }
        );
        if (updateResult.matchedCount !== 1) {
          throw new Error(
            "Advisor normalization did not update exactly one document."
          );
        }
      }
    });
  } finally {
    await session.endSession();
  }

  assertMigrationDatabase();
  const entries = await loadQuarantineEntries(db);
  await validateQuarantineEntries(db, entries);
  const receipt = await db
    .collection(USER_ROLE_MIGRATION_NORMALIZATION_RECEIPT_COLLECTION)
    .findOne({ documentId: ADVISOR_NORMALIZATION_DOCUMENT_ID });
  if (!receipt) {
    throw new Error("Advisor normalization receipt was not durably recorded.");
  }

  const liveAdvisorDocument = await db.collection("enrollments").findOne({
    _id: new mongoose.Types.ObjectId(ADVISOR_NORMALIZATION_DOCUMENT_ID),
  });
  if (
    extractObjectIdHex(liveAdvisorDocument?.enrolledBy) !==
      ADVISOR_ACTOR_ID ||
    liveAdvisorDocument?.enrolledByModel !== ROLE.ADVISOR
  ) {
    throw new Error("Advisor normalization verification failed.");
  }

  return {
    quarantineEntries: entries.length,
    advisorNormalization: "verified",
  };
}

async function run() {
  if (UNKNOWN_ARGS.length > 0) {
    throw new Error(`Unsupported argument(s): ${UNKNOWN_ARGS.join(", ")}`);
  }
  if (IMPLEMENT_CLONE_QUARANTINE && !CLONE_TEST_MODE) {
    throw new Error(
      "--implement-clone-quarantine requires --clone-test and refuses default database mode."
    );
  }
  if (IMPLEMENT_CLONE_QUARANTINE && APPLY) {
    throw new Error(
      "--implement-clone-quarantine cannot be combined with --apply."
    );
  }
  if (ROLLBACK_CLONE_NORMALIZATION && !CLONE_TEST_MODE) {
    throw new Error(
      "--rollback-clone-normalization requires --clone-test."
    );
  }
  if (ROLLBACK_CLONE_NORMALIZATION && APPLY) {
    throw new Error(
      "--rollback-clone-normalization cannot be combined with --apply."
    );
  }
  if (ROLLBACK_CLONE_NORMALIZATION && IMPLEMENT_CLONE_QUARANTINE) {
    throw new Error(
      "Normalization rollback cannot be combined with quarantine implementation."
    );
  }
  if (CONFIRM_MAINTENANCE && !APPLY) {
    throw new Error("--confirm-maintenance requires --apply.");
  }
  if (APPLY && !CONFIRM_MAINTENANCE) {
    throw new Error(
      'Applying requires "--confirm-maintenance" after stopping all application and data-writer processes.'
    );
  }
  const mongoUri = CLONE_TEST_MODE
    ? process.env.MONGO_CLONE_TEST_URI
    : process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error(
      CLONE_TEST_MODE
        ? "MONGO_CLONE_TEST_URI is required in clone-only mode; MONGO_URI is not used."
        : "MONGO_URI is required; no database was modified."
    );
  }
  if (CLONE_TEST_MODE) {
    validateCloneTestUri(mongoUri);
  }

  const connectionOptions = {
    autoCreate: false,
    autoIndex: false,
    skipUserRoleMigrationLockCheck: APPLY || CLONE_TEST_MODE,
  };
  if (CLONE_TEST_MODE) {
    connectionOptions.dbName = CLONE_TEST_DATABASE;
  }
  await connectDB(mongoUri, connectionOptions);
  let migrationLock = null;
  let stateCollection = null;
  try {
    assertMigrationDatabase();
    if (ROLLBACK_CLONE_NORMALIZATION) {
      if (!(await detectTransactionSupport(mongoose.connection.db))) {
        throw new Error(
          "Normalization rollback requires transaction support; no writes were performed."
        );
      }
      const outcome = await rollbackAdvisorNormalization({
        db: mongoose.connection.db,
        startSession: () => mongoose.startSession(),
        assertDatabase: assertMigrationDatabase,
        ObjectId: mongoose.Types.ObjectId,
        bsonEjson: BSON_EJSON,
        roleAdvisor: ROLE.ADVISOR,
      });
      console.log(
        JSON.stringify(
          {
            mode: "clone-test-normalization-rollback",
            database: mongoose.connection.name,
            outcome,
          },
          null,
          2
        )
      );
      return;
    }
    if (IMPLEMENT_CLONE_QUARANTINE) {
      const implementation = await implementCloneQuarantine(
        mongoose.connection.db
      );
      console.log(
        JSON.stringify(
          {
            mode: "clone-test-quarantine-implementation",
            database: mongoose.connection.name,
            quarantineEntries: implementation.quarantineEntries,
            advisorNormalization: implementation.advisorNormalization,
            missingStudentCreated: false,
            applyExecuted: false,
            originalDocumentsModified: false,
          },
          null,
          2
        )
      );
      return;
    }
    stateCollection = mongoose.connection.db.collection(
      USER_ROLE_MIGRATION_STATE_COLLECTION
    );
    if (CLONE_TEST_MODE && !APPLY) {
      const existingLock = await stateCollection.findOne({
        _id: USER_ROLE_MIGRATION_LOCK_ID,
      });
      if (existingLock) {
        throw new Error(
          "A user-role migration lock exists in the clone database; refusing the read-only plan."
        );
      }
    }
    if (APPLY) {
      migrationLock = await acquireMigrationLock(stateCollection);
    }
    const plan = await buildMigrationPlan();
    const savedState = await stateCollection.findOne({
      _id: MIGRATION_STATE_ID,
    });
    const plannedByRole = Object.fromEntries(
      ROLES.map((role) => {
        const rolePlans = plan.plans.filter((item) => item.role === role);
        return [
          role,
          {
            sourceUsers: rolePlans.length,
            documentsToInsert: rolePlans.filter((item) => !item.exists).length,
            documentsAlreadyCopied: rolePlans.filter((item) => item.exists)
              .length,
          },
        ];
      })
    );

    console.log(
      JSON.stringify(
        {
          mode: CLONE_TEST_MODE
            ? APPLY
              ? "clone-test-apply"
              : "clone-test-dry-run"
            : APPLY
              ? "apply"
              : "dry-run",
          database: mongoose.connection.name,
          plannedByRole,
          sourceUsers: plan.sourceUsers,
          documentsToInsert: plan.inserts,
          documentsAlreadyCopied: plan.alreadyCopied,
          identitiesToInsert: plan.identitiesToInsert,
          pendingIdentitiesToActivate: plan.identitiesToActivate,
          courseActorReferencesToTag: plan.courseActorUpdates.length,
          enrollmentActorReferencesToTag: plan.enrollmentActorUpdates.length,
          deferredEnrollmentActorReferences:
            plan.deferredEnrollmentActorUpdates.map((update) => ({
              documentId: String(update._id),
              modelName: update.modelName,
            })),
          migrationStatus: savedState?.status || "not_started",
          transactionSupport: APPLY ? "checked before apply" : "not checked",
          conflicts: plan.conflicts,
          quarantinedReferences: plan.quarantinedReferences,
          quarantinedReferenceCount: plan.quarantinedReferences.length,
          fullReferentialIntegrity: plan.fullReferentialIntegrity,
        },
        null,
        2
      )
    );

    if (savedState?.status === "complete") {
      if (savedState.phase !== "complete") {
        throw new Error(
          "Migration has a completed status but an invalid phase; refusing to treat it as complete."
        );
      }
      const completedPlan = await buildMigrationPlan({
        requireTargetAccounts: true,
      });
      assertCompleteMigration(completedPlan, savedState);
      console.log(
        "Migration is already complete and reconciled; no documents were changed."
      );
      return;
    }
    if (savedState?.status === "incomplete_with_quarantines") {
      decideIncompleteMigrationRerun(savedState, plan);
      console.log(
        "Migration is safely incomplete with the exact unresolved quarantine set; no further writes are required."
      );
      return;
    }
    if (
      savedState &&
      (savedState.status !== "in_progress" ||
        !MIGRATION_IN_PROGRESS_PHASES.has(savedState.phase))
    ) {
      throw new Error(
        "Migration state is invalid or unknown; refusing to continue."
      );
    }
    if (
      savedState?.status === "in_progress" &&
      savedState.safetyVersion !== MIGRATION_SAFETY_VERSION
    ) {
      throw new Error(
        "This in-progress migration predates safe account receipts and locking. Reconcile it manually before continuing; no records were recreated."
      );
    }
    if (savedState) {
      assertSourceMatchesState(plan, savedState);
    } else if (
      plan.existingRoleAccountCount > 0 ||
      plan.registryEntryCount > 0
    ) {
      throw new Error(
        "Role accounts or registry entries already exist but no migration state is present. Refusing an ambiguous first run."
      );
    }
    assertNoConflicts(plan);
    if (plan.quarantinedReferences.length > 0) {
      assertPartialMigrationDatabase({
        cloneTestMode: CLONE_TEST_MODE,
        db: mongoose.connection.db,
      });
      assertApprovedPartialMigrationPlan(plan);
    }

    if (!APPLY) {
      console.log('Dry-run only. Re-run with "--apply" after reviewing the plan.');
      return;
    }

    const useTransactions = await detectTransactionSupport(
      mongoose.connection.db
    );
    await initializeApplyCollections(mongoose.connection.db);
    const state =
      savedState ||
      (await createMigrationState(stateCollection, plan, {
        id: MIGRATION_STATE_ID,
        safetyVersion: MIGRATION_SAFETY_VERSION,
      }));
    console.log(
      useTransactions
        ? "Applying with per-record transactions, checkpoints, and the migration lock."
        : "Applying with checkpoints and the migration lock under the confirmed maintenance window; transaction atomicity is unavailable."
    );

    await applyMigration(
      plan,
      state,
      stateCollection,
      useTransactions,
      migrationLock
    );
    const finalState = await stateCollection.findOne({
      _id: MIGRATION_STATE_ID,
    });
    if (finalState?.status === "incomplete_with_quarantines") {
      console.log(
        JSON.stringify(
          {
            migrationStatus: finalState.status,
            fullReferentialIntegrity: false,
            quarantinedReferenceCount:
              finalState.quarantinedReferenceCount,
            deferredEnrollmentActorReferences:
              plan.deferredEnrollmentActorUpdates.map((update) => ({
                documentId: String(update._id),
                modelName: update.modelName,
              })),
            quarantinedDocumentsModified: false,
            originalUsersCollectionModified: false,
          },
          null,
          2
        )
      );
    } else {
      console.log(
        'Migration completed and reconciled. The original "users" collection was not modified or deleted.'
      );
    }
  } finally {
    try {
      if (migrationLock && stateCollection) {
        await releaseMigrationLock(stateCollection, migrationLock);
      }
    } finally {
      await mongoose.disconnect();
    }
  }
}

run().catch((error) => {
  console.error(`User migration failed: ${error.message}`);
  if (error.abortTransactionError) {
    console.error(
      `Transaction abort also failed: ${error.abortTransactionError.message}`
    );
  }
  process.exitCode = 1;
});
