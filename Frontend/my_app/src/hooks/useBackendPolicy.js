import catalog from "../archive/archiveCatalog.json";
import { getToken } from "../services/apiClient";

export function useBackendPolicy() {
  const getPolicy = (endpoint, requiresAuth = false) => {
    const cap = catalog.capabilities?.[endpoint] || { reachable: false, status: 0 };
    const hasToken = Boolean(getToken());
    return { ...cap, hasToken, allowed: !requiresAuth || hasToken };
  };
  return { getPolicy };
}
