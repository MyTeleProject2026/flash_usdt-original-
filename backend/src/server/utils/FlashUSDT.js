import fs from 'fs';
import path from 'path';
import TronWeb from 'tronweb';

const TronWebCtor = TronWeb && TronWeb.default ? TronWeb.default : TronWeb;

// Works in CommonJS/Babel output (and falls back safely if __dirname is unavailable)
const baseDir =
  typeof __dirname !== 'undefined' ? __dirname : path.resolve(process.cwd(), 'src/server/utils');

const candidateArtifacts = [
  path.resolve(baseDir, '../../../../token_dev/build/contracts/FlashUSDT.json'),
  path.resolve(baseDir, '../../../../token_dev/migrations/build/contracts/FlashUSDT.json'),
];

const verifiedRecordPath = path.resolve(
  baseDir,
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

const { contractAddress, abi, meta } = resolveContractConfig();

let FlashUSDT = null;
let FlashUSDTReady = Promise.resolve(null);

if (contractAddress && abi) {
  const tronWeb = new TronWebCtor({
    fullHost: (process.env.TRON_FULL_HOST || 'https://api.trongrid.io').trim(),
    ...(process.env.TRON_PRIVATE_KEY
      ? { privateKey: process.env.TRON_PRIVATE_KEY.trim() }
      : {}),
  });

  FlashUSDTReady = tronWeb
    .contract(abi, contractAddress)
    .then((contract) => {
      contract.deploymentMeta = meta;
      FlashUSDT = contract;
      return contract;
    })
    .catch((err) => {
      console.error('Failed to initialize FlashUSDT contract:', err);
      return null;
    });
}

export { FlashUSDTReady, meta as FlashUSDTDeploymentMeta };
export default FlashUSDT;
