import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import TronWeb from 'tronweb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const candidateArtifacts = [
  path.resolve(__dirname, '../../../../token_dev/build/contracts/FlashUSDT.json'),
  path.resolve(__dirname, '../../../../token_dev/migrations/build/contracts/FlashUSDT.json'),
];

const verifiedRecordPath = path.resolve(
  __dirname,
  '../../../../token_dev/deployment.verified.json'
);

function loadJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function resolveContractConfig() {
  const artifact = candidateArtifacts.map(loadJsonIfExists).find(Boolean) || null;
  const verified = loadJsonIfExists(verifiedRecordPath) || null;

  const preferredNetId = (process.env.TRON_NETWORK_ID || process.env.CHAIN_ID || '').trim();
  const networks = (artifact && artifact.networks) || {};

  const matchedNetworkEntry =
    (preferredNetId && networks[preferredNetId] && networks[preferredNetId].address
      ? { networkId: preferredNetId, ...networks[preferredNetId] }
      : null) ||
    Object.entries(networks)
      .map(([networkId, data]) => ({ networkId, ...(data || {}) }))
      .find((entry) => Boolean(entry.address)) ||
    null;

  const contractAddress = (
    process.env.FLASH_USDT_CONTRACT_ADDRESS ||
    process.env.FLASHUSDT_ADDRESS ||
    (matchedNetworkEntry && matchedNetworkEntry.address) ||
    (verified && verified.contractAddress) ||
    (verified && verified.address) ||
    ''
  ).trim();

  const abi =
    (artifact && Array.isArray(artifact.abi) && artifact.abi.length > 0 && artifact.abi) ||
    (verified && Array.isArray(verified.abi) && verified.abi.length > 0 && verified.abi) ||
    null;

  const meta = {
    networkId:
      preferredNetId ||
      (matchedNetworkEntry && matchedNetworkEntry.networkId) ||
      (verified && verified.networkId) ||
      '',
    deployer:
      (matchedNetworkEntry && matchedNetworkEntry.deployer) ||
      (verified && verified.deployer) ||
      '',
    transactionHash:
      (matchedNetworkEntry && matchedNetworkEntry.transactionHash) ||
      (verified && verified.transactionHash) ||
      (verified && verified.txHash) ||
      '',
    verified: Boolean(verified && verified.verified),
  };

  return { contractAddress, abi, meta };
}

let FlashUSDT = null;

const { contractAddress, abi, meta } = resolveContractConfig();

if (contractAddress && abi) {
  const tronWeb = new TronWeb({
    fullHost: (process.env.TRON_FULL_HOST || 'https://api.trongrid.io').trim(),
    ...(process.env.TRON_PRIVATE_KEY
      ? { privateKey: process.env.TRON_PRIVATE_KEY.trim() }
      : {}),
  });

  FlashUSDT = await tronWeb.contract(abi, contractAddress);
  FlashUSDT.deploymentMeta = meta;
}

export default FlashUSDT;
