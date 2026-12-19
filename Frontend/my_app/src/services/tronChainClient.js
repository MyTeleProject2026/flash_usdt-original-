import catalog from "../archive/archiveCatalog.json";

const DEFAULT_RPC = "https://api.trongrid.io";
const USDT_MAINNET = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";

export function getRpcUrl() {
  if (typeof localStorage !== "undefined") {
    return (localStorage.getItem("tron_rpc_url") || import.meta.env?.VITE_TRON_RPC || DEFAULT_RPC).replace(/\/+$/, "");
  }
  return DEFAULT_RPC;
}

export function setRpcUrl(url) {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("tron_rpc_url", String(url || DEFAULT_RPC).trim());
  }
}

export function getTronApiKey() {
  if (typeof localStorage !== "undefined") {
    return (localStorage.getItem("tron_api_key") || import.meta.env?.VITE_TRON_API_KEY || "").trim();
  }
  return "";
}

export function setTronApiKey(key) {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("tron_api_key", String(key || "").trim());
  }
}

export function getUsdtReferenceAddress() {
  return import.meta.env?.VITE_USDT_ADDRESS || USDT_MAINNET;
}

export function isBase58TronAddress(addr) {
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(String(addr || "").trim());
}

function rpcHeaders() {
  const key = getTronApiKey();
  return {
    "Content-Type": "application/json",
    ...(key ? { "TRON-PRO-API-KEY": key } : {}),
  };
}

function tronAddrToHexParam(addr) {
  const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let num = 0n;
  for (const ch of String(addr).trim()) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("Invalid TRON address");
    num = num * 58n + BigInt(idx);
  }
  const bytes = num.toString(16).padStart(50, "0");
  const payload = bytes.slice(2, 42);
  return payload.padStart(64, "0");
}

function uintToHexParam(rawBigInt) {
  const v = BigInt(rawBigInt);
  if (v < 0n) throw new Error("Amount cannot be negative");
  return v.toString(16).padStart(64, "0");
}

