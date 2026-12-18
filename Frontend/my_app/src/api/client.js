const BASE_URL = import.meta.env.VITE_API_URL || "https://flash-usdt-backend.onrender.com";

async function request(path, options = {}) {
  const token = localStorage.getItem("token");
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

export const api = {
  health: () => request("/api/health"),
  register: (body) => request("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body) => request("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  getBalance: (address) => request(`/api/token/balance?address=${encodeURIComponent(address)}`),
  getAllowance: (owner, spender) =>
    request(`/api/token/allowance?owner=${encodeURIComponent(owner)}&spender=${encodeURIComponent(spender)}`),
  transfer: (body) => request("/api/token/transfer", { method: "POST", body: JSON.stringify(body) }),
  transferFrom: (body) => request("/api/token/transferFrom", { method: "POST", body: JSON.stringify(body) }),
  approve: (body) => request("/api/token/approve", { method: "POST", body: JSON.stringify(body) }),
  mint: (body) => request("/api/token/mint", { method: "POST", body: JSON.stringify(body) }),
  burn: (body) => request("/api/token/burn", { method: "POST", body: JSON.stringify(body) }),
};
