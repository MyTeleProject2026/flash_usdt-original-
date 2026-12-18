import { getJson } from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";

const FALLBACK_TOKENS_LIST = [
  { name: "Flash USDT", symbol: "fUSDT", balance: "0.00", usd: "$0.00", badge: "F" },
  { name: "Tether USD", symbol: "USDT", balance: "0.00", usd: "$0.00", badge: "U" },
  { name: "BNB", symbol: "BNB", balance: "0.00", usd: "$0.00", badge: "B" },
];

const FALLBACK_FLASH_USDT_LIST = [
  { name: "Flash USDT (TRC20)", symbol: "fUSDT", balance: "0.00", usd: "$0.00", badge: "F" },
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

function normalizeAddress(raw) {
  if (!raw) return "";
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      try {
        return normalizeAddress(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (typeof raw === "object") {
    if (typeof raw.base58 === "string" && raw.base58.trim()) return raw.base58.trim();
    if (typeof raw.address === "string" && raw.address.trim()) return raw.address.trim();
  }
  return "";
}

function getSavedWalletAddress() {
  const raw =
    authProvider.address ??
    (typeof localStorage !== "undefined" ? localStorage.getItem("address") : "") ??
    "";
  return normalizeAddress(raw);
}

function formatMoney(num) {
  const value = Number(num);
  if (!Number.isFinite(value)) return "$0.00";
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// QR helpers (unchanged from your original file)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly.slice(1);
}

function rsEncode(dataBytes, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const ecc = new Array(ecLen).fill(0);
  for (let i = 0; i < dataBytes.length; i++) {
    const factor = dataBytes[i] ^ ecc[0];
    for (let j = 0; j < ecLen - 1; j++) {
      ecc[j] = ecc[j + 1] ^ gfMul(gen[j], factor);
    }
    ecc[ecLen - 1] = gfMul(gen[ecLen - 1], factor);
  }
  return ecc;
}

const QR_VERSIONS = [
  { version: 1, size: 21, dataBytes: 19, ecBytes: 7, align: [] },
  { version: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
  { version: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
  { version: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
  { version: 5, size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] },
  { version: 6, size: 41, dataBytes: 136, ecBytes: 18, blocks: 2, align: [6, 34] },
];

function buildQrMatrix(text) {
  const utf8 = new TextEncoder().encode(text);
  const spec =
    QR_VERSIONS.find((v) => utf8.length <= v.dataBytes - 2) ||
    QR_VERSIONS[QR_VERSIONS.length - 1];

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(utf8.length, 8);
  for (const b of utf8) pushBits(b, 8);

  const totalDataBits = spec.dataBytes * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  if (terminatorLen > 0) pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = [];
  for (let i = 0; i < bits.length && dataCodewords.length < spec.dataBytes; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | (bits[i + j] || 0);
    dataCodewords.push(byte);
  }

  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < spec.dataBytes) {
    dataCodewords.push(pads[padIdx % 2]);
    padIdx++;
  }

  const numBlocks = spec.blocks || 1;
  const blockLen = Math.floor(spec.dataBytes / numBlocks);
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const slice = dataCodewords.slice(offset, offset + blockLen);
    offset += blockLen;
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecBytes));
  }

  const finalBytes = [];
  for (let i = 0; i < blockLen; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < dataBlocks[b].length) finalBytes.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecBytes; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < ecBlocks[b].length) finalBytes.push(ecBlocks[b][i]);
    }
  }

  const size = spec.size;
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const setModule = (r, c, val, isReserved = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = val ? 1 : 0;
    if (isReserved) reserved[r][c] = true;
  };

  const drawFinder = (topR, leftC) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = topR + r;
        const cc = leftC + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const onBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const inOuter = r === 0 || r === 6 || c === 0 || c === 6;
        const inInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(rr, cc, !onBorder && (inOuter || inInner), true);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    setModule(6, i, bit, true);
    setModule(i, 6, bit, true);
  }
  setModule(size - 8, 8, 1, true);

  if (spec.align.length >= 2) {
    const centers = spec.align;
    for (const r of centers) {
      for (const c of centers) {
        if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8)) {
          continue;
        }
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setModule(r + dr, c + dc, dark, true);
          }
        }
      }
    }
  }

  for (let i = 0; i < 9; i++) {
    if (i < size) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
    if (i < 8 && size - 1 - i >= 0) {
      reserved[8][size - 1 - i] = true;
      reserved[size - 1 - i][8] = true;
    }
  }

  const streamBits = [];
  for (const byte of finalBytes) {
    for (let b = 7; b >= 0; b--) streamBits.push((byte >> b) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col = 5;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (!reserved[row][c]) {
          const rawBit = bitIdx < streamBits.length ? streamBits[bitIdx++] : 0;
          grid[row][c] = (row + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
        }
      }
    }
    upward = !upward;
  }

  const fmtBits = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0];
  for (let i = 0; i < 6; i++) grid[i][8] = fmtBits[i];
  grid[7][8] = fmtBits[6];
  grid[8][8] = fmtBits[7];
  grid[8][7] = fmtBits[8];
  for (let i = 0; i < 6; i++) grid[8][size - 1 - i] = fmtBits[9 + i];
  for (let i = 0; i < 7; i++) grid[size - 7 + i][8] = fmtBits[8 + i];

  return grid;
}

