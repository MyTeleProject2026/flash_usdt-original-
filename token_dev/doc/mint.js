const TronWeb = require("tronweb");
const config = require("../tronbox-config.js");

async function mintTokens({ network = "shasta", contractAddress, account, amount }) {
  const net = config.networks[network];
  if (!net) {
    throw new Error(`Network not found in tronbox-config.js: ${network}`);
  }

  if (!contractAddress || !account || amount === undefined || amount === null) {
    throw new Error("Missing required parameters: contractAddress, account, amount");
  }

  const tronWeb = new TronWeb({
    fullHost: net.fullHost,
    privateKey: net.privateKey
  });

  const contract = await tronWeb.contract().at(contractAddress);
  const txId = await contract.mint(account, amount).send({
    feeLimit: net.feeLimit
  });

  return txId;
}

if (require.main === module) {
  const network = process.env.NETWORK || "shasta";
  const contractAddress = process.env.CONTRACT_ADDRESS;
  const account = process.env.ACCOUNT;
  const amount = process.env.AMOUNT;

  mintTokens({ network, contractAddress, account, amount })
    .then((txId) => {
      console.log("Transaction ID:", txId);
    })
    .catch((err) => {
      console.error("Mint failed:", err);
      process.exit(1);
    });
}

module.exports = { mintTokens };
