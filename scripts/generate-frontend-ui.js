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
    "/api/auth", "/api/auth/login", "/api/auth/register", "/api/connection",
    "/api/health", "/api/token", "/api/token/allowance", "/api/token/approve",
    "/api/token/balance", "/api/token/burn", "/api/token/mint",
    "/api/token/transfer", "/api/token/transfer-from", "/api/token/transferFrom",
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
  const map = {
    "/health": "/api/health", "/connection": "/api/connection", "/auth": "/api/auth",
    "/login": "/api/auth/login", "/register": "/api/auth/register", "/token": "/api/token",
    "/balance": "/api/token/balance", "/allowance": "/api/token/allowance",
    "/approve": "/api/token/approve", "/transfer": "/api/token/transfer",
    "/transferFrom": "/api/token/transferFrom", "/transfer-from": "/api/token/transfer-from",
    "/mint": "/api/token/mint", "/burn": "/api/token/burn",
  };
  return map[p] || p;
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

function writeLines(rel, lines, force = false) {
  writeFile(rel, lines.join("\n") + "\n", force);
}

function readExistingSnapshot() {
  const snapPath = path.join(TARGET_DIR, "src/archive/originalSnapshot.json");
  if (!fs.existsSync(snapPath)) return SNAPSHOT_FALLBACK;
  try {
    const parsed = JSON.parse(fs.readFileSync(snapPath, "utf8"));
    return {
      ...SNAPSHOT_FALLBACK,
      ...parsed,
      discoveredRoutes: Array.isArray(parsed.discoveredRoutes) && parsed.discoveredRoutes.length ? parsed.discoveredRoutes : SNAPSHOT_FALLBACK.discoveredRoutes,
      abiFunctions: Array.isArray(parsed.abiFunctions) && parsed.abiFunctions.length ? parsed.abiFunctions : SNAPSHOT_FALLBACK.abiFunctions,
    };
  } catch (_) {
    return SNAPSHOT_FALLBACK;
  }
}

