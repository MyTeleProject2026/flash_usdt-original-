export default function NotificationCenter({ items = [], onClear }) {
  if (!items.length) return null;
  const latest = items[0];
  return (
    <div className="toast-bar">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong className={latest.ok === false ? "err" : "ok"}>{latest.title}</strong>
        <button type="button" onClick={onClear}>Clear ({items.length})</button>
      </div>
      <small>{latest.detail}</small>
    </div>
  );
}
