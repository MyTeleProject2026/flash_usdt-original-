import { postJson } from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";

export function initMintAndBurn({ notify }) {
  let fromToken = "BNB";
  let toToken = "ETH";
  let amount = "38.50";
  let isSubmitting = false;

  const fromSymbolEl = document.getElementById("swap-from-symbol");
  const fromBadgeEl = document.getElementById("swap-from-badge");
  const fromAmountEl = document.getElementById("swap-from-amount");
  const toSymbolEl = document.getElementById("swap-to-symbol");
  const toBadgeEl = document.getElementById("swap-to-badge");
  const toAmountEl = document.getElementById("swap-to-amount");
  const flipBtn = document.getElementById("swap-flip-btn");
  const submitBtn = document.getElementById("swap-submit-btn");
  const analyticsBtn = document.getElementById("swap-analytics-btn");

  function renderSwapState() {
    if (fromSymbolEl) fromSymbolEl.textContent = fromToken;
    if (fromBadgeEl) {
      fromBadgeEl.textContent = fromToken[0] || "B";
      fromBadgeEl.style.background = fromToken === "BNB" ? "#ffb300" : "#2196f3";
    }
    if (fromAmountEl) fromAmountEl.textContent = amount;

    if (toSymbolEl) toSymbolEl.textContent = toToken;
    if (toBadgeEl) {
      toBadgeEl.textContent = toToken[0] || "E";
      toBadgeEl.style.background = toToken === "BNB" ? "#ffb300" : "#2196f3";
    }
    if (toAmountEl) toAmountEl.textContent = amount;

    if (submitBtn) {
      submitBtn.disabled = isSubmitting;
      submitBtn.textContent = isSubmitting ? "Processing..." : "Swap";
    }
  }

  flipBtn?.addEventListener("click", () => {
    const temp = fromToken;
    fromToken = toToken;
    toToken = temp;
    renderSwapState();
  });

  submitBtn?.addEventListener("click", async () => {
    if (isSubmitting) return;
    isSubmitting = true;
    renderSwapState();

    try {
      const token = authProvider.token || localStorage.getItem("token") || "";
      const address = authProvider.address || localStorage.getItem("address") || "";
      const privateKey = authProvider.privateKey || localStorage.getItem("privateKey") || "";
      const endpoint =
        fromToken.toUpperCase() === "FUSDT" ? "/api/token/burn" : "/api/token/mint";

      const payload = { amount };
      if (address) payload.address = address;
      if (privateKey) payload.privateKey = privateKey;

      const res = await postJson(endpoint, payload, token);
      notify(`${endpoint} (${res.status}): ${res.rawText}`);
      authProvider.emit("token:action-completed", { endpoint, res });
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

  renderSwapState();
}
