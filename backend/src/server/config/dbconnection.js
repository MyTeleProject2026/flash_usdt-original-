import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

const connectionString = String(process.env.DATABASE_URL || "").trim();
if (!connectionString) {
  throw new Error("Missing DATABASE_URL environment variable");
}

const parsedPoolMax = Number.parseInt(process.env.PG_POOL_MAX || "10", 10);
const poolMax =
  Number.isFinite(parsedPoolMax) && parsedPoolMax > 0 ? parsedPoolMax : 10;

const parsedTimeout = Number.parseInt(
  process.env.PG_CONNECT_TIMEOUT_MS || "15000",
  10
);
const connectionTimeoutMillis =
  Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 15000;

const useSsl =
  process.env.PG_SSL !== "false" && !/[?&]sslmode=disable\b/i.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: useSsl ? { rejectUnauthorized: true } : false,
  max: poolMax,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis,
});

pool.on("error", (err) => {
  console.error("Unexpected Postgres pool error:", err);
});

const connectDb = async () => {
  const client = await pool.connect();
  try {
    const { rows } = await client.query("SELECT current_database() AS db_name");
    console.log("Db connected:", rows[0]?.db_name || client.database);
  } finally {
    client.release();
  }
};

export { pool };
export default connectDb;
