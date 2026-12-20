import fs from "node:fs";
import path from "node:path";
import { TronWeb } from "tronweb";

function resolveBaseDir() {
  if (typeof __dirname === "string" && __dirname) {
    return __dirname;
  }
  return process.cwd();
}

const __dirnameResolved = resolveBaseDir();

function loadAbi() {
  if (process.env.FLASHUSDT_ABI) {
    const parsed = JSON.parse(process.env.FLASHUSDT_ABI);
    return Array.isArray(parsed) ? parsed : parsed.abi;
  }

  const candidates = [
    path.resolve(__dirnameResolved, "../../contracts/FlashUSDT.json"),
    path.resolve(process.cwd(), "token_dev/build/contracts/FlashUSDT.json"),
    path.resolve(process.cwd(), "../token_dev/build/contracts/FlashUSDT.json"),
  ];

  const abiPath = candidates.find((p) => fs.existsSync(p));
  if (!abiPath) {
    throw new Error(`FlashUSDT.json artifact not found. Checked: ${candidates.join(", ")}`);
  }

  const artifact = JSON.parse(fs.readFileSync(abiPath, "utf8"));
  return Array.isArray(artifact) ? artifact : artifact.abi;
}
