import fs from "node:fs";
import path from "node:path";
import { TronWeb } from "tronweb";

const __dirnameResolved =
  typeof __dirname === "string" && __dirname ? __dirname : process.cwd();

const DEFAULT_FULL_HOST =
  process.env.TRON_FULL_HOST?.trim() ||
  process.env.TRON_PRO_HOST?.trim() ||
  "https://api.trongrid.io";

const DEFAULT_CONTRACT_ADDRESS = (
  process.env.FLASHUSDT_CONTRACT_ADDRESS ||
  process.env.TRON_CONTRACT_ADDRESS ||
  ""
).trim();

function buildHeaders() {
  const apiKey = (
    process.env.TRON_PRO_API_KEY ||
    process.env.TRONGRID_API_KEY ||
    ""
  ).trim();
  return apiKey ? { "TRON-PRO-API-KEY": apiKey } : {};
}

function normalizePrivateKey(privateKey) {
  if (!privateKey) return undefined;
  const trimmed = String(privateKey).trim().replace(/^0x/i, "");
  return trimmed || undefined;
}

function loadAbi() {
  if (process.env.FLASHUSDT_ABI) {
    const parsed = JSON.parse(process.env.FLASHUSDT_ABI);
    const abi = Array.isArray(parsed) ? parsed : parsed?.abi;
    if (!Array.isArray(abi) || abi.length === 0) {
      throw new Error("FLASHUSDT_ABI is set but contains no ABI array");
    }
    return abi;
  }

  const candidates = [
    path.resolve(__dirnameResolved, "../../contracts/FlashUSDT.json"),
    path.resolve(__dirnameResolved, "../../../token_dev/build/contracts/FlashUSDT.json"),
    path.resolve(process.cwd(), "token_dev/build/contracts/FlashUSDT.json"),
    path.resolve(process.cwd(), "../token_dev/build/contracts/FlashUSDT.json"),
    path.resolve(process.cwd(), "src/contracts/FlashUSDT.json"),
  ];

  const abiPath = candidates.find((p) => fs.existsSync(p));
  if (!abiPath) {
    throw new Error(
      `FlashUSDT.json artifact not found. Checked: ${candidates.join(", ")}`
    );
  }

  const artifact = JSON.parse(fs.readFileSync(abiPath, "utf8"));
  const abi = Array.isArray(artifact) ? artifact : artifact?.abi;
  if (!Array.isArray(abi) || abi.length === 0) {
    throw new Error(`Invalid ABI format in ${abiPath}`);
  }
  return abi;
}

export function createTronWebClient(privateKey) {
  const normalizedKey = normalizePrivateKey(privateKey);
  const headers = buildHeaders();
  const options = {
    fullHost: DEFAULT_FULL_HOST,
    ...(Object.keys(headers).length ? { headers } : {}),
    ...(normalizedKey ? { privateKey: normalizedKey } : {}),
  };

  const client = new TronWeb(options);
  if (normalizedKey) {
    client.setPrivateKey(normalizedKey);
  }
  return client;
}

export const tronWeb = createTronWebClient(process.env.TRON_PRIVATE_KEY);

let cachedAbi = null;
function getCachedAbi() {
  if (!cachedAbi) {
    cachedAbi = loadAbi();
  }
  return cachedAbi;
}

export async function getFlashUsdtContract(signerPrivateKey, contractAddress) {
  const envContractAddress = (
    process.env.FLASHUSDT_CONTRACT_ADDRESS ||
    process.env.TRON_CONTRACT_ADDRESS ||
    DEFAULT_CONTRACT_ADDRESS ||
    ""
  ).trim();
  const rawAddress = (contractAddress || envContractAddress).trim();
  const address =
    rawAddress && TronWeb.isAddress(rawAddress)
      ? rawAddress.startsWith("T")
        ? rawAddress
        : tronWeb.address.fromHex(rawAddress)
      : "";

  if (!address) {
    throw new Error(
      "Missing or invalid FLASHUSDT_CONTRACT_ADDRESS (or TRON_CONTRACT_ADDRESS)"
    );
  }

  const abi = getCachedAbi();
  const client = signerPrivateKey
    ? createTronWebClient(signerPrivateKey)
    : tronWeb;

  return client.contract(abi, address);
}

export function normalizeBigInt(value) {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(normalizeBigInt);
  if (value && typeof value === "object") {
    if (typeof value.toString === "function" && value.constructor?.name === "BigNumber") {
      return value.toString();
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = normalizeBigInt(v);
    }
    return out;
  }
  return value;
}
