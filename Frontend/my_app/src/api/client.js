import { callApi } from "../services/apiClient";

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
