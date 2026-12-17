import {
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  getJson,
  setApiBaseUrl,
} from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";
import { createNotifier, initHomePage } from "./homepage.js";
import { initLoginScreen } from "./login_screen.js";
import { initCreateAccountScreen } from "./create_account.js";
import { initBottomNavigation } from "./bottomnavigationbar.js";
import { initCustomNavigation } from "./customnavigtion.js";
import { initMintAndBurnPage } from "./mintAndBurn.js";
import { initAllowancePage } from "./AllowencPage.js";

const DEFAULT_HEALTH_REFRESH_INTERVAL_MS = 30000;
const HEALTH_INTERVAL_STORAGE_KEY = "healthRefreshIntervalMs";
const ALLOWED_INTERVALS_MS = [15000, 30000, 60000, 120000];
const MAX_HEALTH_LOG_ENTRIES = 8;
const notify = createNotifier();

function getSavedRefreshIntervalMs() {
  const raw =
    typeof localStorage !== "undefined"
      ? localStorage.getItem(HEALTH_INTERVAL_STORAGE_KEY)
      : "";
  const parsed = Number(raw);
  return ALLOWED_INTERVALS_MS.includes(parsed)
    ? parsed
    : DEFAULT_HEALTH_REFRESH_INTERVAL_MS;
}

function setSavedRefreshIntervalMs(intervalMs) {
  const resolved = ALLOWED_INTERVALS_MS.includes(Number(intervalMs))
    ? Number(intervalMs)
    : DEFAULT_HEALTH_REFRESH_INTERVAL_MS;
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(HEALTH_INTERVAL_STORAGE_KEY, String(resolved));
  }
  return resolved;
}

