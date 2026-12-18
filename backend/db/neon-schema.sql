CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  tron_address TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS balances (
  id BIGSERIAL PRIMARY KEY,
  tron_address TEXT NOT NULL UNIQUE REFERENCES users(tron_address) ON DELETE CASCADE,
  trx_sun BIGINT NOT NULL DEFAULT 0,
  usdt_raw NUMERIC(38, 0) NOT NULL DEFAULT 0,
  fusdt_raw NUMERIC(38, 0) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS allowances (
  id BIGSERIAL PRIMARY KEY,
  owner_address TEXT NOT NULL,
  spender_address TEXT NOT NULL,
  token_symbol TEXT NOT NULL DEFAULT 'fUSDT',
  amount_raw NUMERIC(38, 0) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_address, spender_address, token_symbol)
);

CREATE TABLE IF NOT EXISTS transactions (
  id BIGSERIAL PRIMARY KEY,
  tx_type TEXT NOT NULL,
  from_address TEXT,
  to_address TEXT,
  amount_raw NUMERIC(38, 0) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  tx_hash TEXT,
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_from_address ON transactions(from_address);
CREATE INDEX IF NOT EXISTS idx_transactions_to_address ON transactions(to_address);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at DESC);
