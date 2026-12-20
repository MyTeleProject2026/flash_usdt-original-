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

app.disable("x-powered-by");
app.use(json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.set("json replacer", (_key, value) =>
  typeof value === "bigint" ? value.toString() : value
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const corsErr = new Error("Not allowed by CORS");
      corsErr.status = 403;
      return callback(corsErr);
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

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }
  const status = err.status || (err.message === "Not allowed by CORS" ? 403 : 500);
  if (status >= 500) {
    console.error("Unhandled server error:", err);
  }
  return res.status(status).json({ error: err.message || "Internal server error" });
});

async function startServer() {
  try {
    await connectDb();

    const server = app.listen(port, "0.0.0.0", () => {
      console.log(`Server is running on port ${port}`);
    });

    let shuttingDown = false;

    const shutdown = async (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`${signal} received, shutting down gracefully...`);

      const forceTimer = setTimeout(() => {
        console.error("Forcing shutdown after timeout");
        process.exit(1);
      }, 10000);
      forceTimer.unref();

      server.close(async () => {
        try {
          await pool.end();
        } catch (err) {
          console.error("Error closing Postgres pool:", err);
        } finally {
          clearTimeout(forceTimer);
          process.exit(0);
        }
      });

      if (typeof server.closeIdleConnections === "function") {
        server.closeIdleConnections();
      }
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

startServer();
