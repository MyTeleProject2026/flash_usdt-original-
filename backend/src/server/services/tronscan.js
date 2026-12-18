const USDT_MAINNET = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";

export async function getTronScanTransactionStatus(txHash) {
  const hash = String(txHash || "").trim();
  const tronscanUrl = hash ? `https://tronscan.org/#/transaction/${hash}` : "";
  if (!hash) return { confirmed: false, status: "MISSING_TX_HASH", tronscanUrl };

  const url = new URL("https://apilist.tronscanapi.com/api/transaction-info");
  url.searchParams.set("hash", hash);

  const res = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!res.ok) return { confirmed: false, status: `HTTP_${res.status}`, tronscanUrl };

  const data = await res.json();
  const contractRet = data?.contractRet || data?.result || "PENDING";
  const confirmed = Boolean(data?.confirmed) && contractRet === "SUCCESS";
  return { confirmed, status: confirmed ? "CONFIRMED_SUCCESS" : String(contractRet), tronscanUrl };
}

export { USDT_MAINNET };
