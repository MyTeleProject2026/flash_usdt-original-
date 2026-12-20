import { pool } from "../config/dbconnection.js";

const PUBLIC_USER_COLUMNS =
  "id, name, email, address, created_at, updated_at";
const SECRET_USER_COLUMNS =
  "id, name, email, password_hash, address, encrypted_private_key, created_at, updated_at";

export async function findUserById(id, { includeSecrets = false } = {}) {
  const cols = includeSecrets ? SECRET_USER_COLUMNS : PUBLIC_USER_COLUMNS;
  const { rows } = await pool.query(
    `SELECT ${cols} FROM users WHERE id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

export async function findUserByEmail(email, { includeSecrets = false } = {}) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return null;
  const cols = includeSecrets ? SECRET_USER_COLUMNS : PUBLIC_USER_COLUMNS;
  const { rows } = await pool.query(
    `SELECT ${cols} FROM users WHERE LOWER(email) = $1 LIMIT 1`,
    [normalized]
  );
  return rows[0] || null;
}

export async function findUserByAddress(address, { includeSecrets = false } = {}) {
  const trimmed = String(address || "").trim();
  if (!trimmed) return null;
  const cols = includeSecrets ? SECRET_USER_COLUMNS : PUBLIC_USER_COLUMNS;
  const { rows } = await pool.query(
    `SELECT ${cols} FROM users WHERE address = $1 LIMIT 1`,
    [trimmed]
  );
  return rows[0] || null;
}

export async function createUser({
  name,
  email,
  passwordHash,
  address,
  encryptedPrivateKey,
}) {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, address, encrypted_private_key)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${PUBLIC_USER_COLUMNS}`,
    [name, email, passwordHash, address, encryptedPrivateKey]
  );
  return rows[0];
}

export async function recordTransaction({
  userId,
  transactionType,
  address,
  amount,
  txHash,
  status,
}) {
  const { rows } = await pool.query(
    `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [userId, transactionType, address, amount, txHash, status]
  );
  return rows[0];
}

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      console.error("Transaction rollback error:", rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
}
