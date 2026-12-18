import m from "../archive/analysisManifest.json";
export const BASE_URL = (import.meta.env?.VITE_API_URL || m.backendUrl || "").replace(/\/+$/, "");
export const getToken = () => (typeof localStorage !== "undefined" ? localStorage.getItem("token") || "" : "");
export async function callApi(route, { method = "GET", query = null, body = null } = {}) {
  const qs = query ? "?" + new URLSearchParams(query).toString() : "";
  const t = getToken();
  const h = { ...(body ? { "Content-Type": "application/json" } : {}), ...(t ? { Authorization: "Bearer " + t } : {}) };
  const res = await fetch(BASE_URL + route + qs, { method, headers: h, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}