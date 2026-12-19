import { readTokenBalanceMultiChain } from "./multiChainStorage";
import { isBase58TronAddress } from "./tronChainClient";

const EVM_RE = /^0x[a-fA-F0-9]{40}$/;

export function validateNetworkAddress(network, address) {
  const clean = String(address || "").trim();
  if (String(network).startsWith("TRON")) {
    return { valid: isBase58TronAddress(clean), format: "Base58Check (T...)" };
  }
  return { valid: EVM_RE.test(clean), format: "Hex EVM (0x...)" };
}

export async function verifyMultiNetworkWorkspaceAssets({
  walletAddress,
  tokens = [],
  requestedFusdtAmount = "0",
}) {
  const targetQty = Number(requestedFusdtAmount || 0);
  const results = [];
  let totalVerifiedUnits = 0;

  for (const t of tokens) {
    const addrCheck = validateNetworkAddress(t.network, walletAddress);
    const contractCheck = validateNetworkAddress(t.network, t.address);
    if (!addrCheck.valid || !contractCheck.valid) {
      results.push({
        ...t,
        addressValid: addrCheck.valid,
        contractValid: contractCheck.valid,
        verified: false,
        sufficientForTarget: false,
        error: "Invalid network address format",
      });
      continue;
    }

    try {
      const rpc = await readTokenBalanceMultiChain({
        network: t.network,
        contractAddress: t.address,
        walletAddress,
        decimals: Number(t.decimals) || 6,
      });
      const numericBal = Number(rpc.balanceFormatted || 0);
      totalVerifiedUnits += numericBal;
      results.push({
        ...t,
        addressValid: true,
        contractValid: true,
        balanceFormatted: rpc.balanceFormatted,
        verified: Boolean(rpc.verified),
        source: rpc.source,
        sufficientForTarget: targetQty > 0 ? numericBal >= targetQty : numericBal > 0,
      });
    } catch (err) {
      results.push({
        ...t,
        addressValid: true,
        contractValid: true,
        verified: false,
        sufficientForTarget: false,
        error: err.message,
      });
    }
  }

  return {
    walletAddress,
    requestedFusdtAmount: targetQty,
    totalVerifiedUnits: Number(totalVerifiedUnits.toFixed(4)),
    allAssetsSufficient:
      results.length > 0 && results.every((r) => r.verified && r.sufficientForTarget),
    assets: results,
    verifiedAt: new Date().toISOString(),
  };
}

async function sha256Hex(input) {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return "";
}

// Client-side backup bundle generator (labeled non-custodial/simulated unless derived from an audited BIP39/SLIP-0010 signer)
export async function generateWorkspaceBackupBundle({
  workspaceName,
  walletAddress,
  tokens = [],
  passphrase = "",
}) {
  const randomBytes = new Uint8Array(32);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(randomBytes);
  }
  const entropyHex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const seedMaterial = `${workspaceName}|${walletAddress}|${entropyHex}|${Date.now()}`;
  const fingerprint = await sha256Hex(seedMaterial);
  const keyDigest = await sha256Hex(`${passphrase}:${entropyHex}`);

  const words = [
    "amber", "orbit", "vault", "pulse", "ledger", "delta",
    "prism", "anchor", "cipher", "vector", "meridian", "quartz",
  ];
  const mnemonicPreview = Array.from({ length: 12 }, (_, i) => {
    const idx = parseInt(entropyHex.slice(i * 2, i * 2 + 2), 16) % words.length;
    return words[idx];
  }).join(" ");

  return {
    version: 1,
    custodyMode: "client-workspace-backup-only",
    warning: "Do not use this generated backup as a funded Mainnet custody key without an audited HD wallet.",
    workspaceName,
    walletAddress,
    trackedContracts: tokens.map((t) => ({ network: t.network, symbol: t.symbol, address: t.address })),
    fingerprintSha256: fingerprint,
    backupKeyHex: `0x${keyDigest}`,
    mnemonicPreview,
    keystore: {
      crypto: {
        cipher: "sha256-kdf-envelope",
        kdf: "webcrypto-sha256",
        ciphertext: entropyHex,
        checksum: fingerprint.slice(0, 64),
      },
    },
    createdAt: new Date().toISOString(),
  };
}
