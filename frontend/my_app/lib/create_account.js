import { authProvider } from "./provider/authprovider.js";

export function initCreateAccount({ onAccountCreated, onBackToLogin, notify }) {
  const form = document.getElementById("create-account-form");
  const nameInput = document.getElementById("reg-name");
  const emailInput = document.getElementById("reg-email");
  const passwordInput = document.getElementById("reg-password");
  const submitBtn = document.getElementById("reg-submit-btn");
  const backLoginBtn = document.getElementById("back-to-login-btn");

  backLoginBtn?.addEventListener("click", () => {
    onBackToLogin();
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (authProvider.isLoading) return;

    const name = (nameInput?.value || "").trim();
    const email = (emailInput?.value || "").trim();
    const password = passwordInput?.value || "";

    if (!name || !email || !password) {
      notify("Please fill out Name, Email, and Password");
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await authProvider.register(name, email, password);
      notify(`Create Account (${res.status}): ${res.rawText}`);
      onAccountCreated();
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}
