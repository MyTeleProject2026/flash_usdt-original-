import asyncHandler from "express-async-handler";
import { TronWeb } from "tronweb";
import {
  findUserByAddress,
  findUserById,
  recordTransaction,
  updateUserTokenConfig,
} from "../models/User.js";
import { getFlashUsdtContract, tronWeb } from "../utils/FlashUSDT.js";

const DEFAULT_FEE_LIMIT = Number(process.env.TRON_FEE_LIMIT || 100_000_000);
const POLL_ATTEMPTS = Number(process.env.TRON_RECEIPT_POLL_ATTEMPTS || 15);
const POLL_INTERVAL_MS = Number(process.env.TRON_RECEIPT_POLL_INTERVAL_MS || 2000);

function toBase58(value) {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!TronWeb.isAddress(trimmed)) return null;
  return trimmed.startsWith("T") ? trimmed : tronWeb.address.fromHex(trimmed);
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
  { attempts = POLL_ATTEMPTS, intervalMs = POLL_INTERVAL_MS } = {}
) {
  if (!txHash) {
    return { status: "failed", info: null, reason: "Missing transaction hash" };
  }

  for (let i = 0; i < attempts; i += 1) {
    try {
      const info = await tronWeb.trx.getTransactionInfo(txHash);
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

function resolveGrantMethod(contract, requestedMethod) {
  const candidates = requestedMethod
    ? [String(requestedMethod).trim()]
    : ["addMinter", "grantMinter", "setMinter"];

  for (const name of candidates) {
    if (name && typeof contract[name] === "function") {
      return name;
    }
  }
  return null;
}

// POST /api/account/token-config
export const configureAccountToken = asyncHandler(async (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: "Authorization required" });
  }

  const user = await findUserById(userId);
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  const accountAddress = toBase58(req.body?.address || user.address);
  const contractAddress = toBase58(
    req.body?.contractAddress || user.contract_address
  );
  if (!accountAddress || !contractAddress) {
    return res.status(400).json({
      error: "Valid account address and contractAddress are required",
    });
  }

  const contract = await getFlashUsdtContract(null, contractAddress);
  const rawDecimals = await contract.decimals().call();
  const parsedDecimals = Number(rawDecimals?.toString?.() ?? 6);
  const decimals =
    Number.isInteger(parsedDecimals) && parsedDecimals >= 0 && parsedDecimals <= 18
      ? parsedDecimals
      : 6;

  const updated = await updateUserTokenConfig({
    userId,
    address: accountAddress,
    contractAddress,
    decimals,
  });

  return res.status(200).json({
    message: "Account token configuration saved",
    user: {
      id: updated.id,
      address: updated.address,
      contractAddress: updated.contract_address,
      decimals: updated.token_decimals,
    },
  });
});

// POST /api/account/grant-minter (optional on-chain grant)
export const grantAccountOnChainPermission = asyncHandler(async (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: "Authorization required" });
  }

  // Enforce admin/operator authorization if your JWT includes role
  if (req.user?.role && req.user.role !== "admin") {
    return res.status(403).json({ error: "Admin role required for on-chain grant" });
  }

  const requester = await findUserById(userId);
  if (!requester) {
    return res.status(404).json({ error: "User not found" });
  }

  const targetAddress = toBase58(req.body?.address || requester.address);
  const contractAddress = toBase58(
    req.body?.contractAddress || requester.contract_address
  );
  if (!targetAddress || !contractAddress) {
    return res.status(400).json({
      error: "Valid target address and contractAddress are required",
    });
  }

  // Prefer a KMS/Vault-injected admin signer; env var is a fallback only
  const adminSignerKey = (
    req.body?.adminSignerKey ||
    process.env.CONTRACT_ADMIN_PRIVATE_KEY ||
    process.env.TRON_PRIVATE_KEY ||
    ""
  ).trim();
  if (!adminSignerKey) {
    return res.status(500).json({
      error: "Missing contract admin signer key for on-chain grant",
    });
  }

  const contract = await getFlashUsdtContract(adminSignerKey, contractAddress);
  const methodName = resolveGrantMethod(contract, req.body?.method);
  if (!methodName) {
    return res.status(400).json({
      error: "Contract ABI does not expose addMinter, grantMinter, or setMinter",
    });
  }

  const grantArg =
    methodName === "setMinter" ? [targetAddress, true] : [targetAddress];
  const txResult = await contract[methodName](...grantArg).send({
    feeLimit: DEFAULT_FEE_LIMIT,
    shouldPollResponse: false,
  });

  const txHash = extractTxHash(txResult);
  if (!txHash) {
    return res.status(502).json({
      error: "Grant broadcast returned no txHash",
    });
  }

  const receipt = await waitForTronReceipt(txHash);
  const targetUser = await findUserByAddress(targetAddress);

  if (targetUser) {
    await recordTransaction({
      userId: targetUser.id,
      transactionType: "grant_minter",
      address: targetAddress,
      amount: "0",
      txHash,
      status: receipt.status,
    });
  }

  if (receipt.status === "failed") {
    return res.status(502).json({
      error: "On-chain permission grant reverted",
      reason: receipt.reason,
      method: methodName,
      txHash,
      status: receipt.status,
    });
  }

  return res.status(200).json({
    message: "On-chain permission granted",
    method: methodName,
    address: targetAddress,
    contractAddress,
    txHash,
    status: receipt.status,
  });
});