function renderQrSvg(text) {
  const matrix = buildQrMatrix(text);
  const count = matrix.length;
  const quiet = 2;
  const total = count + quiet * 2;
  const rects = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c] === 1) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0f172a" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="156" height="156" shape-rendering="crispEdges" style="background:#ffffff;padding:6px;border-radius:10px;display:block;"><rect width="${total}" height="${total}" fill="#ffffff" />${rects.join("")}</svg>`;
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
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
  let liveTokens = FALLBACK_TOKENS_LIST;
  let liveFlashTokens = FALLBACK_FLASH_USDT_LIST;

  function refreshReceiveDisplay(addr = getSavedWalletAddress(), forceInputSync = false) {
    if (!receiveCardEl) return;
    const addrEl = receiveCardEl.querySelector("#home-receive-address");
    const inputEl = receiveCardEl.querySelector("#home-receive-address-input");
    const qrEl = receiveCardEl.querySelector("#home-receive-qr");

    if (addrEl) {
      addrEl.textContent = addr || "No saved wallet address yet. Enter and save one below.";
    }
    if (inputEl && (forceInputSync || document.activeElement !== inputEl)) {
      inputEl.value = addr;
    }
    if (qrEl) {
      qrEl.innerHTML = addr ? renderQrSvg(addr) : "";
    }
  }

  function ensureReceiveCard() {
    if (!homePanel || receiveCardEl) return receiveCardEl;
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
      <div id="home-receive-qr" style="margin:12px 0; display:flex; justify-content:center;"></div>
      <div id="home-receive-address" style="margin:10px 0; word-break:break-all; font-family:monospace; font-size:0.9rem;"></div>
      <input id="home-receive-address-input" type="text" class="field-input" placeholder="Enter TRON wallet address (T...)" />
      <div class="btn-row" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
        <button id="home-save-address-btn" type="button" class="top-nav-btn">Save Address</button>
        <button id="home-copy-address-btn" type="button" class="btn-send" style="width:auto;padding:8px 14px;">Copy Address</button>
      </div>
    `;
    (listEl && listEl.parentNode === homePanel ? homePanel.insertBefore(card, listEl) : homePanel.appendChild(card));

    card.querySelector("#home-receive-close-btn")?.addEventListener("click", () => {
      card.style.display = "none";
    });
    card.querySelector("#home-save-address-btn")?.addEventListener("click", async () => {
      const nextAddress = normalizeAddress(card.querySelector("#home-receive-address-input")?.value || "");
      if (!nextAddress) return notify("Please enter a valid wallet address");
      authProvider.setWalletInfo({ address: nextAddress });
      refreshReceiveDisplay(nextAddress, true);
      await fetchLiveBalances(nextAddress);
      notify(`Saved wallet address: ${nextAddress}`);
    });
    card.querySelector("#home-copy-address-btn")?.addEventListener("click", async () => {
      const addr = getSavedWalletAddress();
      if (!addr) return notify("No saved wallet address found");
      const ok = await copyTextToClipboard(addr);
      notify(ok ? `Copied: ${addr}` : "Could not copy address");
    });

    receiveCardEl = card;
    refreshReceiveDisplay(getSavedWalletAddress(), true);
    return card;
  }

  function renderTokens() {
    if (!listEl) return;
    const rows = activeSubTab === "flash" ? liveFlashTokens : liveTokens;
    listEl.innerHTML = rows
      .map(
        (item) => `
        <li class="token-item">
          <div class="token-left">
            <span class="token-badge">${escapeHtml(item.badge)}</span>
            <div>
              <div><strong>${escapeHtml(item.name)}</strong></div>
              <small style="opacity:0.7;">${escapeHtml(item.symbol)}</small>
            </div>
          </div>
          <div style="text-align:right;">
            <div><strong>${escapeHtml(item.balance)}</strong></div>
            <small style="opacity:0.7;">${escapeHtml(item.usd)}</small>
          </div>
        </li>
      `
      )
      .join("");
  }

  async function fetchLiveBalances(address = getSavedWalletAddress()) {
    if (!address) {
      if (balanceEl) balanceEl.textContent = "$0.00";
      liveTokens = FALLBACK_TOKENS_LIST;
      liveFlashTokens = FALLBACK_FLASH_USDT_LIST;
      renderTokens();
      return;
    }

    try {
      const token = authProvider.token || localStorage.getItem("token") || "";
      const res = await getJson(`/api/token/balance?address=${encodeURIComponent(address)}`, token);
      if (res.ok && res.data && typeof res.data.balance !== "undefined") {
        const balNum = Number(res.data.balance);
        const formattedBal = Number.isFinite(balNum) ? balNum.toFixed(6) : String(res.data.balance);
        const symbol = res.data.token || "USDT";

        if (balanceEl) balanceEl.textContent = formatMoney(balNum);
        liveTokens = [
          {
            name: res.data.tokenName || "Tether USD",
            symbol,
            balance: formattedBal,
            usd: formatMoney(balNum),
            badge: symbol.slice(0, 1).toUpperCase() || "T",
          },
        ];
        liveFlashTokens = [
          {
            name: "Flash USDT (TRC20)",
            symbol: "fUSDT",
            balance: formattedBal,
            usd: formatMoney(balNum),
            badge: "F",
          },
        ];
        renderTokens();
      }
    } catch {
      renderTokens();
    }
  }

  function syncUserProfile(snapshot = authProvider.snapshot()) {
    const emailName = snapshot.email ? snapshot.email.split("@")[0] : "";
    const displayName = emailName
      ? emailName.charAt(0).toUpperCase() + emailName.slice(1)
      : "Account";
    if (greetingEl) greetingEl.textContent = `Hello, ${displayName}`;
    refreshReceiveDisplay(getSavedWalletAddress());
    fetchLiveBalances(getSavedWalletAddress());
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
    if (typeof onNavigateTab === "function") onNavigateTab("allowance");
  });

  receiveBtn?.addEventListener("click", async () => {
    ensureReceiveCard();
    const addr = getSavedWalletAddress();
    refreshReceiveDisplay(addr);
    if (receiveCardEl) receiveCardEl.style.display = "block";
    await fetchLiveBalances(addr);
    notify(addr ? `Receive Address: ${addr}` : "Enter and save a wallet address");
  });

  authProvider.on("auth:updated", syncUserProfile);
  authProvider.on("auth:changed", syncUserProfile);
  authProvider.on("token:action-completed", () => fetchLiveBalances(getSavedWalletAddress()));

  syncUserProfile();
}
