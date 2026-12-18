import { useAutoCapabilities } from "../../hooks/useAutoCapabilities";
export default function CapabilityPanel(){
  const{manifest,canCall}=useAutoCapabilities();
  return(<section style={{padding:16,border:"1px solid #333",borderRadius:12}}><h3>Auto-Detected Backend Capabilities</h3><p>Contract: {manifest.contractName} · Routes: {manifest.routes.length} · Handlers: {manifest.handlers.length}</p><ul>{manifest.routes.map(r=>{const p=canCall(r);return(<li key={r}><code>{r}</code> — status {p.status} {p.allowed?"(ready)":"(gated)"}</li>);})}</ul></section>);
}
