const fs = require("fs");
const path = require("path");

const TARGET_DIR = process.env.TARGET_DIR || "Frontend/my_app";
const DEFAULT_WALLET = process.env.DEFAULT_WALLET || "THPvaUhoh2Qn2y9THCZML3H815hhFhn5YC";
const FORCE_UI = String(process.env.OVERWRITE_UI || "true").toLowerCase() === "true";

function normalizeUrl(raw) {
  let s = String(raw || "").trim();
  const md = s.match(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
  if (md) s = md[1];
  s = s.replace(/^[<("']+|[>)"']+$/g, "").replace(/\/+$/, "");
  return /^https?:\/\//i.test(s) ? s : "https://flash-usdt-i41s.onrender.com";
}

const BACKEND_URL = normalizeUrl(process.env.BACKEND_URL);
const SKIP_DIRS = new Set(["node_modules", "dist", "build", ".git", "coverage"]);
const CODE_EXTS = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx"]);

function walk(root) {
  if (!fs.existsSync(root)) return [];
  const files = [], stack = [root];
  while (stack.length) {
    const cur = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      const p = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) files.push(p.replace(/\\/g, "/"));
    }
  }
  return files.sort();
}

function writeFile(rel, content, force = false) {
  const full = path.join(TARGET_DIR, rel);
  if (fs.existsSync(full) && !force) return;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function scanBackend() {
  const files = walk("backend");
  const modules = [], routeMap = new Map(), handlers = new Set();
  const routeRe = /(?:router|app)\.(get|post|put|patch|delete|options|all|use)\s*\(\s*(['"`])(\/[^'"`\s)]*)\2/gi;
  const esImpRe = /import\s+(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]/g;
  const reqRe = /(?:const|let|var)\s+([\s\S]*?)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\)/g;
  const expRe = /export\s+(?:async\s+)?(?:function|const|class)\s+([A-Za-z0-9_$]+)/g;
  const cjsExpRe = /(?:module\.exports|exports)\.([A-Za-z0-9_$]+)?\s*=/g;

  for (const f of files) {
    if (!CODE_EXTS.has(path.extname(f).toLowerCase())) continue;
    let src = "";
    try { src = fs.readFileSync(f, "utf8"); } catch (_) { continue; }
    const imports = [];
    for (const m of src.matchAll(esImpRe)) imports.push({ kind: "esm", specifier: m[2], bindings: (m[1] || "").replace(/\s+/g, " ").trim() });
    for (const m of src.matchAll(reqRe)) imports.push({ kind: "cjs", specifier: m[2], bindings: (m[1] || "").replace(/\s+/g, " ").trim() });
    const exportsFound = new Set();
    for (const m of src.matchAll(expRe)) { exportsFound.add(m[1]); handlers.add(m[1]); }
    for (const m of src.matchAll(cjsExpRe)) { const n = m[1] || "default"; exportsFound.add(n); handlers.add(n); }
    const fileRoutes = [];
    for (const m of src.matchAll(routeRe)) {
      const method = m[1].toUpperCase(), routePath = m[3];
      fileRoutes.push({ method, path: routePath, file: f });
      const key = `${method} ${routePath}`;
      if (!routeMap.has(key)) routeMap.set(key, { method, path: routePath, files: [f], requiresAuth: /auth|verifyToken|requireAuth|jwt/i.test(src) });
    }
    modules.push({ file: f, imports, exports: Array.from(exportsFound).sort(), routes: fileRoutes });
  }

  const defaults = [
    ["GET", "/api/health"], ["GET", "/api/token/balance"], ["GET", "/api/token/allowance"],
    ["POST", "/api/token/approve"], ["POST", "/api/token/transfer"], ["POST", "/api/token/transferFrom"],
    ["POST", "/api/token/mint"], ["POST", "/api/token/burn"], ["POST", "/api/auth/login"], ["POST", "/api/auth/register"]
  ];
  for (const [method, p] of defaults) {
    const k = `${method} ${p}`;
    if (!routeMap.has(k)) routeMap.set(k, { method, path: p, files: ["spec"], requiresAuth: p.includes("token/") && method !== "GET" });
  }
  return { fileCount: files.length, modules, routes: Array.from(routeMap.values()), handlers: Array.from(handlers).sort() };
}

function scanTokenDev() {
  const files = walk("token_dev");
  const contracts = [], solidityFiles = [], abiFunctions = [];
  const norm = (ps = []) => ps.map((p, i) => ({ name: p.name || `arg${i}`, type: p.type || "", internalType: p.internalType || p.type || "", indexed: Boolean(p.indexed) }));
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    let raw = "";
    try { raw = fs.readFileSync(f, "utf8"); } catch (_) { continue; }
    if (ext === ".sol") {
      solidityFiles.push({ file: f, declarations: Array.from(raw.matchAll(/\b(?:contract|interface|library)\s+([A-Za-z0-9_]+)/g)).map((m) => m[1]) });
      continue;
    }
    if (ext !== ".json") continue;
    let j = null;
    try { j = JSON.parse(raw); } catch (_) { continue; }
    if (j && Array.isArray(j.abi)) {
      const abi = j.abi.map((e) => ({
        type: e.type || "function", name: e.name || "", stateMutability: e.stateMutability || "",
        inputs: norm(e.inputs), outputs: norm(e.outputs),
        signature: `${e.name || e.type}(${(e.inputs || []).map((i) => i.type).join(",")})`
      }));
      const fns = abi.filter((x) => x.type === "function");
      abiFunctions.push(...fns.map((fn) => fn.signature));
      const networks = Object.fromEntries(Object.entries(j.networks || {}).filter(([, v]) => v && v.address).map(([k, v]) => [k, v.address]));
      contracts.push({ file: f, contractName: j.contractName || path.basename(f, ".json"), networks, functions: fns, abi });
    }
  }
  return { fileCount: files.length, contracts, solidityFiles, abiFunctions: Array.from(new Set(abiFunctions)) };
}

(async () => {
  const backend = scanBackend();
  const tokenDev = scanTokenDev();
  const capabilities = {};
  for (const r of backend.routes) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 5000);
    try {
      const res = await fetch(`${BACKEND_URL}${r.path}`, { method: "OPTIONS", signal: ac.signal });
      capabilities[r.path] = { reachable: true, status: res.status };
    } catch (_) {
      capabilities[r.path] = { reachable: false, status: 0 };
    } finally { clearTimeout(timer); }
  }

  const primaryContract = tokenDev.contracts[0] || null;
  const contractAddress = primaryContract ? Object.values(primaryContract.networks || {})[0] || null : null;
  const catalog = {
    generatedAt: new Date().toISOString(),
    commitSha: process.env.GITHUB_SHA || "",
    backendUrl: BACKEND_URL,
    defaultWallet: DEFAULT_WALLET,
    contractName: primaryContract?.contractName || "FlashUSDT",
    contractAddress,
    readOnlySources: { backendFiles: backend.fileCount, tokenDevFiles: tokenDev.fileCount },
    backend,
    tokenDev,
    capabilities,
  };

  writeFile("src/archive/archiveCatalog.json", JSON.stringify(catalog, null, 2), true);
  writeFile("src/archive/analysisManifest.json", JSON.stringify({
    generatedAt: catalog.generatedAt,
    backendUrl: BACKEND_URL,
    defaultWallet: DEFAULT_WALLET,
    contractName: catalog.contractName,
    contractAddress,
    routes: backend.routes.map((r) => r.path),
    handlers: backend.handlers,
    abiFunctions: tokenDev.abiFunctions,
    capabilities,
  }, null, 2), true);

  writeFile("package.json", JSON.stringify({
    name: "flash-usdt-frontend", private: true, version: "1.0.0", type: "module",
    scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
    dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" },
    devDependencies: { "@vitejs/plugin-react": "^4.3.4", vite: "^5.4.21" }
  }, null, false);

  writeFile("index.html", `<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><link rel="manifest" href="/manifest.webmanifest"/><meta name="theme-color" content="#4c1d95"/><title>FlashUSDT Console</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>\n`, false);
  writeFile("vite.config.js", `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\nexport default defineConfig({ plugins: [react()], build: { outDir: "dist", emptyOutDir: true } });\n`, false);
  writeFile("public/manifest.webmanifest", JSON.stringify({ name: "FlashUSDT Console", short_name: "FlashUSDT", start_url: "/", display: "standalone", background_color: "#0b0818", theme_color: "#4c1d95", icons: [] }, null, 2), false);
  writeFile("public/sw.js", `const C="flash-pwa-v1";self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["/","/index.html","/manifest.webmanifest"])).catch(()=>{}));self.skipWaiting();});self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request)));});\n`, false);

  // Single-source-of-truth API client (fixes Markdown URL injection & unifies src/api/client.js)
  writeFile("src/services/apiClient.js", `import catalog from "../archive/archiveCatalog.json";
const FALLBACK = "https://flash-usdt-i41s.onrender.com";
function cleanUrl(raw) {
  let s = String(raw || "").trim();
  const md = s.match(/\\[[^\\]]*\\]\\((https?:\\/\\/[^)\\s]+)\\)/i);
  if (md) s = md[1];
  s = s.replace(/^[<("']+|[>)"']+$/g, "").replace(/\\/+$/, "");
  return /^https?:\\/\\//i.test(s) ? s : FALLBACK;
}
export const BASE_URL = cleanUrl(import.meta.env?.VITE_API_URL || catalog.backendUrl || FALLBACK);
export const getToken = () => (typeof localStorage !== "undefined" ? localStorage.getItem("token") || "" : "");
export function setToken(t) { if (typeof localStorage !== "undefined") localStorage.setItem("token", String(t || "").trim()); }
export async function callApi(route, { method = "GET", query = null, body = null } = {}) {
  const p = String(route || "/").startsWith("/") ? route : "/" + route;
  const qs = query ? "?" + new URLSearchParams(query).toString() : "";
  const token = getToken();
  const headers = { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: "Bearer " + token } : {}) };
  const res = await fetch(BASE_URL + p + qs, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
`, FORCE_UI);

  writeFile("src/api/client.js", `import { callApi } from "../services/apiClient";
async function req(route, opts = {}) {
  const r = await callApi(route, opts);
  if (!r.ok) throw new Error(r.data?.message || "Request failed (" + r.status + ")");
  return r.data;
}
export const api = {
  health: () => req("/api/health"),
  register: (body) => req("/api/auth/register", { method: "POST", body }),
  login: (body) => req("/api/auth/login", { method: "POST", body }),
  getBalance: (address) => req("/api/token/balance", { query: { address } }),
  getAllowance: (owner, spender) => req("/api/token/allowance", { query: { owner, spender } }),
  transfer: (body) => req("/api/token/transfer", { method: "POST", body }),
  transferFrom: (body) => req("/api/token/transferFrom", { method: "POST", body }),
  approve: (body) => req("/api/token/approve", { method: "POST", body }),
  mint: (body) => req("/api/token/mint", { method: "POST", body }),
  burn: (body) => req("/api/token/burn", { method: "POST", body }),
};
`, FORCE_UI);

  // Hooks required by components/archive/*
  writeFile("src/hooks/useAutoCapabilities.js", `import catalog from "../archive/archiveCatalog.json";
export function useAutoCapabilities() {
  const manifest = {
    contractName: catalog.contractName || "FlashUSDT",
    routes: (catalog.backend?.routes || []).map((r) => r.path),
    handlers: catalog.backend?.handlers || [],
  };
  const canCall = (route) => {
    const cap = catalog.capabilities?.[route] || { reachable: false, status: 0 };
    return { ...cap, allowed: Boolean(cap.reachable || cap.status > 0) };
  };
  return { manifest, canCall };
}
`, FORCE_UI);

  writeFile("src/hooks/useBackendPolicy.js", `import catalog from "../archive/archiveCatalog.json";
import { getToken } from "../services/apiClient";
export function useBackendPolicy() {
  const getPolicy = (endpoint, requiresAuth = false) => {
    const cap = catalog.capabilities?.[endpoint] || { reachable: false, status: 0 };
    const hasToken = Boolean(getToken());
    return { ...cap, hasToken, allowed: !requiresAuth || hasToken };
  };
  return { getPolicy };
}
`, FORCE_UI);

  writeFile("src/components/archive/ActionGate.jsx", `import { useBackendPolicy } from "../../hooks/useBackendPolicy";
export default function ActionGate({ endpoint, requiresAuth = false, label = "Action", children }) {
  const { getPolicy } = useBackendPolicy();
  const policy = getPolicy(endpoint, requiresAuth);
  if (!policy.allowed) return (<div className="card" style={{ borderStyle: "dashed" }}><strong>{label} gated</strong><small>{endpoint} · auth={String(policy.hasToken)}</small></div>);
  return children;
}
`, FORCE_UI);

  writeFile("src/components/archive/CapabilityPanel.jsx", `import { useAutoCapabilities } from "../../hooks/useAutoCapabilities";
export default function CapabilityPanel() {
  const { manifest, canCall } = useAutoCapabilities();
  return (<section className="card stack"><h3>Auto-Detected Backend Capabilities</h3><p>{manifest.contractName} · {manifest.routes.length} routes · {manifest.handlers.length} handlers</p><ul>{manifest.routes.map((r) => { const p = canCall(r); return <li key={r}><code>{r}</code> — {p.status} {p.allowed ? "(ready)" : "(gated)"}</li>; })}</ul></section>);
}
`, FORCE_UI);

  writeFile("src/services/catalogBridge.js", `import catalog from "../archive/archiveCatalog.json";
import { callApi, BASE_URL, getToken, setToken } from "./apiClient";
export function getCatalogSummary() {
  return {
    generatedAt: catalog.generatedAt || "",
    backendUrl: BASE_URL,
    defaultWallet: catalog.defaultWallet || "",
    contractName: catalog.contractName || "FlashUSDT",
    contractAddress: catalog.contractAddress || null,
    readOnlySources: catalog.readOnlySources || {},
    routes: catalog.backend?.routes || [],
    modules: catalog.backend?.modules || [],
    contracts: catalog.tokenDev?.contracts || [],
    solidityFiles: catalog.tokenDev?.solidityFiles || [],
    abiFunctions: catalog.tokenDev?.abiFunctions || [],
    capabilities: catalog.capabilities || {},
  };
}
export function inferRouteFields(route) {
  const p = (route?.path || "").toLowerCase(), m = (route?.method || "GET").toUpperCase(), f = [];
  for (const x of (route?.path || "").matchAll(/:([A-Za-z0-9_]+)/g)) f.push({ name: x[1], placeholder: "path param" });
  if (p.includes("balance")) f.push({ name: "address", placeholder: "TRON address" });
  else if (p.includes("allowance")) { f.push({ name: "owner", placeholder: "Owner" }); f.push({ name: "spender", placeholder: "Spender" }); }
  else if (p.includes("approve")) { f.push({ name: "spender", placeholder: "Spender" }); f.push({ name: "amount", placeholder: "Amount" }); }
  else if (p.includes("transferfrom")) { f.push({ name: "from", placeholder: "From" }); f.push({ name: "to", placeholder: "To" }); f.push({ name: "amount", placeholder: "Amount" }); }
  else if (p.includes("transfer") || p.includes("mint")) { f.push({ name: "to", placeholder: "Recipient" }); f.push({ name: "amount", placeholder: "Amount" }); }
  else if (p.includes("burn")) f.push({ name: "amount", placeholder: "Amount" });
  else if (p.includes("login") || p.includes("auth")) { f.push({ name: "email", placeholder: "Email" }); f.push({ name: "password", placeholder: "Password" }); }
  else if (m !== "GET") f.push({ name: "payloadJson", placeholder: '{"key":"value"}' });
  return f;
}
export async function executeCatalogRoute(route, values = {}, authTokenOverride = "") {
  if (authTokenOverride) setToken(authTokenOverride);
  const method = (route?.method || "GET").toUpperCase();
  const resolvedPath = (route?.path || "/").replace(/:([A-Za-z0-9_]+)/g, (_, k) => encodeURIComponent(values[k] ?? ""));
  const hasBody = ["POST", "PUT", "PATCH"].includes(method), query = {}, body = {};
  for (const [k, v] of Object.entries(values)) {
    if (route?.path?.includes(":" + k) || v === "" || v === undefined) continue;
    if (hasBody) body[k] = v === "true" ? true : v === "false" ? false : v; else query[k] = v;
  }
  const t0 = Date.now();
  const res = await callApi(resolvedPath, { method, query: Object.keys(query).length ? query : null, body: hasBody ? body : null });
  return { kind: "route", request: { method, path: resolvedPath, hasToken: Boolean(authTokenOverride || getToken()) }, durationMs: Date.now() - t0, ...res };
}
export function buildAbiCallDescriptor(contract, fn, argValues = {}) {
  const inputs = fn?.inputs || [];
  const args = inputs.map((inp, i) => {
    const k = inp.name || "arg" + i, raw = argValues[k] ?? "";
    if (inp.type.startsWith("tuple") || inp.type.endsWith("[]")) { try { return JSON.parse(raw || "[]"); } catch (_) { return raw; } }
    return inp.type === "bool" ? raw === "true" : raw;
  });
  const nets = contract?.networks || {};
  return { contractName: contract?.contractName || "Contract", contractAddress: Object.values(nets)[0] || "", signature: fn?.signature || "", stateMutability: fn?.stateMutability || "nonpayable", args, outputs: fn?.outputs || [] };
}
`, FORCE_UI);

  writeFile("src/screens/TransactionsScreen.jsx", `import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";
const ACTIONS = [["transfer","POST","/api/token/transfer"],["approve","POST","/api/token/approve"],["transferFrom","POST","/api/token/transferFrom"],["mint","POST","/api/token/mint"],["burn","POST","/api/token/burn"],["allowance","GET","/api/token/allowance"]];
export default function TransactionsScreen({ wallet, authToken, onResult }) {
  const [act, setAct] = useState("transfer");
  const [to, setTo] = useState(wallet); const [owner, setOwner] = useState(wallet); const [spender, setSpender] = useState(wallet); const [from, setFrom] = useState(wallet); const [amount, setAmount] = useState("10");
  const submit = async (e) => {
    e.preventDefault();
    const [, method, routePath] = ACTIONS.find(([k]) => k === act);
    const vals = act === "allowance" ? { owner, spender } : act === "approve" ? { spender, amount } : act === "transferFrom" ? { from, to, amount } : act === "burn" ? { amount } : { to, amount };
    onResult(await executeCatalogRoute({ method, path: routePath }, vals, authToken));
  };
  return (<form onSubmit={submit} className="card stack"><h2>Token Transactions & Allowances</h2><div className="row">{ACTIONS.map(([k]) => <button key={k} type="button" className={act===k?"active":""} onClick={()=>setAct(k)}>{k}</button>)}</div>{act==="transferFrom"&&<input value={from} onChange={e=>setFrom(e.target.value)} placeholder="From"/>}{act==="allowance"&&<input value={owner} onChange={e=>setOwner(e.target.value)} placeholder="Owner"/>}{act!=="burn"&&act!=="allowance"&&<input value={to} onChange={e=>setTo(e.target.value)} placeholder="To"/>}{(act==="approve"||act==="allowance")&&<input value={spender} onChange={e=>setSpender(e.target.value)} placeholder="Spender"/>}{act!=="allowance"&&<input value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Amount"/>}<button type="submit">Execute {act}</button></form>);
}
`, FORCE_UI);

  writeFile("src/screens/CatalogExplorerScreen.jsx", `import { useMemo, useState } from "react";
import { buildAbiCallDescriptor, executeCatalogRoute, getCatalogSummary, inferRouteFields } from "../services/catalogBridge";
function RouteCard({ route, wallet, authToken, onResult }) {
  const fields = useMemo(() => inferRouteFields(route), [route]);
  const [vals, setVals] = useState(() => Object.fromEntries(fields.map((f) => [f.name, /address|owner|spender|to|from/i.test(f.name) ? wallet : ""])));
  const run = async (e) => {
    e.preventDefault();
    let p = { ...vals };
    if (p.payloadJson) { try { p = { ...JSON.parse(p.payloadJson), ...p }; } catch (_) {} delete p.payloadJson; }
    onResult(await executeCatalogRoute(route, p, authToken));
  };
  return (<form onSubmit={run} className="card stack"><div className="row" style={{justifyContent:"space-between"}}><strong><code>{route.method}</code> {route.path}</strong>{route.requiresAuth && <span className="pill">Auth</span>}</div>{fields.map((f) => <input key={f.name} value={vals[f.name] ?? ""} placeholder={f.name+" ("+f.placeholder+")"} onChange={(e)=>setVals((prev)=>({...prev,[f.name]:e.target.value}))} />)}<button type="submit">Run {route.method}</button></form>);
}
export default function CatalogExplorerScreen({ wallet, authToken, onResult }) {
  const s = useMemo(() => getCatalogSummary(), []);
  const [sec, setSec] = useState("routes"); const [q, setQ] = useState(""); const [cIdx, setCIdx] = useState(0);
  const ql = q.trim().toLowerCase();
  const c = s.contracts[cIdx] || null;
  return (<section className="stack"><div className="card stack"><div className="row" style={{justifyContent:"space-between"}}><h2>Archive Catalog Explorer</h2><span className="pill">{s.routes.length} routes · {s.contracts.length} contracts · {s.modules.length} modules</span></div><div className="row">{["routes","abi","imports","contracts"].map((t)=><button key={t} type="button" className={sec===t?"active":""} onClick={()=>setSec(t)}>{t.toUpperCase()}</button>)}<input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Filter..." style={{flex:1,minWidth:140}} /></div></div>{sec==="routes"&&s.routes.filter((r)=>!ql||r.path.toLowerCase().includes(ql)||r.method.toLowerCase().includes(ql)).map((r)=><RouteCard key={r.method+r.path} route={r} wallet={wallet} authToken={authToken} onResult={onResult} />)}{sec==="abi"&&(c?<div className="stack"><div className="card row">{s.contracts.map((x,i)=><button key={x.file} type="button" className={i===cIdx?"active":""} onClick={()=>setCIdx(i)}>{x.contractName}</button>)}</div>{(c.functions||[]).filter((fn)=>!ql||fn.signature.toLowerCase().includes(ql)).map((fn)=><AbiCard key={fn.signature} c={c} fn={fn} wallet={wallet} onResult={onResult} />)}</div>:<div className="card">No ABI contracts in token_dev.</div>)}{sec==="imports"&&s.modules.filter((m)=>!ql||m.file.toLowerCase().includes(ql)).map((m)=><div key={m.file} className="card stack"><strong>{m.file}</strong><small>Exports: {(m.exports||[]).join(", ")||"none"}</small><small>Imports: {(m.imports||[]).map((i)=>i.specifier).join(", ")||"none"}</small></div>)}{sec==="contracts"&&s.contracts.map((x)=><div key={x.file} className="card stack"><strong>{x.contractName}</strong><small>{x.file}</small><pre>{JSON.stringify(x.networks||{},null,2)}</pre></div>)}</section>);
}
function AbiCard({ c, fn, wallet, onResult }) {
  const inputs = fn.inputs || [];
  const [args, setArgs] = useState(() => Object.fromEntries(inputs.map((inp,i)=>[inp.name||"arg"+i, inp.type==="address"?wallet:""])));
  return (<form onSubmit={(e)=>{e.preventDefault();onResult({kind:"abi-preview",ok:true,status:200,data:buildAbiCallDescriptor(c,fn,args)});}} className="card stack"><strong>{fn.signature||fn.name}</strong>{inputs.map((inp,i)=>{const k=inp.name||"arg"+i;return <input key={k} value={args[k]??""} placeholder={k+" : "+inp.type} onChange={(e)=>setArgs((prev)=>({...prev,[k]:e.target.value}))} />;})}<button type="submit">Build Call Payload</button></form>);
}
`, FORCE_UI);

  writeFile("src/App.jsx", `import { useEffect, useMemo, useState } from "react";
import { callApi, getToken, setToken } from "./services/apiClient";
import { getCatalogSummary } from "./services/catalogBridge";
import TransactionsScreen from "./screens/TransactionsScreen";
import CatalogExplorerScreen from "./screens/CatalogExplorerScreen";
import CapabilityPanel from "./components/archive/CapabilityPanel";
const TABS = ["dashboard","balances","transactions","explorer","auth"];
export default function App() {
  const s = useMemo(() => getCatalogSummary(), []);
  const [tab, setTab] = useState("dashboard");
  const [wallet, setWallet] = useState(s.defaultWallet || "");
  const [token, setTokenState] = useState(() => getToken());
  const [out, setOut] = useState(null);
  const [health, setHealth] = useState(null);
  useEffect(() => { callApi("/api/health").then(setHealth).catch(()=>{}); }, []);
  const loadBalance = async () => setOut(await callApi("/api/token/balance", { query: { address: wallet } }));
  const saveToken = () => { setToken(token); setOut({ ok: true, status: 200, data: { tokenSaved: true } }); };
  return (<div className="shell"><header className="bar"><strong>{s.contractName} Console</strong><span className="pill">{health?.ok ? "API Online" : "API Check"}</span></header><nav className="tabs">{TABS.map((t)=><button key={t} className={tab===t?"active":""} onClick={()=>setTab(t)}>{t}</button>)}</nav><main className="grid"><section className="stack"><div className="card row"><input value={wallet} onChange={(e)=>setWallet(e.target.value)} style={{flex:1}} /><button onClick={loadBalance}>Read Balance</button></div>{tab==="dashboard"&&<><div className="card stack"><h2>Overview</h2><p>Backend: {s.backendUrl}</p><p>Contract: {s.contractAddress || "Not in artifact"}</p><p>Routes: {s.routes.length} · ABI fns: {s.abiFunctions.length} · Modules: {s.modules.length}</p></div><CapabilityPanel /></>}{tab==="balances"&&<div className="card stack"><h2>Balances</h2><pre>{JSON.stringify(out?.data ?? null, null, 2)}</pre></div>}{tab==="transactions"&&<TransactionsScreen wallet={wallet} authToken={token} onResult={setOut} />}{tab==="explorer"&&<CatalogExplorerScreen wallet={wallet} authToken={token} onResult={setOut} />}{tab==="auth"&&<div className="card stack"><h2>Bearer Token</h2><input value={token} onChange={(e)=>setTokenState(e.target.value)} placeholder="Paste token" /><button onClick={saveToken}>Save Token</button></div>}</section><aside className="card"><h3>Response</h3><pre>{JSON.stringify(out, null, 2)}</pre></aside></main></div>);
}
`, FORCE_UI);

  writeFile("src/styles/app.css", `:root{--bg:#0b0818;--card:#15102d;--accent:#7c3aed;--border:rgba(255,255,255,.14);--fg:#f5f3ff}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font-family:system-ui,sans-serif}.bar,.tabs{display:flex;gap:8px;padding:12px 16px;border-bottom:1px solid var(--border);overflow-x:auto;align-items:center}.grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;padding:16px}.card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:16px}.stack{display:grid;gap:12px}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.pill{padding:3px 8px;border-radius:999px;background:#2a1f54;font-size:12px}input,button{padding:9px 12px;border-radius:9px;border:1px solid var(--border);background:#211947;color:var(--fg)}button.active{border-color:var(--accent);background:#3b2478}pre{overflow:auto;margin:0;font-size:12px}@media(max-width:900px){.grid{grid-template-columns:1fr}}`, FORCE_UI);
  writeFile("src/main.jsx", `import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport "./styles/app.css";\nimport App from "./App";\ncreateRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);\n`, FORCE_UI);

  console.log(`Scanned backend (${backend.fileCount} files) & token_dev (${tokenDev.fileCount} files) -> ${TARGET_DIR}`);
})();
