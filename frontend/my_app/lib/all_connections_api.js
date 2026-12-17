const BASE_URL = "https://flash-usdt-i41s.onrender.com";

export async function postJson(path, body = {}, token = "") {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const rawText = await response.text();
  let parsed = rawText;
  try {
    parsed = rawText ? JSON.parse(rawText) : {};
  } catch {
    parsed = rawText;
  }

  return {
    ok: response.ok,
    status: response.status,
    data: parsed,
    rawText,
  };
}
