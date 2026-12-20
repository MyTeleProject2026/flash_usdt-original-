import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import asyncHandler from "express-async-handler";
import { TronWeb } from "tronweb";
import { createUser, findUserByEmail } from "../models/User.js";
import { encryptPrivateKey } from "../utils/cryptoKeys.js";

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
const SALT_ROUNDS = 10;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error("Missing JWT_SECRET environment variable");
  }
  return secret;
}

async function generateTronAccount() {
  const account = await TronWeb.createAccount();
  const privateKey = String(account.privateKey || "").trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(privateKey)) {
    throw new Error("Generated TRON private key is invalid");
  }
  return {
    address: account.address.base58,
    privateKey,
  };
}

export const register = asyncHandler(async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const { address, privateKey } = await generateTronAccount();
    const encryptedPrivateKey = encryptPrivateKey(privateKey);

    const user = await createUser({
      name: name || email.split("@")[0],
      email,
      passwordHash: hashedPassword,
      address,
      encryptedPrivateKey,
    });

    const token = jwt.sign(
      { id: user.id, userId: user.id, ...(user.role ? { role: user.role } : {}) },
      getJwtSecret(),
      { expiresIn: JWT_EXPIRES_IN }
    );

    return res.status(201).json({
      token,
      user: {
        id: user.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        address: user.address,
      },
    });
  } catch (error) {
    console.error("register error:", error);
    return res.status(500).json({ message: "Registration failed" });
  }
});

export const login = asyncHandler(async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await findUserByEmail(email, { includeSecrets: true });
    const passwordHash = user?.password_hash || user?.password;
    if (!user || !passwordHash) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isValid = await bcrypt.compare(password, passwordHash);
    if (!isValid) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = jwt.sign(
      { id: user.id, userId: user.id, ...(user.role ? { role: user.role } : {}) },
      getJwtSecret(),
      { expiresIn: JWT_EXPIRES_IN }
    );

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        address: user.address,
      },
    });
  } catch (error) {
    console.error("login error:", error);
    return res.status(500).json({ message: "Login failed" });
  }
});
