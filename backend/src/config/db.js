import mongoose from "mongoose";
import {
  USER_ROLE_MIGRATION_LOCK_ID,
  USER_ROLE_MIGRATION_STATE_COLLECTION,
} from "../constants/userRoleMigration.js";

/**
 * Connect to MongoDB using Mongoose.
 * Skips connection with a warning if MONGO_URI is not configured yet so the
 * Express server can still boot for basic health checks during initial setup.
 */
async function connectDB(mongoUri = process.env.MONGO_URI, options = {}) {
  if (!mongoUri) {
    console.warn("MONGO_URI is not set. Skipping MongoDB connection.");
    return null;
  }

  const { skipUserRoleMigrationLockCheck = false, ...mongooseOptions } = options;
  try {
    const conn = await mongoose.connect(mongoUri, mongooseOptions);
    if (!skipUserRoleMigrationLockCheck) {
      const migrationLock = await conn.connection.db
        .collection(USER_ROLE_MIGRATION_STATE_COLLECTION)
        .findOne({ _id: USER_ROLE_MIGRATION_LOCK_ID });
      if (migrationLock) {
        await mongoose.disconnect();
        throw new Error(
          "User-role migration is in progress; application and seed connections are blocked."
        );
      }
    }
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    throw error;
  }
}

export default connectDB;
