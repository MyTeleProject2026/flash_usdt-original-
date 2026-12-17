import { api } from "./all_connections_api.js";
import { authStore } from "./provider/authprovider.js";

export function initRegisterScreen({ onNavigate, log }) {
  const nameInput = document.getElementById("register-name");
  const emailInput = document.getElementById("register-email");
  const passwordInput = document.getElementById("register-password");
  const submitBtn = document.getElementById("register-submit-btn");
  const goLoginBtn = document.getElementById("go-login-btn");

  submitBtn?.addEventListener("click", async () => {
    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!name || !email || !password) {
      log("Register error: name, email, and password are required.");
      return;
    }

    try {
      const res = await api.register({ name, email, password });
      const token = res.token || res.data?.token || "";
      const user = res.user || res.data?.user || { name, email };
      const address = user?.walletAddress || user?.address || res?.address || "";

      if (token || user) {
        authStore.setSession({ token, user, address });
      }
      log("Account created successfully.", res);
      onNavigate("home");
    } catch (err) {
      log(`Registration failed: ${err.message}`, err.data || null);
    }
  });

  goLoginBtn?.addEventListener("click", () => {
    onNavigate("login");
  });
}
