import {
  Admin,
  Advisor,
  Instructor,
  Student,
  UserIdentity,
} from "../models/index.js";

export const USER_MODEL_BY_ROLE = Object.freeze({
  Student,
  Advisor,
  Instructor,
  Admin,
});

export function getUserModel(role) {
  return USER_MODEL_BY_ROLE[role] || null;
}

export async function findUserByRoleAndId(role, id, { includePassword = false } = {}) {
  const UserModel = getUserModel(role);
  if (!UserModel) return null;

  const query = UserModel.findById(id);
  if (includePassword) query.select("+password");
  return query;
}

export async function findUserByEmail(email, { includePassword = false } = {}) {
  const identity = await UserIdentity.findOne({
    email: String(email).trim().toLowerCase(),
    status: "active",
  }).lean();
  if (!identity) return null;

  const user = await findUserByRoleAndId(identity.role, identity.userId, {
    includePassword,
  });
  if (
    !user ||
    String(user.email).trim().toLowerCase() !== identity.email
  ) {
    return null;
  }
  return user;
}

export async function isEmailClaimed(
  email,
  { excludingRole, excludingUserId } = {}
) {
  const identity = await UserIdentity.findOne({
    email: String(email).trim().toLowerCase(),
  }).lean();
  if (!identity) return false;
  return !(
    excludingRole === identity.role &&
    String(excludingUserId) === String(identity.userId)
  );
}

export async function createUserWithIdentity(userData) {
  const UserModel = getUserModel(userData.role);
  if (!UserModel) {
    throw new Error(`Unsupported user role: ${userData.role}`);
  }

  const user = new UserModel({
    ...userData,
    email: String(userData.email).trim().toLowerCase(),
  });
  await UserIdentity.create({
    email: user.email,
    role: user.role,
    userId: user._id,
    status: "pending",
  });

  let userSaved = false;
  try {
    await user.save();
    userSaved = true;

    const activation = await UserIdentity.updateOne(
      {
        email: user.email,
        role: user.role,
        userId: user._id,
        status: "pending",
      },
      { $set: { status: "active" } }
    );
    if (activation.matchedCount !== 1) {
      throw new Error("Could not activate the new user email identity.");
    }
    return user;
  } catch (error) {
    if (!userSaved) {
      await UserIdentity.deleteOne({
        email: user.email,
        role: user.role,
        userId: user._id,
        status: "pending",
      });
    } else {
      const activeIdentity = await UserIdentity.exists({
        email: user.email,
        role: user.role,
        userId: user._id,
        status: "active",
      });
      if (activeIdentity) return user;

      await UserModel.deleteOne({ _id: user._id });
      await UserIdentity.deleteOne({
        email: user.email,
        role: user.role,
        userId: user._id,
        status: "pending",
      });
    }
    throw error;
  }
}

export async function changeUserEmail(user, email) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const previousEmail = String(user.email).trim().toLowerCase();
  if (normalizedEmail === previousEmail) {
    await user.save();
    return user;
  }

  const oldIdentity = await UserIdentity.findOne({
    email: previousEmail,
    role: user.role,
    userId: user._id,
    status: "active",
  }).lean();
  if (!oldIdentity) {
    throw new Error("The current user email identity is missing.");
  }

  await UserIdentity.create({
    email: normalizedEmail,
    role: user.role,
    userId: user._id,
    status: "pending",
  });

  user.email = normalizedEmail;
  let userSaved = false;
  try {
    await user.save();
    userSaved = true;

    const activation = await UserIdentity.updateOne(
      {
        email: normalizedEmail,
        role: user.role,
        userId: user._id,
        status: "pending",
      },
      { $set: { status: "active" } }
    );
    if (activation.matchedCount !== 1) {
      throw new Error("Could not activate the updated user email identity.");
    }

    await UserIdentity.deleteOne({
      email: previousEmail,
      role: user.role,
      userId: user._id,
      status: "active",
    });
    return user;
  } catch (error) {
    if (!userSaved) {
      user.email = previousEmail;
      await UserIdentity.deleteOne({
        email: normalizedEmail,
        role: user.role,
        userId: user._id,
        status: "pending",
      });
    } else {
      const activeIdentity = await UserIdentity.exists({
        email: normalizedEmail,
        role: user.role,
        userId: user._id,
        status: "active",
      });
      if (activeIdentity) {
        await UserIdentity.deleteOne({
          email: previousEmail,
          role: user.role,
          userId: user._id,
          status: "active",
        });
        return user;
      }

      user.email = previousEmail;
      await user.save();
      await UserIdentity.deleteOne({
        email: normalizedEmail,
        role: user.role,
        userId: user._id,
        status: "pending",
      });
    }
    throw error;
  }
}

export async function findUsersById(id) {
  return Promise.all(
    Object.entries(USER_MODEL_BY_ROLE).map(async ([role, UserModel]) => ({
      role,
      user: await UserModel.findById(id),
    }))
  ).then((matches) => matches.filter(({ user }) => user));
}
