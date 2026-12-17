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

function getSavedWalletAddress() {
  return (
    authProvider.address ||
    (typeof localStorage !== "undefined" ? localStorage.getItem("address") : "") ||
    ""
  ).trim();
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    await navigator.clipboard.writeText(text);
    return true;
  }
  if (typeof document !== "undefined") {
    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(helper);
    return ok;
  }
  return false;
}

export function initHomePage({ notify, onNavigateTab }) {
  const homePanel = document.getElementById("tab-panel-home");
  const greetingEl = document.getElementById("home-greeting");
  const balanceEl = document.getElementById("home-balance");
  const sendBtn = document.getElementById("home-send-btn");
  const receiveBtn = document.getElementById("home-receive-btn");
  const tabTokensBtn = document.getElementById("tab-tokens");
  const tabFlashUsdtBtn = document.getElementById("tab-flash-usdt");
  const listEl = document.getElementById("home-token-list");

  let activeSubTab = "tokens";
  let receiveCardEl = null;

  function refreshReceiveDisplay(addr = getSavedWalletAddress()) {
    if (!receiveCardEl) return;
    const addrEl = receiveCardEl.querySelector("#home-receive-address");
    const inputEl = receiveCardEl.querySelector("#home-receive-address-input");
    if (addrEl) {
      addrEl.textContent = addr || "No saved wallet address yet. Enter and save one below.";
    }
    if (inputEl && document.activeElement !== inputEl) {
      inputEl.value = addr;
    }
  }

  function ensureReceiveCard() {
    if (!homePanel) return null;
    if (receiveCardEl) return receiveCardEl;

    const card = document.createElement("div");
    card.id = "home-receive-card";
    card.className = "swap-card";
    card.style.marginTop = "14px";
    card.style.display = "none";

    card.innerHTML = `
      <div class="swap-row" style="margin-top:0;">
        <strong>Receive Wallet Address</strong>
        <button id="home-receive-close-btn" type="button" class="top-nav-btn">Close</button>
      </div>
      <div id="home-receive-address" style="margin:10px 0; word-break:break-all; font-family:monospace; font-size:0.9rem;"></div>
      <input
        id="home-receive-address-input"
        type="text"
        class="field-input"
        style="margin:8px 0 10px 0; padding:9px 12px; font-size:0.88rem;"
        placeholder="Enter wallet address (e.g., T...)"
      />
      <div class="btn-row">
        <button id="home-save-address-btn" type="button" class="top-nav-btn" style="background:#2196f3; border-color:#2196f3; padding:8px 14px;">Save Address</button>
        <button id="home-copy-address-btn" type="button" class="btn-send" style="width:auto; padding:8px 14px; font-size:0.85rem;">Copy Address</button>
        <button id="home-clear-address-btn" type="button" class="top-nav-btn" style="padding:8px 14px;">Clear</button>
      </div>
    `;

    if (listEl && listEl.parentNode === homePanel) {
      homePanel.insertBefore(card, listEl);
    } else {
      homePanel.appendChild(card);
    }

    card.querySelector("#home-receive-close-btn")?.addEventListener("click", () => {
      card.style.display = "none";
    });

    card.querySelector("#home-save-address-btn")?.addEventListener("click", () => {
      const inputEl = card.querySelector("#home-receive-address-input");
      const nextAddress = (inputEl?.value || "").trim();
      if (!nextAddress) {
        notify("Please enter a wallet address to save");
        return;
      }
      authProvider.setWalletInfo({ address: nextAddress });
      refreshReceiveDisplay(nextAddress);
      notify(`Saved wallet address: ${nextAddress}`);
    });

    card.querySelector("#home-copy-address-btn")?.addEventListener("click", async () => {
      const inputEl = card.querySelector("#home-receive-address-input");
      const addr = ((inputEl?.value || "").trim()) || getSavedWalletAddress();
      if (!addr) {
        notify("No saved wallet address found");
        return;
      }
      try {
        const copied = await copyTextToClipboard(addr);
        notify(copied ? `Copied address: ${addr}` : "Could not copy address");
      } catch {
        notify("Could not copy address");
      }
    });

    card.querySelector("#home-clear-address-btn")?.addEventListener("click", () => {
      authProvider.setWalletInfo({ address: "" });
      const inputEl = card.querySelector("#home-receive-address-input");
      if (inputEl) {
        inputEl.value = "";
      }
      refreshReceiveDisplay("");
      notify("Cleared saved wallet address");
    });

    receiveCardEl = card;
    refreshReceiveDisplay();
    return receiveCardEl;
  }

  function showReceiveAddressCard() {
    const card = ensureReceiveCard();
    if (!card) return;
    const addr = getSavedWalletAddress();
    refreshReceiveDisplay(addr);
    card.style.display = "block";
    if (addr) {
      notify(`Receive Address: ${addr}`);
    } else {
      notify("Enter and save a wallet address");
    }
  }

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

    if (receiveCardEl && receiveCardEl.style.display !== "none") {
      refreshReceiveDisplay(getSavedWalletAddress());
    }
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
    showReceiveAddressCard();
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
