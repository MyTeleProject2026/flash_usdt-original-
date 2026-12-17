import { postJson } from "../all_connections_api.js";

const KEYS = {
  token: "token",
  userId: "userId",
  address: "address",
  privateKey: "privateKey",
};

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
    this.address = localStorage.getItem(KEYS.address) || "";
    this.privateKey = localStorage.getItem(KEYS.privateKey) || "";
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
    if (typeof address === "string") {
      this.address = address.trim();
      localStorage.setItem(KEYS.address, this.address);
    }
    if (typeof privateKey === "string") {
      this.privateKey = privateKey.trim();
      localStorage.setItem(KEYS.privateKey, this.privateKey);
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
      const user = data.user || {};

      this.token = data.token || "";
      this.userId = user.userId || user._id || user.id || "";
      this.address = user.address || data.address || this.address;
      this.privateKey = user.privateKey || data.privateKey || this.privateKey;

      if (this.token) localStorage.setItem(KEYS.token, this.token);
      if (this.userId) localStorage.setItem(KEYS.userId, this.userId);
      if (this.address) localStorage.setItem(KEYS.address, this.address);
      if (this.privateKey) localStorage.setItem(KEYS.privateKey, this.privateKey);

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
      const user = data.user || {};

      this.token = data.token || this.token;
      this.userId = user.userId || user._id || user.id || this.userId;
      this.address = user.address || data.address || this.address;
      this.privateKey = user.privateKey || data.privateKey || this.privateKey;

      if (this.token) localStorage.setItem(KEYS.token, this.token);
      if (this.userId) localStorage.setItem(KEYS.userId, this.userId);
      if (this.address) localStorage.setItem(KEYS.address, this.address);
      if (this.privateKey) localStorage.setItem(KEYS.privateKey, this.privateKey);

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
