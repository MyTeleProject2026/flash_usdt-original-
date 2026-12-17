// Import necessary modules
import "dotenv/config";
import express, { json } from "express";
import connectDb from "./config/dbconnection.js";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import tokenRoutes from "./routes/tokenRoutes.js";
import { FRONTEND_URL } from "./constants.js";
import unifiedConnectionRoutes from "./routes/unifiedConnectionRoutes.js";
import { FRONTEND_URL, UNIFIED_CONNECTION_PREFIX } from "./constants.js";

// Connect to PostgreSQL
connectDb();

// Initialize Express app
const app = express();
const port = process.env.PORT || 3002;

// Set up JSON middleware
app.use(json());
app.use(express.urlencoded({ extended: true }));

// Enable CORS
app.use(
  cors({
    origin: `${FRONTEND_URL}`,
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Health check route for Render
app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

// Use routes
app.use("/api/auth", authRoutes);
app.use("/api/token", tokenRoutes);
app.get("/", (req, res) => {
  res.send("server is working");
});

//unifiedConnectionRoutes
app.use(UNIFIED_CONNECTION_PREFIX, unifiedConnectionRoutes);

// Start the server
app.listen(port, "0.0.0.0", () => {
  console.log(`Server is running on port ${port}`);
});
