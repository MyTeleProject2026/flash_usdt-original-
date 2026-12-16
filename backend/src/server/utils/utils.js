import TronWebPkg from "tronweb";
import dotenv from "dotenv";

dotenv.config();

const TronWeb = TronWebPkg.TronWeb || TronWebPkg;

function requireEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function parseAbi(rawAbi) {
  let parsed;
  try {
    parsed = JSON.parse(rawAbi);
  } catch (err) {
    throw new Error(`Invalid FLASHUSDT_ABI JSON: ${err.message}`);
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("FLASHUSDT_ABI must be a non-empty JSON array");
  }

  return parsed;
}

const fullHost = (process.env.TRON_FULL_HOST || "https://api.trongrid.io").trim();
const privateKey = requireEnv("TRON_PRIVATE_KEY");
const flashUsdtAddress = requireEnv("FLASHUSDT_ADDRESS");
const flashUsdtABI = parseAbi(requireEnv("FLASHUSDT_ABI"));

const tronWeb = new TronWeb({
  fullHost,
  privateKey,
});

const FlashUSDT = tronWeb.contract(flashUsdtABI, flashUsdtAddress);

export { tronWeb, flashUsdtAddress, flashUsdtABI };
export default FlashUSDT;
