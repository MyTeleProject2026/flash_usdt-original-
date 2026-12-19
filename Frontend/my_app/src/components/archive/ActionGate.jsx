import { useBackendPolicy } from "../../hooks/useBackendPolicy";

export default function ActionGate({ endpoint, requiresAuth = false, label = "Action", children }) {
  const { getPolicy } = useBackendPolicy();
  const policy = getPolicy(endpoint, requiresAuth);
  if (!policy.allowed) {
    return (
      <div className="card" style={{ borderStyle: "dashed" }}>
        <strong>{label} gated</strong>
        <small>{endpoint} · auth={String(policy.hasToken)}</small>
      </div>
    );
  }
  return children;
}
