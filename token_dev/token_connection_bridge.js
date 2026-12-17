import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const primaryArtifactPath = path.resolve(
  __dirname,
  "build/contracts/FlashUSDT.json"
);
const migrationArtifactPath = path.resolve(
  __dirname,
  "migrations/build/contracts/FlashUSDT.json"
);

function loadTronboxConfig() {
  for (const configFile of ["./tronbox-config.js", "./tronbox.js"]) {
    try {
      return require(configFile);
    } catch (err) {
      if (err?.code !== "MODULE_NOT_FOUND") {
        throw err;
      }
    }
  }
  return null;
}

const tronboxConfig = loadTronboxConfig();

function loadContractArtifact() {
  for (const candidate of [primaryArtifactPath, migrationArtifactPath]) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, "utf8"));
      }
    } catch (err) {
      // Continue to next artifact candidate
    }
  }
  return null;
}

const flashUsdtArtifact = loadContractArtifact();

export const TOKEN_DEV_CONNECTION = {
  backendBaseUrl: "https://flash-usdt-i41s.onrender.com",
  authEndpoints: {
    register: "https://flash-usdt-i41s.onrender.com/api/auth/register",
    login: "https://flash-usdt-i41s.onrender.com/api/auth/login",
  },
  tokenEndpoints: {
    balance: "https://flash-usdt-i41s.onrender.com/api/token/balance",
    allowance: "https://flash-usdt-i41s.onrender.com/api/token/allowance",
    transfer: "https://flash-usdt-i41s.onrender.com/api/token/transfer",
    mint: "https://flash-usdt-i41s.onrender.com/api/token/mint",
    burn: "https://flash-usdt-i41s.onrender.com/api/token/burn",
    approve: "https://flash-usdt-i41s.onrender.com/api/token/approve",
    //transferFrom: "https://flash-usdt-i41s.onrender.com//api/token/transferFrom",
  },
  contractName: flashUsdtArtifact?.contractName || "FlashUSDT",
  abi: flashUsdtArtifact?.abi || [],
  deployedNetworks: flashUsdtArtifact?.networks || {},
  tronboxNetworks: tronboxConfig?.networks || {},
  compiler: tronboxConfig?.compilers?.solc || { version: "0.8.0" },
};

export function getContractAddressForNetwork(networkId) {
  const networks = TOKEN_DEV_CONNECTION.deployedNetworks;
  if (!networkId) {
    const firstKey = Object.keys(networks)[0];
    return firstKey ? networks[firstKey]?.address || null : null;
  }
  return networks[String(networkId)]?.address || null;
}

export function getTokenConnectionSummary() {
  return {
    contractName: TOKEN_DEV_CONNECTION.contractName,
    hasArtifact: Boolean(flashUsdtArtifact),
    abiMethodCount: TOKEN_DEV_CONNECTION.abi.length,
    deployedNetworkIds: Object.keys(TOKEN_DEV_CONNECTION.deployedNetworks),
    configuredTronboxNetworks: Object.keys(TOKEN_DEV_CONNECTION.tronboxNetworks),
    tokenEndpoints: TOKEN_DEV_CONNECTION.tokenEndpoints,
  };
}

export default TOKEN_DEV_CONNECTION;
