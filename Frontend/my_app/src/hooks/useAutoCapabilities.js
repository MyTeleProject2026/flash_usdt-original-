import catalog from "../archive/archiveCatalog.json";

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
