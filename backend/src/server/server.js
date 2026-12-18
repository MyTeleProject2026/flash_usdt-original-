// Import necessary modules
import "dotenv/config";
import express, { json } from "express";
import connectDb from "./config/dbconnection.js";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import tokenRoutes from "./routes/tokenRoutes.js";
import unifiedConnectionRoutes from "./routes/unifiedConnectionRoutes.js";
import { FRONTEND_URL, UNIFIED_CONNECTION_PREFIX } from "./constants.js";

// Connect to PostgreSQL
connectDb();

// Initialize Express app
const app = express();
const port = process.env.PORT || 3002;

// Normalize allowed frontend origins (supports comma-separated URLs without trailing slashes)
const allowedOrigins = (FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// Set up JSON middleware
app.use(json());
app.use(express.urlencoded({ extended: true }));

// Enable CORS
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests (health checks, curl, server-to-server) without Origin header
      if (!origin) return callback(null, true);

      const normalizedOrigin = origin.replace(/\/+$/, "");
      if (allowedOrigins.length === 0 || allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Health check route for Render
app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

// Root check
app.get("/", (req, res) => {
  res.send("server is working");
});

// Use routes
app.use("/api/auth", authRoutes);
app.use("/api/token", tokenRoutes);

// Unified connection routes (ensure prefix starts with '/')
const connectionPrefix = UNIFIED_CONNECTION_PREFIX
  ? UNIFIED_CONNECTION_PREFIX.startsWith("/")
    ? UNIFIED_CONNECTION_PREFIX
    : `/${UNIFIED_CONNECTION_PREFIX}`
  : "/api/connection";

app.use(connectionPrefix, unifiedConnectionRoutes);

// Centralized error handler (catches express-async-handler & middleware errors cleanly)
app.use((err, req, res, next) => {
  const statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  res.status(statusCode).json({
    message: err.message || "Internal Server Error",
  });
});

// Start the server
app.listen(port, "0.0.0.0", () => {
  console.log(`Server is running on port ${port}`);
});