function scanBackend(snapshot) {
  const files = walk("backend");
  const modules = [], routeMap = new Map(), handlers = new Set(), integrationHints = new Set();
  const routeRe = /(?:router|app)\.(get|post|put|patch|delete|options|all|use)\s*\(\s*(['"`])(\/[^'"`\s)]*)\2/gi;
  const esImpRe = /import\s+(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]/g;
  const reqRe = /(?:const|let|var)\s+([\s\S]*?)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\)/g;
  const expRe = /export\s+(?:async\s+)?(?:function|const|class)\s+([A-Za-z0-9_$]+)/g;
  const cjsExpRe = /(?:module\.exports|exports)\.([A-Za-z0-9_$]+)?\s*=/g;
  const hintPatterns = [
    ["tidb", /\btidb\b/i], ["mysql", /\bmysql2?\b/i], ["postgres", /\b(?:pg|postgres|postgresql)\b/i],
    ["prisma", /\bprisma\b/i], ["mongoose", /\bmongoose\b/i], ["redis", /\bredis\b/i],
    ["tronweb", /\btronweb\b/i], ["jwt", /\b(?:jsonwebtoken|jwt)\b/i],
  ];

  for (const f of files) {
    if (!CODE_EXTS.has(path.extname(f).toLowerCase())) continue;
    let src = "";
    try { src = fs.readFileSync(f, "utf8"); } catch (_) { continue; }
    for (const [label, re] of hintPatterns) if (re.test(src)) integrationHints.add(label);
    const imports = [];
    for (const m of src.matchAll(esImpRe)) imports.push({ kind: "esm", specifier: m[2], bindings: (m[1] || "").replace(/\s+/g, " ").trim() });
    for (const m of src.matchAll(reqRe)) imports.push({ kind: "cjs", specifier: m[2], bindings: (m[1] || "").replace(/\s+/g, " ").trim() });
    const exportsFound = new Set();
    for (const m of src.matchAll(expRe)) { exportsFound.add(m[1]); handlers.add(m[1]); }
    for (const m of src.matchAll(cjsExpRe)) { const n = m[1] || "default"; exportsFound.add(n); handlers.add(n); }
    const fileRoutes = [];
    for (const m of src.matchAll(routeRe)) {
      const method = m[1].toUpperCase(), routePath = normalizeApiPath(m[3]);
      fileRoutes.push({ method, path: routePath, file: f });
      const key = `${method} ${routePath}`;
      if (!routeMap.has(key)) {
        routeMap.set(key, {
          method, path: routePath, files: [f],
          requiresAuth: /auth|verifyToken|requireAuth|jwt/i.test(src) && !/login|register|health/.test(routePath),
        });
      }
    }
    modules.push({ file: f, imports, exports: Array.from(exportsFound).sort(), routes: fileRoutes });
  }

  for (const [method, rawP] of [
    ["GET", "/api/health"], ["GET", "/api/connection"], ["GET", "/api/auth"],
    ["POST", "/api/auth/login"], ["POST", "/api/auth/register"], ["GET", "/api/token"],
    ["GET", "/api/token/balance"], ["GET", "/api/token/allowance"], ["POST", "/api/token/approve"],
    ["POST", "/api/token/transfer"], ["POST", "/api/token/transferFrom"], ["POST", "/api/token/transfer-from"],
    ["POST", "/api/token/mint"], ["POST", "/api/token/burn"],
  ]) {
    const p = normalizeApiPath(rawP), k = `${method} ${p}`;
    if (!routeMap.has(k)) routeMap.set(k, { method, path: p, files: ["snapshot"], requiresAuth: p.includes("/token/") && method !== "GET" });
  }

  return {
    fileCount: files.length, modules,
    routes: Array.from(routeMap.values()).sort((a, b) => `${a.path} ${a.method}`.localeCompare(`${b.path} ${b.method}`)),
    handlers: Array.from(handlers).sort(), integrations: Array.from(integrationHints).sort(),
  };
}

function scanTokenDev(snapshot) {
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
    const rawAbi = Array.isArray(j) ? j : Array.isArray(j?.abi) ? j.abi : null;
    if (rawAbi) {
      const abi = rawAbi.map((e) => ({
        type: e.type || "function", name: e.name || "", stateMutability: e.stateMutability || "",
        inputs: norm(e.inputs), outputs: norm(e.outputs),
        signature: `${e.name || e.type}(${(e.inputs || []).map((i) => i.type).join(",")})`,
      }));
      const fns = abi.filter((x) => x.type === "function");
      abiFunctions.push(...fns.map((fn) => fn.signature));
      const networks = Object.fromEntries(Object.entries(j?.networks || {}).filter(([, v]) => v && v.address).map(([k, v]) => [k, v.address]));
      contracts.push({ file: f, contractName: j?.contractName || path.basename(f, ".json"), networks, functions: fns, abi });
    }
  }
  const fallbackFns = (snapshot.abiFunctions || []).map((fn) => {
    const inputs = (fn.inputs || []).map((spec, idx) => {
      const [name, type] = String(spec).split(":");
      return { name: name || `arg${idx}`, type: type || spec, internalType: type || spec, indexed: false };
    });
    return { type: "function", name: fn.name, stateMutability: fn.stateMutability || "nonpayable", inputs, outputs: fn.stateMutability === "view" ? [{ name: "", type: "uint256", internalType: "uint256", indexed: false }] : [], signature: `${fn.name}(${inputs.map((x) => x.type).join(",")})` };
  });
  if (!contracts.length) {
    contracts.push({ file: "src/archive/originalSnapshot.json", contractName: snapshot.contractName || "FlashUSDT", networks: {}, archivedOnly: true, functions: fallbackFns, abi: fallbackFns });
  }
  return { fileCount: files.length, contracts, solidityFiles, abiFunctions: Array.from(new Set([...abiFunctions, ...fallbackFns.map((fn) => fn.signature)])) };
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
      capabilities[r.path] = { reachable: true, status: res.status, allow: res.headers.get("allow") || res.headers.get("access-control-allow-methods") || "" };
    } catch (_) {
      if (!capabilities[r.path]) capabilities[r.path] = { reachable: false, status: 0, allow: "" };
    } finally { clearTimeout(timer); }
  }

  const primaryContract = tokenDev.contracts[0] || null;
  const contractAddress = primaryContract ? Object.values(primaryContract.networks || {})[0] || null : null;
  const catalog = {
    generatedAt: new Date().toISOString(), commitSha: process.env.GITHUB_SHA || snapshot.commitSha || "",
    backendUrl: BACKEND_URL, defaultWallet: snapshot.defaultWallet || DEFAULT_WALLET, decimals: snapshot.decimals || 6,
    contractName: primaryContract?.contractName || snapshot.contractName || "FlashUSDT", contractAddress,
    archivedContractOnly: !contractAddress,
    readOnlySources: { backendFiles: backend.fileCount || snapshot.backendFileCount || 0, tokenDevFiles: tokenDev.fileCount || snapshot.tokenDevFileCount || 0 },
    backend, tokenDev, capabilities,
  };

  writeFile("src/archive/archiveCatalog.json", JSON.stringify(catalog, null, 2), true);
  writeFile("src/archive/analysisManifest.json", JSON.stringify({
    generatedAt: catalog.generatedAt, backendUrl: BACKEND_URL, defaultWallet: catalog.defaultWallet, decimals: catalog.decimals,
    contractName: catalog.contractName, contractAddress, archivedContractOnly: catalog.archivedContractOnly,
    routes: backend.routes.map((r) => r.path), handlers: backend.handlers, integrations: backend.integrations,
    abiFunctions: tokenDev.abiFunctions, capabilities,
  }, null, 2), true);

  writeFile("package.json", JSON.stringify({
    name: "flash-usdt-frontend", private: true, version: "1.0.0", type: "module",
    scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
    dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" },
    devDependencies: { "@vitejs/plugin-react": "^4.3.4", vite: "^5.4.21" },
  }, null, 2), false);

  writeLines("index.html", [
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>',
    '<link rel="manifest" href="/manifest.webmanifest"/><meta name="theme-color" content="#4c1d95"/><title>FlashUSDT Console</title></head>',
    '<body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>',
  ], false);
  writeLines("vite.config.js", [
    'import { defineConfig } from "vite";',
    'import react from "@vitejs/plugin-react";',
    'export default defineConfig({ plugins: [react()], build: { outDir: "dist", emptyOutDir: true } });',
  ], false);
  writeFile("public/manifest.webmanifest", JSON.stringify({
    name: "FlashUSDT Console", short_name: "FlashUSDT", start_url: "/", display: "standalone",
    background_color: "#0b0818", theme_color: "#4c1d95", icons: [],
  }, null, 2), false);
  writeLines("public/sw.js", [
    'const C="flash-pwa-v1";',
    'self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["/","/index.html","/manifest.webmanifest"])).catch(()=>{}));self.skipWaiting();});',
    'self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request)));});',
  ], false);

  writeLines("src/services/apiClient.js", [
    'import catalog from "../archive/archiveCatalog.json";',
    'const FALLBACK = "https://flash-usdt-i41s.onrender.com";',
    "function cleanUrl(raw) {",
    '  let s = String(raw || "").trim();',
    '  const md = s.match(/\\[[^\\]]*\\]\\((https?:\\/\\/[^)\\s]+)\\)/i);',
    "  if (md) s = md[1];",
    '  s = s.replace(/^[<("\']+|[>)"\']+$/g, "").replace(/\\/+$/, "");',
    "  return /^https?:\\/\\//i.test(s) ? s : FALLBACK;",
    "}",
    "function cleanRoute(raw) {",
    '  let p = String(raw || "/").trim();',
    '  if (!p.startsWith("/")) p = "/" + p;',
    '  p = p.replace(/\\/{2,}/g, "/");',
    '  if (p.startsWith("/api/api/")) p = p.replace(/^\\/api\\/api\\//, "/api/");',
    "  return p;",
    "}",
    'export const BASE_URL = cleanUrl(import.meta.env?.VITE_API_URL || catalog.backendUrl || FALLBACK);',
    'export const getToken = () => (typeof localStorage !== "undefined" ? localStorage.getItem("token") || "" : "");',
    'export function setToken(t) { if (typeof localStorage !== "undefined") localStorage.setItem("token", String(t || "").trim()); }',
    "export async function callApi(route, { method = \"GET\", query = null, body = null } = {}) {",
    "  const p = cleanRoute(route);",
    '  const qs = query ? "?" + new URLSearchParams(query).toString() : "";',
    "  const token = getToken();",
    '  const headers = { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: "Bearer " + token } : {}) };',
    "  const res = await fetch(BASE_URL + p + qs, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });",
    "  const data = await res.json().catch(() => ({}));",
    "  return { ok: res.ok, status: res.status, data };",
    "}",
  ], FORCE_UI);

  writeLines("src/hooks/useAutoCapabilities.js", [
    'import catalog from "../archive/archiveCatalog.json";',
    "export function useAutoCapabilities() {",
    "  const manifest = {",
    '    contractName: catalog.contractName || "FlashUSDT",',
    "    routes: (catalog.backend?.routes || []).map((r) => r.path),",
    "    handlers: catalog.backend?.handlers || [],",
    "    integrations: catalog.backend?.integrations || [],",
    "  };",
    "  const canCall = (route) => {",
    "    const cap = catalog.capabilities?.[route] || { reachable: false, status: 0 };",
    "    return { ...cap, allowed: Boolean(cap.reachable || cap.status > 0) };",
    "  };",
    "  return { manifest, canCall };",
    "}",
  ], FORCE_UI);

  writeLines("src/hooks/useBackendPolicy.js", [
    'import catalog from "../archive/archiveCatalog.json";',
    'import { getToken } from "../services/apiClient";',
    "export function useBackendPolicy() {",
    "  const getPolicy = (endpoint, requiresAuth = false) => {",
    "    const cap
