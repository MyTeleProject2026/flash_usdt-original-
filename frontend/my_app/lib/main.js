import { authProvider } from "./provider/authprovider.js";
import { createNotifier, initHomePage } from "./homepage.js";
import { initLoginScreen } from "./login_screen.js";
import { initCreateAccountScreen } from "./create_account.js";
import { initBottomNavigation } from "./bottomnavigationbar.js";
import { initCustomNavigation } from "./customnavigtion.js";
import { initMintAndBurnPage } from "./mintAndBurn.js";
import { initAllowancePage } from "./AllowencPage.js";

const notify = createNotifier();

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
