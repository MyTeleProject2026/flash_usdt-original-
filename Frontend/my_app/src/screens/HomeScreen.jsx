import { useState } from "react";
import { executeCatalogRoute } from "../services/catalogBridge";
import { getUsdtReferenceAddress, verifyOnChainTokenState } from "../services/tronChainClient";

export default function HomeScreen({
  wallet,
  onWalletChange,
  authToken,
  customTokens,
  onAddToken,
  onNavigate,
  onNotify,
  onResult,
}) {
  const [contractAddr, setContractAddr] = useState(customTokens[0]?.address || "");
  const [symbol, setSymbol] = useState("fUSDT");
  const [decimals, setDecimals] = useState(6);
  const [chainState, setChainState] = useState(null);
  const [loading, setLoading] = useState(false);

  const verifyAndSave = async (e) => {
    e?.preventDefault?.();
    const cleanContract = (contractAddr || getUsdtReferenceAddress()).trim();
    const cleanWallet = String(wallet || "").trim();
    if (!cleanWallet) {
      onNotify("Wallet Required", "Enter a TRON wallet address", false);
      return;
    }
    setLoading(true);
    try {
      const onChain = await verifyOnChainTokenState({
        contractAddress: cleanContract,
        walletAddress: cleanWallet,
        spenderAddress: cleanWallet,
        decimals: Number(decimals) || 6,
      });
      setChainState(onChain);
      onAddToken({ address: cleanContract, symbol: (symbol || "TOKEN").trim().toUpperCase(), decimals: Number(decimals) || 6 });

      const apiRes = await executeCatalogRoute(
        { method: "GET", path: "/api/token/balance" },
        { address: cleanWallet, contractAddress: cleanContract },
        authToken,
        { tab: "home", action: "verify-balance" }
      );
      onResult({ onChain, backend: apiRes });
      onNotify("On-Chain Verified", `${onChain.balanceFormatted} ${symbol}`, true);
    } catch (err) {
      onNotify("Verify Failed", err.message, false);
      onResult({ ok: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="stack">
      <div className="card stack" style={{ background: "linear-gradient(135deg,#2563eb,#6d28d9)" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <small style={{ opacity: 0.9 }}>Connected Wallet</small>
            <h2 style={{ margin: "4px 0" }}>
              {chainState ? `${chainState.balanceFormatted} ${symbol}` : "Verify Token Balance"}
            </h2>
            <small style={{ opacity: 0.9 }}>1:1 USDT Peg · {wallet || "No wallet set"}</small>
          </div>
          <button type="button" onClick={verifyAndSave} disabled={loading}>
            {loading ? "Checking..." : "Verify On-Chain"}
          </button>
        </div>
        <div className="row">
          <button type="button" onClick={() => onNavigate("mint-burn")}>Mint / Burn (1:1 USDT)</button>
          <button type="button" onClick={() => onNavigate("transactions")}>Allowance & Transfer</button>
          <button type="button" onClick={() => onNavigate("explorer")}>Explorer</button>
        </div>
      </div>

      <form onSubmit={verifyAndSave} className="card stack">
        <h3>Contract Token + Wallet Settlement Setup</h3>
        <input value={wallet} onChange={(e) => onWalletChange(e.target.value)} placeholder="Wallet account address (T...)" />
        <div className="row">
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="Symbol" style={{ maxWidth: 110 }} />
          <input value={decimals} onChange={(e) => setDecimals(e.target.value)} placeholder="Decimals" style={{ maxWidth: 95 }} />
          <input
            value={contractAddr}
            onChange={(e) => setContractAddr(e.target.value)}
            placeholder="Contract token address (defaults to USDT)"
            style={{ flex: 1, minWidth: 180 }}
          />
        </div>
        <button type="submit" disabled={loading}>Check Balance & Save Token</button>
      </form>

      <div className="card stack">
        <h3>Tracked Tokens ({customTokens.length})</h3>
        {customTokens.length === 0 ? (
          <small>Add a contract token address above to verify balance and allowance.</small>
        ) : (
          customTokens.map((t) => (
            <div key={t.address} className="row" style={{ justifyContent: "space-between" }}>
              <div><strong>{t.symbol}</strong> <small>{t.address}</small></div>
              <button
                type="button"
                onClick={() => {
                  setContractAddr(t.address);
                  setSymbol(t.symbol);
                  setDecimals(t.decimals || 6);
                  verifyAndSave();
                }}
              >
                Verify
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
