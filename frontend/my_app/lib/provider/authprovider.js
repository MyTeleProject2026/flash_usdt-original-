const STORAGE_KEYS = {
  token: "flash_usdt_token",
  user: "flash_usdt_user",
  address: "flash_usdt_address",
};

export const authStore = {
  getToken() {
    return localStorage.getItem(STORAGE_KEYS.token) || "";
  },

  getUser() {
    const raw = localStorage.getItem(STORAGE_KEYS.user);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  getAddress() {
    return localStorage.getItem(STORAGE_KEYS.address) || "";
  },

  setAddress(address) {
    const clean = (address || "").trim();
    if (clean) {
      localStorage.setItem(STORAGE_KEYS.address, clean);
    } else {
      localStorage.removeItem(STORAGE_KEYS.address);
    }
    this._emit("auth:address-changed", { address: clean });
  },

  setSession({ token, user, address }) {
    if (token) {
      localStorage.setItem(STORAGE_KEYS.token, token);
    }
    if (user) {
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    }
    const resolvedAddress =
      (address || user?.walletAddress || user?.address || this.getAddress() || "").trim();
    if (resolvedAddress) {
      localStorage.setItem(STORAGE_KEYS.address, resolvedAddress);
    }
    this._emit("auth:changed", {
      token: this.getToken(),
      user: this.getUser(),
      address: this.getAddress(),
    });
  },

  clearSession() {
    localStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.user);
    this._emit("auth:changed", {
      token: "",
      user: null,
      address: this.getAddress(),
    });
  },

  on(eventName, handler) {
    window.addEventListener(eventName, (e) => handler(e.detail));
  },

  emitActivity(label, detail = {}) {
    this._emit("app:activity", { label, detail, at: new Date().toISOString() });
  },

  _emit(eventName, detail) {
    window.dispatchEvent(new CustomEvent(eventName, { detail }));
  },
};
