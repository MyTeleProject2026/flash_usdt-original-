import { useMemo, useState } from "react";
import { buildAbiCallDescriptor, executeCatalogRoute, getCatalogSummary, inferRouteFields } from "../services/catalogBridge";

function RouteCard({ route, wallet, authToken, onResult }) {
  const fields = useMemo(() => inferRouteFields(route), [route]);
  const [vals, setVals] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, /address|owner|spender|to|from/i.test(f.name) ? wallet : ""]))
  );
  const run = async (e) => {
    e.preventDefault();
    let p = { ...vals };
    if (p.payloadJson) {
      try {
        p = { ...JSON.parse(p.payloadJson), ...p };
      } catch (_) {}
      delete p.payloadJson;
    }
    onResult(await executeCatalogRoute(route, p, authToken, { tab: "explorer", action: route.path }));
  };
  return (
    <form onSubmit={run} className="card stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong><code>{route.method}</code> {route.path}</strong>
        {route.requiresAuth && <span className="pill">Auth</span>}
      </div>
      {fields.map((f) => (
        <input
          key={f.name}
          value={vals[f.name] ?? ""}
          placeholder={f.name + " (" + f.placeholder + ")"}
          onChange={(e) => setVals((prev) => ({ ...prev, [f.name]: e.target.value }))}
        />
      ))}
      <button type="submit">Run {route.method}</button>
    </form>
  );
}

function AbiCard({ c, fn, wallet, customAddress, networkKey, onResult }) {
  const inputs = fn.inputs || [];
  const [args, setArgs] = useState(() =>
    Object.fromEntries(inputs.map((inp, i) => [inp.name || "arg" + i, inp.type === "address" ? wallet : ""]))
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onResult({
          kind: "abi-preview",
          tab: "explorer",
          action: fn.signature || fn.name,
          timestamp: new Date().toISOString(),
          ok: true,
          status: 200,
          data: buildAbiCallDescriptor(c, fn, args, { customAddress, networkKey }),
        });
      }}
      className="card stack"
    >
      <strong>{fn.signature || fn.name}</strong>
      {inputs.map((inp, i) => {
        const k = inp.name || "arg" + i;
        return (
          <input
            key={k}
            value={args[k] ?? ""}
            placeholder={k + " : " + inp.type}
            onChange={(e) => setArgs((prev) => ({ ...prev, [k]: e.target.value }))}
          />
        );
      })}
      <button type="submit">Build Call Payload</button>
    </form>
  );
}

export default function CatalogExplorerScreen({ wallet, authToken, onResult }) {
  const s = useMemo(() => getCatalogSummary(), []);
  const [sec, setSec] = useState("routes");
  const [q, setQ] = useState("");
  const [cIdx, setCIdx] = useState(0);
  const [customAddress, setCustomAddress] = useState("");
  const [networkKey, setNetworkKey] = useState("archived");
  const ql = q.trim().toLowerCase();
  const c = s.contracts[cIdx] || null;

  return (
    <section className="stack">
      <div className="card stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Archive Catalog Explorer</h2>
          <span className="pill">{s.routes.length} routes · {s.contracts.length} contracts · {s.modules.length} modules</span>
        </div>
        <div className="row">
          {["routes", "abi", "imports", "contracts"].map((t) => (
            <button key={t} type="button" className={sec === t ? "active" : ""} onClick={() => setSec(t)}>
              {t.toUpperCase()}
            </button>
          ))}
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter..." style={{ flex: 1, minWidth: 140 }} />
        </div>
      </div>

      {sec === "routes" &&
        s.routes
          .filter((r) => !ql || r.path.toLowerCase().includes(ql) || r.method.toLowerCase().includes(ql))
          .map((r) => <RouteCard key={r.method + r.path} route={r} wallet={wallet} authToken={authToken} onResult={onResult} />)}

      {sec === "abi" &&
        (c ? (
          <div className="stack">
            <div className="card row">
              {s.contracts.map((x, i) => (
                <button key={x.file} type="button" className={i === cIdx ? "active" : ""} onClick={() => setCIdx(i)}>
                  {x.contractName}
                </button>
              ))}
            </div>
            <div className="card row">
              <input
                value={customAddress}
                onChange={(e) => setCustomAddress(e.target.value)}
                placeholder="Archived ABI (no deployed address needed)"
                style={{ flex: 1, minWidth: 200 }}
              />
              <select value={networkKey} onChange={(e) => setNetworkKey(e.target.value)}>
                <option value="archived">archived</option>
                <option value="auto">auto</option>
                <option value="tron">tron</option>
                <option value="mainnet">mainnet</option>
              </select>
            </div>
            {(c.functions || [])
              .filter((fn) => !ql || fn.signature.toLowerCase().includes(ql))
              .map((fn) => (
                <AbiCard key={fn.signature} c={c} fn={fn} wallet={wallet} customAddress={customAddress} networkKey={networkKey} onResult={onResult} />
              ))}
          </div>
        ) : (
          <div className="card">No ABI functions available.</div>
        ))}

      {sec === "imports" &&
        s.modules
          .filter((m) => !ql || m.file.toLowerCase().includes(ql))
          .map((m) => (
            <div key={m.file} className="card stack">
              <strong>{m.file}</strong>
              <small>Exports: {(m.exports || []).join(", ") || "none"}</small>
              <small>Imports: {(m.imports || []).map((i) => i.specifier).join(", ") || "none"}</small>
            </div>
          ))}

      {sec === "contracts" &&
        s.contracts.map((x) => (
          <div key={x.file} className="card stack">
            <strong>{x.contractName}</strong>
            <small>{x.file} {x.archivedOnly ? "· archived ABI (no address)" : ""}</small>
            <pre>{JSON.stringify(x.networks || {}, null, 2)}</pre>
          </div>
        ))}
    </section>
  );
}
