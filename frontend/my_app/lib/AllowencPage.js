import { postJson } from "../all_connections_api.js";

const KEYS = {
  token: "token",
  userId: "userId",
  address: "address",
  privateKey: "privateKey",
};

export function normalizeBase58Address(raw) {
  if (!raw) return "";
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("{")) {
      try {
        return normalizeBase58Address(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (typeof raw === "object") {
    if (typeof raw.base58 === "string" && raw.base58.trim()) {
      return raw.base58.trim();
    }
    if (typeof raw.address === "string" && raw.address.trim()) {
      return normalizeBase58Address(raw.address);
    }
  }
  return "";
}

class AuthProvider {
  constructor() {
    this.token = "";
    this.userId = "";
    this.address = "";
    this.privateKey = "";
    this.email = "";
    this.password = "";
    this.isLoading = false;
    this.loadSavedSession();
  }

  loadSavedSession() {
    this.token = localStorage.getItem(KEYS.token) || "";
    this.userId = localStorage.getItem(KEYS.userId) || "";
    this.address = normalizeBase58Address(localStorage.getItem(KEYS.address) || "");
    if (this.address) {
      localStorage.setItem(KEYS.address, this.address);
    }
    this.privateKey = (localStorage.getItem(KEYS.privateKey) || "").trim();
    this._emit("auth:updated", this.snapshot());
    return this.snapshot();
  }

  updateEmail(value) {
    this.email = (value || "").trim();
    this._emit("auth:updated", this.snapshot());
  }

  updatePassword(value) {
    this.password = value || "";
    this._emit("auth:updated", this.snapshot());
  }

  setWalletInfo({ address, privateKey } = {}) {
    if (address !== undefined) {
      this.address = normalizeBase58Address(address);
      if (this.address) {
        localStorage.setItem(KEYS.address, this.address);
      } else {
        localStorage.removeItem(KEYS.address);
      }
    }
    if (typeof privateKey === "string") {
      this.privateKey = privateKey.trim();
      if (this.privateKey) {
        localStorage.setItem(KEYS.privateKey, this.privateKey);
      } else {
        localStorage.removeItem(KEYS.privateKey);
      }
    }
    this._emit("auth:updated", this.snapshot());
  }

  snapshot() {
    return {
      token: this.token,
      userId: this.userId,
      address: this.address,
      privateKey: this.privateKey,
      email: this.email,
      isLoading: this.isLoading,
    };
  }

  _applyAuthResponse(data = {}, { preserveExisting = true } = {}) {
    const user = data.user || {};
    const nextToken = data.token || (preserveExisting ? this.token : "");
    const nextUserId =
      user.userId || user._id || user.id || (preserveExisting ? this.userId : "");
    const nextAddress = normalizeBase58Address(
      user.address || data.address || (preserveExisting ? this.address : "")
    );
    const nextPrivateKey = (
      user.privateKey ||
      data.privateKey ||
      (preserveExisting ? this.privateKey : "")
    ).trim();

    this.token = nextToken;
    this.userId = nextUserId;
    this.address = nextAddress;
    this.privateKey = nextPrivateKey;

    if (this.token) localStorage.setItem(KEYS.token, this.token);
    if (this.userId) localStorage.setItem(KEYS.userId, this.userId);
    if (this.address) localStorage.setItem(KEYS.address, this.address);
    if (this.privateKey) localStorage.setItem(KEYS.privateKey, this.privateKey);
  }

  async register(name, email, password) {
    this.isLoading = true;
    this._emit("auth:updated", this.snapshot());

    try {
      const res = await postJson("/api/auth/register", {
        name,
        email,
        password,
      });

      if (!res.ok) {
        throw new Error(`Failed to register (${res.status}): ${res.rawText}`);
      }

      const data = typeof res.data === "object" && res.data ? res.data : {};
      this._applyAuthResponse(data, { preserveExisting: true });

      this._emit("auth:changed", this.snapshot());
      return res;
    } finally {
      this.isLoading = false;
      this._emit("auth:updated", this.snapshot());
    }
  }

  async login() {
    this.isLoading = true;
    this._emit("auth:updated", this.snapshot());

    try {
      const res = await postJson("/api/auth/login", {
        email: this.email,
        password: this.password,
      });

      if (!res.ok) {
        throw new Error(`Login failed (${res.status}): ${res.rawText}`);
      }

      const data = typeof res.data === "object" && res.data ? res.data : {};
      this._applyAuthResponse(data, { preserveExisting: true });

      this._emit("auth:changed", this.snapshot());
      return res;
    } finally {
      this.isLoading = false;
      this._emit("auth:updated", this.snapshot());
    }
  }

  on(eventName, callback) {
    window.addEventListener(eventName, (event) => callback(event.detail));
  }

  emit(eventName, detail = {}) {
    window.dispatchEvent(new CustomEvent(eventName, { detail }));
  }

  _emit(eventName, detail) {
    window.dispatchEvent(new CustomEvent(eventName, { detail }));
  }
}

export const authProvider = new AuthProvider();
