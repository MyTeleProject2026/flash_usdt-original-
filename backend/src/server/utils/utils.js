import TronWeb from 'tronweb';
import dotenv from 'dotenv';

dotenv.config();

const TronWebCtor = TronWeb && TronWeb.default ? TronWeb.default : TronWeb;

const tronWeb = new TronWebCtor({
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

function parseAbi(rawAbi) {
  if (!rawAbi) return [];
  try {
    const parsed = JSON.parse(rawAbi);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Invalid FLASHUSDT_ABI JSON:', err);
    return [];
  }
}

const flashUsdtABI = parseAbi(process.env.FLASHUSDT_ABI);

let flashUsdtPromise = null;

export async function getFlashUSDTContract() {
  if (!flashUsdtAddress || flashUsdtABI.length === 0) {
    return null;
  }

  if (!flashUsdtPromise) {
    flashUsdtPromise = tronWeb
      .contract(flashUsdtABI, flashUsdtAddress)
      .catch((err) => {
        flashUsdtPromise = null;
        throw err;
      });
  }

  return flashUsdtPromise;
}

const FlashUSDT = flashUsdtAddress && flashUsdtABI.length > 0 ? getFlashUSDTContract() : null;

export const mintFlashUSDT = async (to, amount) => {
  const contract = await getFlashUSDTContract();
  if (!contract) {
    throw new Error('FlashUSDT contract is not initialized');
  }
  return await contract.mint(to, amount).send();
};

export { tronWeb };
export default FlashUSDT;
