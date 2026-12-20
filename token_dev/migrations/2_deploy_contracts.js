const FlashUSDT = artifacts.require("FlashUSDT");

module.exports = async function (deployer) {
  const decimals = Number(process.env.FLASHUSDT_DECIMALS || 6);
  const initialTokens = BigInt(process.env.FLASHUSDT_INITIAL_SUPPLY || "1000000");
  const initialSupply = (initialTokens * 10n ** BigInt(decimals)).toString();

  await deployer.deploy(FlashUSDT, initialSupply);
};
