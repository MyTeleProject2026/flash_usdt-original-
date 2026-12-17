import { postJson } from "./all_connections_api.js";
import { authProvider } from "./provider/authprovider.js";

export function initAllowancePage({ notify }) {
  const form = document.getElementById("allowance-form");
  const addressInput = document.getElementById("allowance-address");
  const amountInput = document.getElementById("allowance-amount");
  const sendBtn = document.getElementById("allowance-send-btn");

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const targetAddress = (addressInput?.value || "").trim();
    const amount = (amountInput?.value || "").trim();

    if (!targetAddress || !amount) {
      notify("Please enter an address and amount");
      return;
    }

    const token = authProvider.token || localStorage.getItem("token") || "";
    const fromAddress = authProvider.address || localStorage.getItem("address") || "";
    const privateKey = authProvider.privateKey || localStorage.getItem("privateKey") || "";

    if (sendBtn) sendBtn.disabled = true;
    try {
      const payload = {
        to: targetAddress,
        spender: targetAddress,
        amount,
      };
      if (fromAddress) payload.address = fromAddress;
      if (privateKey) payload.privateKey = privateKey;

      const res = await postJson("/api/token/transfer", payload, token);
      notify(`Send (${res.status}): ${res.rawText}`);
      authProvider.emit("token:action-completed", { endpoint: "/api/token/transfer", res });
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      if (sendBtn) sendBtn.disabled = false;
    }
  });
}
