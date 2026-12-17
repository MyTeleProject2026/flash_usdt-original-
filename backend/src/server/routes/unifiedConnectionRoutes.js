import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as authController from "../controllers/authController.js";
import * as tokenController from "../controllers/tokenController.js";
import User, {
  findUserById,
  addUserTransaction,
  getUserTransactions,
} from "../models/User.js";
import FlashUSDT from "../utils/FlashUSDT.js";
import auth from "../middleware/auth.js";

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const flashUsdtArtifactPath = path.resolve(
  __dirname,
  "../../../../token_dev/build/contracts/FlashUSDT.json"
);

let flashUsdtArtifact = null;
try {
  if (fs.existsSync(flashUsdtArtifactPath)) {
    flashUsdtArtifact = JSON.parse(fs.readFileSync(flashUsdtArtifactPath, "utf8"));
  }
} catch (err) {
  console.error("Failed to load FlashUSDT.json artifact:", err.message);
}

// Route map connecting auth, token, DB, and token_dev contract metadata
router.get("/manifest", (req, res) => {
  const networks = flashUsdtArtifact?.networks || {};
  res.status(200).json({
    backendBaseUrl: "https://flash-usdt-i41s.onrender.com",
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
      transferFrom: "/api/token/tranferFrom",
    },
    contract: {
      name: flashUsdtArtifact?.contractName || "FlashUSDT",
      networks,
      hasFlashUsdtClient: Boolean(FlashUSDT),
    },
  });
});

// Direct pass-throughs to existing auth & token controllers
router.post("/auth/register", authController.register);
router.post("/auth/login", authController.login);
router.get("/token/balance", auth, tokenController.getBalance);
router.get("/token/allowance", auth, tokenController.getAllowance);
router.post("/token/transfer", auth, tokenController.transfer);
router.post("/token/mint", auth, tokenController.mint);
router.post("/token/burn", auth, tokenController.burn);
router.post("/token/approve", auth, tokenController.approve);
router.post("/token/transfer-from", auth, tokenController.transferFrom);

// PostgreSQL user & transaction history helpers via User.js
router.get("/user/:userId/overview", auth, async (req, res) => {
  try {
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
    const { transactionType, address, amount } = req.body;
    const saved = await addUserTransaction({
      userId: req.params.userId,
      transactionType,
      address,
      amount,
    });
    return res.status(201).json({ transaction: saved, userExists: Boolean(User) });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

export default router;
