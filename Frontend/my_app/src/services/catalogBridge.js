// In src/services/catalogBridge.js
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
  return firstNet || catalog?.contractAddress || "";
}

export function buildAbiCallDescriptor(contract, fn, argValues = {}, opts = {}) {
  const inputs = fn?.inputs || [];
  const args = inputs.map((inp, i) => {
    const k = inp.name || `arg${i}`;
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

  return {
    contractName: contract?.contractName || "Contract",
    contractAddress: resolveContractAddress(contract, opts),
    networkKey: opts.networkKey || "auto",
    functionName: fn?.name || "",
    signature: fn?.signature || "",
    stateMutability: fn?.stateMutability || "nonpayable",
    args,
    inputs,
    outputs: fn?.outputs || [],
  };
}
