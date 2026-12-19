const fs = require("fs");
const path = require("path");

const TARGET_DIR = process.env.TARGET_DIR || "Frontend/my_app";
const DEFAULT_WALLET = process.env.DEFAULT_WALLET || "THPvaUhoh2Qn2y9THCZML3H815hhFhn5YC";
const FORCE_UI = String(process.env.OVERWRITE_UI || "true").toLowerCase() === "true";

const SNAPSHOT_FALLBACK = {
  contractName: "FlashUSDT",
  contractAddress: null,
  decimals: 6,
  defaultWallet: DEFAULT_WALLET,
  discoveredRoutes: [
    "/api/auth",
    "/api/auth/login",
    "/api/auth/register",
    "/api/connection",
    "/api/health",
    "/api/token",
    "/api/token/allowance",
    "/api/token/approve",
    "/api/token/balance",
    "/api/token/burn",
    "/api/token/mint",
    "/api/token/transfer",
    "/api/token/transfer-from",
    "/api/token/transferFrom",
  ],
  abiFunctions: [
    { name: "allowance", stateMutability: "view", inputs: ["owner:address", "spender:address"] },
    { name: "approve", stateMutability: "nonpayable", inputs: ["spender:address", "amount:uint256"] },
    { name: "balanceOf", stateMutability: "view", inputs: ["account:address"] },
    { name: "burn", stateMutability: "nonpayable", inputs: ["amount:uint256"] },
    { name: "decimals", stateMutability: "view", inputs: [] },
    { name: "mint", stateMutability: "nonpayable", inputs: ["account:address", "amount:uint256"] },
    { name: "name", stateMutability: "view", inputs: [] },
    { name: "symbol", stateMutability: "view", inputs: [] },
    { name: "totalSupply", stateMutability: "view", inputs: [] },
    { name: "transfer", stateMutability: "nonpayable", inputs: ["recipient:address", "amount:uint256"] },
    { name: "transferFrom", stateMutability: "nonpayable", inputs: ["sender:address", "recipient:address", "amount:uint256"] },
  ],
};

