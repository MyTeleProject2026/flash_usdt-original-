const FlashUSDT = artifacts.require("FlashUSDT");

module.exports = function (deployer) {
  const initialSupply = 1000000;
  deployer.deploy(FlashUSDT, initialSupply);
};
