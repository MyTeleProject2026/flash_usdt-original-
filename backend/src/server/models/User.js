// backend/src/server/models/User.js
import { pool } from "../config/dbconnection.js";

const mapUserRow = (row) => {
  if (!row) return null;
  return {
    ...row,
    _id: row.id,
    privateKey: row.private_key,
  };
};

export const findUserByEmail = async (email) => {
  const result = await pool.query(
    "SELECT * FROM users WHERE email = $1 LIMIT 1",
    [email?.trim().toLowerCase()]
  );
  return mapUserRow(result.rows[0]);
};

export const findUserByAddress = async (address) => {
  const result = await pool.query(
    "SELECT * FROM users WHERE address = $1 LIMIT 1",
    [address?.trim()]
  );
  return mapUserRow(result.rows[0]);
};

export const findUserById = async (id) => {
  const result = await pool.query(
    "SELECT * FROM users WHERE id = $1 LIMIT 1",
    [id]
  );
  return mapUserRow(result.rows[0]);
};

export const createUser = async ({ name, email, password, address, privateKey }) => {
  const result = await pool.query(
    `INSERT INTO users (name, email, password, address, private_key)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name, email?.trim().toLowerCase(), password, address, privateKey]
  );
  return mapUserRow(result.rows[0]);
};

export const addUserTransaction = async ({
  userId,
  transactionType,
  address,
  amount,
  txHash = "",
}) => {
  const result = await pool.query(
    `INSERT INTO transactions (user_id, transaction_type, address, amount, tx_hash)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [userId, transactionType, address, amount, txHash]
  );
  return result.rows[0];
};

export const getUserTransactions = async (userId) => {
  const result = await pool.query(
    "SELECT * FROM transactions WHERE user_id = $1 ORDER BY id DESC",
    [userId]
  );
  return result.rows;
};

const User = {
  findOne: async ({ email, address } = {}) => {
    if (address) return findUserByAddress(address);
    return findUserByEmail(email);
  },
  findById: async (id) => findUserById(id),
  create: async (data) => createUser(data),
};

export default User;
