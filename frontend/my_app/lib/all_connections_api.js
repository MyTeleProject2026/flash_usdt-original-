export const DEFAULT_API_BASE_URL = "https://flash-usdt-i41s.onrender.com";

export function getApiBaseUrl() {
  const overrideUrl =
    (typeof window !== "undefined" && window.__FLASH_USDT_API_URL__) ||
    (typeof localStorage !== "undefined" && localStorage.getItem("apiBaseUrl")) ||
    "";
  return (overrideUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

export function setApiBaseUrl(url) {
  const cleaned = String(url || "").trim().replace(/\/+$/, "");
  if (typeof localStorage !== "undefined") {
    if (cleaned) {
      localStorage.setItem("apiBaseUrl", cleaned);
    } else {
      localStorage.removeItem("apiBaseUrl");
    }
  }
  return getApiBaseUrl();
}

async function sendRequest(method, endpoint, body = null, token = "") {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
  };

  const authToken =
    token || (typeof localStorage !== "undefined" ? localStorage.getItem("token") : "");
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const options = {
    method,
    headers,
  };

  if (body !== null && body !== undefined && method !== "GET" && method !== "HEAD") {
    options.body = typeof body === "string" ? body : JSON.stringify(body);
  }

  const response = await fetch(`${baseUrl}${normalizedPath}`, options);
  const rawText = await response.text();

  let data = rawText;
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = rawText;
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
    rawText,
  };
}

export function postJson(endpoint, body = {}, token = "") {
  return sendRequest("POST", endpoint, body, token);
}

export function getJson(endpoint, token = "") {
  return sendRequest("GET", endpoint, null, token);
}
