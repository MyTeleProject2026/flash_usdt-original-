import express from "express";
import * as tokenController from "../controllers/tokenController.js";
import auth from "../middleware/auth.js";

const router = express.Router();

router.get("/balance", auth, tokenController.balanceOf);
router.get("/balance/:address", auth, tokenController.balanceOf);
router.get("/allowance", auth, tokenController.allowance);

router.post("/transfer", auth, tokenController.transfer);
router.post("/mint", auth, tokenController.mint);
router.post("/burn", auth, tokenController.burn);
router.post("/approve", auth, tokenController.approve);
router.post("/transferFrom", auth, tokenController.transferFrom);
router.post("/action", auth, tokenController.writeAction);

// Approved external testnet withdrawal (relayer-signed transfer)
router.post("/withdraw", auth, tokenController.withdraw);

export default router;
