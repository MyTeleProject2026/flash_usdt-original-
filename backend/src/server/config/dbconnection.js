import pkg from "pg";
import dotenv from "dotenv";

dotenv.config();
const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on("error", (err) => {
  console.error("Unexpected Postgres pool error:", err);
});

const connectDb = async () => {
  try {
    const client = await pool.connect();
    console.log("Db connected:", client.database);
    client.release();
  } catch (err) {
    console.error("DB connection failed:", err);
    process.exit(1);
  }
};

export { pool };
export default connectDb;
