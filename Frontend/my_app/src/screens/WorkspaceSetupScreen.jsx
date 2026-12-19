import { useState } from "react";
import { callApi } from "../services/apiClient";
import { readTokenBalanceMultiChain } from "../services/multiChainStorage";

const NETWORKS = [
  "TRON (TRC-20)",
  "Ethereum (ERC-20)",
  "BNB Smart Chain (BEP-20)",
];

const BACKEND_PERSISTED_ROUTES = [
  "GET /api/token/balance (auth)",
  "GET /api/token/allowance (auth)",
  "POST /api/token/transfer (auth)",
  "POST /api/token/mint (auth)",
  "POST /api/token/burn (auth)",
  "POST /api/token/approve (auth)",
  "POST /api/token/tranferFrom (auth - legacy typo route)",
];

export default function WorkspaceSetupScreen({
  initialWallet = "",
  existingTokens = [],
  authToken = "",
  onComplete,
  onNotify,
  onResult,
}) {
  const [workspaceName, setWorkspaceName] = useState("My FUSDT Workspace");
  const [walletAddress, setWalletAddress] = useState(initialWallet);
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [symbol, setSymbol] = useState("USDT");
  const [decimals, setDecimals] = useState(6);
  const [contractAddress, setContractAddress] = useState("");
  const [tokens, setTokens] = useState(existingTokens);
  const [checking, setChecking] = useState(false);
  const [backendStatus, setBackendStatus] = useState(null);

  const checkBackendPersistence = async () => {
    const cleanWallet = walletAddress.trim();
    const res = await callApi("/api/token/balance", {
      method: "GET",
      query: cleanWallet ? { address: cleanWallet } : null,
    });
    const info = {
      checkedAt: new Date().toISOString(),
      workspaceEndpointExists: false,
      tokenBalanceRoute: { ok: res.ok, status: res.status },
      modelSupportsWorkspaceField: false,
      hasAuthToken: Boolean(authToken),
    };
    setBackendStatus(info);
    onResult?.({ tab: "workspace", action: "check-persistence", ...info, data: res.data });
    onNotify(
      res.ok ? "Token API Authorized" : `Token API ${res.status}`,
      "Workspace config is cached locally; token/tx routes use auth",
      res.ok
    );
  };

  const addToken = async (e) => {
    e.preventDefault();
    const cleanAddr = contractAddress.trim();
    const cleanWallet = walletAddress.trim();
    if (!cleanAddr || !cleanWallet) {
      onNotify("Missing Fields", "Enter both wallet address and contract token address", false);
      return;
    }

    setChecking(true);
    let balanceFormatted = "0.0000";
    let verified = false;
    let source = "local";

    try {
      const res = await readTokenBalanceMultiChain({
        network,
        contractAddress: cleanAddr,
        walletAddress: cleanWallet,
        decimals: Number(decimals) || 6,
      });
      balanceFormatted = res.balanceFormatted;
      verified = res.verified;
      source = res.source;
    } catch (err) {
      onNotify("RPC Read Note", err.message, false);
    } finally {
      setChecking(false);
    }

    const entry = {
      id: `${network}:${cleanAddr}`,
      network,
      symbol: (symbol || "TOKEN").trim().toUpperCase(),
      decimals: Number(decimals) || 6,
      address: cleanAddr,
      balanceFormatted,
      verified,
      source,
      addedAt: new Date().toISOString(),
    };

    setTokens((prev) => [entry, ...prev.filter((t) => t.id !== entry.id)]);
    setContractAddress("");
    onResult?.({ tab: "workspace", action: "add-token", ok: true, data: entry });
    onNotify("Token Added", `${entry.symbol} on ${network} (${balanceFormatted})`, true);
  };

  const finishSetup = () => {
    const cleanWallet = walletAddress.trim();
    if (!cleanWallet) {
      onNotify("Wallet Required", "Enter your wallet address to create the workspace", false);
      return;
    }
    if (tokens.length === 0) {
      onNotify("Token Required", "Add at least one contract token address", false);
      return;
    }

    onComplete({
      name: workspaceName.trim() || "My FUSDT Workspace",
      walletAddress: cleanWallet,
      tokens,
      persistence: {
        workspaceConfig: "local-cache (no /api/workspace route in tokenRoutes.js)",
        tokenOperations: "/api/token/* (JWT auth required)",
      },
      configuredAt: new Date().toISOString(),
    });
  };

  return (
    <section className="stack">
      <div className="card stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Create Your Workspace</h2>
          <button type="button" onClick={checkBackendPersistence}>
            Check Backend Persistence
          </button>
        </div>
        <small>
          No wallet connection or private key is required. Your backend&apos;s <code>User</code> model does not store a workspace object yet, so workspace tokens stay in browser storage while token calls hit <code>/api/token/*</code>.
        </small>
        <input
          value={workspaceName}
          onChange={(e) => setWorkspaceName(e.target.value)}
          placeholder="Workspace name"
        />
        <input
          value={walletAddress}
          onChange={(e) => setWalletAddress(e.target.value)}
          placeholder="Your wallet account address (T... or 0x...)"
        />
        {backendStatus && (
          <small>
            Balance route: <strong>{backendStatus.tokenBalanceRoute.status}</strong> · Auth token:{" "}
            <strong>{backendStatus.hasAuthToken ? "present" : "missing"}</strong> · Dedicated workspace DB route:{" "}
            <strong>none</strong>
          </small>
        )}
      </div>

      <form onSubmit={addToken} className="card stack">
        <h3>Add Multi-Network Contract Token</h3>
        <div className="row">
          <select value={network} onChange={(e) => setNetwork(e.target.value)} style={{ flex: 1, minWidth: 180 }}>
            {NETWORKS.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="Symbol" style={{ maxWidth: 100 }} />
          <input value={decimals} onChange={(e) => setDecimals(e.target.value)} placeholder="Decimals" style={{ maxWidth: 90 }} />
        </div>
        <input
          value={contractAddress}
          onChange={(e) => setContractAddress(e.target.value)}
          placeholder="Contract token address"
        />
        <button type="submit" disabled={checking}>
          {checking ? "Checking RPC Balance..." : "Add Token & Check Balance"}
        </button>
      </form>

      <div className="card stack">
        <h3>Added Tokens ({tokens.length})</h3>
        {tokens.length === 0 ? (
          <small>No custom tokens added yet.</small>
        ) : (
          tokens.map((t) => (
            <div key={t.id} className="row" style={{ justifyContent: "space-between" }}>
              <div>
                <strong>{t.symbol}</strong> · <small>{t.network}</small>
                <div><small>{t.address}</small></div>
              </div>
              <div className="row">
                <span className="pill">{t.balanceFormatted} {t.symbol}</span>
                <button type="button" onClick={() => setTokens((prev) => prev.filter((x) => x.id !== t.id))}>
                  Remove
                </button>
              </div>
            </div>
          ))
        )}
        <button type="button" className="active" onClick={finishSetup}>
          Save Workspace & Open Dashboard
        </button>
      </div>

      <div className="card stack">
        <h3>Detected Backend Token Routes</h3>
        <ul>
          {BACKEND_PERSISTED_ROUTES.map((r) => (
            <li key={r}><code>{r}</code></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