async function triggerConstant(contractAddress, ownerAddress, functionSelector, parameterHex = "") {
  if (!isBase58TronAddress(contractAddress)) {
    throw new Error("Enter a valid TRC-20 contract address (T...)");
  }
  const owner = isBase58TronAddress(ownerAddress)
    ? ownerAddress
    : catalog.defaultWallet || "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";

  const res = await fetch(`${getRpcUrl()}/wallet/triggerconstantcontract`, {
    method: "POST",
    headers: rpcHeaders(),
    body: JSON.stringify({
      owner_address: owner,
      contract_address: contractAddress.trim(),
      function_selector: functionSelector,
      parameter: parameterHex,
      visible: true,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.Error) {
    throw new Error(json.Error || `RPC error (${res.status})`);
  }
  const hex = json?.constant_result?.[0] || "0";
  return BigInt("0x" + (hex === "0" ? "0" : hex));
}

export function formatUnits(rawBigInt, decimals = 6) {
  const d = BigInt(decimals);
  const scale = 10n ** d;
  const v = BigInt(rawBigInt);
  const whole = v / scale;
  const frac = (v % scale).toString().padStart(Number(d), "0").slice(0, 4);
  return `${whole.toString()}.${frac}`;
}

export function parseUnits(amountStr, decimals = 6) {
  const clean = String(amountStr || "0").trim();
  const [w = "0", f = ""] = clean.split(".");
  const d = Number(decimals);
  const fracPadded = (f + "0".repeat(d)).slice(0, d);
  return BigInt(w || "0") * 10n ** BigInt(d) + BigInt(fracPadded || "0");
}

export async function verifyOnChainTokenState({
  contractAddress,
  walletAddress,
  spenderAddress,
  decimals = 6,
  requiredAmount = "0",
}) {
  const addrParam = tronAddrToHexParam(walletAddress);
  const [balanceRaw, supplyRaw] = await Promise.all([
    triggerConstant(contractAddress, walletAddress, "balanceOf(address)", addrParam),
    triggerConstant(contractAddress, walletAddress, "totalSupply()", "").catch(() => 0n),
  ]);

  let allowanceRaw = 0n;
  if (spenderAddress && isBase58TronAddress(spenderAddress)) {
    const param = tronAddrToHexParam(walletAddress) + tronAddrToHexParam(spenderAddress);
    allowanceRaw = await triggerConstant(contractAddress, walletAddress, "allowance(address,address)", param).catch(() => 0n);
  }

  const requiredRaw = parseUnits(requiredAmount || "0", decimals);
  return {
    contractAddress,
    walletAddress,
    spenderAddress: spenderAddress || "",
    decimals,
    balanceRaw: balanceRaw.toString(),
    balanceFormatted: formatUnits(balanceRaw, decimals),
    allowanceRaw: allowanceRaw.toString(),
    allowanceFormatted: formatUnits(allowanceRaw, decimals),
    totalSupplyFormatted: formatUnits(supplyRaw, decimals),
    sufficientBalance: balanceRaw >= requiredRaw,
    sufficientAllowance: !spenderAddress || allowanceRaw >= requiredRaw,
    verifiedAt: new Date().toISOString(),
  };
}

export function buildTrc20CallPlan({ action, contractAddress, walletAddress, spender, from, to, amount, decimals = 6 }) {
  const rawAmount = parseUnits(amount || "0", decimals);
  if (action === "approve") {
    return {
      functionSelector: "approve(address,uint256)",
      parameterHex: tronAddrToHexParam(spender) + uintToHexParam(rawAmount),
      args: [spender, rawAmount.toString()],
    };
  }
  if (action === "transferFrom") {
    return {
      functionSelector: "transferFrom(address,address,uint256)",
      parameterHex: tronAddrToHexParam(from) + tronAddrToHexParam(to) + uintToHexParam(rawAmount),
      args: [from, to, rawAmount.toString()],
    };
  }
  if (action === "mint") {
    return {
      functionSelector: "mint(address,uint256)",
      parameterHex: tronAddrToHexParam(to || walletAddress) + uintToHexParam(rawAmount),
      args: [to || walletAddress, rawAmount.toString()],
    };
  }
  if (action === "burn") {
    return {
      functionSelector: "burn(uint256)",
      parameterHex: uintToHexParam(rawAmount),
      args: [rawAmount.toString()],
    };
  }
  return {
    functionSelector: "transfer(address,uint256)",
    parameterHex: tronAddrToHexParam(to) + uintToHexParam(rawAmount),
    args: [to, rawAmount.toString()],
  };
}

export async function signAndBroadcastWithInjectedWallet({ contractAddress, walletAddress, plan }) {
  const tronWeb = typeof window !== "undefined" ? window.tronWeb : null;
  if (!tronWeb || !tronWeb.ready) {
    throw new Error("No ready injected TRON wallet (TronLink) found; use backend settlement or sign externally.");
  }
  const tx = await tronWeb.transactionBuilder.triggerSmartContract(
    contractAddress,
    plan.functionSelector,
    { feeLimit: 100_000_000, callValue: 0 },
    plan.args.map((value, idx) => ({
      type: plan.functionSelector.includes("burn") ? "uint256" : idx === plan.args.length - 1 ? "uint256" : "address",
      value,
    })),
    walletAddress
  );
  const signed = await tronWeb.trx.sign(tx.transaction);
  return tronWeb.trx.sendRawTransaction(signed);
}

export async function fetchTxReceiptFromExplorer(txId) {
  const clean = String(txId || "").trim();
  if (!clean) throw new Error("Missing txId");
  const res = await fetch(`https://apilist.tronscanapi.com/api/transaction-info?hash=${encodeURIComponent(clean)}`);
  if (!res.ok) throw new Error(`TronScan lookup failed (${res.status})`);
  return res.json();
}
