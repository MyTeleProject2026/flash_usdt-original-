import { authProvider } from "./provider/authprovider.js";

export function initCreateAccountScreen({ notify, onAccountCreated, onBackToLogin }) {
  const form = document.getElementById("create-account-form");
  const nameInput = document.getElementById("reg-name");
  const emailInput = document.getElementById("reg-email");
  const passwordInput = document.getElementById("reg-password");
  const submitBtn = document.getElementById("reg-submit-btn");
  const backBtn = document.getElementById("back-to-login-btn");

  backBtn?.addEventListener("click", () => {
    if (typeof onBackToLogin === "function") {
      onBackToLogin();
    }
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = (nameInput?.value || "").trim();
    const email = (emailInput?.value || "").trim();
    const password = passwordInput?.value || "";

    if (!name || !email || !password) {
      notify("Please fill out name, email, and password");
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    try {
      await authProvider.register(name, email, password);
      notify("Account created");
      if (typeof onAccountCreated === "function") {
        onAccountCreated(authProvider.snapshot());
      }
    } catch (err) {
      notify(err.message || "Registration failed");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}
