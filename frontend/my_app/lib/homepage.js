import { api } from "./all_connections_api.js";
import { authStore } from "./provider/authprovider.js";

export function initHomeScreen({ log }) {
  const userSummary = document.getElementById("home-user-summary");
  const addressInput = document.getElementById("home-address");
  const balanceDisplay = document.getElementById("home-balance-value");
  const refreshBtn = document.getElementById("home-refresh-balance-btn");

  const toInput = document.getElementById("transfer-to");
  const amountInput = document.getElementById("transfer-amount");
  const keyInput = document.getElementById("transfer-private-key");
  const transferBtn = document.getElementById("transfer-submit-btn");

  function syncUserUI() {
    const user = authStore.getUser();
    const savedAddress = authStore.getAddress();
    if (addressInput && savedAddress && !addressInput.value) {
      addressInput.value = savedAddress;
    }
    if (userSummary) {
      userSummary.textContent = user
        ? `Signed in as ${user.name || user.email || "User"} (${user.email || ""})`
        : "Not signed in yet — go to Account to log in or enter a wallet address.";
    }
  }

  async function refreshBalance(silent = false) {
    const addr = (addressInput?.value || authStore.getAddress() || "").trim();
    if (!addr) {
      if (!silent) log("Balance check: enter or save a wallet address first.");
      return;
    }
    authStore.setAddress(addr);
    try {
      const res = await api.getBalance(addr);
      const val =
        res.balance ?? res.data?.balance ?? res.formattedBalance ?? JSON.stringify(res);
      if (balanceDisplay) balanceDisplay.textContent = String(val);
      if (!silent) log("Balance updated.", res);
    } catch (err) {
      if (!silent) log(`Balance check failed: ${err.message}`, err.data || null);
    }
  }

  refreshBtn?.addEventListener("click", () => refreshBalance(false));

  addressInput?.addEventListener("change", () => {
    authStore.setAddress(addressInput.value);
    refreshBalance(true);
  });

  transferBtn?.addEventListener("click", async () => {
    const address = (addressInput?.value || authStore.getAddress() || "").trim();
    const to = toInput.value.trim();
    const amount = amountInput.value.trim();
    const privateKey = keyInput.value.trim();

    if (!address || !to || !amount) {
      log("Transfer error: from address, recipient 'to', and 'amount' are required.");
      return;
    }

    authStore.setAddress(address);
    try {
      const res = await api.transfer({ to, amount, address, privateKey });
      log("Transfer submitted.", res);
      authStore.emitActivity("transfer", { address, to, amount });
      await refreshBalance(true);
    } catch (err) {
      log(`Transfer failed: ${err.message}`, err.data || null);
    }
  });

  authStore.on("auth:changed", () => {
    syncUserUI();
    refreshBalance(true);
  });
  authStore.on("auth:address-changed", ({ address }) => {
    if (addressInput && address) addressInput.value = address;
  });
  authStore.on("app:activity", () => {
    refreshBalance(true);
  });

  syncUserUI();
  if (authStore.getAddress()) {
    refreshBalance(true);
  }
}
