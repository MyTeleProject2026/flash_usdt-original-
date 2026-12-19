export default function AccountScreen({ wallet, onWalletChange, token, onTokenChange, onSaveToken, summary, onNavigate }) {
  return (
    <section className="stack">
      <div className="card stack">
        <h2>Account</h2>
        <input value={wallet} onChange={(e) => onWalletChange(e.target.value)} placeholder="Address" />
        <input value={token} onChange={(e) => onTokenChange(e.target.value)} placeholder="Bearer token" />
        <div className="row">
          <button type="button" onClick={onSaveToken}>Save Token</button>
          <button type="button" onClick={() => onNavigate("home")}>Home</button>
          <button type="button" onClick={() => onNavigate("explorer")}>Explorer</button>
        </div>
      </div>
      <div className="card stack">
        <h3>Archived Summary</h3>
        <small>Backend: {summary.backendUrl}</small>
        <small>Routes: {summary.routes.length} · Modules: {summary.modules.length} · Contracts: {summary.contracts.length}</small>
        {(summary.integrations || []).length > 0 && <small>Integrations: {summary.integrations.join(", ")}</small>}
      </div>
    </section>
  );
}
