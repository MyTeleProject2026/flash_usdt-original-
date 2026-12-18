import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import TronWeb from 'tronweb';
import User from '../models/User.js';
import asyncHandler from 'express-async-handler';

const TronWebCtor = TronWeb && TronWeb.default ? TronWeb.default : TronWeb;

function createTronAccount() {
  const tw = new TronWebCtor({
    fullHost: (process.env.TRON_FULL_HOST || 'https://api.trongrid.io').trim(),
  });
  if (typeof tw.createAccount === 'function') {
    return tw.createAccount();
  }
  return null;
}

export const register = asyncHandler(async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const account = await createTronAccount();
    const address =
      account?.address?.base58 ||
      account?.base58 ||
      (typeof account?.address === 'string' ? account.address : '') ||
      '';
    const privateKey = account?.privateKey || '';

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      address,
      privateKey,
    });

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);
    res.status(201).json({
      token,
      user: { userId: user.id, address: user.address, privateKey: user.privateKey },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export const login = asyncHandler(async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);
    res.status(200).json({
      token,
      user: { userId: user.id, address: user.address, privateKey: user.privateKey },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});
