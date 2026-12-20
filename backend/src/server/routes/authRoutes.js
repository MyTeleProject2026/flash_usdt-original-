import express from "express";
import * as authController from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import {
  configureAccountToken,
  grantAccountOnChainPermission,
} from "../controllers/accountTokenController.js";

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);

// Account + token config and optional on-chain grant
router.post("/token-config", requireAuth, configureAccountToken);
router.post("/grant-minter", requireAuth, grantAccountOnChainPermission);

export default router;
