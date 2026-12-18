import { postJson } from "./all_connections_api.js";
import { authProvider, normalizeBase58Address } from "./provider/authprovider.js";

function getSessionAuth() {
  const token =
    authProvider.token ||
    (typeof localStorage !== "undefined" ? localStorage.getItem("token") : "") ||
    "";
  const rawAddress =
    authProvider.address ??
    (typeof localStorage !== "undefined" ? localStorage.getItem("address") : "") ??
    "";
  const fromAddress = normalizeBase58Address(rawAddress);
  const privateKey = String(
    authProvider.privateKey ||
      (typeof localStorage !== "undefined" ? localStorage.getItem("privateKey") : "") ||
      ""
  ).trim();

  return { token, fromAddress, privateKey };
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

function formatResponseSummary(prefix, res) {
  const txHash =
    typeof res.data === "object" && res.data
      ? res.data.txHash || res.data.txid || ""
      : "";
  const tronscanUrl =
    typeof res.data === "object" && res.data
      ? res.data.verification?.tronscanUrl || ""
      : "";
  const message =
    typeof res.data === "object" && res.data
      ? res.data.message || res.rawText
      : res.rawText;
  const parts = [`${prefix} (${res.status}): ${message}`];
  if (txHash) parts.push(`txHash: ${txHash}`);
  if (tronscanUrl) parts.push(tronscanUrl);
  return parts.join(" | ");
}

export function initAllowancePage({ notify }) {
  const form = document.getElementById("allowance-form");
  const addressInput = document.getElementById("allowance-address");
  const amountInput = document.getElementById("allowance-amount");
  const sendBtn = document.getElementById("allowance-send-btn");
  const cardEl =
    form?.closest(".allowance-card") || document.getElementById("tab-panel-allowance");

  let modeSelect = null;
  let statusBox = null;
  let historyList = null;
  const recentEntries = [];

  function setStatus(message, isError = false) {
    if (!statusBox) return;
    statusBox.textContent = message;
    statusBox.style.color = isError ? "#ff8a80" : "rgba(255, 255, 255, 0.85)";
  }

  function renderHistory() {
    if (!historyList) return;
    if (recentEntries.length === 0) {
      historyList.innerHTML = `<li style="opacity:0.65;font-size:0.82rem;padding:6px 0;">No recent transfer or allowance actions yet.</li>`;
      return;
    }
    historyList.innerHTML = recentEntries
      .map(
        (entry) => `
        <li style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.14);font-size:0.82rem;">
          <div><strong>${escapeHtml(entry.action)}</strong> &bull; <span style="opacity:0.75;">${escapeHtml(entry.time)}</span></div>
          <div style="font-family:monospace;word-break:break-all;margin-top:2px;">Target: ${escapeHtml(entry.target)} | Amount: ${escapeHtml(entry.amount)}</div>
          <div style="opacity:0.8;margin-top:2px;">Status: ${escapeHtml(entry.statusText)}</div>
        </li>
      `
      )
      .join("");
  }

  function ensureControls() {
    if (!form || !cardEl || cardEl.querySelector("#allowance-controls-extra")) return;

    const extraWrap = document.createElement("div");
    extraWrap.id = "allowance-controls-extra";
    extraWrap.style.marginTop = "12px";

    extraWrap.innerHTML = `
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">
        <label for="allowance-mode-select" style="font-size:0.85rem;opacity:0.85;">Action:</label>
        <select
          id="allowance-mode-select"
          class="field-input"
          style="margin:0;width:auto;flex:1;min-width:150px;padding:8px 10px;font-size:0.88rem;"
        >
          <option value="transfer" selected>Transfer (to)</option>
          <option value="approve">Approve Allowance (spender)</option>
        </select>
        <button
          id="allowance-use-saved-btn"
          type="button"
          class="top-nav-btn"
          style="padding:8px 10px;"
        >Use Saved Wallet</button>
      </div>
      <div
        id="allowance-status-box"
        style="padding:8px 10px;border-radius:8px;background:rgba(255,255,255,0.06);font-size:0.82rem;word-break:break-word;"
      >Ready to send transfer or allowance.</div>
      <div style="margin-top:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:0.88rem;">Recent Activity</strong>
          <button
            id="allowance-clear-history-btn"
            type="button"
            class="top-nav-btn"
            style="padding:4px 8px;font-size:0.75rem;"
          >Clear</button>
        </div>
        <ul id="allowance-history-list" style="list-style:none;margin:0;padding:0;"></ul>
      </div>
    `;

    form.insertAdjacentElement("afterend", extraWrap);

    modeSelect = cardEl.querySelector("#allowance-mode-select");
    statusBox = cardEl.querySelector("#allowance-status-box");
    historyList = cardEl.querySelector("#allowance-history-list");

    cardEl.querySelector("#allowance-use-saved-btn")?.addEventListener("click", () => {
      const { fromAddress } = getSessionAuth();
      if (!fromAddress) {
        notify("No saved wallet address found");
        setStatus("No saved wallet address found.", true);
        return;
      }
      if (addressInput) {
        addressInput.value = fromAddress;
      }
      setStatus(`Filled saved wallet address: ${fromAddress}`);
      notify("Filled saved wallet address");
    });

    cardEl.querySelector("#allowance-clear-history-btn")?.addEventListener("click", () => {
      recentEntries.length = 0;
      renderHistory();
      setStatus("Cleared recent allowance/transfer history.");
    });

    renderHistory();
  }

  ensureControls();

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const targetAddress = normalizeBase58Address(addressInput?.value || "");
    const rawAmount = (amountInput?.value || "").trim();

    if (!targetAddress || !rawAmount) {
      notify("Please enter an address and amount");
      setStatus("Please enter both a target address and an amount.", true);
      return;
    }

    const amount = parsePositiveAmount(rawAmount);
    if (!amount) {
      notify("Please enter a valid positive amount");
      setStatus("Invalid amount: enter a number greater than 0.", true);
      return;
    }

    const mode = modeSelect?.value === "approve" ? "approve" : "transfer";
    const { token, fromAddress, privateKey } = getSessionAuth();

    if (!fromAddress) {
      notify("Sender wallet address missing; save a wallet address first");
      setStatus("Missing sender wallet address in session/storage.", true);
      return;
    }

    if (sendBtn) sendBtn.disabled = true;
    setStatus(`Submitting ${mode === "approve" ? "allowance approval" : "transfer"}...`);

    try {
      const isApprove = mode === "approve";
      const endpoint = isApprove ? "/api/token/approve" : "/api/token/transfer";
      const payload = isApprove
        ? {
            spender: targetAddress,
            amount,
            address: fromAddress,
            ...(privateKey ? { privateKey } : {}),
          }
        : {
            to: targetAddress,
            amount,
            address: fromAddress,
            ...(privateKey ? { privateKey } : {}),
          };

      const res = await postJson(endpoint, payload, token);
      const summary = formatResponseSummary(isApprove ? "Approve" : "Send", res);
      notify(summary);
      setStatus(summary, !res.ok);

      recentEntries.unshift({
        action: isApprove ? "Approve Allowance" : "Token Transfer",
        target: targetAddress,
        amount,
        statusText: summary,
        time: new Date().toLocaleTimeString(),
      });
      if (recentEntries.length > 10) {
        recentEntries.length = 10;
      }
      renderHistory();

      if (res.ok && amountInput) {
        amountInput.value = "";
      }

      authProvider.emit("token:action-completed", { endpoint, mode, res });
    } catch (err) {
      const errMsg = `Error: ${err.message}`;
      notify(errMsg);
      setStatus(errMsg, true);
    } finally {
      if (sendBtn) sendBtn.disabled = false;
    }
  });
}
