import { postJson } from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";

const TOKEN_META = {
  BNB: { color: "#ffb300", bal: "48.9308", usd: "$14,550.90", rate: "1BNB=0.0145ETH" },
  ETH: { color: "#2196f3", bal: "0.7042", usd: "$14,550.90", rate: "1ETH=68.9655BNB" },
  FUSDT: { color: "#26a69a", bal: "9.8000", usd: "$789,67,00", rate: "1FUSDT=1.00USD" },
  USDT: { color: "#16a34a", bal: "100.0000", usd: "$100.00", rate: "1USDT=1.00USD" },
};

export function initMintAndBurn({ notify }) {
  let fromToken = "BNB";
  let toToken = "ETH";
  let amount = "38.50";
  let isSubmitting = false;

  const fromSelectEl = document.getElementById("swap-from-select");
  const toSelectEl = document.getElementById("swap-to-select");
  const amountInputEl = document.getElementById("swap-amount-input");
  const fromSymbolEl = document.getElementById("swap-from-symbol");
  const fromBadgeEl = document.getElementById("swap-from-badge");
  const fromBalEl = document.getElementById("swap-from-bal");
  const fromUsdEl = document.getElementById("swap-from-usd");
  const toSymbolEl = document.getElementById("swap-to-symbol");
  const toBadgeEl = document.getElementById("swap-to-badge");
  const toBalEl = document.getElementById("swap-to-bal");
  const toUsdEl = document.getElementById("swap-to-usd");
  const rateEl = document.getElementById("swap-rate-text");
  const flipBtn = document.getElementById("swap-flip-btn");
  const submitBtn = document.getElementById("swap-submit-btn");
  const analyticsBtn = document.getElementById("swap-analytics-btn");

  function getMeta(sym) {
    return TOKEN_META[sym] || TOKEN_META.BNB;
  }

  function renderSwapState() {
    const fMeta = getMeta(fromToken);
    const tMeta = getMeta(toToken);

    if (fromSelectEl && fromSelectEl.value !== fromToken) fromSelectEl.value = fromToken;
    if (toSelectEl && toSelectEl.value !== toToken) toSelectEl.value = toToken;
    if (amountInputEl && document.activeElement !== amountInputEl) {
      amountInputEl.value = amount;
    }

    if (fromSymbolEl) fromSymbolEl.textContent = fromToken;
    if (fromBadgeEl) {
      fromBadgeEl.textContent = fromToken[0] || "B";
      fromBadgeEl.style.background = fMeta.color;
    }
    if (fromBalEl) fromBalEl.textContent = `Bal: ${fMeta.bal}`;
    if (fromUsdEl) fromUsdEl.textContent = fMeta.usd;

    if (toSymbolEl) toSymbolEl.textContent = toToken;
    if (toBadgeEl) {
      toBadgeEl.textContent = toToken[0] || "E";
      toBadgeEl.style.background = tMeta.color;
    }
    if (toBalEl) toBalEl.textContent = `Bal: ${tMeta.bal}`;
    if (toUsdEl) toUsdEl.textContent = tMeta.usd;

    if (rateEl) rateEl.textContent = fMeta.rate;

    if (submitBtn) {
      submitBtn.disabled = isSubmitting;
      submitBtn.textContent = isSubmitting ? "Processing..." : "Swap";
    }
  }

  fromSelectEl?.addEventListener("change", (e) => {
    fromToken = e.target.value;
    renderSwapState();
  });

  toSelectEl?.addEventListener("change", (e) => {
    toToken = e.target.value;
    renderSwapState();
  });

  amountInputEl?.addEventListener("input", (e) => {
    amount = e.target.value;
  });

  flipBtn?.addEventListener("click", () => {
    const temp = fromToken;
    fromToken = toToken;
    toToken = temp;
    renderSwapState();
  });

  submitBtn?.addEventListener("click", async () => {
    if (isSubmitting) return;
    const cleanAmount = (amountInputEl?.value || amount || "").trim();
    if (!cleanAmount) {
      notify("Please enter an amount");
      return;
    }
    amount = cleanAmount;
    isSubmitting = true;
    renderSwapState();

    try {
      const token = authProvider.token || localStorage.getItem("token") || "";
      const address = authProvider.address || localStorage.getItem("address") || "";
      const privateKey = authProvider.privateKey || localStorage.getItem("privateKey") || "";
      const endpoint =
        fromToken.toUpperCase() === "FUSDT" ? "/api/token/burn" : "/api/token/mint";

      const payload = {
        amount,
        token: fromToken,
        fromToken,
        toToken,
      };
      if (address) payload.address = address;
      if (privateKey) payload.privateKey = privateKey;

      const res = await postJson(endpoint, payload, token);
      notify(`${endpoint} (${res.status}): ${res.rawText}`);
      authProvider.emit("token:action-completed", {
        endpoint,
        fromToken,
        toToken,
        amount,
        res,
      });
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      isSubmitting = false;
      renderSwapState();
    }
  });

  analyticsBtn?.addEventListener("click", async () => {
    try {
      const token = authProvider.token || localStorage.getItem("token") || "";
      const address = authProvider.address || localStorage.getItem("address") || "";
      const payload = address ? { address } : {};

      const res = await postJson("/api/token/balance", payload, token);
      notify(`Analytics (${res.status}): ${res.rawText}`);
    } catch (err) {
      notify(`Analytics error: ${err.message}`);
    }
  });

  authProvider.on("token:selected", ({ token }) => {
    if (token && TOKEN_META[token]) {
      fromToken = token;
      renderSwapState();
    }
  });

  renderSwapState();
}
