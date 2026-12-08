export async function createMigrationState(
  stateCollection,
  plan,
  { id, safetyVersion, now = new Date() }
) {
  const state = {
    _id: id,
    safetyVersion,
    status: "in_progress",
    phase: "users",
    sourceFingerprint: plan.sourceFingerprint,
    sourceUserCount: plan.sourceUsers,
    lastUserId: null,
    lastCourseId: null,
    lastEnrollmentId: null,
    currentUserId: null,
    startedAt: now,
    updatedAt: now,
  };
  await stateCollection.insertOne(state);
  return state;
}