function formatIntervalLabel(intervalMs) {
  if (intervalMs >= 60000 && intervalMs % 60000 === 0) {
    return `${intervalMs / 60000}m`;
  }
  return `${Math.round(intervalMs / 1000)}s`;
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeCsvCell(value = "") {
  const str = String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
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

async function readTextFromClipboard() {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.readText !== "function"
  ) {
    return null;
  }
  return navigator.clipboard.readText();
}

function downloadFile(filename, content, mimeType = "text/plain;charset=utf-8") {
  if (typeof document === "undefined" || typeof Blob === "undefined") {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function initApiBaseUrlConfig() {
  if (typeof document === "undefined" || document.getElementById("api-base-url-bar")) {
    return {
      runHealthCheck: async () => {},
      startAutoRefresh: () => {},
      stopAutoRefresh: () => {},
    };
  }

  const bar = document.createElement("div");
  bar.id = "api-base-url-bar";
  bar.style.cssText = [
    "max-width:720px",
    "margin:12px auto 68px auto",
    "padding:10px 12px",
    "border-radius:10px",
    "background:rgba(255,255,255,0.06)",
    "border:1px solid rgba(255,255,255,0.14)",
    "display:flex",
    "flex-wrap:wrap",
    "align-items:center",
    "gap:8px",
    "font-size:0.8rem",
  ].join(";");

  bar.innerHTML = `
    <label for="api-base-url-input" style="opacity:0.85;white-space:nowrap;">API URL:</label>
    <input
      id="api-base-url-input"
      type="url"
      class="field-input"
      style="margin:0;flex:1;min-width:190px;padding:7px 10px;font-size:0.82rem;"
      placeholder="${DEFAULT_API_BASE_URL}"
    />
    <button id="api-base-url-paste-btn" type="button" class="top-nav-btn" style="background:#5e35b1;border-color:#5e35b1;">Paste</button>
    <button id="api-base-url-clear-btn" type="button" class="top-nav-btn">Clear</button>
    <button id="api-base-url-copy-btn" type="button" class="top-nav-btn" style="background:#3949ab;border-color:#3949ab;">Copy API URL</button>
    <button id="api-base-url-save-btn" type="button" class="top-nav-btn" style="background:#2196f3;border-color:#2196f3;">Save API</button>
    <button id="api-base-url-test-btn" type="button" class="top-nav-btn" style="background:#00897b;border-color:#00897b;">Test API</button>
    <select
      id="api-base-url-interval-select"
      aria-label="Health auto-refresh interval"
      class="field-input"
      style="margin:0;width:auto;padding:7px 10px;font-size:0.8rem;"
    >
      <option value="15000">Every 15s</option>
      <option value="30000">Every 30s</option>
      <option value="60000">Every 60s</option>
      <option value="120000">Every 2m</option>
    </select>
    <button id="api-base-url-toggle-btn" type="button" class="top-nav-btn" style="background:#00897b;border-color:#00897b;">Auto Refresh: On</button>
    <button id="api-base-url-reset-btn" type="button" class="top-nav-btn">Reset Default</button>
    <div style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
      <span
        id="api-base-url-status"
        style="flex:1;min-width:180px;font-size:0.78rem;opacity:0.85;word-break:break-word;"
      >Health: Checking...</span>
      <div style="display:flex;align-items:center;gap:6px;">
        <button
          id="api-base-url-check-now-btn"
          type="button"
          class="top-nav-btn"
          style="background:#0288d1;border-color:#0288d1;padding:5px 10px;font-size:0.76rem;"
        >Check Now</button>
        <button
          id="api-base-url-copy-status-btn"
          type="button"
          class="top-nav-btn"
          style="background:#455a64;border-color:#455a64;padding:5px 10px;font-size:0.76rem;"
        >Copy Status</button>
        <button
          id="api-base-url-clear-status-btn"
          type="button"
          class="top-nav-btn"
          style="padding:5px 10px;font-size:0.76rem;"
        >Clear Status</button>
      </div>
    </div>
    <div style="width:100%;margin-top:4px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.1);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span style="font-size:0.74rem;opacity:0.75;">Recent Health Checks</span>
          <span
            id="api-base-url-log-count-badge"
            title="Visible vs. total health check log entries"
            style="font-size:0.7rem;padding:1px 7px;border-radius:999px;background:rgba(255,255,255,0.12);color:rgba(255,255,255,0.88);"
          >0/0</span>
          <button
            id="api-base-url-log-error-badge"
            type="button"
            title="Click to toggle Errors Only filter"
            aria-pressed="false"
            style="font-size:0.7rem;padding:1px 7px;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:rgba(255,255,255,0.75);cursor:pointer;"
          >0 errors</button>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <input
            id="api-base-url-log-search-input"
            type="search"
            class="field-input"
            aria-label="Filter health check logs"
            placeholder="Filter logs..."
            style="margin:0;width:auto;min-width:130px;padding:3px 8px;font-size:0.72rem;"
          />
          <button
            id="api-base-url-clear-log-search-btn"
            type="button"
            class="top-nav-btn"
            style="padding:3px 8px;font-size:0.72rem;"
          >Clear Filter</button>
          <button
            id="api-base-url-reset-filters-btn"
            type="button"
            class="top-nav-btn"
            style="padding:3px 8px;font-size:0.72rem;"
          >Reset Filters</button>
          <button
            id="api-base-url-errors-only-btn"
            type="button"
            class="top-nav-btn"
            style="padding:3px 8px;font-size:0.72rem;"
          >Errors Only: Off</button>
          <button
            id="api-base-url-copy-log-btn"
            type="button"
            class="top-nav-btn"
            style="background:#455a64;border-color:#455a64;padding:3px 8px;font-size:0.72rem;"
          >Copy Log</button>
          <button
            id="api-base-url-export-log-btn"
            type="button"
            class="top-nav-btn"
            style="background:#00695c;border-color:#00695c;padding:3px 8px;font-size:0.72rem;"
          >Export Log</button>
          <button
            id="api-base-url-export-json-btn"
            type="button"
            class="top-nav-btn"
            style="background:#1565c0;border-color:#1565c0;padding:3px 8px;font-size:0.72rem;"
          >Export JSON</button>
          <button
            id="api-base-url-export-csv-btn"
            type="button"
            class="top-nav-btn"
            style="background:#2e7d32;border-color:#2e7d32;padding:3px 8px;font-size:0.72rem;"
          >Export CSV</button>
          <button
            id="api-base-url-clear-log-btn"
            type="button"
            class="top-nav-btn"
            style="padding:3px 8px;font-size:0.72rem;"
          >Clear Log</button>
        </div>
      </div>
      <ul
        id="api-base-url-log-list"
        style="list-style:none;margin:0;padding:0;max-height:120px;overflow-y:auto;font-size:0.74rem;"
      ></ul>
    </div>
  `;

  const bottomNavEl = document.getElementById("bottom-nav");
  if (bottomNavEl && bottomNavEl.parentNode) {
    bottomNavEl.parentNode.insertBefore(bar, bottomNavEl);
  } else {
    document.body.appendChild(bar);
  }

  const inputEl = bar.querySelector("#api-base-url-input");
  const pasteBtn = bar.querySelector("#api-base-url-paste-btn");
  const clearBtn = bar.querySelector("#api-base-url-clear-btn");
  const copyBtn = bar.querySelector("#api-base-url-copy-btn");
  const saveBtn = bar.querySelector("#api-base-url-save-btn");
  const testBtn = bar.querySelector("#api-base-url-test-btn");
  const intervalSelect = bar.querySelector("#api-base-url-interval-select");
  const toggleBtn = bar.querySelector("#api-base-url-toggle-btn");
  const resetBtn = bar.querySelector("#api-base-url-reset-btn");
  const statusEl = bar.querySelector("#api-base-url-status");
  const checkNowBtn = bar.querySelector("#api-base-url-check-now-btn");
  const copyStatusBtn = bar.querySelector("#api-base-url-copy-status-btn");
  const clearStatusBtn = bar.querySelector("#api-base-url-clear-status-btn");
  const logCountBadge = bar.querySelector("#api-base-url-log-count-badge");
  const logErrorBadge = bar.querySelector("#api-base-url-log-error-badge");
  const logSearchInput = bar.querySelector("#api-base-url-log-search-input");
  const clearLogSearchBtn = bar.querySelector("#api-base-url-clear-log-search-btn");
  const resetFiltersBtn = bar.querySelector("#api-base-url-reset-filters-btn");
  const errorsOnlyBtn = bar.querySelector("#api-base-url-errors-only-btn");
  const copyLogBtn = bar.querySelector("#api-base-url-copy-log-btn");
  const exportLogBtn = bar.querySelector("#api-base-url-export-log-btn");
  const exportJsonBtn = bar.querySelector("#api-base-url-export-json-btn");
  const exportCsvBtn = bar.querySelector("#api-base-url-export-csv-btn");
  const clearLogBtn = bar.querySelector("#api-base-url-clear-log-btn");
  const logListEl = bar.querySelector("#api-base-url-log-list");

  let refreshTimerId = null;
  let autoRefreshEnabled = true;
  let pausedForHiddenTab = false;
  let errorsOnly = false;
  let logSearchQuery = "";
  let refreshIntervalMs = getSavedRefreshIntervalMs();
  let isChecking = false;
  const recentLogs = [];

  function getFilteredLogs() {
    const query = logSearchQuery.trim().toLowerCase();
    return recentLogs.filter((entry) => {
      if (errorsOnly && !entry.isError) return false;
      if (!query) return true;
      const haystack = `${entry.time} ${entry.message}`.toLowerCase();
      return haystack.includes(query);
    });
  }

  function syncLogBadges(visibleCount, totalCount, errorCount) {
    if (logCountBadge) {
      logCountBadge.textContent = `${visibleCount}/${totalCount}`;
    }
    if (logErrorBadge) {
      logErrorBadge.textContent = `${errorCount} ${errorCount === 1 ? "error" : "errors"}`;
      logErrorBadge.setAttribute("aria-pressed", String(errorsOnly));
      logErrorBadge.style.background = errorsOnly
        ? "rgba(198, 40, 40, 0.45)"
        : errorCount > 0
        ? "rgba(198, 40, 40, 0.28)"
        : "rgba(255, 255, 255, 0.08)";
      logErrorBadge.style.borderColor = errorsOnly
        ? "#ff8a80"
        : "rgba(255, 255, 255, 0.14)";
      logErrorBadge.style.color =
        errorsOnly || errorCount > 0 ? "#ff8a80" : "rgba(255, 255, 255, 0.75)";
    }
  }

  function syncErrorsOnlyButton() {
    if (!errorsOnlyBtn) return;
    errorsOnlyBtn.textContent = errorsOnly ? "Errors Only: On" : "Errors Only: Off";
    errorsOnlyBtn.setAttribute("aria-pressed", String(errorsOnly));
    errorsOnlyBtn.style.background = errorsOnly ? "#c62828" : "";
    errorsOnlyBtn.style.borderColor = errorsOnly ? "#c62828" : "";
  }

  function toggleErrorsOnlyFilter() {
    errorsOnly = !errorsOnly;
    syncErrorsOnlyButton();
    renderLogs();
    notify(errorsOnly ? "Showing health check errors only" : "Showing all health check logs");
  }

  function resetAllLogFilters() {
    const hadSearch = Boolean(logSearchQuery || (logSearchInput && logSearchInput.value));
    const hadErrorsOnly = errorsOnly;
    if (!hadSearch && !hadErrorsOnly) {
      return;
    }
    logSearchQuery = "";
    errorsOnly = false;
    if (logSearchInput) {
      logSearchInput.value = "";
    }
    syncErrorsOnlyButton();
    renderLogs();
    notify("Reset health log filters");
  }

  function formatLogsAsText() {
    return getFilteredLogs()
      .map((entry) => `[${entry.time}] ${entry.message}`)
      .join("\n");
  }

  function formatLogsAsJson() {
    const entries = getFilteredLogs();
    return JSON.stringify(
      {
        apiBaseUrl: getApiBaseUrl(),
        exportedAt: new Date().toISOString(),
        errorsOnly,
        searchFilter: logSearchQuery.trim(),
        entries: entries.map((entry) => ({
          time: entry.time,
          isError: entry.isError,
          message: entry.message,
        })),
      },
      null,
      2
    );
  }

  function formatLogsAsCsv() {
    const activeUrl = getApiBaseUrl();
    const header = ["api_base_url", "time", "status", "message"]
      .map(escapeCsvCell)
      .join(",");
    const rows = getFilteredLogs().map((entry) =>
      [
        activeUrl,
        entry.time,
        entry.isError ? "error" : "ok",
        entry.message,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
    return [header, ...rows].join("\n");
  }

  function renderLogs() {
    const entries = getFilteredLogs();
    const errorCount = recentLogs.filter((entry) => entry.isError).length;
    syncLogBadges(entries.length, recentLogs.length, errorCount);
    if (!logListEl) return;
    if (entries.length === 0) {
      let emptyMsg = "No health checks recorded yet.";
      if (logSearchQuery.trim() && errorsOnly) {
        emptyMsg = "No matching health check errors.";
      } else if (logSearchQuery.trim()) {
        emptyMsg = "No matching health check logs.";
      } else if (errorsOnly) {
        emptyMsg = "No health check errors recorded yet.";
      }
      logListEl.innerHTML = `<li style="opacity:0.6;padding:3px 0;">${emptyMsg}</li>`;
      return;
    }
    logListEl.innerHTML = entries
      .map(
        (entry) => `
        <li style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.08);color:${
          entry.isError ? "#ff8a80" : "rgba(255,255,255,0.82)"
        };word-break:break-word;">
          <span style="opacity:0.7;">[${escapeHtml(entry.time)}]</span> ${escapeHtml(entry.message)}
        </li>
      `
      )
      .join("");
  }

  function appendLog(message, isError = false, time = new Date().toLocaleTimeString()) {
    recentLogs.unshift({ message, isError, time });
    if (recentLogs.length > MAX_HEALTH_LOG_ENTRIES) {
      recentLogs.length = MAX_HEALTH_LOG_ENTRIES;
    }
    renderLogs();
  }

  function syncToggleButton() {
    if (!toggleBtn) return;
    const intervalLabel = formatIntervalLabel(refreshIntervalMs);
    if (!autoRefreshEnabled) {
      toggleBtn.textContent = "Auto Refresh: Off";
      toggleBtn.style.background = "#546e7a";
      toggleBtn.style.borderColor = "#546e7a";
      return;
    }
    toggleBtn.textContent = pausedForHiddenTab
      ? `Auto Refresh: Paused (${intervalLabel})`
      : `Auto Refresh: On (${intervalLabel})`;
    toggleBtn.style.background = pausedForHiddenTab ? "#6d4c41" : "#00897b";
    toggleBtn.style.borderColor = pausedForHiddenTab ? "#6d4c41" : "#00897b";
  }

  function setHealthStatus(text, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.style.color = isError ? "#ff8a80" : "rgba(255, 255, 255, 0.85)";
  }

  async function runHealthCheck({ silent = false } = {}) {
    if (isChecking) return;
    isChecking = true;

    const rawUrl = (inputEl?.value || "").trim();
    if (rawUrl) {
      const activeUrl = setApiBaseUrl(rawUrl);
      if (inputEl) inputEl.value = activeUrl;
    }

    if (testBtn) testBtn.disabled = true;
    if (checkNowBtn) checkNowBtn.disabled = true;
    if (!silent) {
      setHealthStatus("Health: Checking /api/health...");
    }

    try {
      const token =
        authProvider.token ||
        (typeof localStorage !== "undefined" ? localStorage.getItem("token") : "") ||
        "";
      const res = await getJson("/api/health", token);
      const detail = res.rawText || (res.ok ? "OK" : "Failed");
      const timestamp = new Date().toLocaleTimeString();
      const summary = `API Health (${res.status}): ${detail}`;
      setHealthStatus(`Health (${res.status}) @ ${timestamp}: ${detail}`, !res.ok);
      appendLog(`(${res.status}) ${detail}`, !res.ok, timestamp);
      if (!silent) {
        notify(summary);
      }
    } catch (err) {
      const timestamp = new Date().toLocaleTimeString();
      const errMsg = `API Health error: ${err.message}`;
      setHealthStatus(`Health Error @ ${timestamp}: ${err.message}`, true);
      appendLog(`Error: ${err.message}`, true, timestamp);
      if (!silent) {
        notify(errMsg);
      }
    } finally {
      isChecking = false;
      if (testBtn) testBtn.disabled = false;
      if (checkNowBtn) checkNowBtn.disabled = false;
    }
  }

  function stopAutoRefresh() {
    if (refreshTimerId !== null) {
      clearInterval(refreshTimerId);
      refreshTimerId = null;
    }
  }

  function startAutoRefresh(intervalMs = refreshIntervalMs) {
    refreshIntervalMs = setSavedRefreshIntervalMs(intervalMs);
    if (intervalSelect) {
      intervalSelect.value = String(refreshIntervalMs);
    }
    stopAutoRefresh();
    if (!autoRefreshEnabled) {
      pausedForHiddenTab = false;
      syncToggleButton();
      return;
    }
    if (typeof document !== "undefined" && document.hidden) {
      pausedForHiddenTab = true;
      syncToggleButton();
      return;
    }
    pausedForHiddenTab = false;
    syncToggleButton();
    refreshTimerId = setInterval(() => {
      if (autoRefreshEnabled && !(typeof document !== "undefined" && document.hidden)) {
        runHealthCheck({ silent: true });
      }
    }, refreshIntervalMs);
  }

  document.addEventListener("visibilitychange", () => {
    if (!autoRefreshEnabled) {
      pausedForHiddenTab = false;
      syncToggleButton();
      return;
    }
    if (document.hidden) {
      pausedForHiddenTab = true;
      stopAutoRefresh();
      syncToggleButton();
    } else {
      pausedForHiddenTab = false;
      startAutoRefresh();
      runHealthCheck({ silent: true });
    }
  });

  if (inputEl) {
    inputEl.value = getApiBaseUrl();
  }
  if (intervalSelect) {
    intervalSelect.value = String(refreshIntervalMs);
  }
  syncToggleButton();
  syncErrorsOnlyButton();
  renderLogs();

  intervalSelect?.addEventListener("change", (e) => {
    const nextInterval = setSavedRefreshIntervalMs(e.target.value);
    refreshIntervalMs = nextInterval;
    syncToggleButton();
    if (autoRefreshEnabled) {
      startAutoRefresh(nextInterval);
      notify(`Health auto-refresh interval set to ${formatIntervalLabel(nextInterval)}`);
    } else {
      notify(`Health auto-refresh interval saved (${formatIntervalLabel(nextInterval)})`);
    }
  });

  pasteBtn?.addEventListener("click", async () => {
    if (!inputEl) return;
    try {
      const text = await readTextFromClipboard();
      if (text === null) {
        notify("Clipboard read is not supported in this browser");
        return;
      }
      const cleaned = text.trim();
      if (!cleaned) {
        notify("Clipboard is empty");
        return;
      }
      const activeUrl = setApiBaseUrl(cleaned);
      inputEl.value = activeUrl;
      setHealthStatus(`Health: API URL set to ${activeUrl} (checking...).`);
      notify(`Pasted and saved API URL: ${activeUrl}`);
      await runHealthCheck({ silent: false });
      if (autoRefreshEnabled) {
        startAutoRefresh();
      }
    } catch {
      notify("Could not read API URL from clipboard");
    }
  });

  clearBtn?.addEventListener("click", () => {
    if (!inputEl) return;
    inputEl.value = "";
    inputEl.focus();
    notify("Cleared API URL input");
  });

  copyBtn?.addEventListener("click", async () => {
    const urlToCopy = ((inputEl?.value || "").trim()) || getApiBaseUrl();
    if (!urlToCopy) {
      notify("No API URL available to copy");
      return;
    }
    try {
      const copied = await copyTextToClipboard(urlToCopy);
      notify(copied ? `Copied API URL: ${urlToCopy}` : "Could not copy API URL");
    } catch {
      notify("Could not copy API URL");
    }
  });

  saveBtn?.addEventListener("click", () => {
    const rawUrl = (inputEl?.value || "").trim();
    if (!rawUrl) {
      notify("Enter a valid API base URL");
      setHealthStatus("Health: Enter a valid API base URL.", true);
      return;
    }
    const activeUrl = setApiBaseUrl(rawUrl);
    if (inputEl) inputEl.value = activeUrl;
    setHealthStatus(`Health: API URL updated to ${activeUrl} (checking...).`);
    notify(`API base URL saved: ${activeUrl}`);
    runHealthCheck({ silent: true });
    if (autoRefreshEnabled) {
      startAutoRefresh();
    }
  });

  testBtn?.addEventListener("click", () => {
    runHealthCheck({ silent: false });
  });

  checkNowBtn?.addEventListener("click", () => {
    runHealthCheck({ silent: false });
  });

  copyStatusBtn?.addEventListener("click", async () => {
    const text = (statusEl?.textContent || "").trim();
    if (!text) {
      notify("No health status available to copy");
      return;
    }
    try {
      const copied = await copyTextToClipboard(text);
      notify(copied ? `Copied status: ${text}` : "Could not copy health status");
    } catch {
      notify("Could not copy health status");
    }
  });

  clearStatusBtn?.addEventListener("click", () => {
    setHealthStatus("Health: Cleared.");
    notify("Cleared health status");
  });

  logSearchInput?.addEventListener("input", (e) => {
    logSearchQuery = e.target.value || "";
    renderLogs();
  });

  logSearchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      resetAllLogFilters();
    }
  });

  clearLogSearchBtn?.addEventListener("click", () => {
    if (!logSearchQuery && !(logSearchInput && logSearchInput.value)) {
      return;
    }
    logSearchQuery = "";
    if (logSearchInput) {
      logSearchInput.value = "";
      logSearchInput.focus();
    }
    renderLogs();
    notify("Cleared log search filter");
  });

  resetFiltersBtn?.addEventListener("click", resetAllLogFilters);
  logErrorBadge?.addEventListener("click", toggleErrorsOnlyFilter);
  errorsOnlyBtn?.addEventListener("click", toggleErrorsOnlyFilter);

  copyLogBtn?.addEventListener("click", async () => {
    const text = formatLogsAsText();
    if (!text) {
      notify("No health check logs to copy");
      return;
    }
    try {
      const count = getFilteredLogs().length;
      const copied = await copyTextToClipboard(text);
      notify(copied ? `Copied ${count} health log entry(ies)` : "Could not copy health log");
    } catch {
      notify("Could not copy health log");
    }
  });

  exportLogBtn?.addEventListener("click", () => {
    const text = formatLogsAsText();
    if (!text) {
      notify("No health check logs to export");
      return;
    }
    const notes = [
      errorsOnly ? "Filter: Errors Only" : "",
      logSearchQuery.trim() ? `Search: ${logSearchQuery.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const header = `API Base URL: ${getApiBaseUrl()}\n${notes ? `${notes}\n` : ""}Exported At: ${new Date().toISOString()}\n\n`;
    const exported = downloadFile("flash-usdt-health-log.txt", header + text, "text/plain;charset=utf-8");
    notify(exported ? "Exported health check log" : "Could not export health check log");
  });

  exportJsonBtn?.addEventListener("click", () => {
    if (getFilteredLogs().length === 0) {
      notify("No health check logs to export");
      return;
    }
    const jsonPayload = formatLogsAsJson();
    const exported = downloadFile(
      "flash-usdt-health-log.json",
      jsonPayload,
      "application/json;charset=utf-8"
    );
    notify(exported ? "Exported health check log as JSON" : "Could not export health check log as JSON");
  });

  exportCsvBtn?.addEventListener("click", () => {
    if (getFilteredLogs().length === 0) {
      notify("No health check logs to export");
      return;
    }
    const csvPayload = formatLogsAsCsv();
    const exported = downloadFile(
      "flash-usdt-health-log.csv",
      csvPayload,
      "text/csv;charset=utf-8"
    );
    notify(exported ? "Exported health check log as CSV" : "Could not export health check log as CSV");
  });

  clearLogBtn?.addEventListener("click", () => {
    recentLogs.length = 0;
    renderLogs();
    notify("Cleared health check log");
  });

  toggleBtn?.addEventListener("click", () => {
    autoRefreshEnabled = !autoRefreshEnabled;
    if (!autoRefreshEnabled) {
      pausedForHiddenTab = false;
    }
    syncToggleButton();
    if (autoRefreshEnabled) {
      startAutoRefresh();
      if (!(typeof document !== "undefined" && document.hidden)) {
        runHealthCheck({ silent: true });
      }
      notify(`Periodic /api/health checks resumed (${formatIntervalLabel(refreshIntervalMs)})`);
    } else {
      stopAutoRefresh();
      notify("Periodic /api/health checks paused");
    }
  });

  resetBtn?.addEventListener("click", () => {
    const activeUrl = setApiBaseUrl("");
    if (inputEl) inputEl.value = activeUrl;
    setHealthStatus(`Health: Reset to default ${activeUrl} (checking...).`);
    notify(`Reset API base URL to default: ${activeUrl}`);
    runHealthCheck({ silent: true });
    if (autoRefreshEnabled) {
      startAutoRefresh();
    }
  });

  return {
    runHealthCheck,
    startAutoRefresh,
    stopAutoRefresh,
  };
}

const bottomNav = initBottomNavigation({
  onTabChange: (tabName) => {
    const titles = {
      home: "Flash USDT",
      "mint-burn": "Mint & Burn",
      allowance: "Allowance",
    };
    customNav.configureHeader({
      title: titles[tabName] || "Flash USDT",
      showBack: false,
      showLogout: true,
    });
  },
});

const customNav = initCustomNavigation({
  bottomNav,
  onLogout: () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userId");
    authProvider.token = "";
    authProvider.userId = "";
    authProvider.emit("auth:updated", authProvider.snapshot());
    customNav.showScreen("login");
    notify("Logged out");
  },
});

initLoginScreen({
  notify,
  onGoCreateAccount: () => {
    customNav.configureHeader({
      title: "Create Account",
      showBack: true,
      onBack: () => customNav.showScreen("login"),
      showLogout: false,
    });
    customNav.showScreen("create-account");
  },
  onLoginSuccess: () => {
    customNav.configureHeader({
      title: "Flash USDT",
      showBack: false,
      showLogout: true,
    });
    bottomNav.setActiveTab("home");
    customNav.showScreen("main-tabs");
  },
});

initCreateAccountScreen({
  notify,
  onBackToLogin: () => {
    customNav.showScreen("login");
  },
  onAccountCreated: () => {
    customNav.configureHeader({
      title: "Flash USDT",
      showBack: false,
      showLogout: true,
    });
    bottomNav.setActiveTab("home");
    customNav.showScreen("main-tabs");
  },
});

initHomePage({
  notify,
  onNavigateTab: (tabName) => {
    bottomNav.setActiveTab(tabName);
  },
});

initMintAndBurnPage({ notify });
initAllowancePage({ notify });
const apiConfig = initApiBaseUrlConfig();

authProvider.loadSavedSession();
if (authProvider.token) {
  customNav.configureHeader({
    title: "Flash USDT",
    showBack: false,
    showLogout: true,
  });
  bottomNav.setActiveTab("home");
  customNav.showScreen("main-tabs");
} else {
  customNav.showScreen("login");
}

apiConfig.runHealthCheck({ silent: true });
apiConfig.startAutoRefresh();
