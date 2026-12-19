import { useAutoCapabilities } from "../../hooks/useAutoCapabilities";

export default function CapabilityPanel() {
  const { manifest, canCall } = useAutoCapabilities();
  return (
    <section className="card stack">
      <h3>Auto-Detected Backend Capabilities</h3>
      <p>{manifest.contractName} · {manifest.routes.length} routes · {manifest.handlers.length} handlers</p>
      {manifest.integrations.length > 0 && <small>Integrations: {manifest.integrations.join(", ")}</small>}
      <ul>
        {manifest.routes.map((r) => {
          const p = canCall(r);
          return <li key={r}><code>{r}</code> — {p.status} {p.allowed ? "(ready)" : "(gated)"}</li>;
        })}
      </ul>
    </section>
  );
}
