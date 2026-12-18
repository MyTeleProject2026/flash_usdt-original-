const USDT_TRC20_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";

function formatTokenAmount(rawBalance, decimals = 6) {
  const num = Number(rawBalance);
  if (!Number.isFinite(num)) return "0";
  const divisor = Math.pow(10, Number(decimals) || 6);
  return (num / divisor).toFixed(2);
}

export async function getPublicUsdtBalance(publicAddress) {
  const address = String(publicAddress || "").trim();
  if (!address) {
    throw new Error("Public address is required");
  }

  const url = new URL("https://apilist.tronscanapi.com/api/account/tokens");
  url.searchParams.set("address", address);
  url.searchParams.set("start", "0");
  url.searchParams.set("limit", "50");

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`TronScan request failed with status ${response.status}`);
  }

  const payload = await response.json();
  const list = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.trc20token_balances)
      ? payload.trc20token_balances
      : [];

  const usdtToken = list.find((item) => {
    const tokenId = String(item?.tokenId || item?.contractAddress || "").toUpperCase();
    const symbol = String(item?.tokenAbbr || item?.symbol || "").toUpperCase();
    return tokenId === USDT_TRC20_CONTRACT.toUpperCase() || symbol === "USDT";
  });

  const rawBalance = usdtToken?.balance ?? usdtToken?.quantity ?? "0";
  const decimals = usdtToken?.tokenDecimal ?? usdtToken?.decimals ?? 6;
  const formattedUsdt = formatTokenAmount(rawBalance, decimals);

  return {
    address,
    symbol: "USDT",
    contract: USDT_TRC20_CONTRACT,
    rawBalance: String(rawBalance),
    decimals: Number(decimals) || 6,
    usdtBalance: formattedUsdt,
  };
}

export async function getTronScanTransactionStatus(txHash) {
  const hash = String(txHash || "").trim();
  if (!hash) {
    return { confirmed: false, status: "MISSING_TX_HASH", tronscanUrl: "" };
  }
  const tronscanUrl = `https://tronscan.org/#/transaction/${hash}`;
  const url = new URL("https://apilist.tronscanapi.com/api/transaction-info");
  url.searchParams.set("hash", hash);

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    return { confirmed: false, status: `HTTP_${response.status}`, tronscanUrl };
  }

  const data = await response.json();
  const contractRet = data?.contractRet || data?.result || "PENDING";
  const confirmed = Boolean(data?.confirmed) && contractRet === "SUCCESS";

  return {
    confirmed,
    status: confirmed ? "CONFIRMED_SUCCESS" : String(contractRet),
    block: data?.block ?? null,
    tronscanUrl,
    raw: data,
  };
}
