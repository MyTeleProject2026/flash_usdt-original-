import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import TronWeb from 'tronweb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// From backend/src/server/utils/ (and backend/dist/server/utils/),
// go up 4 levels to repo root, then into token_dev/build/contracts/
const artifactPath = path.resolve(
  __dirname,
  '../../../../token_dev/build/contracts/FlashUSDT.json'
);

let FlashUSDT = null;

if (fs.existsSync(artifactPath)) {
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  const contractAddress =
    process.env.FLASH_USDT_CONTRACT_ADDRESS ||
    Object.values(artifact.networks || {}).find((n) => n?.address)?.address;

  if (contractAddress && Array.isArray(artifact.abi)) {
    const tronWeb = new TronWeb({
      fullHost: process.env.TRON_FULL_HOST || 'https://api.trongrid.io',
      privateKey: process.env.TRON_PRIVATE_KEY,
    });

    FlashUSDT = await tronWeb.contract(artifact.abi, contractAddress);
  }
}

export default FlashUSDT;
