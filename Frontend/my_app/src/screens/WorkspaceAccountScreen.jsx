import { useState } from "react";
import { callApi } from "../services/apiClient";
import {
  generateWorkspaceBackupBundle,
  validateNetworkAddress,
  verifyMultiNetworkWorkspaceAssets,
} from "../services/workspaceAccountEngine";

export default function WorkspaceAccountScreen({
  workspace,
  wallet,
  authToken,
  customTokens = [],
  fusdtBalance = 0,
  summary,
  onNotify,
  onResult,
}) {
  const [targetQty, setTargetQty] = useState("100");
  const [passphrase, setPassphrase] = useState("");
  const [verification, setVerification] = useState(null);
  const [backup, setBackup] = useState(null);
  const [busy, setBusy] = useState(false);

  const runAutoVerification = async () => {
    setBusy(true);
    try {
      const report = await verifyMultiNetworkWorkspaceAssets({
        walletAddress: wallet,
        tokens: customTokens,
        requestedFusdtAmount: targetQty,
      });
      const apiCheck = await callApi("/api/token/balance", {
        method: "GET",
        query: wallet ? { address: wallet } : null,
      });
      setVerification(report);
      onResult?.({ tab: "workspace-account", action: "auto-verify", report, backend: apiCheck });
      onNotify(
        report.allAssetsSufficient ? "Assets Verified & Sufficient" : "Verification Complete",
        `${report.totalVerifiedUnits} units across ${report.assets.length} token(s)`,
        report.allAssetsSufficient
      );
    } finally {
      setBusy(false);
    }
  };

  const createBackup = async (e) => {
    e.preventDefault();
    const bundle = await generateWorkspaceBackupBundle({
      workspaceName: workspace?.name || "My FUSDT Workspace",
      walletAddress: wallet,
      tokens: customTokens,
      passphrase,
    });
    setBackup(bundle);
    onResult?.({ tab: "workspace-account", action: "backup-generated", fingerprint: bundle.fingerprintSha256 });
    onNotify("Backup Keystore Generated", "Download and store offline", true);
  };

  const downloadKeystore = () => {
    if (!backup) return;
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fusdt-workspace-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tronCheck = validateNetworkAddress("TRON (TRC-20)", wallet);
  const evmCheck = validateNetworkAddress("Ethereum (ERC-20)", wallet);

  return (
    <section className="stack">
      <div className="card stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Workspace Account & Mainnet Verification</h2>
          <button type="button" onClick={runAutoVerification} disabled={busy}>
            {busy ? "Verifying..." : "Auto-Verify Mainnet Assets"}
          </button>
        </div>
        <small>
          Wallet: <code>{wallet || "unset"}</code> · TRON valid: <strong>{String(tronCheck.valid)}</strong> · EVM valid:{" "}
          <strong>{String(evmCheck.valid)}</strong> · FUSDT Ledger: <strong>{Number(fusdtBalance).toLocaleString()}</strong>
        </small>
        <div className="row">
          <input
            value={targetQty}
            onChange={(e) => setTargetQty(e.target.value)}
            placeholder="Target FUSDT quantity (1 = 1 USDT)"
            style={{ maxWidth: 240 }}
          />
          <span className="pill">Auth: {authToken ? "JWT Active" : "Guest"}</span>
          <span className="pill">Routes: {summary?.routes?.length || 0}</span>
        </div>

        {verification && (
          <div className="stack">
            <small>
              Total verified: <strong>{verification.totalVerifiedUnits}</strong> · Sufficient for {targetQty}:{" "}
              <strong className={verification.allAssetsSufficient ? "ok" : "err"}>
                {String(verification.allAssetsSufficient)}
              </strong>
            </small>
            {verification.assets.map((a) => (
              <div key={a.id || a.address} className="row" style={{ justifyContent: "space-between" }}>
                <div>
                  <strong>{a.symbol}</strong> <small>({a.network})</small>
                  <div><small>{a.address}</small></div>
                </div>
                <span className="pill">
                  {a.balanceFormatted || "0.0000"} · {a.sufficientForTarget ? "OK" : "CHECK"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={createBackup} className="card stack">
        <h3>Workspace Backup Keystore & Recovery Bundle</h3>
        <small>
          Generated client-side for workspace recovery. Never paste real Mainnet private keys into web forms or store them in backend databases.
        </small>
        <input
          type="password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          placeholder="Optional backup passphrase"
        />
        <div className="row">
          <button type="submit">Generate Backup Keystore</button>
          {backup && (
            <button type="button" onClick={downloadKeystore}>
              Download JSON Keystore
            </button>
          )}
        </div>
        {backup && (
          <div className="stack">
            <small>Fingerprint: <code>{backup.fingerprintSha256}</code></small>
            <small>Backup Key: <code>{backup.backupKeyHex}</code></small>
            <small>Recovery Phrase Preview: <code>{backup.mnemonicPreview}</code></small>
          </div>
        )}
      </form>
    </section>
  );
}
