import { useEffect, useMemo, useState } from "react";
import { callApi, getToken, setToken } from "./services/apiClient";
import { getCatalogSummary } from "./services/catalogBridge";
import MobNavBar from "./components/MobNavBar";
import NotificationCenter from "./components/NotificationCenter";
import HomeScreen from "./screens/HomeScreen";
import MintBurnScreen from "./screens/MintBurnScreen";
import TransactionsScreen from "./screens/TransactionsScreen";
import CatalogExplorerScreen from "./screens/CatalogExplorerScreen";
import AccountScreen from "./screens/AccountScreen";

export default function App() {
  const s = useMemo(() => getCatalogSummary(), []);
  const [tab, setTab] = useState("home");
  const [wallet, setWallet] = useState(s.defaultWallet || "");
  const [token, setTokenState] = useState(() => getToken());
  const [customTokens, setCustomTokens] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("customTokens") || "[]");
    } catch (_) {
      return [];
    }
  });
  const [notices, setNotices] = useState([]);
  const [out, setOut] = useState(null);
  const [health, setHealth] = useState(null);

  const notify = (title, detail, ok = true) =>
    setNotices((n) => [{ title, detail, ok }, ...n].slice(0, 20));

  const addToken = (t) =>
    setCustomTokens((prev) => {
      const next = [t, ...prev.filter((x) => x.address !== t.address)];
      try {
        localStorage.setItem("customTokens", JSON.stringify(next));
      } catch (_) {}
      return next;
    });

  const saveToken = (nextToken = token) => {
    setToken(nextToken);
    setTokenState(String(nextToken || "").trim());
    notify("Session", "Token updated");
    setOut({
      tab: "account",
      action: "saveToken",
      timestamp: new Date().toISOString(),
      ok: true,
      status: 200,
      data: { tokenSaved: true },
    });
  };

  useEffect(() => {
    callApi("/api/health").then(setHealth).catch(() => {});
  }, []);

  return (
    <div className="shell">
      <header className="bar">
        <strong>{s.contractName} Console</strong>
        <span className="pill">{health?.ok ? "API Online" : "API Check"}</span>
      </header>
      <NotificationCenter items={notices} onClear={() => setNotices([])} />
      <main className="grid">
        <section className="stack">
          {tab === "home" && (
            <HomeScreen
              wallet={wallet}
              authToken={token}
              customTokens={customTokens}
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
              onNavigate={setTab}
              onNotify={notify}
              onResult={setOut}
            />
          )}
          {tab === "transactions" && (
            <TransactionsScreen
              wallet={wallet}
              authToken={token}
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
            />
          )}
        </section>
        <aside className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>Response</h3>
            {out && <button type="button" onClick={() => setOut(null)}>Clear</button>}
          </div>
          <pre>{JSON.stringify(out, null, 2)}</pre>
        </aside>
      </main>
      <MobNavBar tab={tab} onSelect={setTab} unread={notices.length} />
    </div>
  );
}
