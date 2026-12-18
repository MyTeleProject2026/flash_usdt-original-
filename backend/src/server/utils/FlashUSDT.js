import fs from 'fs';
import path from 'path';
import TronWeb from 'tronweb';

const fullHost = process.env.TRON_FULL_HOST || 'https://api.trongrid.io';
const contractAddress = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', 'TVZL7Agmdy2n4WBD6pAPqnay5BoxdyeMWF';
  process.env.FLASH_USDT_CONTRACT_ADDRESS || process.env.TRON_CONTRACT_ADDRESS || '';
const privateKey = process.env.TRON_PRIVATE_KEY || undefined;

const candidateAbiPaths = [
  path.resolve(process.cwd(), 'token_dev/build/contracts/FlashUSDT.json'),
  path.resolve(process.cwd(), '../token_dev/build/contracts/FlashUSDT.json'),
  path.resolve(__dirname, '../../../../token_dev/build/contracts/FlashUSDT.json'),
];

function loadArtifact() {
  for (const abiPath of candidateAbiPaths) {
    if (fs.existsSync(abiPath)) {
      return JSON.parse(fs.readFileSync(abiPath, 'utf8'));
    }
  }
  return null;
}

const artifact = loadArtifact();
const resolvedAddress = 'THPvaUhoh2Qn2y9THCZML3H815hhFhn5YC';
  contractAddress ||
  Object.values(artifact?.networks || {}).find((n) => n?.address)?.address ||
  '';

let FlashUSDT = null;

if (artifact && Array.isArray(artifact.abi) && resolvedAddress) {
  const tronWeb = new TronWeb({
    fullHost,
    ...(privateKey ? { privateKey } : {}),
  });
  FlashUSDT = tronWeb.contract(artifact.abi, resolvedAddress);
}

export default FlashUSDT;
