import mongoose from "mongoose";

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

  const { skipUserRoleMigrationLockCheck: _ignored, ...mongooseOptions } = options;
  try {
    const conn = await mongoose.connect(mongoUri, mongooseOptions);
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    throw error;
  }
}

export default connectDB;
