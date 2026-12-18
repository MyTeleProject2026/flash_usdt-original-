import { useState } from "react";
import { callApi } from "../services/apiClient";
export default function TransactionsScreen({ wallet, onResult }) {
  const [to, setTo] = useState(wallet); const [owner, setOwner] = useState(wallet); const [spender, setSpender] = useState(wallet);
  const [amount, setAmount] = useState("10"); const [action, setAction] = useState("transfer");
  const run = async (e) => { e.preventDefault();
    const map = {
      transfer: ["/api/token/transfer", "POST", { to, amount }],
      approve: ["/api/token/approve", "POST", { spender, amount }],
      transferFrom: ["/api/token/transferFrom", "POST", { from: owner, to, amount }],
      mint: ["/api/token/mint", "POST", { to, amount }],
      burn: ["/api/token/burn", "POST", { amount }],
      allowance: ["/api/token/allowance", "GET", null, { owner, spender }]
    };
    const [route, method, body, query] = map[action];
    const out = await callApi(route, { method, body, query }); onResult(out);
  };
  return (<form onSubmit={run} className="card stack"><h2>Token Transactions & Allowances</h2>
    <div className="row">{["transfer","approve","transferFrom","mint","burn","allowance"].map(k => <button key={k} type="button" className={action===k?"active":""} onClick={()=>setAction(k)}>{k}</button>)}</div>
    {(action==="transferFrom"||action==="allowance") && <input value={owner} onChange={e=>setOwner(e.target.value)} placeholder="Owner address" />}
    {action!=="burn" && action!=="allowance" && <input value={to} onChange={e=>setTo(e.target.value)} placeholder="Recipient address" />}
    {action==="approve"||action==="allowance" ? <input value={spender} onChange={e=>setSpender(e.target.value)} placeholder="Spender address" /> : null}
    {action!=="allowance" && <input value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Amount" />}
    <button type="submit">Execute {action}</button></form>);
}