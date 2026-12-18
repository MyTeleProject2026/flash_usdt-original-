import express from 'express';
const router = express.Router();
import * as tokenController from '../controllers/tokenController.js';

router.get('/balance', tokenController.getBalance);
router.get('/allowance', tokenController.getAllowance);

router.post('/transfer', tokenController.transfer);
router.post('/mint', tokenController.mint);
router.post('/burn', tokenController.burn);
router.post('/approve', tokenController.approve);
router.post('/transferFrom', tokenController.transferFrom);
router.post('/transfer-from', tokenController.transferFrom);
router.post('/tranferFrom', tokenController.transferFrom);

export default router;
