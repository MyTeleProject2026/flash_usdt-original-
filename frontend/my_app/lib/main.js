import { authProvider } from "./provider/authprovider.js";
import { renderTopNav } from "./customnavigtion.js";
import { initBottomNavigation } from "./bottomnavigationbar.js";
import { initLogin } from "./login_screen.js";
import { initCreateAccount } from "./create_account.js";
import { initHome } from "./homepage.js";
import { initMintAndBurn } from "./mintAndBurn.js";
import { initAllowancePage } from "./AllowencPage.js";

export function bootApp() {
  const toastEl = document.getElementById("toast-bar");
  const topNavEl = document.getElementById("custom-top-nav");
  let toastTimer = null;
  let inMainTabs = false;

  function notify(message) {
    if (!toastEl) return;
    toastEl.textContent = String(message);
    toastEl.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("visible");
    }, 4500);
  }

  const bottomNav = initBottomNavigation({
    onTabSelected: (tab) => {
      if (!inMainTabs) return;
      renderTopNav({
        title: tab.title,
        leading: {
          label: "Login",
          ariaLabel: "Back to Login",
          onClick: () => showAuthScreen("screen-login"),
        },
        actions: [
          {
            label: "Home",
            ariaLabel: "Go to Home",
            onClick: () => bottomNav.selectByKey("home", true),
          },
        ],
      });
    },
  });

  function showAuthScreen(screenId) {
    inMainTabs = false;
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    document.getElementById(screenId)?.classList.add("active");
    bottomNav.setVisible(false);
    topNavEl?.classList.add("hidden");
  }

  function enterMainTabs(tabKey = "home") {
    inMainTabs = true;
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    document.getElementById("screen-main-tabs")?.classList.add("active");
    topNavEl?.classList.remove("hidden");
    bottomNav.setVisible(true);
    bottomNav.selectByKey(tabKey, true);
  }

  // Equivalent to authprovider()..loadSavedSession()
  if (typeof authProvider.loadSavedSession === "function") {
    authProvider.loadSavedSession();
  }

  authProvider.on("token:action-completed", ({ endpoint }) => {
    notify(`Auto-listener synced after ${endpoint}`);
  });

  authProvider.on("auth:changed", (snap) => {
    if (snap?.userId) {
      notify(`Session active: ${snap.userId}`);
    }
  });

  initLogin({
    onAuthenticated: () => enterMainTabs("home"),
    onGoCreateAccount: () => showAuthScreen("screen-create-account"),
    notify,
  });

  initCreateAccount({
    onAccountCreated: () => enterMainTabs("home"),
    onBackToLogin: () => showAuthScreen("screen-login"),
    notify,
  });

  initHome({
    notify,
    onSwitchTab: (key) => enterMainTabs(key),
  });

  initMintAndBurn({ notify });
  initAllowancePage({ notify });

  showAuthScreen("screen-login");
}

bootApp();
