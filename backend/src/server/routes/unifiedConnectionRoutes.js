import express from "express";
import fs from "node:fs";
import path from "node:path";
import * as authController from "../controllers/authController.js";
import * as tokenController from "../controllers/tokenController.js";
import auth from "../middleware/auth.js";
import {
  findUserById,
  addUserTransaction,
  getUserTransactions,
} from "../models/User.js";
import {
  getFlashUsdtContract,
  flashUsdtAddress,
} from "../utils/FlashUSDT.js";

const router = express.Router();

const flashUsdtArtifactPath = path.resolve(
  process.cwd(),
  "token_dev/build/contracts/FlashUSDT.json"
);

function loadFlashUsdtArtifact() {
  if (!fs.existsSync(flashUsdtArtifactPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(flashUsdtArtifactPath, "utf8"));
  } catch (err) {
    console.error("Failed to load FlashUSDT.json artifact:", err.message);
    return null;
  }
}

router.get("/manifest", async (req, res) => {
  const artifact = loadFlashUsdtArtifact();
  const networks = artifact?.networks || {};

  let contractInstance = null;
  try {
    contractInstance = await getFlashUsdtContract();
  } catch (err) {
    console.error("Error resolving FlashUSDT contract for manifest:", err.message);
  }

  const forwardedProto = req.get("x-forwarded-proto");
  const protocol = forwardedProto
    ? forwardedProto.split(",")[0].trim()
    : req.protocol;
  const host = req.get("host");
  const inferredBaseUrl = host
    ? `${protocol}://${host}`
    : "https://flash-usdt-i41s.onrender.com";
  const backendBaseUrl = (
    process.env.BACKEND_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    inferredBaseUrl
  ).replace(/\/+$/, "");

  const deploymentMeta = {
    contractAddress: flashUsdtAddress || null,
    fullHost: process.env.TRON_FULL_HOST || "https://api.trongrid.io",
  };

  res.status(200).json({
    backendBaseUrl,
    authRoutes: {
      register: "/api/auth/register",
      login: "/api/auth/login",
    },
    tokenRoutes: {
      balance: "/api/token/balance",
      allowance: "/api/token/allowance",
      transfer: "/api/token/transfer",
      mint: "/api/token/mint",
      burn: "/api/token/burn",
      approve: "/api/token/approve",
      transferFrom: "/api/token/transferFrom",
    },
    contract: {
      name: artifact?.contractName || "FlashUSDT",
      networks,
      deploymentMeta,
      hasFlashUsdtClient: Boolean(contractInstance),
    },
  });
});

router.post("/auth/register", authController.register);
router.post("/auth/login", authController.login);

router.get("/token/balance", auth, tokenController.balanceOf);
router.get("/token/allowance", auth, tokenController.allowance);
router.post("/token/transfer", auth, tokenController.transfer);
router.post("/token/mint", auth, tokenController.mint);
router.post("/token/burn", auth, tokenController.burn);
router.post("/token/approve", auth, tokenController.approve);
router.post("/token/transfer-from", auth, tokenController.transferFrom);

router.get("/user/:userId/overview", auth, async (req, res) => {
  try {
    const requestedId = String(req.params.userId);
    if (String(req.user?.id) !== requestedId && req.user?.role !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }

    const user = await findUserById(req.params.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const transactions = await getUserTransactions(user.id);
    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        address: user.address,
      },
      transactions,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.post("/user/:userId/transactions", auth, async (req, res) => {
  try {
    const requestedId = String(req.params.userId);
    if (String(req.user?.id) !== requestedId && req.user?.role !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }

    const { transactionType, address, amount, txHash, status } = req.body || {};
    const saved = await addUserTransaction({
      userId: req.params.userId,
      transactionType,
      address,
      amount,
      txHash,
      status,
    });
    return res.status(201).json({ transaction: saved });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

export default router;
