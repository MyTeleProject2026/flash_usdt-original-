// Inside CatalogExplorerScreen.jsx (ABI tab state)
const [customAddress, setCustomAddress] = useState("");
const [networkKey, setNetworkKey] = useState("auto");

// Render above the ABI function cards:
<div className="card stack">
  <div className="row">
    <input
      value={customAddress}
      onChange={(e) => setCustomAddress(e.target.value)}
      placeholder="Custom published contract address (T...)"
      style={{ flex: 1, minWidth: 220 }}
    />
    <select value={networkKey} onChange={(e) => setNetworkKey(e.target.value)}>
      <option value="auto">auto</option>
      <option value="tron">tron</option>
      <option value="728126428">728126428</option>
      <option value="mainnet">mainnet</option>
      <option value="1">1</option>
    </select>
  </div>
</div>;
