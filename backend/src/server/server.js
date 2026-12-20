import "dotenv/config";
import express, { json } from "express";
import cors from "cors";
import connectDb, { pool } from "./config/dbconnection.js";
import authRoutes from "./routes/authRoutes.js";
import tokenRoutes from "./routes/tokenRoutes.js";
import unifiedConnectionRoutes from "./routes/unifiedConnectionRoutes.js";
import { FRONTEND_URL, UNIFIED_CONNECTION_PREFIX } from "./constants.js";

const app = express();
const port = Number(process.env.PORT || 3002);

const allowedOrigins = String(FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(json());
app.use(express.urlencoded({ extended: true }));

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.status(200).json({ status: "ok", db: "connected" });
  } catch (err) {
    console.error("Healthcheck DB error:", err);
    res.status(503).json({ status: "degraded", db: "unreachable" });
  }
});

app.get("/", (_req, res) => {
  res.send("server is working");
});

app.use("/api/auth", authRoutes);
app.use("/api/token", tokenRoutes);
app.use(UNIFIED_CONNECTION_PREFIX, unifiedConnectionRoutes);

app.use((err, _req, res, _next) => {
  console.error("Unhandled server error:", err);
  const status = err.message === "Not allowed by CORS" ? 403 : 500;
  res.status(status).json({ error: err.message || "Internal server error" });
});

async function startServer() {
  try {
    await connectDb();

    const server = app.listen(port, "0.0.0.0", () => {
      console.log(`Server is running on port ${port}`);
    });

    const shutdown = async (signal) => {
      console.log(`${signal} received, shutting down gracefully...`);
      server.close(async () => {
        try {
          await pool.end();
        } catch (err) {
          console.error("Error closing Postgres pool:", err);
        } finally {
          process.exit(0);
        }
      });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

startServer();
