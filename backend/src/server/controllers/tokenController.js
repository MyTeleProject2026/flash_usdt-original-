import TronWeb from 'tronweb';
import FlashUSDT from '../utils/FlashUSDT.js';
import User from '../models/User.js';

const USDT_CONTRACT_ADDRESS =
  process.env.USDT_CONTRACT_ADDRESS || 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const USDT_DECIMALS = 6;
const TRON_FULL_HOST = process.env.TRON_FULL_HOST || 'https://api.trongrid.io';

const defaultTronWeb = new TronWeb({
  fullHost: TRON_FULL_HOST,
  ...(process.env.TRON_PRIVATE_KEY ? { privateKey: process.env.TRON_PRIVATE_KEY } : {}),
});

function createSignerTronWeb(privateKey) {
  const key = (privateKey || process.env.TRON_PRIVATE_KEY || '').trim();
  if (!key) return null;
  return new TronWeb({
    fullHost: TRON_FULL_HOST,
    privateKey: key,
  });
}

function toRawUnits(amount, decimals = USDT_DECIMALS) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Amount must be a positive number');
  }
  const factor = 10 ** Number(decimals);
  return Math.round(num * factor).toString();
}

function fromRawUnits(rawValue, decimals = USDT_DECIMALS) {
  const rawStr =
    typeof rawValue === 'object' && rawValue !== null && typeof rawValue.toString === 'function'
      ? rawValue.toString()
      : String(rawValue ?? '0');
  const num = Number(rawStr);
  if (!Number.isFinite(num)) return '0.000000';
  return (num / 10 ** Number(decimals)).toFixed(6);
}

async function getUsdtContract(signerPrivateKey = '') {
  const tw = createSignerTronWeb(signerPrivateKey) || defaultTronWeb;
  if (FlashUSDT && FlashUSDT.methods && FlashUSDT.address) {
    return FlashUSDT;
  }
  return await tw.contract().at(USDT_CONTRACT_ADDRESS);
}

async function recordTransactionEntry({ fromAddress, toAddress, amount, txHash }) {
  const cleanFrom = (fromAddress || '').trim();
  const cleanTo = (toAddress || '').trim();
  const now = Date.now();

  if (cleanFrom) {
    const sender = await User.findOne({ address: cleanFrom });
    if (sender) {
      sender.transactions = sender.transactions || [];
      sender.transactions.push({
        transactionType: 'send',
        address: cleanTo,
        amount: String(amount),
        txHash: txHash || '',
        timestamp: now,
      });
      await sender.save();
    }
  }

  if (cleanTo) {
    const receiver = await User.findOne({ address: cleanTo });
    if (receiver) {
      receiver.transactions = receiver.transactions || [];
      receiver.transactions.push({
        transactionType: 'receive',
        address: cleanFrom,
        amount: String(amount),
        txHash: txHash || '',
        timestamp: now,
      });
      await receiver.save();
    }
  }
}

