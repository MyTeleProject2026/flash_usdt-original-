import fs from 'fs';
import path from 'path';

// --- Existing middleware placeholder (currently empty in repo) ---

// --- Additive helper source codes for FlashUSDT / Render runtime ---

const FLASH_USDT_DECIMALS = 6;

export const toFlashUsdtBaseUnits = (amount) => {
  const str = String(amount ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(str)) {
    throw new Error('Invalid token amount');
  }
  const [whole, frac = ''] = str.split('.');
  return BigInt(whole + frac.padEnd(FLASH_USDT_DECIMALS, '0').slice(0, FLASH_USDT_DECIMALS)).toString();
};

export const resolveTronWebConstructor = (tronwebMod) =>
  tronwebMod?.TronWeb || tronwebMod?.default || tronwebMod || null;

export const resolveFlashUsdtArtifactPath = (baseDir = process.cwd()) => {
  const candidates = [
    path.resolve(baseDir, 'token_dev/build/contracts/FlashUSDT.json'),
    path.resolve(baseDir, '../token_dev/build/contracts/FlashUSDT.json'),
    path.resolve(baseDir, '../../token_dev/build/contracts/FlashUSDT.json'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
};

export const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

export const errorHandler = (err, req, res, next) => {
  const statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  res.status(statusCode).json({
    message: err?.message || 'Internal Server Error',
    code: err?.code || undefined,
    stack: process.env.NODE_ENV === 'production' ? undefined : err?.stack,
  });
};

export const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export default errorHandler;
