import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import TronWeb from 'tronweb';

dotenv.config();

const TronWebCtor = TronWeb && TronWeb.default ? TronWeb.default : TronWeb;

// Works under CommonJS/Babel output (dist/package.json => {"type":"commonjs"})
const baseDir =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.resolve(process.cwd(), 'src/server/utils');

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
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.error(`Failed to parse JSON at ${filePath}:`, err);
    return null;
  }
}

function parseAbiFromEnv(rawAbi) {
  if (!rawAbi) return null;
  try {
    const parsed = JSON.parse(rawAbi);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch (err) {
    console.error('Invalid FLASHUSDT_ABI JSON in env:', err);
    return null;
  }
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

  const envAddress = (
    process.env.FLASHUSDT_ADDRESS ||
    process.env.FLASH_USDT_CONTRACT_ADDRESS ||
    ''
  ).trim();

  const contractAddress = (
    envAddress ||
    (matchedNetworkEntry && matchedNetworkEntry.address) ||
    (verified && verified.contractAddress) ||
    (verified && verified.address) ||
    ''
  ).trim();

  const envAbi = parseAbiFromEnv(process.env.FLASHUSDT_ABI);

  const abi =
    envAbi ||
    (artifact && Array.isArray(artifact.abi) && artifact.abi.length > 0 && artifact.abi) ||
    (verified && Array.isArray(verified.abi) && verified.abi.length > 0 && verified.abi) ||
    null;

  const source = envAddress || envAbi
    ? 'env'
    : artifact
      ? 'artifact'
      : verified
        ? 'verified'
        : 'none';

  const meta = {
    source,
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

const config = resolveContractConfig();

export const tronWeb = new TronWebCtor({
  fullHost: (process.env.TRON_FULL_HOST || 'https://api.trongrid.io').trim(),
  ...(process.env.TRON_PRIVATE_KEY
    ? { privateKey: process.env.TRON_PRIVATE_KEY.trim() }
    : {}),
});

let contractPromise = null;
let cachedContract = null;

export async function getFlashUSDTContract() {
  if (!config.contractAddress || !config.abi) {
    return null;
  }

  if (cachedContract) {
    return cachedContract;
  }

  if (!contractPromise) {
    contractPromise = tronWeb
      .contract(config.abi, config.contractAddress)
      .then((contract) => {
        contract.deploymentMeta = config.meta;
        cachedContract = contract;
        return contract;
      })
      .catch((err) => {
        contractPromise = null;
        console.error('Failed to initialize FlashUSDT contract:', err);
        throw err;
      });
  }

  return contractPromise;
}

export async function mintFlashUSDT(to, amount) {
  const contract = await getFlashUSDTContract();
  if (!contract) {
    throw new Error('FlashUSDT contract is not initialized');
  }
  return await contract.mint(to, amount).send();
}

export const FlashUSDTDeploymentMeta = config.meta;
export const FlashUSDTReady = getFlashUSDTContract().catch(() => null);

export default FlashUSDTReady;
