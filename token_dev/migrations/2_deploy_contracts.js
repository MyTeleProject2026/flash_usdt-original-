const FlashUSDT = artifacts.require("FlashUSDT");

module.exports = function (deployer) {
  const initialSupply = 1000000; // 1,000,000 fUSDT (multiplied by 10^6 decimals in constructor)
  deployer.deploy(FlashUSDT, initialSupply);
};
