import { postJson } from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";

const DEFAULT_TOKENS = [
  { symbol: "FUSDT", addr: "xnbwhbnwuhujqioq", sub: "9.80 FUSDT", val: "$789,67,00" },
  { symbol: "FUSDT", addr: "oqodijdinwnoicja", sub: "9.80 FUSDT", val: "$789,67,00" },
  { symbol: "FUSDT", addr: "abbdbbdhuwiqwjiq", sub: "9.80 FUSDT", val: "$789,67,00" },
  { symbol: "FUSDT", addr: "uquiqqkkieyuchiq", sub: "9.80 FUSDT", val: "$789,67,00" },
  { symbol: "FUSDT", addr: "isjhcgcbicbnjhcn", sub: "9.80 FUSDT", val: "$789,67,00" },
  { symbol: "FUSDT", addr: "cjsjnmcxkzkmxngq", sub: "9.80 FUSDT", val: "$789,67,00" },
  { symbol: "BNB", addr: "bnb_main_wallet_01", sub: "48.9308 BNB", val: "$14,550.90" },
  { symbol: "ETH", addr: "eth_main_wallet_02", sub: "0.7042 ETH", val: "$14,550.90" },
];

export function initHome({ notify, onSwitchTab }) {
  const greetingEl = document.getElementById("home-greeting");
  const balanceEl = document.getElementById("home-balance");
  const listEl = document.getElementById("home-token-list");
  const tabTokensBtn = document.getElementById("tab-tokens");
  const tabFlashBtn = document.getElementById("tab-flash-usdt");
  const sendBtn = document.getElementById("home-send-btn");
  const receiveBtn = document.getElementById("home-receive-btn");

  let selectedSubTab = "Tokens";
  let liveBalanceText = "$789,67,00";

  function renderTokens() {
    if (!listEl) return;
    const rows =
      selectedSubTab === "Tokens"
        ? DEFAULT_TOKENS
        : DEFAULT_TOKENS.filter((item) => item.symbol === "FUSDT");

    listEl.innerHTML = rows
      .map(
        (t) => `
      <li class="token-item" data-token-symbol="${t.symbol}" style="cursor:pointer;">
        <div class="token-left">
          <span class="token-badge">${t.symbol[0]}</span>
          <div>
            <div>${t.addr}</div>
            <div style="color: rgba(255,255,255,0.7); font-size: 0.85rem;">${t.sub}</div>
          </div>
        </div>
        <strong>${t.val}</strong>
      </li>`
      )
      .join("");

    listEl.querySelectorAll(".token-item").forEach((row) => {
      row.addEventListener("click", () => {
        const symbol = row.dataset.tokenSymbol;
        authProvider.emit("token:selected", { token: symbol });
        onSwitchTab("mint-burn");
      });
    });
  }

  async function fetchLiveBalance(silent = false) {
    const address = authProvider.address || localStorage.getItem("address") || "";
    const token = authProvider.token || localStorage.getItem("token") || "";
    if (!address) {
      if (!silent) notify(`Main Balance: ${liveBalanceText}`);
      return;
    }

    try {
      const res = await postJson("/api/token/balance", { address }, token);
      if (res.ok && typeof res.data === "object" && res.data) {
        const bal = res.data.balance ?? res.data.usdBalance ?? res.data.amount;
        if (bal !== undefined && bal !== null) {
          liveBalanceText = String(bal);
          if (balanceEl) balanceEl.textContent = liveBalanceText;
        }
      }
      if (!silent) {
        notify(`/api/token/balance (${res.status}): ${res.rawText}`);
      }
    } catch (err) {
      if (!silent) notify(`Balance error: ${err.message}`);
    }
  }

  tabTokensBtn?.addEventListener("click", () => {
    selectedSubTab = "Tokens";
    tabTokensBtn.classList.add("active");
    tabFlashBtn?.classList.remove("active");
    renderTokens();
  });

  tabFlashBtn?.addEventListener("click", () => {
    selectedSubTab = "Flash USDT";
    tabFlashBtn.classList.add("active");
    tabTokensBtn?.classList.remove("active");
    renderTokens();
  });

  sendBtn?.addEventListener("click", () => {
    onSwitchTab("allowance");
  });

  receiveBtn?.addEventListener("click", async () => {
    await fetchLiveBalance(false);
  });

  authProvider.on("auth:changed", (snap) => {
    if (greetingEl && snap.userId) {
      greetingEl.textContent = `Hello, ${snap.userId}`;
    }
    fetchLiveBalance(true);
  });

  authProvider.on("token:action-completed", () => {
    fetchLiveBalance(true);
  });

  renderTokens();
  fetchLiveBalance(true);
}
