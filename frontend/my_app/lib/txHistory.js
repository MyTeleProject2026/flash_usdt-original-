import { getJson } from "./all_connections_api.js";
import { authProvider, normalizeBase58Address } from "./provider/authprovider.js";

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function initTxHistoryPage({ notify }) {
  const panelEl =
    document.getElementById("tab-panel-history") ||
    document.getElementById("tab-panel-home");
  if (!panelEl) return;

  let container = panelEl.querySelector("#onchain-history-card");
  if (!container) {
    container = document.createElement("div");
    container.id = "onchain-history-card";
    container.className = "swap-card";
    container.style.marginTop = "14px";
    container.innerHTML = `
      <div class="swap-row" style="margin-top:0;">
        <strong>On-Chain Transaction History</strong>
        <button id="tx-history-refresh-btn" type="button" class="top-nav-btn">Refresh</button>
      </div>
      <ul id="tx-history-list" style="list-style:none;margin:10px 0 0 0;padding:0;"></ul>
    `;
    panelEl.appendChild(container);
  }

  const listEl = container.querySelector("#tx-history-list");
  const refreshBtn = container.querySelector("#tx-history-refresh-btn");
  const localItems = [];

  function render(items = []) {
    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = `<li style="opacity:0.65;font-size:0.82rem;padding:6px 0;">No on-chain transactions recorded yet.</li>`;
      return;
    }
    listEl.innerHTML = items
      .slice(0, 20)
      .map((tx) => {
        const hash = String(tx.txHash || tx.tx_hash || "").trim();
        const url =
          tx.tronscanUrl || (hash ? `https://tronscan.org/#/transaction/${hash}` : "");
        const type = tx.transactionType || tx.transaction_type || "tx";
        const addr = normalizeBase58Address(tx.address || tx.to || "");
        const status = tx.status || (hash ? "BROADCASTED" : "RECORDED");
        return `
          <li style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.14);font-size:0.82rem;">
            <div><strong>${escapeHtml(String(type).toUpperCase())}</strong> &bull; <strong>${escapeHtml(String(tx.amount ?? ""))}</strong> &bull; <span>${escapeHtml(status)}</span></div>
            <div style="font-family:monospace;word-break:break-all;margin-top:2px;">To/Addr: ${escapeHtml(addr || "N/A")}</div>
            ${
              hash
                ? `<div style="margin-top:2px;"><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;word-break:break-all;">${escapeHtml(hash)}</a></div>`
                : ""
            }
          </li>
        `;
      })
      .join("");
  }

  async function loadHistory() {
    const token = authProvider.token || localStorage.getItem("token") || "";
    const userId = authProvider.userId || localStorage.getItem("userId") || "";

    if (userId) {
      try {
        const res = await getJson(`/api/user/${encodeURIComponent(userId)}/overview`, token);
        const dbTx = Array.isArray(res?.data?.transactions) ? res.data.transactions : [];
        if (res.ok && dbTx.length) {
          render([...localItems, ...dbTx]);
          return;
        }
      } catch {
        // Fall back to in-session items
      }
    }
    render(localItems);
  }

  authProvider.on("token:action-completed", (detail = {}) => {
    const res = detail.res;
    const data = res && typeof res.data === "object" ? res.data : {};
    if (res?.ok) {
      localItems.unshift({
        transactionType: detail.mode || detail.endpoint || "token",
        address: data.to || data.spender || data.address || "",
        amount: data.amount || "",
        txHash: data.txHash || "",
        status: data.verification?.status || "BROADCASTED",
        tronscanUrl: data.verification?.tronscanUrl || "",
      });
      render(localItems);
    }
    loadHistory();
  });

  refreshBtn?.addEventListener("click", async () => {
    await loadHistory();
    notify?.("Refreshed transaction history");
  });

  loadHistory();
}
