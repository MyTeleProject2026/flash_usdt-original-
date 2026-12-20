const cleanUrl = (value, fallback) => {
  const raw = String(value ?? fallback ?? "").trim();
  return raw.replace(/\/+$/, "");
};

const cleanPrefix = (value, fallback) => {
  const raw = String(value ?? fallback ?? "").trim();
  if (!raw) return fallback;
  const withLeadingSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withLeadingSlash.replace(/\/+$/, "") || "/";
};

export const FRONTEND_URL = cleanUrl(
  process.env.FRONTEND_URL,
  "https://flash-usdt-flutter-web.onrender.com"
);

export const PRIMARY_API_URL = cleanUrl(
  process.env.PRIMARY_API_URL,
  "https://flash-usdt-i41s.onrender.com"
);

export const BACKUP_API_URL = cleanUrl(process.env.BACKUP_API_URL, PRIMARY_API_URL);

export const UNIFIED_CONNECTION_PREFIX = cleanPrefix(
  process.env.UNIFIED_CONNECTION_PREFIX,
  "/api/connection"
);