function normalizeUrl(raw) {
  let s = String(raw || "").trim();
  const md = s.match(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
  if (md) s = md[1];
  s = s.replace(/^[<("']+|[>)"']+$/g, "").replace(/\/+$/, "");
  return /^https?:\/\//i.test(s) ? s : "https://flash-usdt-i41s.onrender.com";
}

function normalizeApiPath(rawPath) {
  let p = String(rawPath || "/").trim();
  if (!p.startsWith("/")) p = "/" + p;
  p = p.replace(/\/{2,}/g, "/");
  if (p.startsWith("/api/api/")) p = p.replace(/^\/api\/api\//, "/api/");
  if (!p.startsWith("/api/")) {
    const map = {
      "/health": "/api/health",
      "/connection": "/api/connection",
      "/auth": "/api/auth",
      "/login": "/api/auth/login",
      "/register": "/api/auth/register",
      "/token": "/api/token",
      "/balance": "/api/token/balance",
      "/allowance": "/api/token/allowance",
      "/approve": "/api/token/approve",
      "/transfer": "/api/token/transfer",
      "/transferFrom": "/api/token/transferFrom",
      "/transfer-from": "/api/token/transfer-from",
      "/mint": "/api/token/mint",
      "/burn": "/api/token/burn",
    };
    if (map[p]) p = map[p];
  }
  return p;
}

const BACKEND_URL = normalizeUrl(process.env.BACKEND_URL);
const SKIP_DIRS = new Set(["node_modules", "dist", "build", ".git", "coverage"]);
const CODE_EXTS = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx"]);

function walk(root) {
  if (!fs.existsSync(root)) return [];
  const files = [];
  const stack = [root];
  while (stack.length) {
    const cur = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch (_) {
      continue;
    }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      const p = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) files.push(p.replace(/\\/g, "/"));
    }
  }
  return files.sort();
}

function readExistingSnapshot() {
  const snapPath = path.join(TARGET_DIR, "src/archive/originalSnapshot.json");
  if (!fs.existsSync(snapPath)) return SNAPSHOT_FALLBACK;
  try {
    const parsed = JSON.parse(fs.readFileSync(snapPath, "utf8"));
    return {
      ...SNAPSHOT_FALLBACK,
      ...parsed,
      discoveredRoutes: Array.isArray(parsed.discoveredRoutes) && parsed.discoveredRoutes.length
        ? parsed.discoveredRoutes
        : SNAPSHOT_FALLBACK.discoveredRoutes,
      abiFunctions: Array.isArray(parsed.abiFunctions) && parsed.abiFunctions.length
        ? parsed.abiFunctions
        : SNAPSHOT_FALLBACK.abiFunctions,
    };
  } catch (_) {
    return SNAPSHOT_FALLBACK;
  }
}

function writeFile(rel, content, force = false) {
  const full = path.join(TARGET_DIR, rel);
  if (fs.existsSync(full) && !force) return;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function scanBackend(snapshot) {
  const files = walk("backend");
  const modules = [];
  const routeMap = new Map();
  const handlers = new Set();
  const integrationHints = new Set();

  const routeRe = /(?:router|app)\.(get|post|put|patch|delete|options|all|use)\s*\(\s*(['"`])(\/[^'"`\s)]*)\2/gi;
  const esImpRe = /import\s+(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]/g;
  const reqRe = /(?:const|let|var)\s+([\s\S]*?)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\)/g;
  const expRe = /export\s+(?:async\s+)?(?:function|const|class)\s+([A-Za-z0-9_$]+)/g;
  const cjsExpRe = /(?:module\.exports|exports)\.([A-Za-z0-9_$]+)?\s*=/g;

  const hintPatterns = [
    ["tidb", /\btidb\b/i],
    ["mysql", /\bmysql2?\b/i],
    ["postgres", /\b(?:pg|postgres|postgresql)\b/i],
    ["prisma", /\bprisma\b/i],
    ["mongoose", /\bmongoose\b/i],
    ["redis", /\bredis\b/i],
    ["tronweb", /\btronweb\b/i],
    ["jwt", /\b(?:jsonwebtoken|jwt)\b/i],
  ];

  for (const f of files) {
    if (!CODE_EXTS.has(path.extname(f).toLowerCase())) continue;
    let src = "";
    try {
      src = fs.readFileSync(f, "utf8");
    } catch (_) {
      continue;
    }

    for (const [label, re] of hintPatterns) {
      if (re.test(src)) integrationHints.add(label);
    }

    const imports = [];
    for (const m of src.matchAll(esImpRe)) {
      imports.push({ kind: "esm", specifier: m[2], bindings: (m[1] || "").replace(/\s+/g, " ").trim() });
    }
    for (const m of src.matchAll(reqRe)) {
      imports.push({ kind: "cjs", specifier: m[2], bindings: (m[1] || "").replace(/\s+/g, " ").trim() });
    }

    const exportsFound = new Set();
    for (const m of src.matchAll(expRe)) {
      exportsFound.add(m[1]);
      handlers.add(m[1]);
    }
    for (const m of src.matchAll(cjsExpRe)) {
      const n = m[1] || "default";
      exportsFound.add(n);
      handlers.add(n);
    }

    const fileRoutes = [];
    for (const m of src.matchAll(routeRe)) {
      const method = m[1].toUpperCase();
      const routePath = normalizeApiPath(m[3]);
      fileRoutes.push({ method, path: routePath, file: f });
      const key = `${method} ${routePath}`;
      if (!routeMap.has(key)) {
        routeMap.set(key, {
          method,
          path: routePath,
          files: [f],
          requiresAuth: /auth|verifyToken|requireAuth|jwt/i.test(src) && !routePath.includes("/login") && !routePath.includes("/register") && !routePath.includes("/health"),
        });
      }
    }

    modules.push({ file: f, imports, exports: Array.from(exportsFound).sort(), routes: fileRoutes });
  }

  const seedRoutes = [
    ["GET", "/api/health"],
    ["GET", "/api/connection"],
    ["GET", "/api/auth"],
    ["POST", "/api/auth/login"],
    ["POST", "/api/auth/register"],
    ["GET", "/api/token"],
    ["GET", "/api/token/balance"],
    ["GET", "/api/token/allowance"],
    ["POST", "/api/token/approve"],
    ["POST", "/api/token/transfer"],
    ["POST", "/api/token/transferFrom"],
    ["POST", "/api/token/transfer-from"],
    ["POST", "/api/token/mint"],
    ["POST", "/api/token/burn"],
  ];
  for (const [method, rawP] of seedRoutes) {
    const p = normalizeApiPath(rawP);
    const k = `${method} ${p}`;
    if (!routeMap.has(k)) {
      routeMap.set(k, {
        method,
        path: p,
        files: ["snapshot"],
        requiresAuth: p.includes("/token/") && method !== "GET",
      });
    }
  }
  for (const rawP of snapshot.discoveredRoutes || []) {
    const p = normalizeApiPath(rawP);
    const method = p.includes("/login") || p.includes("/register") ? "POST" : "GET";
    const k = `${method} ${p}`;
    if (!routeMap.has(k)) {
      routeMap.set(k, { method, path: p, files: ["originalSnapshot.json"], requiresAuth: false });
    }
  }

  return {
    fileCount: files.length,
    modules,
    routes: Array.from(routeMap.values()).sort((a, b) => `${a.path} ${a.method}`.localeCompare(`${b.path} ${b.method}`)),
    handlers: Array.from(handlers).sort(),
    integrations: Array.from(integrationHints).sort(),
  };
}

function scanTokenDev(snapshot) {
  const files = walk("token_dev");
  const contracts = [];
  const solidityFiles = [];
  const abiFunctions = [];

  const norm = (ps = []) =>
    ps.map((p, i) => ({
      name: p.name || `arg${i}`,
      type: p.type || "",
      internalType: p.internalType || p.type || "",
      indexed: Boolean(p.indexed),
    }));

  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    let raw = "";
    try {
      raw = fs.readFileSync(f, "utf8");
    } catch (_) {
      continue;
    }
    if (ext === ".sol") {
      solidityFiles.push({
        file: f,
        declarations: Array.from(raw.matchAll(/\b(?:contract|interface|library)\s+([A-Za-z0-9_]+)/g)).map((m) => m[1]),
      });
      continue;
    }
    if (ext !== ".json") continue;
    let j = null;
    try {
      j = JSON.parse(raw);
    } catch (_) {
      continue;
    }
    const rawAbi = Array.isArray(j) ? j : Array.isArray(j?.abi) ? j.abi : null;
    if (rawAbi) {
      const abi = rawAbi.map((e) => ({
        type: e.type || "function",
        name: e.name || "",
        stateMutability: e.stateMutability || "",
        inputs: norm(e.inputs),
        outputs: norm(e.outputs),
        signature: `${e.name || e.type}(${(e.inputs || []).map((i) => i.type).join(",")})`,
      }));
      const fns = abi.filter((x) => x.type === "function");
      abiFunctions.push(...fns.map((fn) => fn.signature));
      const networks = Object.fromEntries(
        Object.entries(j?.networks || {})
          .filter(([, v]) => v && v.address)
          .map(([k, v]) => [k, v.address])
      );
      contracts.push({
        file: f,
        contractName: j?.contractName || path.basename(f, ".json"),
        networks,
        functions: fns,
        abi,
      });
    }
  }

  // Always provide a snapshot-backed archived ABI entry when token_dev has no deployed contract addresses
  const fallbackFns = (snapshot.abiFunctions || []).map((fn) => {
    const inputs = (fn.inputs || []).map((spec, idx) => {
      const [name, type] = String(spec).split(":");
      return { name: name || `arg${idx}`, type: type || spec, internalType: type || spec, indexed: false };
    });
    return {
      type: "function",
      name: fn.name,
      stateMutability: fn.stateMutability || "nonpayable",
      inputs,
      outputs: fn.stateMutability === "view" ? [{ name: "", type: "uint256", internalType: "uint256", indexed: false }] : [],
      signature: `${fn.name}(${inputs.map((x) => x.type).join(",")})`,
    };
  });

  if (!contracts.length) {
    contracts.push({
      file: "src/archive/originalSnapshot.json",
      contractName: snapshot.contractName || "FlashUSDT",
      networks: {},
      archivedOnly: true,
      functions: fallbackFns,
      abi: fallbackFns,
    });
  }

  const allSigs = Array.from(
    new Set([
      ...abiFunctions,
      ...fallbackFns.map((fn) => fn.signature),
    ])
  );

  return {
    fileCount: files.length,
    contracts,
    solidityFiles,
    abiFunctions: allSigs,
  };
}

(async () => {
  const snapshot = readExistingSnapshot();
  const backend = scanBackend(snapshot);
  const tokenDev = scanTokenDev(snapshot);
  const capabilities = { ...(snapshot.capabilities || {}) };

  for (const r of backend.routes) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 5000);
    try {
      const res = await fetch(`${BACKEND_URL}${r.path}`, { method: "OPTIONS", signal: ac.signal });
      capabilities[r.path] = {
        reachable: true,
        status: res.status,
        allow: res.headers.get("allow") || res.headers.get("access-control-allow-methods") || "",
      };
    } catch (_) {
      if (!capabilities[r.path]) capabilities[r.path] = { reachable: false, status: 0, allow: "" };
    } finally {
      clearTimeout(timer);
    }
  }

  const primaryContract = tokenDev.contracts[0] || null;
  const contractAddress = primaryContract ? Object.values(primaryContract.networks || {})[0] || null : null;

  const catalog = {
    generatedAt: new Date().toISOString(),
    commitSha: process.env.GITHUB_SHA || snapshot.commitSha || "",
    backendUrl: BACKEND_URL,
    defaultWallet: snapshot.defaultWallet || DEFAULT_WALLET,
    decimals: snapshot.decimals || 6,
    contractName: primaryContract?.contractName || snapshot.contractName || "FlashUSDT",
    contractAddress,
    archivedContractOnly: !contractAddress,
    readOnlySources: {
      backendFiles: backend.fileCount || snapshot.backendFileCount || 0,
      tokenDevFiles: tokenDev.fileCount || snapshot.tokenDevFileCount || 0,
    },
    backend,
    tokenDev,
    capabilities,
  };

  writeFile("src/archive/archiveCatalog.json", JSON.stringify(catalog, null, 2), true);
  writeFile(
    "src/archive/analysisManifest.json",
    JSON.stringify(
      {
        generatedAt: catalog.generatedAt,
        backendUrl: BACKEND_URL,
        defaultWallet: catalog.defaultWallet,
        decimals: catalog.decimals,
        contractName: catalog.contractName,
        contractAddress,
        archivedContractOnly: catalog.archivedContractOnly,
        routes: backend.routes.map((r) => r.path),
        handlers: backend.handlers,
        integrations: backend.integrations,
        abiFunctions: tokenDev.abiFunctions,
        capabilities,
      },
      null,
      2
    ),
    true
  );

  writeFile(
    "package.json",
    JSON.stringify(
      {
        name: "flash-usdt-frontend",
        private: true,
        version: "1.0.0",
        type: "module",
        scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
        dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" },
        devDependencies: { "@vitejs/plugin-react": "^4.3.4", vite: "^5.4.21" },
      },
      null,
      2
    ),
    false
  );

  writeFile(
    "index.html",
    `<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><link rel="manifest" href="/manifest.webmanifest"/><meta name="theme-color" content="#4c1d95"/><title>FlashUSDT Console</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>\n`,
    false
  );
  writeFile(
    "vite.config.js",
    `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\nexport default defineConfig({ plugins: [react()], build: { outDir: "dist", emptyOutDir: true } });\n`,
    false
  );
  writeFile(
    "public/manifest.webmanifest",
    JSON.stringify(
      {
        name: "FlashUSDT Console",
        short_name: "FlashUSDT",
        start_url: "/",
        display: "standalone",
        background_color: "#0b0818",
        theme_color: "#4c1d95",
        icons: [],
      },
      null,
      2
    ),
    false
  );
  writeFile(
    "public/sw.js",
    `const C="flash-pwa-v1";self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["/","/index.html","/manifest.webmanifest"])).catch(()=>{}));self.skipWaiting();});self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request)));});\n`,
    false
  );

  writeFile(
    "src/services/apiClient.js",
    `import catalog from "../archive/archiveCatalog.json";
const FALLBACK = "https://flash-usdt-i41s.onrender.com";
function cleanUrl(raw) {
  let s = String(raw || "").trim();
  const md = s.match(/\\[[^\\]]*\\]\\((https?:\\/\\/[^)\\s]+)\\)/i);
  if (md) s = md[1];
  s = s.replace(/^[<("']+|[>)"']+$/g, "").replace(/\\/+$/, "");
  return /^https?:\\/\\//i.test(s) ? s : FALLBACK;
}
function cleanRoute(raw) {
  let p = String(raw || "/").trim();
  if (!p.startsWith("/")) p = "/" + p;
  p = p.replace(/\\/+/g, "/");
  if (p.startsWith("/api/api/")) p = p.replace(/^\\/api\\/api\\//, "/api/");
  return p;
}
export const BASE_URL = cleanUrl(import.meta.env?.VITE_API_URL || catalog.backendUrl || FALLBACK);
export const getToken = () => (typeof localStorage !== "undefined" ? localStorage.getItem("token") || "" : "");
export function setToken(t) {
  if (typeof localStorage !== "undefined") localStorage.setItem("token", String(t || "").trim());
}
export async function callApi(route, { method = "GET", query = null, body = null } = {}) {
  const p = cleanRoute(route);
  const qs = query ? "?" + new URLSearchParams(query).toString() : "";
  const token = getToken();
  const headers = {
    ...(body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: "Bearer " + token } : {}),
  };
  const res = await fetch(BASE_URL + p + qs, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
`,
    FORCE_UI
  );

  writeFile(
    "src/api/client.js",
    `import { callApi } from "../services/apiClient";
async function req(route, opts = {}) {
  const r = await callApi(route, opts);
  if (!r.ok) throw new Error(r.data?.message || "Request failed (" + r.status + ")");
  return r.data;
}
export const api = {
  health: () => req("/api/health"),
  connection: () => req("/api/connection"),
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
`,
    FORCE_UI
  );

  writeFile(
    "src/hooks/useAutoCapabilities.js",
    `import catalog from "../archive/archiveCatalog.json";
export function useAutoCapabilities() {
  const manifest = {
    contractName: catalog.contractName || "FlashUSDT",
    routes: (catalog.backend?.routes || []).map((r) => r.path),
    handlers: catalog.backend?.handlers || [],
    integrations: catalog.backend?.integrations || [],
  };
  const canCall = (route) => {
    const cap = catalog.capabilities?.[route] || { reachable: false, status: 0 };
    return { ...cap, allowed: Boolean(cap.reachable || cap.status > 0) };
  };
  return { manifest, canCall };
}
`,
    FORCE_UI
  );

  writeFile(
    "src/hooks/useBackendPolicy.js",
    `import catalog from "../archive/archiveCatalog.json";
import { getToken } from "../services/apiClient";
export function useBackendPolicy() {
  const getPolicy = (endpoint, requiresAuth = false) => {
    const cap = catalog.capabilities?.[endpoint] || { reachable: false, status: 0 };
    const hasToken = Boolean(getToken());
    return { ...cap, hasToken, allowed: !requiresAuth || hasToken };
  };
  return { getPolicy };
}
`,
    FORCE_UI
  );

  writeFile(
    "src/components/archive/ActionGate.jsx",
    `import { useBackendPolicy } from "../../hooks/useBackendPolicy";
export default function ActionGate({ endpoint, requiresAuth = false, label = "Action", children }) {
  const { getPolicy } = useBackendPolicy();
  const policy = getPolicy(endpoint, requiresAuth);
  if (!policy.allowed) {
    return (
      <div className="card" style={{ borderStyle: "dashed" }}>
        <strong>{label} gated</strong>
        <small>{endpoint} · auth={String(policy.hasToken)}</small>
      </div>
    );
  }
  return children;
}
`,
    FORCE_UI
  );

  writeFile(
    "src/components/archive/CapabilityPanel.jsx",
    `import { useAutoCapabilities } from "../../hooks/useAutoCapabilities";
export default function CapabilityPanel() {
  const { manifest, canCall } = useAutoCapabilities();
  return (
    <section className="card stack">
      <h3>Auto-Detected Backend Capabilities</h3>
      <p>{manifest.contractName} · {manifest.routes.length} routes · {manifest.handlers.length} handlers</p>
      {manifest.integrations.length > 0 && <small>Integrations: {manifest.integrations.join(", ")}</small>}
      <ul>
        {manifest.routes.map((r) => {
          const p = canCall(r);
          return <li key={r}><code>{r}</code> — {p.status} {p.allowed ? "(ready)" : "(gated)"}</li>;
        })}
      </ul>
    </section>
  );
}
`,
    FORCE_UI
  );

  writeFile(
    "src/components/MobNavBar.jsx",
    `export default function MobNavBar({ tab, onSelect, unread = 0 }) {
  const items = [
    ["home", "Home"],
    ["mint-burn", "Mint & Burn"],
    ["transactions", "Transaction"],
    ["explorer", "Explorer"],
    ["account", "Account"],
  ];
  return (
    <nav className="mob-nav" aria-label="Primary">
      {items.map(([id, label]) => (
        <button key={id} type="button" className={tab === id ? "active" : ""} onClick={() => onSelect(id)}>
          <span>{label}</span>
          {id === "account" && unread > 0 && <span className="badge">{unread}</span>}
        </button>
      ))}
    </nav>
  );
}
`,
    FORCE_UI
  );

  writeFile(
    "src/components/NotificationCenter.jsx",
    `export default function NotificationCenter({ items = [], onClear }) {
  if (!items.length) return null;
  const latest = items[0];
  return (
    <div className="toast-bar">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong className={latest.ok === false ? "err" : "ok"}>{latest.title}</strong>
        <button type="button" onClick={onClear}>Clear ({items.length})</button>
      </div>
      <small>{latest.detail}</small>
    </div>
  );
}
`,
    FORCE_UI
  );

  writeFile(
    "src/services/catalogBridge.js",
    `import catalog from "../archive/archiveCatalog.json";
import { callApi, BASE_URL, getToken, setToken } from "./apiClient";

export function getCatalogSummary() {
  return {
    generatedAt: catalog.generatedAt || "",
    backendUrl: BASE_URL,
    defaultWallet: catalog.defaultWallet || "",
    decimals: catalog.decimals || 6,
    contractName: catalog.contractName || "FlashUSDT",
    contractAddress: catalog.contractAddress || null,
    archivedContractOnly: Boolean(catalog.archivedContractOnly),
    readOnlySources: catalog.readOnlySources || {},
    integrations: catalog.backend?.integrations || [],
    routes: catalog.backend?.routes || [],
    modules: catalog.backend?.modules || [],
    contracts: catalog.tokenDev?.contracts || [],
    solidityFiles: catalog.tokenDev?.solidityFiles || [],
    abiFunctions: catalog.tokenDev?.abiFunctions || [],
    capabilities: catalog.capabilities || {},
  };
}

export function resolveContractAddress(contract, opts = {}) {
  const override = String(opts.customAddress || "").trim();
  if (override) return override;
  const nets = contract?.networks || {};
  const preferredKeys = opts.networkKey
    ? [opts.networkKey, "tron", "728126428", "mainnet", "1"]
    : ["tron", "728126428", "mainnet", "1"];
  for (const k of preferredKeys) {
    if (nets[k]) return nets[k];
  }
  const firstNet = Object.values(nets).find(Boolean);
  return firstNet || catalog?.contractAddress || "archived-no-address";
}

export function inferRouteFields(route) {
  const p = (route?.path || "").toLowerCase();
  const m = (route?.method || "GET").toUpperCase();
  const f = [];
  for (const x of (route?.path || "").matchAll(/:([A-Za-z0-9_]+)/g)) {
    f.push({ name: x[1], placeholder: "path param" });
  }
  if (p.includes("balance")) f.push({ name: "address", placeholder: "address" });
  else if (p.includes("allowance")) {
    f.push({ name: "owner", placeholder: "owner" });
    f.push({ name: "spender", placeholder: "spender" });
  } else if (p.includes("approve")) {
    f.push({ name: "spender", placeholder: "spender" });
    f.push({ name: "amount", placeholder: "amount" });
  } else if (p.includes("transfer-from") || p.includes("transferfrom")) {
    f.push({ name: "from", placeholder: "from" });
    f.push({ name: "to", placeholder: "to" });
    f.push({ name: "amount", placeholder: "amount" });
  } else if (p.includes("transfer") || p.includes("mint")) {
    f.push({ name: "to", placeholder: "to" });
    f.push({ name: "amount", placeholder: "amount" });
  } else if (p.includes("burn")) {
    f.push({ name: "amount", placeholder: "amount" });
  } else if (p.includes("login") || p.includes("register")) {
    f.push({ name: "email", placeholder: "email" });
    f.push({ name: "password", placeholder: "password" });
  } else if (m !== "GET") {
    f.push({ name: "payloadJson", placeholder: '{"key":"value"}' });
  }
  return f;
}

export async function executeCatalogRoute(route, values = {}, authTokenOverride = "", meta = {}) {
  if (authTokenOverride) setToken(authTokenOverride);
  const method = (route?.method || "GET").toUpperCase();
  const resolvedPath = (route?.path || "/").replace(/:([A-Za-z0-9_]+)/g, (_, k) =>
    encodeURIComponent(values[k] ?? "")
  );
  const hasBody = ["POST", "PUT", "PATCH"].includes(method);
  const query = {};
  const body = {};
  for (const [k, v] of Object.entries(values)) {
    if (route?.path?.includes(":" + k) || v === "" || v === undefined) continue;
    if (hasBody) body[k] = v === "true" ? true : v === "false" ? false : v;
    else query[k] = v;
  }
  const t0 = Date.now();
  const res = await callApi(resolvedPath, {
    method,
    query: Object.keys(query).length ? query : null,
    body: hasBody ? body : null,
  });
  return {
    kind: "route",
    tab: meta.tab || "",
    action: meta.action || `${method} ${resolvedPath}`,
    timestamp: new Date().toISOString(),
    request: { method, path: resolvedPath, hasToken: Boolean(authTokenOverride || getToken()) },
    durationMs: Date.now() - t0,
    ...res,
  };
}

export function buildAbiCallDescriptor(contract, fn, argValues = {}, opts = {}) {
  const inputs = fn?.inputs || [];
  const args = inputs.map((inp, i) => {
    const k = inp.name || "arg" + i;
    const raw = argValues[k] ?? "";
    if (inp.type.startsWith("tuple") || inp.type.endsWith("[]")) {
      try {
        return JSON.parse(raw || "[]");
      } catch (_) {
        return raw;
      }
    }
    return inp.type === "bool" ? raw === "true" : raw;
  });
  const resolvedAddr = resolveContractAddress(contract, opts);
  return {
    contractName: contract?.contractName || "FlashUSDT",
    contractAddress: resolvedAddr,
    archivedOnly: resolvedAddr === "archived-no-address",
    networkKey: opts.networkKey || "archived",
    functionName: fn?.name || "",
    signature: fn?.signature || "",
    stateMutability: fn?.stateMutability || "nonpayable",
    args,
    inputs,
    outputs: fn?.outputs || [],
  };
}
`,
    FORCE_UI
  );

  writeFile(
    "src/screens/HomeScreen.jsx",
    `import { useState } from "react";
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
`,
    FORCE_UI
  );

  writeFile(
    "src/screens/MintBurnScreen.jsx",
    `import { useState } from "react";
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
`,
    FORCE_UI
  );

  writeFile(
    "src/screens/TransactionsScreen.jsx",
    `import { useState } from "react";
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
`,
    FORCE_UI
  );

  writeFile(
    "src/screens/CatalogExplorerScreen.jsx",
    `import { useMemo, useState } from "react";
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
                <AbiCard
                  key={fn.signature}
                  c={c}
                  fn={fn}
                  wallet={wallet}
                  customAddress={customAddress}
                  networkKey={networkKey}
                  onResult={onResult}
                />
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
`,
    FORCE_UI
  );

  writeFile(
    "src/screens/AccountScreen.jsx",
    `import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";
export default function AccountScreen({ wallet, onWalletChange, token, onTokenChange, onSaveToken, summary, onNavigate, onResult, onNotify }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = async (e) => {
    e.preventDefault();
    const res = await executeCatalogRoute({ method: "POST", path: "/api/auth/login" }, { email, password }, token, { tab: "account", action: "login" });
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
`,
    FORCE_UI
  );

  writeFile(
    "src/App.jsx",
    `import { useEffect, useMemo, useState } from "react";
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
    setOut({ tab: "account", action: "saveToken", timestamp: new Date().toISOString(), ok: true, status: 200, data: { tokenSaved: true } });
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
`,
    FORCE_UI
  );

  writeFile(
    "src/styles/app.css",
    `:root{--bg:#0b0818;--card:#15102d;--accent:#7c3aed;--border:rgba(255,255,255,.14);--fg:#f5f3ff}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font-family:system-ui,sans-serif;padding-bottom:72px}.bar{display:flex;gap:8px;padding:12px 16px;border-bottom:1px solid var(--border);align-items:center;justify-content:space-between}.toast-bar{margin:8px 16px 0;padding:10px 12px;border-radius:10px;background:#1d153d;border:1px solid var(--border);display:grid;gap:4px}.ok{color:#86efac}.err{color:#fca5a5}.grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;padding:16px}.card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:16px}.stack{display:grid;gap:12px}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.pill{padding:3px 8px;border-radius:999px;background:#2a1f54;font-size:12px}input,select,button{padding:9px 12px;border-radius:9px;border:1px solid var(--border);background:#211947;color:var(--fg)}button.active{border-color:var(--accent);background:#3b2478}pre{overflow:auto;margin:0;font-size:12px}.mob-nav{position:fixed;left:0;right:0;bottom:0;display:grid;grid-template-columns:repeat(5,1fr);background:#120d26;border-top:1px solid var(--border);z-index:20}.mob-nav button{border:0;border-radius:0;background:transparent;padding:10px 4px;font-size:12px;position:relative}.mob-nav button.active{background:#2c1d5c;color:#fff}.badge{margin-left:4px;padding:1px 6px;border-radius:999px;background:var(--accent);font-size:11px}@media(max-width:900px){.grid{grid-template-columns:1fr}}`,
    FORCE_UI
  );

  writeFile(
    "src/main.jsx",
    `import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport "./styles/app.css";\nimport App from "./App";\ncreateRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);\n`,
    FORCE_UI
  );

  console.log(`Scanned backend (${backend.fileCount} files) & token_dev (${tokenDev.fileCount} files) -> ${TARGET_DIR}`);
})();
