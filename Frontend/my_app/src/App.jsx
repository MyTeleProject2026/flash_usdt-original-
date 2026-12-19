import { useEffect, useMemo, useState } from "react";
import { callApi, getToken, setToken } from "./services/apiClient";
import { getCatalogSummary } from "./services/catalogBridge";
import { loadWorkspacePersistent, saveWorkspacePersistent } from "./services/multiChainStorage";
import MobNavBar from "./components/MobNavBar";
import NotificationCenter from "./components/NotificationCenter";
import WorkspaceSetupScreen from "./screens/WorkspaceSetupScreen";
import WorkspaceAccountScreen from "./screens/WorkspaceAccountScreen";
import HomeScreen from "./screens/HomeScreen";
import MintBurnScreen from "./screens/MintBurnScreen";
import TransactionsScreen from "./screens/TransactionsScreen";
import CatalogExplorerScreen from "./screens/CatalogExplorerScreen";
import AccountScreen from "./screens/AccountScreen";

function readLocalWorkspace() {
  try {
    return JSON.parse(localStorage.getItem("fusdt_workspace_v2") || localStorage.getItem("fusdt_workspace") || "null");
  } catch (_) {
    return null;
  }
}

export default function App() {
  const s = useMemo(() => getCatalogSummary(), []);
  const initialWs = readLocalWorkspace();

  const [token, setTokenState] = useState(() => getToken());
  const [workspace, setWorkspace] = useState(() => initialWs);
  const [tab, setTab] = useState(() => {
    if (!getToken()) return "account";
    return initialWs ? "home" : "workspace";
  });
  const [wallet, setWallet] = useState(() => initialWs?.walletAddress || s.defaultWallet || "");
  const [customTokens, setCustomTokens] = useState(() => initialWs?.tokens || []);
  const [fusdtBalance, setFusdtBalance] = useState(() => {
    try {
      return Number(localStorage.getItem("fusdt_workspace_balance_v2") || localStorage.getItem("fusdt_workspace_balance") || "0");
    } catch (_) {
      return 0;
    }
  });
  const [notices, setNotices] = useState([]);
  const [out, setOut] = useState(null);
  const [health, setHealth] = useState(null);

  const notify = (title, detail, ok = true) =>
    setNotices((n) => [{ title, detail, ok }, ...n].slice(0, 20));

  const saveWorkspace = async (next) => {
    const persisted = await saveWorkspacePersistent(next, fusdtBalance);
    setWorkspace(persisted);
    setWallet(persisted.walletAddress);
    setCustomTokens(persisted.tokens || []);
    setOut({ tab: "workspace", action: "save-workspace", data: persisted });
    notify("Workspace Ready", `${persisted.name} (${persisted.storageMode})`, true);
    setTab("home");
  };

  const addToken = (t) =>
    setCustomTokens((prev) => {
      const next = [t, ...prev.filter((x) => x.address !== t.address)];
      try {
        localStorage.setItem("customTokens", JSON.stringify(next));
      } catch (_) {}
      return next;
    });

  const adjustFusdt = (delta) => {
    setFusdtBalance((prev) => {
      const next = Math.max(0, prev + Number(delta || 0));
      try {
        localStorage.setItem("fusdt_workspace_balance_v2", String(next));
      } catch (_) {}
      return next;
    });
  };

  const saveToken = (nextToken = token) => {
    const clean = String(nextToken || "").trim();
    setToken(clean);
    setTokenState(clean);
    notify("Session", clean ? "Signed in" : "Logged out");
    if (!clean) setTab("account");
  };

  useEffect(() => {
    callApi("/api/health").then(setHealth).catch(() => {});
    loadWorkspacePersistent().then((remoteWs) => {
      if (!remoteWs) return;
      setWorkspace(remoteWs);
      if (remoteWs.walletAddress) setWallet(remoteWs.walletAddress);
      if (Array.isArray(remoteWs.tokens) && remoteWs.tokens.length) setCustomTokens(remoteWs.tokens);
      if (typeof remoteWs.fusdtBalance === "number") setFusdtBalance(remoteWs.fusdtBalance);
    });
  }, []);

  return (
    <div className="shell">
      <header className="bar">
        <strong>{workspace?.name || `${s.contractName} Console`}</strong>
        <div className="row">
          <button type="button" onClick={() => setTab("explorer")}>Explorer</button>
          <button type="button" onClick={() => setTab("workspace")}>Setup</button>
          <span className="pill">FUSDT: {fusdtBalance.toLocaleString()}</span>
          <span className="pill">{health?.ok ? "API Online" : "API Check"}</span>
          {token && (
            <button type="button" onClick={() => saveToken("")}>
              Logout
            </button>
          )}
        </div>
      </header>
      <NotificationCenter items={notices} onClear={() => setNotices([])} />
      <main className="grid">
        <section className="stack">
          {tab === "workspace" && (
            <WorkspaceSetupScreen
              initialWallet={wallet}
              existingTokens={customTokens}
              authToken={token}
              onComplete={saveWorkspace}
              onNotify={notify}
              onResult={setOut}
            />
          )}
          {tab === "workspace-account" && (
            <WorkspaceAccountScreen
              workspace={workspace}
              wallet={wallet}
              authToken={token}
              customTokens={customTokens}
              fusdtBalance={fusdtBalance}
              summary={s}
              onNotify={notify}
              onResult={setOut}
            />
          )}
          {tab === "home" && (
            <HomeScreen
              wallet={wallet}
              onWalletChange={setWallet}
              authToken={token}
              customTokens={customTokens}
              fusdtBalance={fusdtBalance}
              onAddToken={addToken}
              onNavigate={setTab}
              onNotify={notify}
              onResult={setOut}
            />
          )}
          {tab === "mint-burn" && (
            <MintBurnScreen
              wallet={wallet}
              authToken={token}
              customTokens={customTokens}
              onAdjustFusdt={adjustFusdt}
              onNavigate={setTab}
              onNotify={notify}
              onResult={setOut}
            />
          )}
          {tab === "transactions" && (
            <TransactionsScreen
              wallet={wallet}
              authToken={token}
              customTokens={customTokens}
              onNavigate={setTab}
              onNotify={notify}
              onResult={setOut}
            />
          )}
          {tab === "explorer" && (
            <CatalogExplorerScreen wallet={wallet} authToken={token} onResult={setOut} />
          )}
          {tab === "account" && (
            <AccountScreen
              wallet={wallet}
              onWalletChange={setWallet}
              token={token}
              onTokenChange={setTokenState}
              onSaveToken={saveToken}
              summary={s}
              onNavigate={setTab}
              onResult={setOut}
              onNotify={notify}
              onAuthSuccess={() => setTab(readLocalWorkspace() ? "home" : "workspace")}
            />
          )}
        </section>
        <aside className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>Response</h3>
            {out && (
              <button type="button" onClick={() => setOut(null)}>
                Clear
              </button>
            )}
          </div>
          <pre>{JSON.stringify(out, null, 2)}</pre>
        </aside>
      </main>
      <MobNavBar tab={tab} onSelect={setTab} unread={notices.length} />
    </div>
  );
}
