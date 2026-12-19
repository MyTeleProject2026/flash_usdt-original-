import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";
import { fetchTxReceiptFromExplorer, verifyOnChainTokenState } from "../services/tronChainClient";

export default function MintBurnScreen({
  wallet,
  authToken,
  customTokens,
  onAdjustFusdt,
  onNavigate,
  onNotify,
  onResult,
}) {
  const [mode, setMode] = useState("mint");
  const [contractAddress, setContractAddress] = useState(customTokens[0]?.address || "");
  const [spender, setSpender] = useState(wallet);
  const [to, setTo] = useState(wallet);
  const [amount, setAmount] = useState("1");
  const [txHash, setTxHash] = useState("");
  const [statusMsg, setStatusMsg] = useState("Ready: 1 token = 1.00 USDT reference");

  const run = async (e) => {
    e.preventDefault();
    try {
      const activeToken = customTokens.find((t) => t.address === contractAddress) || customTokens[0];
      const decimals = Number(activeToken?.decimals) || 6;

      const check = await verifyOnChainTokenState({
        contractAddress,
        walletAddress: wallet,
        spenderAddress: spender,
        decimals,
        requiredAmount: amount,
      });

      const route = mode === "mint" ? "/api/token/mint" : "/api/token/burn";
      const body = mode === "mint" ? { to, amount, contractAddress } : { amount, contractAddress };
      const apiRes = await executeCatalogRoute({ method: "POST", path: route }, body, authToken, {
        tab: "mint-burn",
        action: mode,
      });

      if (apiRes.ok) {
        const delta = Number(amount || 0);
        onAdjustFusdt?.(mode === "mint" ? delta : -delta);
      }

      const hash = apiRes.data?.txHash || apiRes.data?.hash || apiRes.data?.data?.txHash || "";
      let receipt = null;
      if (hash) {
        setTxHash(hash);
        receipt = await fetchTxReceiptFromExplorer(hash).catch(() => null);
      }

      setStatusMsg(
        `${mode.toUpperCase()} ${amount} (~${amount} USDT) · Bal: ${check.balanceFormatted} · Allow: ${check.allowanceFormatted}`
      );
      onResult({ onChainCheck: check, backend: apiRes, explorerReceipt: receipt });
      onNotify(
        apiRes.ok ? `${mode.toUpperCase()} Processed` : `${mode.toUpperCase()} Needs Auth/Signer`,
        route,
        apiRes.ok
      );
    } catch (err) {
      setStatusMsg(err.message);
      onResult({ ok: false, error: err.message });
      onNotify("Mint/Burn Check Failed", err.message, false);
    }
  };

  const verifyReceipt = async () => {
    try {
      const receipt = await fetchTxReceiptFromExplorer(txHash);
      onResult({ kind: "tronscan-receipt", receipt });
      onNotify("Explorer Receipt Loaded", txHash.slice(0, 12) + "...", true);
    } catch (err) {
      onNotify("Receipt Not Found", err.message, false);
    }
  };

  return (
    <section className="stack">
      <form onSubmit={run} className="card stack">
        <h2>Mint & Burn (1:1 USDT Peg)</h2>
        <div className="row">
          <button type="button" className={mode === "mint" ? "active" : ""} onClick={() => setMode("mint")}>
            Mint
          </button>
          <button type="button" className={mode === "burn" ? "active" : ""} onClick={() => setMode("burn")}>
            Burn
          </button>
          <button type="button" onClick={() => onNavigate("home")}>
            Dashboard
          </button>
        </div>

        <input
          value={contractAddress}
          onChange={(e) => setContractAddress(e.target.value)}
          placeholder="Contract token address (T...)"
        />
        <input
          value={spender}
          onChange={(e) => setSpender(e.target.value)}
          placeholder="Allowance spender address (T...)"
        />
        {mode === "mint" && (
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="Recipient wallet address (T...)"
          />
        )}
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Quantity (1 = 1 USDT)"
        />
        <small>USDT Reference Value: {Number(amount || 0).toFixed(2)} USDT</small>
        <button type="submit">
          Verify On-Chain & {mode === "mint" ? "Mint" : "Burn"}
        </button>
        <small>{statusMsg}</small>
      </form>

      <div className="card stack">
        <h3>Direct Explorer Receipt Verification</h3>
        <div className="row">
          <input
            value={txHash}
            onChange={(e) => setTxHash(e.target.value)}
            placeholder="Tx hash..."
            style={{ flex: 1, minWidth: 180 }}
          />
          <button type="button" onClick={verifyReceipt}>
            Verify Tx
          </button>
        </div>
      </div>
    </section>
  );
}
