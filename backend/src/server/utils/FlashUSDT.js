import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TronWeb } from "tronweb";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadAbi() {
  if (process.env.FLASHUSDT_ABI) {
    const parsed = JSON.parse(process.env.FLASHUSDT_ABI);
    return Array.isArray(parsed) ? parsed : parsed.abi;
  }

  const abiPath = path.resolve(__dirname, "../../contracts/FlashUSDT.json");
  const artifact = JSON.parse(fs.readFileSync(abiPath, "utf8"));
  return Array.isArray(artifact) ? artifact : artifact.abi;
}

const fullHost = (process.env.TRON_FULL_HOST || "https://api.trongrid.io").trim();
const flashUsdtAddress = String(process.env.FLASHUSDT_ADDRESS || "").trim();

if (!flashUsdtAddress) {
  throw new Error("Missing FLASHUSDT_ADDRESS environment variable");
}

const baseHeaders = process.env.TRONGRID_API_KEY
  ? { "TRON-PRO-API-KEY": process.env.TRONGRID_API_KEY.trim() }
  : undefined;

const defaultPrivateKey = process.env.TRON_PRIVATE_KEY?.trim() || undefined;

function createTronWebInstance(privateKey) {
  return new TronWeb({
    fullHost,
    ...(privateKey ? { privateKey } : {}),
    ...(baseHeaders ? { headers: baseHeaders } : {}),
  });
}

const tronWeb = createTronWebInstance(defaultPrivateKey);
const flashUsdtABI = loadAbi();
const FlashUSDT = tronWeb.contract(flashUsdtABI, flashUsdtAddress);

export async function getFlashUsdtContract(signerPrivateKey) {
  const key =
    typeof signerPrivateKey === "string" && signerPrivateKey.trim()
      ? signerPrivateKey.trim()
      : defaultPrivateKey;

  if (!key) {
    return tronWeb.contract(flashUsdtABI, flashUsdtAddress);
  }

  const client = createTronWebInstance(key);
  return client.contract(flashUsdtABI, flashUsdtAddress);
}

export { FlashUSDT, tronWeb, flashUsdtAddress, flashUsdtABI };
export default FlashUSDT;
