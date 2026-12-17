function getSavedWalletAddress() {
  let raw =
    authProvider.address ??
    (typeof localStorage !== "undefined" ? localStorage.getItem("address") : "") ??
    "";

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      try {
        raw = JSON.parse(trimmed);
      } catch {
        return trimmed;
      }
    } else {
      return trimmed;
    }
  }

  if (raw && typeof raw === "object") {
    if (typeof raw.base58 === "string" && raw.base58.trim()) return raw.base58.trim();
    if (typeof raw.address === "string" && raw.address.trim()) return raw.address.trim();
  }

  return "";
}