export const getBalance = async (req, res) => {
  try {
    const address = (req.body?.address || req.query?.address || '').trim();
    if (!address) {
      return res.status(400).json({ message: 'address is undefined' });
    }
    if (!defaultTronWeb.isAddress(address)) {
      return res.status(400).json({ message: 'Invalid TRON wallet address' });
    }

    const contract = await getUsdtContract();
    const rawBalance = await contract.methods.balanceOf(address).call();
    const balance = fromRawUnits(rawBalance, USDT_DECIMALS);

    return res.status(200).json({
      address,
      token: 'USDT',
      contract: USDT_CONTRACT_ADDRESS,
      balance,
      rawBalance: rawBalance?.toString?.() ?? String(rawBalance),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const transfer = async (req, res) => {
  try {
    const { to, amount, address, privateKey } = req.body || {};
    const fromAddr = (address || '').trim();
    const toAddr = (to || '').trim();

    if (!fromAddr || !toAddr || amount === undefined || amount === null || String(amount).trim() === '') {
      return res.status(400).json({ message: 'address, to, and amount are required' });
    }
    if (!defaultTronWeb.isAddress(fromAddr) || !defaultTronWeb.isAddress(toAddr)) {
      return res.status(400).json({ message: 'Invalid TRON sender or recipient address' });
    }

    const signerTw = createSignerTronWeb(privateKey);
    if (!signerTw) {
      return res.status(400).json({ message: 'privateKey or TRON_PRIVATE_KEY is required to sign transfer' });
    }

    const rawAmount = toRawUnits(amount, USDT_DECIMALS);
    const contract = await signerTw.contract().at(USDT_CONTRACT_ADDRESS);
    const txResult = await contract.methods.transfer(toAddr, rawAmount).send({
      from: fromAddr,
      feeLimit: 100_000_000,
      callValue: 0,
    });

    const txHash = typeof txResult === 'string' ? txResult : txResult?.txid || txResult?.transaction?.txID || '';

    await recordTransactionEntry({
      fromAddress: fromAddr,
      toAddress: toAddr,
      amount,
      txHash,
    });

    return res.status(200).json({
      message: 'USDT transfer broadcasted and deposit/transaction recorded',
      token: 'USDT',
      from: fromAddr,
      to: toAddr,
      amount: String(amount),
      txHash,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const mint = async (req, res) => {
  try {
    const { amount, address, privateKey } = req.body || {};
    if (!amount || !address || !privateKey) {
      return res.status(400).json({ message: 'bad request' });
    }
    if (!defaultTronWeb.isAddress(address)) {
      return res.status(400).json({ message: 'Invalid TRON address' });
    }

    const signerTw = createSignerTronWeb(privateKey);
    const contract = await signerTw.contract().at(USDT_CONTRACT_ADDRESS);
    if (typeof contract.methods?.mint !== 'function') {
      return res.status(400).json({
        message: 'On-chain USDT contract does not expose a public mint() method; use transfer() for real USDT',
      });
    }

    const rawAmount = toRawUnits(amount, USDT_DECIMALS);
    const txResult = await contract.methods.mint(address, rawAmount).send({
      from: address,
      feeLimit: 100_000_000,
      callValue: 0,
    });

    return res.status(200).json({
      message: 'Tokens minted successfully',
      txHash: typeof txResult === 'string' ? txResult : txResult?.txid || '',
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const burn = async (req, res) => {
  try {
    const { amount, address, privateKey } = req.body || {};
    if (!amount || !address || !privateKey) {
      return res.status(400).json({ message: 'bad request' });
    }
    if (!defaultTronWeb.isAddress(address)) {
      return res.status(400).json({ message: 'Invalid TRON address' });
    }

    const signerTw = createSignerTronWeb(privateKey);
    const contract = await signerTw.contract().at(USDT_CONTRACT_ADDRESS);
    if (typeof contract.methods?.burn !== 'function') {
      return res.status(400).json({
        message: 'On-chain USDT contract does not expose a public burn() method; use transfer() for real USDT',
      });
    }

    const rawAmount = toRawUnits(amount, USDT_DECIMALS);
    const txResult = await contract.methods.burn(rawAmount).send({
      from: address,
      feeLimit: 100_000_000,
      callValue: 0,
    });

    return res.status(200).json({
      message: 'Tokens burned successfully',
      txHash: typeof txResult === 'string' ? txResult : txResult?.txid || '',
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getAllowance = async (req, res) => {
  try {
    const owner = (req.query?.owner || req.body?.owner || '').trim();
    const spender = (req.query?.spender || req.body?.spender || '').trim();
    if (!owner || !spender) {
      return res.status(400).json({ message: 'owner and spender are required' });
    }
    if (!defaultTronWeb.isAddress(owner) || !defaultTronWeb.isAddress(spender)) {
      return res.status(400).json({ message: 'Invalid owner or spender TRON address' });
    }

    const contract = await getUsdtContract();
    const rawAllowance = await contract.methods.allowance(owner, spender).call();
    const allowance = fromRawUnits(rawAllowance, USDT_DECIMALS);

    return res.status(200).json({
      owner,
      spender,
      token: 'USDT',
      allowance,
      rawAllowance: rawAllowance?.toString?.() ?? String(rawAllowance),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const approve = async (req, res) => {
  try {
    const { spender, amount, address, privateKey } = req.body || {};
    if (!spender || !amount || !address || !privateKey) {
      return res.status(400).json({ message: 'bad request' });
    }
    if (!defaultTronWeb.isAddress(spender) || !defaultTronWeb.isAddress(address)) {
      return res.status(400).json({ message: 'Invalid spender or owner TRON address' });
    }

    const signerTw = createSignerTronWeb(privateKey);
    const contract = await signerTw.contract().at(USDT_CONTRACT_ADDRESS);
    const rawAmount = toRawUnits(amount, USDT_DECIMALS);
    const txResult = await contract.methods.approve(spender, rawAmount).send({
      from: address,
      feeLimit: 100_000_000,
      callValue: 0,
    });

    return res.status(200).json({
      message: 'Approval set successfully',
      spender,
      amount: String(amount),
      txHash: typeof txResult === 'string' ? txResult : txResult?.txid || '',
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const transferFrom = async (req, res) => {
  try {
    const { from, to, amount, address, privateKey } = req.body || {};
    const fromAddr = (from || '').trim();
    const toAddr = (to || '').trim();
    const spenderAddr = (address || '').trim();

    if (!fromAddr || !toAddr || !amount || !spenderAddr || !privateKey) {
      return res.status(400).json({ message: 'from, to, amount, address, and privateKey are required' });
    }
    if (
      !defaultTronWeb.isAddress(fromAddr) ||
      !defaultTronWeb.isAddress(toAddr) ||
      !defaultTronWeb.isAddress(spenderAddr)
    ) {
      return res.status(400).json({ message: 'Invalid TRON address in transferFrom' });
    }

    const signerTw = createSignerTronWeb(privateKey);
    const contract = await signerTw.contract().at(USDT_CONTRACT_ADDRESS);
    const rawAmount = toRawUnits(amount, USDT_DECIMALS);
    const txResult = await contract.methods.transferFrom(fromAddr, toAddr, rawAmount).send({
      from: spenderAddr,
      feeLimit: 100_000_000,
      callValue: 0,
    });

    const txHash = typeof txResult === 'string' ? txResult : txResult?.txid || txResult?.transaction?.txID || '';

    await recordTransactionEntry({
      fromAddress: fromAddr,
      toAddress: toAddr,
      amount,
      txHash,
    });

    return res.status(200).json({
      message: 'Token transferred successfully using transferFrom',
      from: fromAddr,
      to: toAddr,
      amount: String(amount),
      txHash,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
