import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TronWeb } from 'tronweb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadAbi() {
  if (process.env.FLASHUSDT_ABI) {
    const parsed = JSON.parse(process.env.FLASHUSDT_ABI);
    return Array.isArray(parsed) ? parsed : parsed.abi;
  }

  const abiPath = path.resolve(__dirname, '../../contracts/FlashUSDT.json');
  const artifact = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
  return Array.isArray(artifact) ? artifact : artifact.abi;
}

const fullHost = process.env.TRON_FULL_HOST || 'https://api.trongrid.io';
const flashUsdtAddress = process.env.FLASHUSDT_ADDRESS;

if (!flashUsdtAddress) {
  throw new Error('Missing FLASHUSDT_ADDRESS environment variable');
}

const tronWebOptions = {
  fullHost,
  ...(process.env.TRON_PRIVATE_KEY ? { privateKey: process.env.TRON_PRIVATE_KEY } : {}),
  ...(process.env.TRONGRID_API_KEY ? { headers: { 'TRON-PRO-API-KEY': process.env.TRONGRID_API_KEY } } : {}),
};

const tronWeb = new TronWeb(tronWebOptions);
const flashUsdtABI = loadAbi();

// Export both the contract instance and tronWeb so controllers can use helpers (toSun, fromSun, isAddress)
export const FlashUSDT = tronWeb.contract(flashUsdtABI, flashUsdtAddress);
export { tronWeb, flashUsdtAddress, flashUsdtABI };
export default FlashUSDT;
