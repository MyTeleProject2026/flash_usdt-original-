import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";

export default function AccountScreen({ wallet, onWalletChange, token, onTokenChange, onSaveToken, summary, onNavigate, onResult, onNotify }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const login = async (e) => {
    e.preventDefault();
    const res = await executeCatalogRoute(
      { method: "POST", path: "/api/auth/login" },
      { email, password },
      token,
      { tab: "account", action: "login" }
    );
    const nextToken = res.data?.token || res.data?.accessToken || res.data?.data?.token || "";
    if (nextToken) {
      onTokenChange(nextToken);
      onSaveToken(nextToken);
    }
    onResult(res);
    onNotify(res.ok ? "Login OK" : "Login Failed", "/api/auth/login", res.ok);
  };

  return (
    <section className="stack">
      <div className="card stack">
        <h2>Account</h2>
        <input value={wallet} onChange={(e) => onWalletChange(e.target.value)} placeholder="Address" />
        <input value={token} onChange={(e) => onTokenChange(e.target.value)} placeholder="Bearer token" />
        <div className="row">
          <button type="button" onClick={() => onSaveToken(token)}>Save Token</button>
          <button type="button" onClick={() => onNavigate("home")}>Home</button>
          <button type="button" onClick={() => onNavigate("explorer")}>Explorer</button>
        </div>
      </div>
      <form onSubmit={login} className="card stack">
        <h3>Login for Protected Routes</h3>
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
        <button type="submit">POST /api/auth/login</button>
      </form>
      <div className="card stack">
        <h3>Archived Summary</h3>
        <small>Backend: {summary.backendUrl}</small>
        <small>Contract: {summary.contractName} ({summary.archivedContractOnly ? "archived ABI only" : summary.contractAddress})</small>
        <small>Routes: {summary.routes.length} · Modules: {summary.modules.length} · ABI fns: {summary.abiFunctions.length}</small>
        {(summary.integrations || []).length > 0 && <small>Integrations: {summary.integrations.join(", ")}</small>}
      </div>
    </section>
  );
}
