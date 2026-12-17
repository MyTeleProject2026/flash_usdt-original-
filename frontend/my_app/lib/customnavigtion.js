export function initCustomNavigation({ bottomNav, onLogout } = {}) {
  const topNav = document.getElementById("custom-top-nav");
  const leadingEl = document.getElementById("custom-nav-leading");
  const titleEl = document.getElementById("custom-nav-title");
  const actionsEl = document.getElementById("custom-nav-actions");

  const screens = {
    login: document.getElementById("screen-login"),
    "create-account": document.getElementById("screen-create-account"),
    "main-tabs": document.getElementById("screen-main-tabs"),
  };

  function showScreen(screenName) {
    Object.entries(screens).forEach(([key, el]) => {
      if (el) {
        el.classList.toggle("active", key === screenName);
      }
    });

    const isMainApp = screenName === "main-tabs";
    if (topNav) topNav.classList.toggle("hidden", !isMainApp);
    if (bottomNav && typeof bottomNav.setVisible === "function") {
      bottomNav.setVisible(isMainApp);
    }
  }

  function configureHeader({
    title = "Flash USDT",
    showBack = false,
    onBack = null,
    showLogout = true,
  } = {}) {
    if (titleEl) titleEl.textContent = title;

    if (leadingEl) {
      leadingEl.innerHTML = "";
      if (showBack) {
        const backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "top-nav-btn";
        backBtn.textContent = "Back";
        backBtn.addEventListener("click", () => {
          if (typeof onBack === "function") onBack();
        });
        leadingEl.appendChild(backBtn);
      }
    }

    if (actionsEl) {
      actionsEl.innerHTML = "";
      if (showLogout) {
        const logoutBtn = document.createElement("button");
        logoutBtn.type = "button";
        logoutBtn.className = "top-nav-btn";
        logoutBtn.textContent = "Logout";
        logoutBtn.addEventListener("click", () => {
          if (typeof onLogout === "function") onLogout();
        });
        actionsEl.appendChild(logoutBtn);
      }
    }
  }

  return {
    showScreen,
    configureHeader,
  };
}
