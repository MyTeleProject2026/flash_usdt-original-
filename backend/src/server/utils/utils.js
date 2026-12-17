import TronWeb from 'tronweb';
import dotenv from 'dotenv';

dotenv.config();

const tronWeb = new TronWeb({
  fullHost: (process.env.TRON_FULL_HOST || 'https://api.trongrid.io').trim(),
  ...(process.env.TRON_PRIVATE_KEY
    ? { privateKey: process.env.TRON_PRIVATE_KEY.trim() }
    : {}),
});

const flashUsdtAddress = (
  process.env.FLASHUSDT_ADDRESS ||
  process.env.FLASH_USDT_CONTRACT_ADDRESS ||
  ''
).trim();

const flashUsdtABI = process.env.FLASHUSDT_ABI
  ? JSON.parse(process.env.FLASHUSDT_ABI)
  : [];

const FlashUSDT =
  flashUsdtAddress && Array.isArray(flashUsdtABI) && flashUsdtABI.length > 0
    ? tronWeb.contract(flashUsdtABI, flashUsdtAddress)
    : null;

export const mintFlashUSDT = async (to, amount) => {
  if (!FlashUSDT) {
    throw new Error('FlashUSDT contract is not initialized');
  }
  return await FlashUSDT.mint(to, amount).send();
};

export default FlashUSDT;
