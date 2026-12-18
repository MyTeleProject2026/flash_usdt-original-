import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import TronWeb from 'tronweb';

const require = createRequire(import.meta.url);

const fullHost = process.env.TRON_FULL_HOST || 'https://api.trongrid.io';
const contractAddress =
  process.env.FLASH_USDT_CONTRACT_ADDRESS || process.env.TRON_CONTRACT_ADDRESS || '';
const privateKey = process.env.TRON_PRIVATE_KEY || undefined;

const candidateAbiPaths = [
  path.resolve(process.cwd(), 'token_dev/build/contracts/FlashUSDT.json'),
  path.resolve(process.cwd(), '../token_dev/build/contracts/FlashUSDT.json'),
];

function loadAbi() {
  for (const abiPath of candidateAbiPaths) {
    if (fs.existsSync(abiPath)) {
      const artifact = require(abiPath);
      if (Array.isArray(artifact?.abi)) return artifact.abi;
    }
  }
  return null;
}

const abi = loadAbi();

let FlashUSDT = null;

if (abi && contractAddress) {
  const tronWeb = new TronWeb({
    fullHost,
    ...(privateKey ? { privateKey } : {}),
  });
  FlashUSDT = tronWeb.contract(abi, contractAddress);
}

export default FlashUSDT;
