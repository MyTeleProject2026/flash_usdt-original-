import { getJson } from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";

const TOKENS_LIST = [
  { name: "Flash USDT", symbol: "fUSDT", balance: "1,000,000.00", usd: "$1,000,000.00", badge: "F" },
  { name: "Tether USD", symbol: "USDT", balance: "25,400.00", usd: "$25,400.00", badge: "U" },
  { name: "BNB", symbol: "BNB", balance: "48.9308", usd: "$18,493.15", badge: "B" },
];

const FLASH_USDT_LIST = [
  { name: "Flash USDT (TRC20)", symbol: "fUSDT", balance: "1,000,000.00", usd: "$1,000,000.00", badge: "F" },
];

export function createNotifier() {
  const toastEl = document.getElementById("toast-bar");
  let timer = null;

  return function notify(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("visible");
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      toastEl.classList.remove("visible");
    }, 4500);
  };
}

export function initHomePage({ notify, onNavigateTab }) {
  const greetingEl = document.getElementById("home-greeting");
  const balanceEl = document.getElementById("home-balance");
  const sendBtn = document.getElementById("home-send-btn");
  const receiveBtn = document.getElementById("home-receive-btn");
  const tabTokensBtn = document.getElementById("tab-tokens");
  const tabFlashUsdtBtn = document.getElementById("tab-flash-usdt");
  const listEl = document.getElementById("home-token-list");

  let activeSubTab = "tokens";

  function renderTokens() {
    if (!listEl) return;
    const rows = activeSubTab === "flash" ? FLASH_USDT_LIST : TOKENS_LIST;
    listEl.innerHTML = rows
      .map(
        (item) => `
        <li class="token-item">
          <div class="token-left">
            <span class="token-badge">${item.badge}</span>
            <div>
              <div><strong>${item.name}</strong></div>
              <small style="opacity:0.7;">${item.symbol}</small>
            </div>
          </div>
          <div style="text-align:right;">
            <div><strong>${item.balance}</strong></div>
            <small style="opacity:0.7;">${item.usd}</small>
          </div>
        </li>
      `
      )
      .join("");
  }

  function syncUserProfile(snapshot = authProvider.snapshot()) {
    const emailName = snapshot.email ? snapshot.email.split("@")[0] : "";
    const displayName = emailName ? emailName.charAt(0).toUpperCase() + emailName.slice(1) : "Jade";
    if (greetingEl) greetingEl.textContent = `Hello, ${displayName}`;
  }

  tabTokensBtn?.addEventListener("click", () => {
    activeSubTab = "tokens";
    tabTokensBtn.classList.add("active");
    tabFlashUsdtBtn?.classList.remove("active");
    renderTokens();
  });

  tabFlashUsdtBtn?.addEventListener("click", () => {
    activeSubTab = "flash";
    tabFlashUsdtBtn.classList.add("active");
    tabTokensBtn?.classList.remove("active");
    renderTokens();
  });

  sendBtn?.addEventListener("click", () => {
    if (typeof onNavigateTab === "function") {
      onNavigateTab("allowance");
    }
  });

  receiveBtn?.addEventListener("click", async () => {
    const addr = authProvider.address || localStorage.getItem("address") || "";
    if (addr) {
      notify(`Receive Address: ${addr}`);
    }
    try {
      const res = await getJson("/api/health");
      if (res.ok && balanceEl && res.data && typeof res.data.balance === "string") {
        balanceEl.textContent = res.data.balance;
      }
    } catch {
      // Keep current display value if health check does not return balance
    }
  });

  authProvider.on("auth:updated", syncUserProfile);
  authProvider.on("auth:changed", syncUserProfile);

  syncUserProfile();
  renderTokens();
}
