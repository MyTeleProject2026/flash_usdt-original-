import { api } from "./all_connections_api.js";
import { authStore } from "./provider/authprovider.js";

export function initLoginScreen({ onNavigate, log }) {
  const emailInput = document.getElementById("login-email");
  const passwordInput = document.getElementById("login-password");
  const addressInput = document.getElementById("login-wallet-address");
  const loginBtn = document.getElementById("login-submit-btn");
  const goRegisterBtn = document.getElementById("go-register-btn");
  const logoutBtn = document.getElementById("logout-btn");

  if (addressInput && authStore.getAddress()) {
    addressInput.value = authStore.getAddress();
  }

  loginBtn?.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const manualAddress = addressInput?.value.trim() || "";

    if (!email || !password) {
      log("Login error: email and password are required.");
      return;
    }

    try {
      const res = await api.login({ email, password });
      const token = res.token || res.data?.token || "";
      const user = res.user || res.data?.user || { email };
      const address =
        manualAddress || user?.walletAddress || user?.address || res?.address || "";

      authStore.setSession({ token, user, address });
      log("Login successful.", res);
      onNavigate("home");
    } catch (err) {
      log(`Login failed: ${err.message}`, err.data || null);
    }
  });

  goRegisterBtn?.addEventListener("click", () => {
    onNavigate("register");
  });

  logoutBtn?.addEventListener("click", () => {
    authStore.clearSession();
    log("Logged out.");
  });
}
