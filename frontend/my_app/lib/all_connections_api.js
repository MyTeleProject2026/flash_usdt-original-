import { authStore } from "./provider/authprovider.js";

export const API_BASE_URL = "https://flash-usdt-i41s.onrender.com";

async function request(path, { method = "GET", body = null, query = null } = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);
  if (query && typeof query === "object") {
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        url.searchParams.set(k, String(v).trim());
      }
    });
  }

  const headers = { "Content-Type": "application/json" };
  const token = authStore.getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const options = { method, headers };
  if (body !== null && method !== "GET") {
    options.body = JSON.stringify(body);
  }

  const res = await fetch(url.toString(), options);
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const message = data?.message || data?.error || `HTTP ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  register({ name, email, password }) {
    return request("/api/auth/register", {
      method: "POST",
      body: { name, email, password },
    });
  },

  login({ email, password }) {
    return request("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
  },

  getBalance(address) {
    return request("/api/token/balance", {
      method: "GET",
      query: { address },
    });
  },

  transfer({ to, amount, address, privateKey }) {
    return request("/api/token/transfer", {
      method: "POST",
      body: { to, amount, address, privateKey },
    });
  },

  mint({ amount, address, privateKey }) {
    return request("/api/token/mint", {
      method: "POST",
      body: { amount, address, privateKey },
    });
  },

  burn({ amount, address, privateKey }) {
    return request("/api/token/burn", {
      method: "POST",
      body: { amount, address, privateKey },
    });
  },

  getAllowance(owner, spender) {
    return request("/api/token/allowance", {
      method: "GET",
      query: { owner, spender },
    });
  },

  approve({ spender, amount, address, privateKey }) {
    return request("/api/token/approve", {
      method: "POST",
      body: { spender, amount, address, privateKey },
    });
  },

  transferFrom({ from, to, amount, address, privateKey }) {
    return request("/api/token/transferFrom", {
      method: "POST",
      body: { from, to, amount, address, privateKey },
    });
  },
};
