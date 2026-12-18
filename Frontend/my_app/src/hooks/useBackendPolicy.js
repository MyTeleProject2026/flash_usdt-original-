import snapshot from "../archive/originalSnapshot.json";
export function useBackendPolicy() {
  const hasToken = typeof localStorage !== "undefined" && Boolean(localStorage.getItem("token"));
  const capabilities = snapshot.capabilities || {};
  const getPolicy = (endpoint, requiresAuth = false) => {
    const entry = capabilities[endpoint];
    const reachable = entry ? entry.reachable !== false && entry.status !== 404 : true;
    const authOk = requiresAuth ? hasToken : true;
    return { allowed: reachable && authOk, reachable, hasToken, status: entry?.status ?? 0, allow: entry?.allow || "", error: entry?.error || "" };
  };
  return { snapshot, capabilities, getPolicy };
}