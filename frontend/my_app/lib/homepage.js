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
  let raw =
    authProvider.address ??
    (typeof localStorage !== "undefined" ? localStorage.getItem("address") : "") ??
    "";

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      try {
        raw = JSON.parse(trimmed);
      } catch {
        return trimmed;
      }
    } else {
      return trimmed;
    }
  }

  if (raw && typeof raw === "object") {
    if (typeof raw.base58 === "string" && raw.base58.trim()) return raw.base58.trim();
    if (typeof raw.address === "string" && raw.address.trim()) return raw.address.trim();
  }

  return "";
}

// GF(256) helpers for Reed-Solomon QR generation (Byte mode, EC level L)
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
    QR_VERSIONS.find((v) => {
      const capChars = v.dataBytes - 2;
      return utf8.length <= capChars;
    }) || QR_VERSIONS[QR_VERSIONS.length - 1];

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(utf8.length, 8);
  for (const b of utf8) {
    pushBits(b, 8);
  }

  const totalDataBits = spec.dataBytes * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  if (terminatorLen > 0) pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = [];
  for (let i = 0; i < bits.length && dataCodewords.length < spec.dataBytes; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) {
      byte = (byte << 1) | (bits[i + j] || 0);
    }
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
    for (let b = 7; b >= 0; b--) {
      streamBits.push((byte >> b) & 1);
    }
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
          const masked = (row + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
          grid[row][c] = masked;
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

function printQrCode(address, svgMarkup) {
  if (!address || !svgMarkup || typeof window === "undefined") {
    return false;
  }
  const printWin = window.open("", "_blank", "width=420,height=520");
  if (!printWin || !printWin.document) {
    return false;
  }

  const safeAddress = escapeHtml(address);
  printWin.document.open();
  printWin.document.write(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Receive Wallet QR</title>
    <style>
      body {
        margin: 0;
        padding: 28px 18px;
        font-family: system-ui, -apple-system, sans-serif;
        color: #0f172a;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
      }
      h2 { margin: 0 0 16px 0; font-size: 1.2rem; }
      .qr-box { padding: 12px; border: 1px solid #cbd5e1; border-radius: 12px; display: inline-block; }
      .addr { margin-top: 16px; max-width: 360px; word-break: break-all; font-family: monospace; font-size: 0.9rem; }
    </style>
  </head>
  <body>
    <h2>Receive Wallet Address</h2>
    <div class="qr-box">${svgMarkup}</div>
    <div class="addr">${safeAddress}</div>
    <script>window.onload = function () { window.print(); };</script>
  </body>
</html>`);
  printWin.document.close();
  return true;
}

function buildQrFileSlug(address = "") {
  return (address || "wallet").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32) || "wallet";
}

function triggerDownloadUrl(url, filename) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function downloadQrSvg(svgMarkup, address = "") {
  if (!svgMarkup || typeof document === "undefined" || typeof URL === "undefined") {
    return false;
  }
  const safeSlug = buildQrFileSlug(address);
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerDownloadUrl(url, `flash-usdt-qr-${safeSlug}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function renderQrCanvas(text, pixelSize = 512) {
  if (!text || typeof document === "undefined") return null;
  const matrix = buildQrMatrix(text);
  const count = matrix.length;
  const quiet = 2;
  const totalModules = count + quiet * 2;

  const canvas = document.createElement("canvas");
  canvas.width = pixelSize;
  canvas.height = pixelSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, pixelSize, pixelSize);

  const moduleSize = pixelSize / totalModules;
  ctx.fillStyle = "#0f172a";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c] === 1) {
        const x = Math.floor((c + quiet) * moduleSize);
        const y = Math.floor((r + quiet) * moduleSize);
        const w = Math.ceil((c + quiet + 1) * moduleSize) - x;
        const h = Math.ceil((r + quiet + 1) * moduleSize) - y;
        ctx.fillRect(x, y, w, h);
      }
    }
  }
  return canvas;
}

function canvasToPngBlob(canvas) {
  if (!canvas) return Promise.resolve(null);
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((blob) => resolve(blob || null), "image/png");
    } else {
      try {
        const dataUrl = canvas.toDataURL("image/png");
        const parts = dataUrl.split(",");
        const mime = parts[0].match(/:(.*?);/)?.[1] || "image/png";
        const binary = atob(parts[1]);
        const arr = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
        resolve(new Blob([arr], { type: mime }));
      } catch {
        resolve(null);
      }
    }
  });
}

