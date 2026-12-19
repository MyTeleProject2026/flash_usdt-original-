import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";

export default function MintBurnScreen({ wallet, authToken, customTokens, onNavigate, onNotify, onResult }) {
  const [mode, setMode] = useState("mint");
  const [to, setTo] = useState(wallet);
  const [amount, setAmount] = useState("100");
  const [contractAddress, setContractAddress] = useState(customTokens[0]?.address || "");

  const run = async (e) => {
    e.preventDefault();
    const route = mode === "mint" ? "/api/token/mint" : "/api/token/burn";
    const body =
      mode === "mint"
        ? { to, amount, ...(contractAddress ? { contractAddress } : {}) }
        : { amount, ...(contractAddress ? { contractAddress } : {}) };
    const res = await executeCatalogRoute({ method: "POST", path: route }, body, authToken, { tab: "mint-burn", action: mode });
    onResult(res);
    onNotify(res.ok ? mode.toUpperCase() + " Sent" : mode.toUpperCase() + " Failed", route, res.ok);
  };

  return (
    <form onSubmit={run} className="card stack">
      <h2>Mint & Burn</h2>
      <div className="row">
        <button type="button" className={mode === "mint" ? "active" : ""} onClick={() => setMode("mint")}>Mint</button>
        <button type="button" className={mode === "burn" ? "active" : ""} onClick={() => setMode("burn")}>Burn</button>
        <button type="button" onClick={() => onNavigate("home")}>Home</button>
        <button type="button" onClick={() => onNavigate("transactions")}>Transaction</button>
      </div>
      <input value={contractAddress} onChange={(e) => setContractAddress(e.target.value)} placeholder="Contract address (optional)" />
      {mode === "mint" && <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Recipient" />}
      <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" />
      <button type="submit">Execute {mode}</button>
    </form>
  );
}
