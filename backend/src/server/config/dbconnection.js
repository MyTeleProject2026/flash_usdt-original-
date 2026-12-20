import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Missing DATABASE_URL environment variable");
}

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: true },
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT_MS || 15000),
});

pool.on("error", (err) => {
  console.error("Unexpected Postgres pool error:", err);
});

const connectDb = async () => {
  const client = await pool.connect();
  try {
    console.log("Db connected:", client.database);
  } finally {
    client.release();
  }
};

export { pool };
export default connectDb;
