const FlashUSDT = artifacts.require("FlashUSDT");

module.exports = async function (deployer) {
  const initialSupply = process.env.FLASHUSDT_INITIAL_SUPPLY || "1000000";

  await deployer.deploy(FlashUSDT, initialSupply);
};
