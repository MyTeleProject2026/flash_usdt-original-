import catalog from "../archive/archiveCatalog.json";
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
  const keys = opts.networkKey
    ? [opts.networkKey, "tron", "728126428", "mainnet", "1"]
    : ["tron", "728126428", "mainnet", "1"];
  for (const k of keys) if (nets[k]) return nets[k];
  return Object.values(nets).find(Boolean) || catalog?.contractAddress || "archived-no-address";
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
  } else if (p.includes("burn")) f.push({ name: "amount", placeholder: "amount" });
  else if (p.includes("login") || p.includes("register")) {
    f.push({ name: "email", placeholder: "email" });
    f.push({ name: "password", placeholder: "password" });
  } else if (m !== "GET") f.push({ name: "payloadJson", placeholder: '{"key":"value"}' });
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
