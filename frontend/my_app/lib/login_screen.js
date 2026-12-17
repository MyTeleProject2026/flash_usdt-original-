import { authProvider } from "./provider/authprovider.js";

export function initLoginScreen({ notify, onLoginSuccess, onGoCreateAccount }) {
  const form = document.getElementById("login-form");
  const emailInput = document.getElementById("login-email");
  const passwordInput = document.getElementById("login-password");
  const loginBtn = document.getElementById("login-btn");
  const goCreateBtn = document.getElementById("go-create-account-btn");

  if (emailInput && authProvider.email && !emailInput.value) {
    emailInput.value = authProvider.email;
  }

  emailInput?.addEventListener("input", (e) => {
    authProvider.updateEmail(e.target.value);
  });

  passwordInput?.addEventListener("input", (e) => {
    authProvider.updatePassword(e.target.value);
  });

  goCreateBtn?.addEventListener("click", () => {
    if (typeof onGoCreateAccount === "function") {
      onGoCreateAccount();
    }
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = (emailInput?.value || "").trim();
    const password = passwordInput?.value || "";

    if (!email || !password) {
      notify("Please enter both email and password");
      return;
    }

    authProvider.updateEmail(email);
    authProvider.updatePassword(password);

    if (loginBtn) loginBtn.disabled = true;
    try {
      await authProvider.login();
      notify("Logged in successfully");
      if (typeof onLoginSuccess === "function") {
        onLoginSuccess(authProvider.snapshot());
      }
    } catch (err) {
      notify(err.message || "Login failed");
    } finally {
      if (loginBtn) loginBtn.disabled = false;
    }
  });
}
