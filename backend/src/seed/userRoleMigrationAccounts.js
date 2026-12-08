function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export async function ensureAccountAndIdentity(
  plan,
  {
    roleCollections,
    identityCollection,
    session = null,
    documentsEqual,
    now = () => new Date(),
  }
) {
  const { role, user, email } = plan;
  const targetCollection = roleCollections[role];
  if (!targetCollection || !identityCollection || !documentsEqual) {
    throw new Error("Account migration writer dependencies are incomplete.");
  }
  const options = session ? { session } : {};
  let targetUser = await targetCollection.findOne({ _id: user._id }, options);

  if (!targetUser) {
    if (plan.exists) {
      throw new Error(
        `${role} account ${user._id} disappeared after preflight; refusing to recreate it.`
      );
    }
    await targetCollection.insertOne(user, options);
    targetUser = await targetCollection.findOne({ _id: user._id }, options);
  }
  if (
    !targetUser ||
    targetUser.role !== role ||
    normalizeEmail(targetUser.email) !== email
  ) {
    throw new Error(
      `${role} target account ${user._id} does not match the preflight identity.`
    );
  }
  if (!documentsEqual(targetUser, user)) {
    throw new Error(
      `${role} target account ${user._id} differs from its legacy source document.`
    );
  }

  let identity = await identityCollection.findOne({ email }, options);
  if (identity) {
    if (
      identity.email !== email ||
      identity.role !== role ||
      String(identity.userId) !== String(user._id) ||
      !["active", "pending"].includes(identity.status)
    ) {
      throw new Error(
        `Email registry entry for ${email} changed after preflight; refusing to overwrite it.`
      );
    }

    if (identity.status === "pending") {
      const activation = await identityCollection.updateOne(
        {
          _id: identity._id,
          email,
          role,
          userId: user._id,
          status: "pending",
        },
        { $set: { status: "active", updatedAt: now() } },
        options
      );
      if (activation.matchedCount !== 1) {
        throw new Error(
          `Could not activate exactly one pending email identity for ${email}; migration is not complete.`
        );
      }
      identity = await identityCollection.findOne({ email }, options);
    }
  } else {
    const timestamp = now();
    await identityCollection.insertOne(
      {
        email,
        role,
        userId: user._id,
        status: "active",
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      options
    );
    identity = await identityCollection.findOne({ email }, options);
  }

  if (
    !identity ||
    identity.status !== "active" ||
    identity.role !== role ||
    String(identity.userId) !== String(user._id)
  ) {
    throw new Error(
      `Email identity for ${email} is not active and consistent; migration is not complete.`
    );
  }
}
