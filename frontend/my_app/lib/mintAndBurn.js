import { postJson } from "./all_connections_api.js";
import { authProvider, normalizeBase58Address } from "./provider/authprovider.js";

const TOKEN_META = {
  BNB: { badge: "B", color: "#ffb300", bal: "0.0000", usdPerUnit: 0 },
  ETH: { badge: "E", color: "#2196f3", bal: "0.0000", usdPerUnit: 0 },
  FUSDT: { badge: "F", color: "#00b894", bal: "0.00", usdPerUnit: 1.0 },
  USDT: { badge: "U", color: "#26a69a", bal: "0.00", usdPerUnit: 1.0 },
};

function getSessionAuth() {
  const token =
    authProvider.token ||
    (typeof localStorage !== "undefined" ? localStorage.getItem("token") : "") ||
    "";
  const account = normalizeBase58Address(
    authProvider.address ??
      (typeof localStorage !== "undefined" ? localStorage.getItem("address") : "") ??
      ""
  );
  const privateKey = String(
    authProvider.privateKey ||
      (typeof localStorage !== "undefined" ? localStorage.getItem("privateKey") : "") ||
      ""
  ).trim();

  return { token, account, privateKey };
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parsePositiveAmount(rawValue) {
  const cleaned = String(rawValue || "").replace(/,/g, "").trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return cleaned;
}

export function initMintAndBurnPage({ notify }) {
  const panelEl = document.getElementById("tab-panel-mint-burn");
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

  let statusBox = null;
  let activityList = null;
  const recentActivity = [];

  function setStatus(message, isError = false) {
    if (!statusBox) return;
    statusBox.textContent = message;
    statusBox.style.color = isError ? "#ff8a80" : "rgba(255, 255, 255, 0.85)";
  }

  function renderActivity() {
    if (!activityList) return;
    if (recentActivity.length === 0) {
      activityList.innerHTML = `<li style="opacity:0.65;font-size:0.82rem;padding:6px 0;">No recent mint or burn activity yet.</li>`;
      return;
    }
    activityList.innerHTML = recentActivity
      .map(
        (item) => `
        <li style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.14);font-size:0.82rem;">
          <div><strong>${escapeHtml(item.action)}</strong> &bull; <span style="opacity:0.75;">${escapeHtml(item.time)}</span></div>
          <div style="margin-top:2px;">Amount: <strong>${escapeHtml(item.amount)}</strong> (${escapeHtml(item.pair)})</div>
          <div style="font-family:monospace;word-break:break-all;margin-top:2px;">Account: ${escapeHtml(item.account || "N/A")}</div>
          <div style="opacity:0.8;margin-top:2px;">Status: ${escapeHtml(item.statusText)}</div>
        </li>
      `
      )
      .join("");
  }

  function ensureActivitySection() {
    if (!panelEl || panelEl.querySelector("#mint-burn-activity-wrap")) return;

    const wrap = document.createElement("div");
    wrap.id = "mint-burn-activity-wrap";
    wrap.style.marginTop = "16px";
    wrap.style.padding = "14px";
    wrap.style.borderRadius = "14px";
    wrap.style.background = "rgba(255, 255, 255, 0.06)";

    wrap.innerHTML = `
      <div
        id="mint-burn-status-box"
        style="padding:8px 10px;border-radius:8px;background:rgba(0,0,0,0.22);font-size:0.84rem;word-break:break-word;"
      >Ready for Mint / Burn action.</div>
      <div style="margin-top:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:0.9rem;">Recent Mint / Burn Activity</strong>
          <button
            id="mint-burn-clear-activity-btn"
            type="button"
            class="top-nav-btn"
            style="padding:4px 8px;font-size:0.75rem;"
          >Clear</button>
        </div>
        <ul id="mint-burn-activity-list" style="list-style:none;margin:0;padding:0;"></ul>
      </div>
    `;

    panelEl.appendChild(wrap);
    statusBox = panelEl.querySelector("#mint-burn-status-box");
    activityList = panelEl.querySelector("#mint-burn-activity-list");

    panelEl.querySelector("#mint-burn-clear-activity-btn")?.addEventListener("click", () => {
      recentActivity.length = 0;
      renderActivity();
      setStatus("Cleared recent mint/burn activity.");
    });

    renderActivity();
  }

  function syncPreview() {
    const fromKey = fromSelect?.value || "BNB";
    const toKey = toSelect?.value || "ETH";
    const fromMeta = TOKEN_META[fromKey] || TOKEN_META.BNB;
    const toMeta = TOKEN_META[toKey] || TOKEN_META.ETH;

    const rawVal = (amountInput?.value || "").replace(/,/g, "").trim();
    const numericAmount = parseFloat(rawVal);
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
    if (fromUsd) {
      fromUsd.textContent = `$${usdVal.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (toAmount) toAmount.textContent = safeAmount.toFixed(2);
    if (toUsd) {
      toUsd.textContent = `$${usdVal.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (rateText) rateText.textContent = `1${fromKey}=1.00${toKey}`;
  }

  ensureActivitySection();

  fromSelect?.addEventListener("change", syncPreview);
  toSelect?.addEventListener("change", syncPreview);
  amountInput?.addEventListener("input", syncPreview);

  flipBtn?.addEventListener("click", () => {
    if (!fromSelect || !toSelect) return;
    const prevFrom = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = prevFrom;
    syncPreview();
    setStatus(`Flipped pair to ${fromSelect.value} -> ${toSelect.value}.`);
  });

  submitBtn?.addEventListener("click", async () => {
    const fromKey = fromSelect?.value || "BNB";
    const toKey = toSelect?.value || "ETH";
    const rawAmount = (amountInput?.value || "").trim();
    const amount = parsePositiveAmount(rawAmount);

    if (!amount) {
      notify("Enter a valid positive amount");
      setStatus("Invalid amount: enter a number greater than 0.", true);
      return;
    }

    const { token, account, privateKey } = getSessionAuth();
    const isBurn = fromKey === "FUSDT";
    const actionLabel = isBurn ? "Burn fUSDT" : "Mint fUSDT";

    if (!account) {
      notify("Wallet address is required");
      setStatus("Missing saved wallet address. Log in or save your address on Home.", true);
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    setStatus(`Submitting ${actionLabel} (${amount})...`);

    try {
      const endpoint = isBurn ? "/api/token/burn" : "/api/token/mint";
      const payload = {
        token: "FLASH_USDT",
        amount,
        account,
        address: account,
        ...(privateKey ? { privateKey } : {}),
      };

      const res = await postJson(endpoint, payload, token);
      const txHash =
        typeof res.data === "object" && res.data
          ? res.data.txHash || res.data.verification?.tronscanUrl || ""
          : "";
      const msg =
        typeof res.data === "object" && res.data
          ? res.data.message || res.rawText
          : res.rawText;
      const summary = txHash
        ? `${actionLabel} (${res.status}): ${msg} | ${txHash}`
        : `${actionLabel} (${res.status}): ${msg}`;

      notify(summary);
      setStatus(summary, !res.ok);

      recentActivity.unshift({
        action: actionLabel,
        pair: `${fromKey} -> ${toKey}`,
        amount,
        account,
        statusText: summary,
        time: new Date().toLocaleTimeString(),
      });
      if (recentActivity.length > 10) {
        recentActivity.length = 10;
      }
      renderActivity();

      authProvider.emit("token:action-completed", { endpoint, res });
    } catch (err) {
      const errMsg = `Error: ${err.message}`;
      notify(errMsg);
      setStatus(errMsg, true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  analyticsBtn?.addEventListener("click", () => {
    const pairLabel = `${fromSelect?.value || "BNB"} -> ${toSelect?.value || "ETH"}`;
    const modeLabel = (fromSelect?.value || "BNB") === "FUSDT" ? "Burn" : "Mint";
    const msg = `Pair: ${pairLabel} | Action: ${modeLabel} | Logged actions: ${recentActivity.length}`;
    setStatus(msg);
    notify(`Active pair: ${pairLabel}`);
  });

  syncPreview();
}
