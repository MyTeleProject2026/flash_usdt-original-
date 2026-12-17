export function initBottomNavigation({ onTabChange } = {}) {
  const nav = document.getElementById("bottom-nav");
  const buttons = Array.from(document.querySelectorAll("#bottom-nav .tab-btn"));
  const panels = {
    home: document.getElementById("tab-panel-home"),
    "mint-burn": document.getElementById("tab-panel-mint-burn"),
    allowance: document.getElementById("tab-panel-allowance"),
  };

  function setActiveTab(tabName) {
    const resolvedTab = panels[tabName] ? tabName : "home";

    buttons.forEach((btn) => {
      const isActive = btn.dataset.tab === resolvedTab;
      btn.classList.toggle("active", isActive);
    });

    Object.entries(panels).forEach(([key, panel]) => {
      if (panel) {
        panel.classList.toggle("active-tab", key === resolvedTab);
      }
    });

    if (typeof onTabChange === "function") {
      onTabChange(resolvedTab);
    }
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveTab(btn.dataset.tab);
    });
  });

  function setVisible(visible) {
    if (!nav) return;
    nav.classList.toggle("hidden", !visible);
  }

  return {
    setActiveTab,
    setVisible,
  };
}
