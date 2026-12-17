import { authProvider } from "./provider/authprovider.js";

const TAB_CONFIG = [
  { key: "home", panelId: "tab-panel-home", title: "Home", label: "Home" },
  { key: "mint-burn", panelId: "tab-panel-mint-burn", title: "Mint & Burn", label: "Mint & Burn" },
  { key: "allowance", panelId: "tab-panel-allowance", title: "D Transfer", label: "D Transfer" },
];

export function initBottomNavigation({ onTabSelected } = {}) {
  let selectedIndex = 0;
  const navEl = document.getElementById("bottom-nav");
  const buttons = Array.from(document.querySelectorAll("#bottom-nav .tab-btn"));

  function applyTab(index, emit = true) {
    const safeIndex = Math.max(0, Math.min(TAB_CONFIG.length - 1, index));
    selectedIndex = safeIndex;
    const current = TAB_CONFIG[selectedIndex];

    TAB_CONFIG.forEach((tab, idx) => {
      const panel = document.getElementById(tab.panelId);
      if (panel) {
        // IndexedStack equivalent: keep panels mounted and toggle visibility
        panel.classList.toggle("active-tab", idx === selectedIndex);
      }
    });

    buttons.forEach((btn, idx) => {
      btn.classList.toggle("active", idx === selectedIndex);
    });

    if (emit && typeof onTabSelected === "function") {
      onTabSelected(current);
    }

    authProvider.emit("nav:tab-changed", {
      index: selectedIndex,
      key: current.key,
      title: current.title,
    });
  }

  buttons.forEach((btn, idx) => {
    btn.addEventListener("click", () => applyTab(idx, true));
  });

  function setVisible(visible) {
    navEl?.classList.toggle("hidden", !visible);
  }

  function selectByKey(key, emit = true) {
    const found = TAB_CONFIG.findIndex((t) => t.key === key);
    if (found !== -1) {
      applyTab(found, emit);
    }
  }

  return {
    getSelectedIndex: () => selectedIndex,
    getCurrentTab: () => TAB_CONFIG[selectedIndex],
    selectByKey,
    setVisible,
  };
}
