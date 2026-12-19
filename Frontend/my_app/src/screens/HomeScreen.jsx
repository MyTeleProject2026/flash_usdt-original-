import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";

export default function HomeScreen({ wallet, authToken, customTokens, onAddToken, onNavigate, onNotify, onResult }) {
  const [addr, setAddr] = useState("");
  const [symbol, setSymbol] = useState("CUSTOM");

  const addToken = (e) => {
    e.preventDefault();
    const clean = addr.trim();
    if (!clean) return;
    onAddToken({ address: clean, symbol: (symbol || "CUSTOM").trim().toUpperCase() });
    setAddr("");
    onNotify("Token Added", clean);
  };

  const probe = async (tokenAddr) => {
    const res = await executeCatalogRoute(
      { method: "GET", path: "/api/token/balance" },
      { address: wallet, ...(tokenAddr ? { contractAddress: tokenAddr } : {}) },
      authToken,
      { tab: "home", action: "balance" }
    );
    onResult(res);
    onNotify(res.ok ? "Balance Updated" : "Balance Failed", tokenAddr || "Default", res.ok);
  };

  return (
    <section className="stack">
      <div className="card stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Portfolio & Assets</h2>
          <button type="button" onClick={() => probe("")}>Live Balance</button>
        </div>
        <div className="row">
          <button type="button" onClick={() => onNavigate("mint-burn")}>Mint & Burn</button>
          <button type="button" onClick={() => onNavigate("transactions")}>Transaction</button>
          <button type="button" onClick={() => onNavigate("explorer")}>Explorer</button>
        </div>
      </div>
      <form onSubmit={addToken} className="card stack">
        <h3>Add Contract Token</h3>
        <div className="row">
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="Symbol" style={{ maxWidth: 110 }} />
          <input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="Contract address (optional)" style={{ flex: 1, minWidth: 180 }} />
          <button type="submit">Add</button>
        </div>
      </form>
      <div className="card stack">
        <h3>Token Assets ({customTokens.length})</h3>
        {customTokens.length === 0 ? (
          <small>No tokens added yet.</small>
        ) : (
          customTokens.map((t) => (
            <div key={t.address} className="row" style={{ justifyContent: "space-between" }}>
              <div><strong>{t.symbol}</strong> <small>{t.address}</small></div>
              <div className="row">
                <button type="button" onClick={() => probe(t.address)}>Balance</button>
                <button type="button" onClick={() => onNavigate("mint-burn")}>Mint/Burn</button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
