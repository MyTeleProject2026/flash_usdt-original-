import { callApi } from "./apiClient";
import { getRpcUrl, verifyOnChainTokenState } from "./tronChainClient";

const EVM_RPCS = {
  "Ethereum (ERC-20)": "https://ethereum-rpc.publicnode.com",
  "BNB Smart Chain (BEP-20)": "https://bsc-rpc.publicnode.com",
};

const WORKSPACE_KEY = "fusdt_workspace_v2";
const FUSDT_KEY = "fusdt_workspace_balance_v2";

function isEvmAddress(addr) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(addr || "").trim());
}

function encodeErc20BalanceOfData(address) {
  const clean = String(address || "").replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  return "0x70a08231" + clean;
}

export async function readTokenBalanceMultiChain({ network, contractAddress, walletAddress, decimals = 6 }) {
  if (String(network).startsWith("TRON")) {
    const res = await verifyOnChainTokenState({
      contractAddress,
      walletAddress,
      decimals,
    });
    return { balanceFormatted: res.balanceFormatted, verified: true, source: "trongrid-rpc" };
  }

  const rpcUrl = EVM_RPCS[network];
  if (!rpcUrl || !isEvmAddress(contractAddress) || !isEvmAddress(walletAddress)) {
    return { balanceFormatted: "0.0000", verified: false, source: "invalid-evm-params" };
  }

  const resp = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [
        { to: contractAddress.trim(), data: encodeErc20BalanceOfData(walletAddress.trim()) },
        "latest",
      ],
    }),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || json.error || !json.result) {
    throw new Error(json.error?.message || `EVM RPC error (${resp.status})`);
  }

  const raw = BigInt(json.result);
  const scale = 10n ** BigInt(decimals);
  const whole = raw / scale;
  const frac = (raw % scale).toString().padStart(Number(decimals), "0").slice(0, 4);
  return {
    balanceFormatted: `${whole.toString()}.${frac}`,
    verified: true,
    source: rpcUrl,
  };
}

export async function loadWorkspacePersistent() {
  let localWs = null;
  try {
    localWs = JSON.parse(localStorage.getItem(WORKSPACE_KEY) || "null");
  } catch (_) {}

  // Attempt backend-persisted workspace sync if available
  try {
    const apiRes = await callApi("/api/workspace", { method: "GET" });
    if (apiRes.ok && apiRes.data?.workspace) {
      const merged = { ...localWs, ...apiRes.data.workspace, storageMode: "backend+cache" };
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch (_) {}

  return localWs ? { ...localWs, storageMode: localWs.storageMode || "local-cache" } : null;
}

export async function saveWorkspacePersistent(workspace, fusdtBalance = 0) {
  const payload = {
    ...workspace,
    fusdtBalance: Number(fusdtBalance || 0),
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(payload));
    localStorage.setItem(FUSDT_KEY, String(payload.fusdtBalance));
  } catch (_) {}

  // Best-effort sync to backend database (no wallet private keys involved)
  let syncedBackend = false;
  try {
    const res = await callApi("/api/workspace", { method: "POST", body: payload });
    syncedBackend = Boolean(res.ok);
  } catch (_) {}

  // Optional on-chain registry anchor hook (requires a deployed workspace contract)
  const registryContract = (typeof localStorage !== "undefined" && localStorage.getItem("workspace_registry_contract")) || "";
  let txAnchor = null;
  if (registryContract && typeof window !== "undefined" && window.tronWeb?.ready) {
    try {
      const digest = btoa(unescape(encodeURIComponent(JSON.stringify({
        wallet: payload.walletAddress,
        tokens: (payload.tokens || []).map((t) => `${t.network}:${t.address}`),
        updatedAt: payload.updatedAt,
      })))).slice(0, 64);

      const contract = await window.tronWeb.contract().at(registryContract);
      const txId = await contract.setWorkspaceAnchor(digest).send();
      txAnchor = { network: "TRON", contract: registryContract, txId };
    } catch (err) {
      txAnchor = { network: "TRON", contract: registryContract, error: err.message };
    }
  }

  return {
    ...payload,
    storageMode: syncedBackend ? "backend+chain-anchor" : txAnchor?.txId ? "chain-anchored" : "local-cache-only",
    syncedBackend,
    txAnchor,
    rpcEndpoint: getRpcUrl(),
  };
}
