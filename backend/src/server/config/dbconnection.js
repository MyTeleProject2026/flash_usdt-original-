import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

const connectionString = String(
  process.env.DATABASE_URL || ""
).trim();

if (!connectionString) {
  throw new Error(
    "Missing DATABASE_URL environment variable"
  );
}

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : fallback;
}

const poolMax = positiveInteger(
  process.env.PG_POOL_MAX || "10",
  10
);

const connectionTimeoutMillis = positiveInteger(
  process.env.PG_CONNECT_TIMEOUT_MS || "15000",
  15000
);

const idleTimeoutMillis = positiveInteger(
  process.env.PG_IDLE_TIMEOUT_MS || "30000",
  30000
);

const useSsl =
  String(process.env.PG_SSL || "true").toLowerCase() !== "false" &&
  !/[?&]sslmode=disable\b/i.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: useSsl
    ? {
        rejectUnauthorized:
          String(process.env.PG_SSL_REJECT_UNAUTHORIZED || "true")
            .toLowerCase() !== "false"
      }
    : false,
  max: poolMax,
  idleTimeoutMillis,
  connectionTimeoutMillis
});

pool.on("error", (error) => {
  console.error(
    "Unexpected PostgreSQL pool error:",
    error.message
  );
});

const connectDb = async () => {
  const client = await pool.connect();

  try {
    const result = await client.query(
      "SELECT current_database() AS db_name"
    );

    console.log(
      "Database connected:",
      result.rows[0]?.db_name || "PostgreSQL"
    );
  } finally {
    client.release();
  }
};

const closeDb = async () => {
  await pool.end();
};

export {
  pool,
  closeDb
};

export default connectDb;
