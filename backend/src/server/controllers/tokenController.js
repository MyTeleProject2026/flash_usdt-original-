import { TronWeb } from "tronweb";
import {
  findUserByAddress,
  findUserById,
  recordTransaction,
  withTransaction,
} from "../models/User.js";
import { decryptPrivateKey } from "../utils/cryptoKeys.js";
import { getFlashUsdtContract, tronWeb } from "../utils/FlashUSDT.js";

const DEFAULT_FEE_LIMIT = Number(process.env.TRON_FEE_LIMIT || 100_000_000);
const POLL_ATTEMPTS = Number(process.env.TRON_RECEIPT_POLL_ATTEMPTS || 15);
const POLL_INTERVAL_MS = Number(process.env.TRON_RECEIPT_POLL_INTERVAL_MS || 2000);

function parsePositiveAmount(value) {
  if (typeof value === "boolean" || value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const [whole = "0", fraction = ""] = raw.split(".");
  try {
    const big = BigInt(`${whole}${fraction}`);
    if (big <= 0n) return null;
  } catch {
    return null;
  }
  return raw;
}

function normalizeBase58(address) {
  if (!address) return null;
  const trimmed = String(address).trim();
  if (!TronWeb.isAddress(trimmed)) return null;
  return trimmed.startsWith("T") ? trimmed : tronWeb.address.fromHex(trimmed);
}

function resolveContractAddress(req, user) {
  return (
    req.body?.contractAddress ||
    req.query?.contractAddress ||
    user?.contract_address ||
    undefined
  );
}

function normalizeSignerKey(rawKey) {
  if (!rawKey) return "";
  return String(rawKey).trim().replace(/^0x/i, "");
}

function extractTxHash(txResult) {
  if (!txResult) return null;
  if (typeof txResult === "string") return txResult;
  return txResult.txid || txResult.transaction?.txID || null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForTronReceipt(
  txHash,
  { attempts = POLL_ATTEMPTS, intervalMs = POLL_INTERVAL_MS, client = tronWeb } = {}
) {
  if (!txHash) {
    return { status: "failed", info: null, reason: "Missing transaction hash" };
  }

  for (let i = 0; i < attempts; i += 1) {
    try {
      const info = await client.trx.getTransactionInfo(txHash);
      if (info && (info.id || info.receipt)) {
        const resultCode = info.receipt?.result;
        if (!resultCode || resultCode === "SUCCESS") {
          return { status: "confirmed", info, reason: null };
        }
        const message = info.resMessage
          ? Buffer.from(info.resMessage, "hex").toString("utf8")
          : resultCode;
        return { status: "failed", info, reason: message || resultCode };
      }
    } catch (err) {
      if (i === attempts - 1) {
        console.warn(`Receipt poll error for ${txHash}:`, err?.message || err);
      }
    }

    if (i < attempts - 1) {
      await sleep(intervalMs);
    }
  }

  return { status: "pending", info: null, reason: "Receipt polling timed out" };
}

function normalizeDecimals(rawDecimals) {
  const rawVal =
    typeof rawDecimals === "bigint"
      ? rawDecimals.toString()
      : rawDecimals?.toString?.() ?? rawDecimals ?? 6;
  const parsed = Number(rawVal);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 18 ? parsed : 6;
}

async function getDecimals(contract) {
  const raw = await contract.decimals().call();
  return normalizeDecimals(raw);
}

function toRawUnits(amountStr, decimals) {
  const safeDecimals = normalizeDecimals(decimals);
  const [whole = "", fraction = ""] = String(amountStr).split(".");
  const cleanWhole = whole.replace(/^0+(?=\d)/, "") || "0";
  const padded = (fraction + "0".repeat(safeDecimals)).slice(0, safeDecimals);
  return BigInt(`${cleanWhole}${padded}`).toString();
}

function fromRawUnits(rawValue, decimals) {
  const safeDecimals = normalizeDecimals(decimals);
  const rawStr =
    typeof rawValue === "bigint"
      ? rawValue.toString()
      : rawValue?.toString?.() ?? "0";
  const big = BigInt(rawStr);
  const divisor = BigInt(`1${"0".repeat(safeDecimals)}`);
  const whole = big / divisor;
  const rem = (big % divisor)
    .toString()
    .padStart(safeDecimals, "0")
    .replace(/0+$/, "");
  return rem ? `${whole}.${rem}` : whole.toString();
}

async function resolveSignerPrivateKey(userId, overridePrivateKey) {
  const trimmedOverride = normalizeSignerKey(overridePrivateKey);
  if (trimmedOverride) return trimmedOverride;

  const user = await findUserById(userId, { includeSecrets: true });
  if (!user?.encrypted_private_key) {
    throw new Error("User signing key not available");
  }
  return normalizeSignerKey(decryptPrivateKey(user.encrypted_private_key));
}

async function resolveAuthorizedSignerKey(req, userId) {
  const envKey = normalizeSignerKey(process.env.TRON_PRIVATE_KEY);
  if (envKey) return envKey;
  if (!userId) return "";
  return resolveSignerPrivateKey(userId, req.body?.privateKey);
}

async function checkTransferPreconditions({
  contract,
  owner,
  spender,
  rawAmount,
  decimals,
  requireAllowance = false,
}) {
  const needed = BigInt(rawAmount);
  const rawBalance = await contract.balanceOf(owner).call();
  const balance = BigInt(rawBalance?.toString?.() ?? "0");
  if (balance < needed) {
    return {
      ok: false,
      status: 400,
      payload: {
        error: "Insufficient on-chain balance",
        balance: fromRawUnits(balance, decimals),
        required: fromRawUnits(needed, decimals),
      },
    };
  }

  if (requireAllowance) {
    const rawAllowance = await contract.allowance(owner, spender).call();
    const currentAllowance = BigInt(rawAllowance?.toString?.() ?? "0");
    if (currentAllowance < needed) {
      return {
        ok: false,
        status: 400,
        payload: {
          error: "Insufficient allowance for transferFrom",
          allowance: fromRawUnits(currentAllowance, decimals),
          required: fromRawUnits(needed, decimals),
        },
      };
    }
  }

  return { ok: true };
}

export const balanceOf = async (req, res) => {
  try {
    const rawAddress = req.params.address || req.query.address;
    const address = normalizeBase58(rawAddress);
    if (!address) {
      return res.status(400).json({ error: "Valid TRON address is required" });
    }

    const user = req.user?.id ? await findUserById(req.user.id) : null;
    const contractAddress = resolveContractAddress(req, user);
    const contract = await getFlashUsdtContract(null, contractAddress);

    const [decimals, rawBalance] = await Promise.all([
      getDecimals(contract),
      contract.balanceOf(address).call(),
    ]);

    return res.status(200).json({
      address,
      decimals,
      balance: fromRawUnits(rawBalance, decimals),
      rawBalance: rawBalance?.toString?.() ?? "0",
    });
  } catch (error) {
    console.error("balanceOf error:", error);
    return res.status(500).json({
      error: "Failed to fetch balance",
      reason: error?.message || "Unknown error",
    });
  }
};

export const broadcastBalance = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Authorization required" });
    }

    const user = await findUserById(userId, { includeSecrets: true });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const rawAddress = req.body?.address || user.address;
    const address = normalizeBase58(rawAddress);
    if (!address) {
      return res.status(400).json({ error: "Valid TRON address is required" });
    }

    if (
      user.address &&
      normalizeBase58(user.address) !== address &&
      req.user?.role !== "admin"
    ) {
      return res.status(403).json({ error: "Address does not match authorized user" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res.status(500).json({ error: "Missing signing key for balance broadcast" });
    }

    const contractAddress = resolveContractAddress(req, user);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const [decimals, rawBalance] = await Promise.all([
      getDecimals(contract),
      contract.balanceOf(address).call(),
    ]);
    const rawBalanceStr = rawBalance?.toString?.() ?? "0";

    const unsignedTx = await tronWeb.transactionBuilder.sendTrx(
      address,
      0,
      tronWeb.address.fromHex(user.address || address)
    );
    const signedTx = await tronWeb.trx.sign(unsignedTx, signerKey);
    const broadcastResult = await tronWeb.trx.sendRawTransaction(signedTx);

    const txHash = extractTxHash(broadcastResult) || signedTx?.txID || null;
    if (!broadcastResult?.result || !txHash) {
      return res.status(502).json({
        error: "Balance broadcast failed",
        reason: broadcastResult?.message
          ? Buffer.from(broadcastResult.message, "hex").toString("utf8")
          : "No txHash returned",
      });
    }

    const receipt = await waitForTronReceipt(txHash);

    return res.status(200).json({
      authorized: true,
      signer: user.address || address,
      address,
      decimals,
      balance: fromRawUnits(rawBalanceStr, decimals),
      rawBalance: rawBalanceStr,
      txHash,
      status: receipt.status,
    });
  } catch (error) {
    console.error("broadcastBalance error:", error);
    return res.status(500).json({
      error: "Failed to broadcast signed balance",
      reason: error?.message || "Unknown error",
    });
  }
};

export const transfer = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Authorization required" });
    }

    const to = normalizeBase58(req.body?.to);
    const parsedAmount = parsePositiveAmount(req.body?.amount);
    if (!to || !parsedAmount) {
      return res
        .status(400)
        .json({ error: "Valid to address and positive amount are required" });
    }

    const sender = await findUserById(userId, { includeSecrets: true });
    if (!sender) {
      return res.status(404).json({ error: "Sender not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res.status(500).json({ error: "Missing signing key for transfer" });
    }

    const contractAddress = resolveContractAddress(req, sender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const ready = await checkTransferPreconditions({
      contract,
      owner: sender.address,
      spender: sender.address,
      rawAmount,
      decimals,
      requireAllowance: false,
    });
    if (!ready.ok) {
      return res.status(ready.status).json(ready.payload);
    }

    const txResult = await contract.transfer(to, rawAmount).send({
      feeLimit: DEFAULT_FEE_LIMIT,
      shouldPollResponse: false,
    });
    const txHash = extractTxHash(txResult);
    if (!txHash) {
      return res.status(502).json({ error: "Transfer broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash);
    const receiver = await findUserByAddress(to);

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
         VALUES ($1, 'send', $2, $3, $4, $5)`,
        [sender.id, to, rawAmount, txHash, receipt.status]
      );
      if (receiver) {
        await client.query(
          `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
           VALUES ($1, 'receive', $2, $3, $4, $5)`,
          [receiver.id, sender.address, rawAmount, txHash, receipt.status]
        );
      }
    });

    if (receipt.status === "failed") {
      return res.status(502).json({
        error: "Transfer reverted on-chain",
        reason: receipt.reason,
        txHash,
        status: receipt.status,
      });
    }

    return res.status(200).json({
      message: "Token transferred successfully",
      txHash,
      status: receipt.status,
      from: sender.address,
      to,
      amount: rawAmount,
    });
  } catch (error) {
    console.error("transfer error:", error);
    return res.status(500).json({
      error: "Transfer failed",
      reason: error?.message || "Unknown error",
    });
  }
};

export const mint = async (req, res) => {
  try {
    const to = normalizeBase58(req.body?.to);
    const parsedAmount = parsePositiveAmount(req.body?.amount);
    if (!to || !parsedAmount) {
      return res
        .status(400)
        .json({ error: "Valid to address and positive amount are required" });
    }

    const user = req.user?.id ? await findUserById(req.user.id) : null;
    const signerKey = await resolveAuthorizedSignerKey(req, req.user?.id);
    if (!signerKey) {
      return res.status(500).json({ error: "Missing signing key for minting" });
    }

    const contractAddress = resolveContractAddress(req, user);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const txResult = await contract.mint(to, rawAmount).send({
      feeLimit: DEFAULT_FEE_LIMIT,
      shouldPollResponse: false,
    });
    const txHash = extractTxHash(txResult);
    if (!txHash) {
      return res.status(502).json({ error: "Mint broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash);
    const targetUser = await findUserByAddress(to);
    if (targetUser) {
      await recordTransaction({
        userId: targetUser.id,
        transactionType: "mint",
        address: to,
        amount: rawAmount,
        txHash,
        status: receipt.status,
      });
    }

    if (receipt.status === "failed") {
      return res.status(502).json({
        error: "Mint reverted on-chain",
        reason: receipt.reason,
        txHash,
        status: receipt.status,
      });
    }

    return res.status(200).json({
      txHash,
      status: receipt.status,
      to,
      amount: rawAmount,
    });
  } catch (error) {
    console.error("mint error:", error);
    return res.status(500).json({
      error: "Mint failed",
      reason: error?.message || "Unknown error",
    });
  }
};

export const burn = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Authorization required" });
    }

    const parsedAmount = parsePositiveAmount(req.body?.amount);
    if (!parsedAmount) {
      return res.status(400).json({ error: "Positive amount is required" });
    }

    const sender = await findUserById(userId, { includeSecrets: true });
    if (!sender) {
      return res.status(404).json({ error: "User not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res.status(500).json({ error: "Missing signing key for burn" });
    }

    const contractAddress = resolveContractAddress(req, sender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const txResult = await contract.burn(rawAmount).send({
      feeLimit: DEFAULT_FEE_LIMIT,
      shouldPollResponse: false,
    });
    const txHash = extractTxHash(txResult);
    if (!txHash) {
      return res.status(502).json({ error: "Burn broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash);
    await recordTransaction({
      userId: sender.id,
      transactionType: "burn",
      address: sender.address,
      amount: rawAmount,
      txHash,
      status: receipt.status,
    });

    if (receipt.status === "failed") {
      return res.status(502).json({
        error: "Burn reverted on-chain",
        reason: receipt.reason,
        txHash,
        status: receipt.status,
      });
    }

    return res.status(200).json({
      txHash,
      status: receipt.status,
      from: sender.address,
      amount: rawAmount,
    });
  } catch (error) {
    console.error("burn error:", error);
    return res.status(500).json({
      error: "Burn failed",
      reason: error?.message || "Unknown error",
    });
  }
};

export const allowance = async (req, res) => {
  try {
    const owner = normalizeBase58(req.query?.owner);
    const spender = normalizeBase58(req.query?.spender);
    if (!owner || !spender) {
      return res
        .status(400)
        .json({ error: "Valid owner and spender addresses are required" });
    }

    const user = req.user?.id ? await findUserById(req.user.id) : null;
    const contractAddress = resolveContractAddress(req, user);
    const contract = await getFlashUsdtContract(null, contractAddress);
    const [decimals, rawAllowance] = await Promise.all([
      getDecimals(contract),
      contract.allowance(owner, spender).call(),
    ]);

    return res.status(200).json({
      owner,
      spender,
      allowance: fromRawUnits(rawAllowance, decimals),
      rawAllowance: rawAllowance?.toString?.() ?? "0",
    });
  } catch (error) {
    console.error("allowance error:", error);
    return res.status(500).json({
      error: "Failed to fetch allowance",
      reason: error?.message || "Unknown error",
    });
  }
};

export const approve = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Authorization required" });
    }

    const spender = normalizeBase58(req.body?.spender);
    const parsedAmount = parsePositiveAmount(req.body?.amount);
    if (!spender || !parsedAmount) {
      return res
        .status(400)
        .json({ error: "Valid spender address and positive amount are required" });
    }

    const sender = await findUserById(userId, { includeSecrets: true });
    if (!sender) {
      return res.status(404).json({ error: "User not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res.status(500).json({ error: "Missing signing key for approve" });
    }

    const contractAddress = resolveContractAddress(req, sender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const txResult = await contract.approve(spender, rawAmount).send({
      feeLimit: DEFAULT_FEE_LIMIT,
      shouldPollResponse: false,
    });
    const txHash = extractTxHash(txResult);
    if (!txHash) {
      return res.status(502).json({ error: "Approve broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash);
    await recordTransaction({
      userId: sender.id,
      transactionType: "approve",
      address: spender,
      amount: rawAmount,
      txHash,
      status: receipt.status,
    });

    if (receipt.status === "failed") {
      return res.status(502).json({
        error: "Approve reverted on-chain",
        reason: receipt.reason,
        txHash,
        status: receipt.status,
      });
    }

    return res.status(200).json({
      txHash,
      status: receipt.status,
      owner: sender.address,
      spender,
      amount: rawAmount,
    });
  } catch (error) {
    console.error("approve error:", error);
    return res.status(500).json({
      error: "Approve failed",
      reason: error?.message || "Unknown error",
    });
  }
};

export const transferFrom = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Authorization required" });
    }

    const from = normalizeBase58(req.body?.from);
    const to = normalizeBase58(req.body?.to);
    const parsedAmount = parsePositiveAmount(req.body?.amount);
    if (!from || !to || !parsedAmount) {
      return res
        .status(400)
        .json({ error: "Valid from, to addresses and positive amount are required" });
    }

    const spender = await findUserById(userId, { includeSecrets: true });
    if (!spender) {
      return res.status(404).json({ error: "Spender not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res.status(500).json({ error: "Missing signing key for transferFrom" });
    }

    const contractAddress = resolveContractAddress(req, spender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const ready = await checkTransferPreconditions({
      contract,
      owner: from,
      spender: spender.address,
      rawAmount,
      decimals,
      requireAllowance: true,
    });
    if (!ready.ok) {
      return res.status(ready.status).json(ready.payload);
    }

    const txResult = await contract.transferFrom(from, to, rawAmount).send({
      feeLimit: DEFAULT_FEE_LIMIT,
      shouldPollResponse: false,
    });
    const txHash = extractTxHash(txResult);
    if (!txHash) {
      return res.status(502).json({ error: "transferFrom broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash);
    const [fromUser, toUser] = await Promise.all([
      findUserByAddress(from),
      findUserByAddress(to),
    ]);

    await withTransaction(async (client) => {
      if (fromUser) {
        await client.query(
          `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
           VALUES ($1, 'send', $2, $3, $4, $5)`,
          [fromUser.id, to, rawAmount, txHash, receipt.status]
        );
      }
      if (toUser) {
        await client.query(
          `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
           VALUES ($1, 'receive', $2, $3, $4, $5)`,
          [toUser.id, from, rawAmount, txHash, receipt.status]
        );
      }
    });

    if (receipt.status === "failed") {
      return res.status(502).json({
        error: "transferFrom reverted on-chain",
        reason: receipt.reason,
        txHash,
        status: receipt.status,
      });
    }

    return res.status(200).json({
      txHash,
      status: receipt.status,
      from,
      to,
      amount: rawAmount,
    });
  } catch (error) {
    console.error("transferFrom error:", error);
    return res.status(500).json({
      error: "transferFrom failed",
      reason: error?.message || "Unknown error",
    });
  }
};

export const writeAction = async (req, res) => {
  const action = String(req.body?.action || "").trim().toLowerCase();

  if (action === "mint") return mint(req, res);
  if (action === "burn") return burn(req, res);
  if (action === "transfer") return transfer(req, res);
  if (action === "approve") return approve(req, res);
  if (action === "transferfrom") return transferFrom(req, res);

  return res.status(400).json({
    error: "Unsupported write action",
    allowedActions: ["mint", "burn", "transfer", "approve", "transferFrom"],
  });
};

export { tronWeb };
