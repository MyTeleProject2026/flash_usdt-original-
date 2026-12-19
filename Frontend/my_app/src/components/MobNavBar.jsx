export default function MobNavBar({ tab, onSelect, unread = 0 }) {
  const items = [
    ["home", "Home"],
    ["mint-burn", "Mint/Burn"],
    ["transactions", "Tx"],
    ["workspace-account", "Vault"],
    ["account", "Account"],
  ];
  return (
    <nav className="mob-nav" aria-label="Primary">
      {items.map(([id, label]) => (
        <button
          key={id}
          type="button"
          className={tab === id ? "active" : ""}
          onClick={() => onSelect(id)}
        >
          <span>{label}</span>
          {id === "account" && unread > 0 && <span className="badge">{unread}</span>}
        </button>
      ))}
    </nav>
  );
}
