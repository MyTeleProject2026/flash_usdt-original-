// backend/src/server/controllers/tokenController.js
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
    process.env.FLASHUSDT_CONTRACT_ADDRESS ||
    process.env.TRON_CONTRACT_ADDRESS ||
    undefined
  );
}

function normalizeSignerKey(rawKey) {
  if (!rawKey) return "";
  const cleaned = String(rawKey).trim().replace(/^0x/i, "");
  return /^[0-9a-fA-F]{64}$/.test(cleaned) ? cleaned : "";
}

function extractTxHash(txResult) {
  if (!txResult) return null;
  if (typeof txResult === "string") return txResult;
  return txResult.txid || txResult.transaction?.txID || null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(err) {
  const msg = String(err?.message || err || "");
  return (
    err?.response?.status === 429 ||
    err?.status === 429 ||
    msg.includes("429") ||
    msg.toLowerCase().includes("credit rate exceeded")
  );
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
      if (isRateLimitError(err)) {
        await sleep(Math.max(intervalMs * 2, 4000));
        continue;
      }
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

  if (!userId) return "";
  const user = await findUserById(userId, { includeSecrets: true });
  if (!user?.encrypted_private_key) {
    return "";
  }
  try {
    return normalizeSignerKey(decryptPrivateKey(user.encrypted_private_key));
  } catch (err) {
    console.warn(`Failed to decrypt private key for user ${userId}:`, err?.message || err);
    return "";
  }
}

async function resolveAuthorizedSignerKey(req, userId) {
  const envKey = normalizeSignerKey(process.env.TRON_PRIVATE_KEY);
  if (envKey) return envKey;
  return resolveSignerPrivateKey(userId, req.body?.privateKey);
}

function createSignerTronWeb(signerKey) {
  const fullHost = (
    process.env.TRON_FULL_HOST ||
    process.env.TRON_PRO_HOST ||
    tronWeb.fullHost ||
    "https://api.trongrid.io"
  ).trim();
  const apiKey = (
    process.env.TRON_PRO_API_KEY ||
    process.env.TRONGRID_API_KEY ||
    ""
  ).trim();
  const headers = apiKey ? { "TRON-PRO-API-KEY": apiKey } : {};
  const client = new TronWeb({
    fullHost,
    ...(Object.keys(headers).length ? { headers } : {}),
    privateKey: signerKey,
  });
  client.setPrivateKey(signerKey);
  return client;
}

async function signAndBroadcastContractCall({
  signerKey,
  contractAddress,
  functionSelector,
  parameters,
}) {
  const normalizedContract = normalizeBase58(contractAddress);
  if (!normalizedContract) {
    throw new Error(
      "Missing or invalid FLASHUSDT_CONTRACT_ADDRESS (or TRON_CONTRACT_ADDRESS)"
    );
  }

  const signerClient = createSignerTronWeb(signerKey);
  const signerAddress = TronWeb.address.fromPrivateKey(signerKey);

  const built = await signerClient.transactionBuilder.triggerSmartContract(
    normalizedContract,
    functionSelector,
    {
      feeLimit: DEFAULT_FEE_LIMIT,
      callValue: 0,
      from: signerAddress,
    },
    parameters,
    signerAddress
  );

  const unsignedTx = built?.transaction || built;
  if (!unsignedTx?.raw_data) {
    throw new Error("Failed to build unsigned TRON transaction");
  }

  const signedTx = await signerClient.trx.sign(unsignedTx, signerKey);
  const sigCount = Array.isArray(signedTx?.signature) ? signedTx.signature.length : 0;
  if (sigCount === 0) {
    throw new Error("Transaction signing produced no signature");
  }

  const broadcastResult = await signerClient.trx.sendRawTransaction(signedTx);
  const txHash = extractTxHash(broadcastResult) || signedTx?.txID || null;

  if (!broadcastResult?.result && broadcastResult?.code !== "SUCCESS") {
    const decodedMessage = broadcastResult?.message
      ? Buffer.from(broadcastResult.message, "hex").toString("utf8") ||
        broadcastResult.message
      : "Broadcast rejected";
    console.warn("TRON broadcast rejected", {
      signerAddress,
      contractAddress: normalizedContract,
      functionSelector,
      sigCount,
      txID: signedTx?.txID,
      code: broadcastResult?.code,
      decodedMessage,
    });
    const err = new Error(
      `${decodedMessage}${broadcastResult?.code ? ` (${broadcastResult.code})` : ""}`
    );
    err.code = broadcastResult?.code;
    throw err;
  }

  return { txHash, signerAddress, client: signerClient };
}

async function findUserBySafeAddress(rawAddress) {
  const normalized = normalizeBase58(rawAddress);
  if (!normalized) return null;
  return findUserByAddress(normalized);
}

async function checkTransferPreconditions({
  contract,
  owner,
  spender,
  rawAmount,
  decimals,
  requireAllowance = false,
}) {
  const safeOwner = normalizeBase58(owner);
  const safeSpender = normalizeBase58(spender);
  if (!safeOwner || (requireAllowance && !safeSpender)) {
    return {
      ok: false,
      status: 400,
      payload: {
        error: "Invalid stored Base58 address for transfer check",
      },
    };
  }

  const needed = BigInt(rawAmount);
  const rawBalance = await contract.balanceOf(safeOwner).call();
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
    const rawAllowance = await contract.allowance(safeOwner, safeSpender).call();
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

    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const rawAddress = req.body?.address || user.address;
    const address = normalizeBase58(rawAddress);
    if (!address) {
      return res.status(400).json({ error: "Valid TRON address is required" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res
        .status(500)
        .json({ error: "Missing server TRON_PRIVATE_KEY signer" });
    }

    const contractAddress = resolveContractAddress(req, user);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const [decimals, rawBalance] = await Promise.all([
      getDecimals(contract),
      contract.balanceOf(address).call(),
    ]);
    const rawBalanceStr = rawBalance?.toString?.() ?? "0";

    const signerClient = createSignerTronWeb(signerKey);
    const signerAddress = TronWeb.address.fromPrivateKey(signerKey);

    const unsignedTx = await signerClient.transactionBuilder.sendTrx(
      address,
      0,
      signerAddress
    );
    const signedTx = await signerClient.trx.sign(unsignedTx, signerKey);
    const broadcastResult = await signerClient.trx.sendRawTransaction(signedTx);

    const txHash = extractTxHash(broadcastResult) || signedTx?.txID || null;
    if (!broadcastResult?.result || !txHash) {
      return res.status(502).json({
        error: "Balance broadcast failed",
        reason: broadcastResult?.message
          ? Buffer.from(broadcastResult.message, "hex").toString("utf8")
          : "No txHash returned",
      });
    }

    const receipt = await waitForTronReceipt(txHash, { client: signerClient });

    return res.status(200).json({
      authorized: true,
      signer: signerAddress,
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

    const sender = await findUserById(userId);
    if (!sender) {
      return res.status(404).json({ error: "Sender not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res
        .status(500)
        .json({ error: "Missing server TRON_PRIVATE_KEY signer" });
    }

    const contractAddress = resolveContractAddress(req, sender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const fallbackSignerAddress = TronWeb.address.fromPrivateKey(signerKey);
    const accountAddress = normalizeBase58(sender.address) || fallbackSignerAddress;

    const { txHash, signerAddress, client } = await signAndBroadcastContractCall({
      signerKey,
      contractAddress,
      functionSelector: "transfer(address,uint256)",
      parameters: [
        { type: "address", value: to },
        { type: "uint256", value: rawAmount },
      ],
    });
    if (!txHash) {
      return res.status(502).json({ error: "Transfer broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash, { client });
    const receiver = await findUserBySafeAddress(to);

    await withTransaction(async (clientDb) => {
      await clientDb.query(
        `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
         VALUES ($1, 'send', $2, $3, $4, $5)`,
        [sender.id, to, rawAmount, txHash, receipt.status]
      );
      if (receiver) {
        await clientDb.query(
          `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
           VALUES ($1, 'receive', $2, $3, $4, $5)`,
          [receiver.id, accountAddress, rawAmount, txHash, receipt.status]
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
      from: signerAddress,
      accountAddress,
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
      return res
        .status(500)
        .json({ error: "Missing server TRON_PRIVATE_KEY signer" });
    }

    const contractAddress = resolveContractAddress(req, user);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const { txHash, client } = await signAndBroadcastContractCall({
      signerKey,
      contractAddress,
      functionSelector: "mint(address,uint256)",
      parameters: [
        { type: "address", value: to },
        { type: "uint256", value: rawAmount },
      ],
    });
    if (!txHash) {
      return res.status(502).json({ error: "Mint broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash, { client });
    const targetUser = await findUserBySafeAddress(to);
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

    const sender = await findUserById(userId);
    if (!sender) {
      return res.status(404).json({ error: "User not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res
        .status(500)
        .json({ error: "Missing server TRON_PRIVATE_KEY signer" });
    }

    const contractAddress = resolveContractAddress(req, sender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const { txHash, signerAddress, client } = await signAndBroadcastContractCall({
      signerKey,
      contractAddress,
      functionSelector: "burn(uint256)",
      parameters: [{ type: "uint256", value: rawAmount }],
    });
    if (!txHash) {
      return res.status(502).json({ error: "Burn broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash, { client });
    await recordTransaction({
      userId: sender.id,
      transactionType: "burn",
      address: normalizeBase58(sender.address) || signerAddress,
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
      from: signerAddress,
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

    const sender = await findUserById(userId);
    if (!sender) {
      return res.status(404).json({ error: "User not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res
        .status(500)
        .json({ error: "Missing server TRON_PRIVATE_KEY signer" });
    }

    const contractAddress = resolveContractAddress(req, sender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const { txHash, signerAddress, client } = await signAndBroadcastContractCall({
      signerKey,
      contractAddress,
      functionSelector: "approve(address,uint256)",
      parameters: [
        { type: "address", value: spender },
        { type: "uint256", value: rawAmount },
      ],
    });
    if (!txHash) {
      return res.status(502).json({ error: "Approve broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash, { client });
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
      owner: signerAddress,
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

    const spender = await findUserById(userId);
    if (!spender) {
      return res.status(404).json({ error: "Spender not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res
        .status(500)
        .json({ error: "Missing server TRON_PRIVATE_KEY signer" });
    }

    const contractAddress = resolveContractAddress(req, spender);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const { txHash, client } = await signAndBroadcastContractCall({
      signerKey,
      contractAddress,
      functionSelector: "transferFrom(address,address,uint256)",
      parameters: [
        { type: "address", value: from },
        { type: "address", value: to },
        { type: "uint256", value: rawAmount },
      ],
    });
    if (!txHash) {
      return res
        .status(502)
        .json({ error: "transferFrom broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash, { client });
    const [fromUser, toUser] = await Promise.all([
      findUserBySafeAddress(from),
      findUserBySafeAddress(to),
    ]);

    await withTransaction(async (clientDb) => {
      if (fromUser) {
        await clientDb.query(
          `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
           VALUES ($1, 'send', $2, $3, $4, $5)`,
          [fromUser.id, to, rawAmount, txHash, receipt.status]
        );
      }
      if (toUser) {
        await clientDb.query(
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

export const withdraw = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Authorization required" });
    }

    if (req.body?.approved !== true) {
      return res.status(400).json({ error: "Withdrawal must be explicitly approved" });
    }

    const to = normalizeBase58(req.body?.to || req.body?.destinationAddress);
    const parsedAmount = parsePositiveAmount(req.body?.amount);
    if (!to || !parsedAmount) {
      return res
        .status(400)
        .json({ error: "Valid external destination address and positive amount are required" });
    }

    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const signerKey = await resolveAuthorizedSignerKey(req, userId);
    if (!signerKey) {
      return res.status(500).json({ error: "Missing server TRON_PRIVATE_KEY signer" });
    }

    const contractAddress = resolveContractAddress(req, user);
    const contract = await getFlashUsdtContract(signerKey, contractAddress);
    const decimals = await getDecimals(contract);
    const rawAmount = toRawUnits(parsedAmount, decimals);

    const relayerAddress = TronWeb.address.fromPrivateKey(signerKey);
    const precheck = await checkTransferPreconditions({
      contract,
      owner: relayerAddress,
      spender: to,
      rawAmount,
      decimals,
      requireAllowance: false,
    });
    if (!precheck.ok) {
      return res.status(precheck.status).json(precheck.payload);
    }

    const { txHash, signerAddress, client } = await signAndBroadcastContractCall({
      signerKey,
      contractAddress,
      functionSelector: "transfer(address,uint256)",
      parameters: [
        { type: "address", value: to },
        { type: "uint256", value: rawAmount },
      ],
    });
    if (!txHash) {
      return res.status(502).json({ error: "Withdrawal broadcast returned no txHash" });
    }

    const receipt = await waitForTronReceipt(txHash, { client });

    await withTransaction(async (clientDb) => {
      await clientDb.query(
        `INSERT INTO user_transactions (user_id, transaction_type, address, amount, tx_hash, status)
         VALUES ($1, 'withdrawal', $2, $3, $4, $5)`,
        [user.id, to, rawAmount, txHash, receipt.status]
      );
    });

    if (receipt.status === "failed") {
      return res.status(502).json({
        error: "Withdrawal reverted on-chain",
        reason: receipt.reason,
        txHash,
        status: receipt.status,
      });
    }

    return res.status(200).json({
      message: "Withdrawal broadcasted to external address",
      txHash,
      status: receipt.status,
      from: signerAddress,
      to,
      contractAddress,
      amount: parsedAmount,
      rawAmount,
    });
  } catch (error) {
    console.error("withdraw error:", error);
    return res.status(500).json({
      error: "Withdrawal failed",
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
  if (action === "withdraw") return withdraw(req, res);

  return res.status(400).json({
    error: "Unsupported write action",
    allowedActions: ["mint", "burn", "transfer", "approve", "transferFrom", "withdraw"],
  });
};

export { tronWeb, checkTransferPreconditions };
