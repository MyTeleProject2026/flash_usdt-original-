import catalog from "../archive/archiveCatalog.json";

const FALLBACK = "https://flash-usdt-i41s.onrender.com";

function cleanUrl(raw) {
  let s = String(raw || "").trim();
  const md = s.match(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
  if (md) s = md[1];
  s = s.replace(/^[<("']+|[>)"']+$/g, "").replace(/\/+$/, "");
  return /^https?:\/\//i.test(s) ? s : FALLBACK;
}

function cleanRoute(raw) {
  let p = String(raw || "/").trim();
  if (!p.startsWith("/")) p = "/" + p;
  p = p.replace(/\/{2,}/g, "/");
  if (p.startsWith("/api/api/")) p = p.replace(/^\/api\/api\//, "/api/");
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
