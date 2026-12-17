import { postJson } from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";

const TOKEN_META = {
  BNB: { badge: "B", color: "#ffb300", bal: "48.9308", usdPerUnit: 377.945 },
  ETH: { badge: "E", color: "#2196f3", bal: "0.7042", usdPerUnit: 377.945 },
  FUSDT: { badge: "F", color: "#00b894", bal: "1000.00", usdPerUnit: 1.0 },
  USDT: { badge: "U", color: "#26a69a", bal: "2500.00", usdPerUnit: 1.0 },
};

export function initMintAndBurnPage({ notify }) {
  const fromSelect = document.getElementById("swap-from-select");
  const toSelect = document.getElementById("swap-to-select");
  const fromBadge = document.getElementById("swap-from-badge");
  const fromSymbol = document.getElementById("swap-from-symbol");
  const fromBal = document.getElementById("swap-from-bal");
  const amountInput = document.getElementById("swap-amount-input");
  const fromUsd = document.getElementById("swap-from-usd");
  const flipBtn = document.getElementById("swap-flip-btn");
  const toBadge = document.getElementById("swap-to-badge");
  const toSymbol = document.getElementById("swap-to-symbol");
  const toBal = document.getElementById("swap-to-bal");
  const toAmount = document.getElementById("swap-to-amount");
  const toUsd = document.getElementById("swap-to-usd");
  const rateText = document.getElementById("swap-rate-text");
  const submitBtn = document.getElementById("swap-submit-btn");
  const analyticsBtn = document.getElementById("swap-analytics-btn");

  function syncPreview() {
    const fromKey = fromSelect?.value || "BNB";
    const toKey = toSelect?.value || "ETH";
    const fromMeta = TOKEN_META[fromKey] || TOKEN_META.BNB;
    const toMeta = TOKEN_META[toKey] || TOKEN_META.ETH;

    const numericAmount = parseFloat((amountInput?.value || "0").replace(/,/g, ""));
    const safeAmount = Number.isFinite(numericAmount) && numericAmount >= 0 ? numericAmount : 0;

    if (fromBadge) {
      fromBadge.textContent = fromMeta.badge;
      fromBadge.style.background = fromMeta.color;
    }
    if (fromSymbol) fromSymbol.textContent = fromKey;
    if (fromBal) fromBal.textContent = `Bal: ${fromMeta.bal}`;

    if (toBadge) {
      toBadge.textContent = toMeta.badge;
      toBadge.style.background = toMeta.color;
    }
    if (toSymbol) toSymbol.textContent = toKey;
    if (toBal) toBal.textContent = `Bal: ${toMeta.bal}`;

    const usdVal = safeAmount * fromMeta.usdPerUnit;
    if (fromUsd) fromUsd.textContent = `$${usdVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (toAmount) toAmount.textContent = safeAmount.toFixed(2);
    if (toUsd) toUsd.textContent = `$${usdVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (rateText) rateText.textContent = `1${fromKey}=0.0145${toKey}`;
  }

  fromSelect?.addEventListener("change", syncPreview);
  toSelect?.addEventListener("change", syncPreview);
  amountInput?.addEventListener("input", syncPreview);

  flipBtn?.addEventListener("click", () => {
    if (!fromSelect || !toSelect) return;
    const prevFrom = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = prevFrom;
    syncPreview();
  });

  submitBtn?.addEventListener("click", async () => {
    const fromKey = fromSelect?.value || "BNB";
    const rawAmount = (amountInput?.value || "").trim();
    const account = authProvider.address || localStorage.getItem("address") || "";
    const token = authProvider.token || localStorage.getItem("token") || "";

    if (!rawAmount || Number(rawAmount) <= 0) {
      notify("Enter a valid amount");
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    try {
      const isBurn = fromKey === "FUSDT";
      const endpoint = isBurn ? "/api/token/burn" : "/api/token/mint";
      const payload = isBurn
        ? {
            amount: rawAmount,
            ...(account ? { account, address: account } : {}),
            ...(authProvider.privateKey ? { privateKey: authProvider.privateKey } : {}),
          }
        : {
            account,
            amount: rawAmount,
          };

      const res = await postJson(endpoint, payload, token);
      notify(`${isBurn ? "Burn" : "Mint"} (${res.status}): ${res.rawText}`);
      authProvider.emit("token:action-completed", { endpoint, res });
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  analyticsBtn?.addEventListener("click", () => {
    notify(`Active pair: ${fromSelect?.value || "BNB"} -> ${toSelect?.value || "ETH"}`);
  });

  syncPreview();
}
