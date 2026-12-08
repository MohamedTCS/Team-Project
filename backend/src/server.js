import dotenv from "dotenv";
import app from "./app.js";
import connectDB from "./config/db.js";
import { ensureDatabaseIndexes } from "./models/index.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    const connection = await connectDB();
    if (connection) {
      await ensureDatabaseIndexes();
    }

    app.listen(PORT, () => {
      console.log(
        `Server running in ${process.env.NODE_ENV || "development"} mode on http://localhost:${PORT}`
      );
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();
