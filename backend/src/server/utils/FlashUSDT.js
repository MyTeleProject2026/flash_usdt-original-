export async function getFlashUsdtContract(signerPrivateKey, contractAddress) {
  const rawAddress = (contractAddress || DEFAULT_CONTRACT_ADDRESS || "").trim();
  const address =
    rawAddress && TronWeb.isAddress(rawAddress)
      ? rawAddress.startsWith("T")
        ? rawAddress
        : tronWeb.address.fromHex(rawAddress)
      : "";

  if (!address) {
    throw new Error(
      "Missing or invalid FLASHUSDT_CONTRACT_ADDRESS (or TRON_CONTRACT_ADDRESS)"
    );
  }

  const abi = getCachedAbi();
  const client = signerPrivateKey
    ? createTronWebClient(signerPrivateKey)
    : tronWeb;

  return client.contract(abi, address);
}
