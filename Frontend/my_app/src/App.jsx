import { useEffect, useState } from "react";
import manifest from "./archive/analysisManifest.json";
import { callApi } from "./services/apiClient";
import TransactionsScreen from "./screens/TransactionsScreen";
const TABS = ["dashboard","balances","transactions","endpoints","auth"];
export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [wallet, setWallet] = useState(manifest.defaultWallet || "");
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [out, setOut] = useState(null);
  const [health, setHealth] = useState(null);
  const loadBalance = async () => setOut(await callApi("/api/token/balance", { query: { address: wallet } }));
  useEffect(() => { callApi("/api/health").then(setHealth).catch(()=>{}); }, []);
  const saveToken = () => { localStorage.setItem("token", token.trim()); setOut({ ok: true, status: 200, data: { tokenSaved: true } }); };
  return (<div className="shell"><header className="bar"><strong>{manifest.contractName} Console</strong><span className="pill">{health?.ok ? "API Online" : "API Check"}</span></header>
    <nav className="tabs">{TABS.map(t => <button key={t} className={tab===t?"active":""} onClick={()=>setTab(t)}>{t}</button>)}</nav>
    <main className="grid"><section className="stack">
      <div className="card row"><input value={wallet} onChange={e=>setWallet(e.target.value)} style={{flex:1}} /><button onClick={loadBalance}>Read Balance</button></div>
      {tab==="dashboard" && <div className="card stack"><h2>Overview</h2><p>Backend: {manifest.backendUrl}</p><p>Contract: {manifest.contractAddress || "Not in artifact"}</p><p>Routes: {manifest.routes.length} · ABI fns: {manifest.abiFunctions.length}</p></div>}
      {tab==="balances" && <div className="card stack"><h2>Balances</h2><pre>{JSON.stringify(out?.data ?? null, null, 2)}</pre></div>}
      {tab==="transactions" && <TransactionsScreen wallet={wallet} onResult={setOut} />}
      {tab==="endpoints" && <div className="card stack"><h2>Discovered Backend Routes</h2><ul>{manifest.routes.map(r => <li key={r}><code>{r}</code> — {manifest.capabilities?.[r]?.status ?? 0}</li>)}</ul></div>}
      {tab==="auth" && <div className="card stack"><h2>Bearer Token</h2><input value={token} onChange={e=>setToken(e.target.value)} placeholder="Paste token" /><button onClick={saveToken}>Save Token</button></div>}
    </section><aside className="card"><h3>Response</h3><pre>{JSON.stringify(out, null, 2)}</pre></aside></main></div>);
}