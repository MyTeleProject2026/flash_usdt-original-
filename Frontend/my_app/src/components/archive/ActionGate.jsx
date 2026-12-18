import { useBackendPolicy } from "../../hooks/useBackendPolicy";
export default function ActionGate({ endpoint, requiresAuth = false, label = "Action", children }) {
  const { getPolicy } = useBackendPolicy();
  const policy = getPolicy(endpoint, requiresAuth);
  if (!policy.allowed) return (<div className="archive-card" style={{ borderStyle: "dashed" }}><strong>{label} gated by backend policy</strong><small className="archive-mono">{endpoint} · reachable={String(policy.reachable)} · status={policy.status} · auth={String(policy.hasToken)}</small></div>);
  return children;
}