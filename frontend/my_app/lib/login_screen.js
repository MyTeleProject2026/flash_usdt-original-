import { authProvider } from "./provider/authprovider.js";

export function initLogin({ onAuthenticated, onGoCreateAccount, notify }) {
  const form = document.getElementById("login-form");
  const emailInput = document.getElementById("login-email");
  const passwordInput = document.getElementById("login-password");
  const submitBtn = document.getElementById("login-btn");
  const goCreateBtn = document.getElementById("go-create-account-btn");

  emailInput?.addEventListener("input", (e) => authProvider.updateEmail(e.target.value));
  passwordInput?.addEventListener("input", (e) => authProvider.updatePassword(e.target.value));

  goCreateBtn?.addEventListener("click", () => {
    onGoCreateAccount();
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (authProvider.isLoading) return;

    const email = (emailInput?.value || "").trim();
    const password = passwordInput?.value || "";
    if (!email || !password) {
      notify("Please enter your email and password");
      return;
    }

    authProvider.updateEmail(email);
    authProvider.updatePassword(password);

    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await authProvider.login();
      notify(`Login (${res.status}): ${res.rawText}`);
      onAuthenticated();
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}