function downloadQrPng(text, address = "", pixelSize = 512) {
  if (!text || typeof document === "undefined") {
    return Promise.resolve(false);
  }
  const canvas = renderQrCanvas(text, pixelSize);
  return canvasToPngBlob(canvas).then((blob) => {
    if (!blob || typeof URL === "undefined") return false;
    const safeSlug = buildQrFileSlug(address);
    const filename = `flash-usdt-qr-${safeSlug}.png`;
    const url = URL.createObjectURL(blob);
    triggerDownloadUrl(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  });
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

async function copyQrToClipboard(address, svgMarkup) {
  if (!address || !svgMarkup) {
    return { status: "failed" };
  }

  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === "function" &&
    typeof ClipboardItem !== "undefined"
  ) {
    try {
      const canvas = renderQrCanvas(address, 512);
      const blob = await canvasToPngBlob(canvas);
      if (blob) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "image/png": blob,
          }),
        ]);
        return { status: "image" };
      }
    } catch {
      // Fall back to copying SVG markup
    }
  }

  const copiedSvg = await copyTextToClipboard(svgMarkup);
  return { status: copiedSvg ? "svg" : "failed" };
}

async function shareQrCode(address) {
  if (!address || typeof navigator === "undefined") {
    return { status: "unsupported" };
  }

  const filename = `flash-usdt-qr-${buildQrFileSlug(address)}.png`;
  const shareText = `Wallet Address: ${address}`;

  if (typeof navigator.share === "function") {
    try {
      const canvas = renderQrCanvas(address, 512);
      const blob = await canvasToPngBlob(canvas);
      if (blob && typeof File !== "undefined") {
        const file = new File([blob], filename, { type: "image/png" });
        const fileData = {
          title: "Receive Wallet QR",
          text: shareText,
          files: [file],
        };
        if (!navigator.canShare || navigator.canShare(fileData)) {
          await navigator.share(fileData);
          return { status: "shared" };
        }
      }

      await navigator.share({
        title: "Receive Wallet QR",
        text: shareText,
      });
      return { status: "shared" };
    } catch (err) {
      if (err && err.name === "AbortError") {
        return { status: "cancelled" };
      }
    }
  }

  const copied = await copyTextToClipboard(address);
  return { status: copied ? "copied" : "unsupported" };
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

  function refreshReceiveDisplay(addr = getSavedWalletAddress(), forceInputSync = false) {
    if (!receiveCardEl) return;
    const addrEl = receiveCardEl.querySelector("#home-receive-address");
    const inputEl = receiveCardEl.querySelector("#home-receive-address-input");
    const qrEl = receiveCardEl.querySelector("#home-receive-qr");
    const copyQrBtn = receiveCardEl.querySelector("#home-copy-qr-btn");
    const downloadSvgBtn = receiveCardEl.querySelector("#home-download-qr-btn");
    const downloadPngBtn = receiveCardEl.querySelector("#home-download-png-btn");
    const printQrBtn = receiveCardEl.querySelector("#home-print-qr-btn");
    const shareQrBtn = receiveCardEl.querySelector("#home-share-qr-btn");

    if (addrEl) {
      addrEl.textContent = addr || "No saved wallet address yet. Enter and save one below.";
    }
    if (inputEl && (forceInputSync || document.activeElement !== inputEl)) {
      inputEl.value = addr;
    }
    if (qrEl) {
      qrEl.innerHTML = addr
        ? renderQrSvg(addr)
        : `<div style="width:156px;height:156px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:0.78rem;opacity:0.75;border:1px dashed rgba(255,255,255,0.35);border-radius:10px;padding:8px;">Save an address to generate QR code</div>`;
    }
    if (copyQrBtn) copyQrBtn.disabled = !addr;
    if (downloadSvgBtn) downloadSvgBtn.disabled = !addr;
    if (downloadPngBtn) downloadPngBtn.disabled = !addr;
    if (printQrBtn) printQrBtn.disabled = !addr;
    if (shareQrBtn) shareQrBtn.disabled = !addr;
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
      <div id="home-receive-qr" style="margin:12px 0; display:flex; justify-content:center;"></div>
      <div id="home-receive-address" style="margin:10px 0; word-break:break-all; font-family:monospace; font-size:0.9rem;"></div>
      <input
        id="home-receive-address-input"
        type="text"
        class="field-input"
        style="margin:8px 0 10px 0; padding:9px 12px; font-size:0.88rem;"
        placeholder="Enter wallet address (e.g., 0x... or T...)"
      />
      <div class="btn-row" style="display:flex;flex-wrap:wrap;gap:8px;">
        <button id="home-save-address-btn" type="button" class="top-nav-btn" style="background:#2196f3; border-color:#2196f3; padding:8px 14px;">Save Address</button>
        <button id="home-reload-address-btn" type="button" class="top-nav-btn" style="background:#455a64; border-color:#455a64; padding:8px 14px;">Reload</button>
        <button id="home-copy-address-btn" type="button" class="btn-send" style="width:auto; padding:8px 14px; font-size:0.85rem;">Copy Address</button>
        <button id="home-copy-qr-btn" type="button" class="top-nav-btn" style="background:#3949ab; border-color:#3949ab; padding:8px 14px;">Copy QR</button>
        <button id="home-download-qr-btn" type="button" class="top-nav-btn" style="background:#00897b; border-color:#00897b; padding:8px 14px;">Download SVG</button>
        <button id="home-download-png-btn" type="button" class="top-nav-btn" style="background:#0288d1; border-color:#0288d1; padding:8px 14px;">Download PNG</button>
        <button id="home-print-qr-btn" type="button" class="top-nav-btn" style="background:#5e35b1; border-color:#5e35b1; padding:8px 14px;">Print QR</button>
        <button id="home-share-qr-btn" type="button" class="top-nav-btn" style="background:#7b1fa2; border-color:#7b1fa2; padding:8px 14px;">Share QR</button>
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
      refreshReceiveDisplay(nextAddress, true);
      notify(`Saved wallet address: ${nextAddress}`);
    });

    card.querySelector("#home-reload-address-btn")?.addEventListener("click", () => {
      const savedAddr = getSavedWalletAddress();
      refreshReceiveDisplay(savedAddr, true);
      notify(savedAddr ? "Reloaded saved wallet address" : "No saved wallet address to reload");
    });

    card.querySelector("#home-copy-address-btn")?.addEventListener("click", async () => {
      const inputEl = card.querySelector("#home-receive-address-input");
      const addr = (inputEl?.value || "").trim() || getSavedWalletAddress();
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

    card.querySelector("#home-copy-qr-btn")?.addEventListener("click", async () => {
      const addr = getSavedWalletAddress();
      if (!addr) {
        notify("Save a wallet address before copying QR");
        return;
      }
      const svgMarkup = renderQrSvg(addr);
      const result = await copyQrToClipboard(addr, svgMarkup);
      if (result.status === "image") {
        notify("Copied QR image to clipboard");
      } else if (result.status === "svg") {
        notify("Copied QR SVG markup to clipboard");
      } else {
        notify("Could not copy QR to clipboard");
      }
    });

    card.querySelector("#home-download-qr-btn")?.addEventListener("click", () => {
      const addr = getSavedWalletAddress();
      if (!addr) {
        notify("Save a wallet address before downloading QR SVG");
        return;
      }
      const svgMarkup = renderQrSvg(addr);
      const ok = downloadQrSvg(svgMarkup, addr);
      notify(ok ? "Downloaded QR code SVG" : "Could not download QR code SVG");
    });

    card.querySelector("#home-download-png-btn")?.addEventListener("click", async () => {
      const addr = getSavedWalletAddress();
      if (!addr) {
        notify("Save a wallet address before downloading QR PNG");
        return;
      }
      const ok = await downloadQrPng(addr, addr);
      notify(ok ? "Downloaded QR code PNG" : "Could not download QR code PNG");
    });

    card.querySelector("#home-print-qr-btn")?.addEventListener("click", () => {
      const addr = getSavedWalletAddress();
      if (!addr) {
        notify("Save a wallet address before printing QR");
        return;
      }
      const svgMarkup = renderQrSvg(addr);
      const ok = printQrCode(addr, svgMarkup);
      notify(ok ? "Opening print dialog for QR code" : "Could not open print dialog");
    });

    card.querySelector("#home-share-qr-btn")?.addEventListener("click", async () => {
      const addr = getSavedWalletAddress();
      if (!addr) {
        notify("Save a wallet address before sharing QR");
        return;
      }
      const outcome = await shareQrCode(addr);
      if (outcome.status === "shared") {
        notify("Shared QR code and wallet address");
      } else if (outcome.status === "copied") {
        notify(`Share unavailable; copied address: ${addr}`);
      } else if (outcome.status !== "cancelled") {
        notify("Could not share QR code");
      }
    });

    card.querySelector("#home-clear-address-btn")?.addEventListener("click", () => {
      authProvider.setWalletInfo({ address: "" });
      const inputEl = card.querySelector("#home-receive-address-input");
      if (inputEl) inputEl.value = "";
      refreshReceiveDisplay("", true);
      notify("Cleared saved wallet address");
    });

    receiveCardEl = card;
    refreshReceiveDisplay(getSavedWalletAddress(), true);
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
    const displayName = emailName
      ? emailName.charAt(0).toUpperCase() + emailName.slice(1)
      : "Jade";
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
