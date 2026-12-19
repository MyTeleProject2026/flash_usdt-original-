import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";

const ACTIONS = [
  ["transfer", "POST", "/api/token/transfer"],
  ["approve", "POST", "/api/token/approve"],
  ["transferFrom", "POST", "/api/token/transferFrom"],
  ["mint", "POST", "/api/token/mint"],
  ["burn", "POST", "/api/token/burn"],
  ["allowance", "GET", "/api/token/allowance"],
];

export default function TransactionsScreen({ wallet, authToken, onNavigate, onNotify, onResult }) {
  const [act, setAct] = useState("transfer");
  const [to, setTo] = useState(wallet);
  const [owner, setOwner] = useState(wallet);
  const [spender, setSpender] = useState(wallet);
  const [from, setFrom] = useState(wallet);
  const [amount, setAmount] = useState("10");

  const submit = async (e) => {
    e.preventDefault();
    const [, method, routePath] = ACTIONS.find(([k]) => k === act);
    const vals =
      act === "allowance"
        ? { owner, spender }
        : act === "approve"
        ? { spender, amount }
        : act === "transferFrom"
        ? { from, to, amount }
        : act === "burn"
        ? { amount }
        : { to, amount };
    const res = await executeCatalogRoute({ method, path: routePath }, vals, authToken, { tab: "transactions", action: act });
    onResult(res);
    onNotify(res.ok ? act + " OK" : act + " Failed", routePath, res.ok);
  };

  return (
    <form onSubmit={submit} className="card stack">
      <h2>Token Transactions & Allowances</h2>
      <div className="row">
        {ACTIONS.map(([k]) => (
          <button key={k} type="button" className={act === k ? "active" : ""} onClick={() => setAct(k)}>{k}</button>
        ))}
      </div>
      {act === "transferFrom" && <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="From" />}
      {act === "allowance" && <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Owner" />}
      {act !== "burn" && act !== "allowance" && <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="To" />}
      {(act === "approve" || act === "allowance") && <input value={spender} onChange={(e) => setSpender(e.target.value)} placeholder="Spender" />}
      {act !== "allowance" && <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" />}
      <div className="row">
        <button type="submit">Execute {act}</button>
        {!authToken && <button type="button" onClick={() => onNavigate("account")}>Set Auth Token</button>}
      </div>
    </form>
  );
}
