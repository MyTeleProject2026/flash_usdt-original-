import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const VERSION_PREFIX = "v1";

function loadEncryptionKey() {
  const rawSecret = String(
    process.env.KEY_ENCRYPTION_SECRET ||
      process.env.PRIVATE_KEY_ENCRYPTION_KEY ||
      process.env.ENCRYPTION_KEY ||
      ""
  ).trim();

  if (!rawSecret) {
    throw new Error(
      "Missing KEY_ENCRYPTION_SECRET (or PRIVATE_KEY_ENCRYPTION_KEY) environment variable"
    );
  }

  // Accept a 64-char hex 256-bit key directly; otherwise derive a 32-byte key with scrypt.
  if (/^[0-9a-fA-F]{64}$/.test(rawSecret)) {
    return Buffer.from(rawSecret, "hex");
  }

  const salt = String(process.env.KEY_ENCRYPTION_SALT || "flashusdt-tron-key-v1");
  return crypto.scryptSync(rawSecret, salt, 32);
}

export function encryptPrivateKey(privateKey) {
  const normalized = String(privateKey ?? "").trim();
  if (!normalized) {
    throw new Error("Cannot encrypt empty private key");
  }

  const key = loadEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  const encrypted = Buffer.concat([
    cipher.update(normalized, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    VERSION_PREFIX,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptPrivateKey(payload) {
  const raw = String(payload ?? "").trim();
  if (!raw) {
    throw new Error("Cannot decrypt empty key payload");
  }

  const parts = raw.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error("Invalid encrypted private key format");
  }

  const [, ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  const ciphertext = Buffer.from(dataB64, "base64url");

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH || ciphertext.length === 0) {
    throw new Error("Malformed encrypted private key components");
  }

  const key = loadEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
