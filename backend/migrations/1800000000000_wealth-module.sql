-- Wealth & Expense Manager: migrazione SOLO additiva (nessun DROP / ALTER distruttivo).

-- ===== Conti: tipo (liquidità vs investimento) =====
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS kind VARCHAR(16) NOT NULL DEFAULT 'liquidity';
UPDATE accounts SET kind = 'investment' WHERE lower(name) IN ('investimenti', 'kraken');

-- ===== Transazioni: stato AI + revisione =====
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS raw_description TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS ai_status VARCHAR(16) NOT NULL DEFAULT 'skipped';
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS ai_processed_at TIMESTAMPTZ;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS ai_error TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS review_status VARCHAR(16);
DO $$ BEGIN
  ALTER TABLE transactions ADD CONSTRAINT transactions_ai_status_chk
    CHECK (ai_status IN ('pending','completed','failed','skipped'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE transactions ADD CONSTRAINT transactions_review_status_chk
    CHECK (review_status IS NULL OR review_status IN ('pending_review','reviewed'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS idx_transactions_ai_status ON transactions(ai_status, transaction_date DESC)
  WHERE ai_status IN ('pending','failed');
CREATE INDEX IF NOT EXISTS idx_transactions_review ON transactions(user_id) WHERE review_status = 'pending_review';

-- ===== Tag =====
CREATE TABLE IF NOT EXISTS tags (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, name)
);
CREATE TABLE IF NOT EXISTS transaction_tags (
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (transaction_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_transaction_tags_tag ON transaction_tags(tag_id);

-- ===== Cache esercenti =====
CREATE TABLE IF NOT EXISTS merchant_rules (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  raw_key TEXT NOT NULL,
  merchant_name VARCHAR(255) NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  tag_ids INTEGER[] NOT NULL DEFAULT '{}',
  hits INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, raw_key)
);

-- ===== Impostazioni chiave/valore =====
CREATE TABLE IF NOT EXISTS app_settings (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key VARCHAR(64) NOT NULL,
  value TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, key)
);

-- ===== Investimenti =====
CREATE TABLE IF NOT EXISTS holdings (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  isin VARCHAR(12) NOT NULL,
  ticker VARCHAR(20) NOT NULL,
  name VARCHAR(255) NOT NULL,
  quantity NUMERIC(18,6) NOT NULL DEFAULT 0,
  avg_cost NUMERIC(18,6) NOT NULL DEFAULT 0,
  cost_basis NUMERIC(15,2) NOT NULL DEFAULT 0,
  quantity_confirmed BOOLEAN NOT NULL DEFAULT false,
  last_price NUMERIC(18,6),
  last_price_at TIMESTAMPTZ,
  broker VARCHAR(32) NOT NULL DEFAULT 'fineco',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, isin)
);
CREATE TABLE IF NOT EXISTS price_history (
  holding_id INTEGER NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
  price_date DATE NOT NULL,
  price NUMERIC(18,6) NOT NULL,
  PRIMARY KEY (holding_id, price_date)
);
CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  liquidity NUMERIC(15,2) NOT NULL DEFAULT 0,
  fineco_value NUMERIC(15,2) NOT NULL DEFAULT 0,
  kraken_value NUMERIC(15,2) NOT NULL DEFAULT 0,
  receivables NUMERIC(15,2) NOT NULL DEFAULT 0,
  net_invested NUMERIC(15,2) NOT NULL DEFAULT 0,
  market_value NUMERIC(15,2) NOT NULL DEFAULT 0,
  net_worth NUMERIC(15,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, snapshot_date)
);
CREATE TABLE IF NOT EXISTS kraken_snapshots (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  equity_usd NUMERIC(15,2),
  fx_rate NUMERIC(12,6),
  equity_eur NUMERIC(15,2) NOT NULL,
  net_deposits_eur NUMERIC(15,2) NOT NULL DEFAULT 0,
  bot_pnl_eur NUMERIC(15,2) NOT NULL DEFAULT 0,
  raw JSONB,
  PRIMARY KEY (user_id, snapshot_date)
);

-- ===== Spese ricorrenti =====
CREATE TABLE IF NOT EXISTS recurring_expenses (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  amount NUMERIC(15,2) NOT NULL,
  frequency VARCHAR(16) NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly','quarterly','yearly')),
  day_of_month SMALLINT NOT NULL DEFAULT 1 CHECK (day_of_month BETWEEN 1 AND 31),
  start_month SMALLINT NOT NULL DEFAULT 1 CHECK (start_month BETWEEN 1 AND 12),
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ===== Seed ETF Fineco Advice Plus (per ogni utente esistente) =====
INSERT INTO holdings (user_id, isin, ticker, name, quantity, avg_cost, cost_basis, quantity_confirmed, broker)
SELECT u.id, v.isin, v.ticker, v.name, v.qty, round(v.cost / v.qty, 6), v.cost, false, 'fineco'
FROM users u CROSS JOIN (VALUES
  ('IE00B5BMR087','CSSPX.MI','iShares Core S&P 500 UCITS ETF',6::numeric,2431.80::numeric),
  ('IE00B4L5Y983','SWDA.MI','iShares Core MSCI World UCITS ETF',28,2099.14),
  ('IE00BJGWQN72','WCLD.MI','WisdomTree Cloud Computing UCITS ETF',50,1847.92),
  ('LU0908500753','MEUD.MI','Amundi IS Core Stoxx Europe 600 UCITS ETF',10,2043.52),
  ('IE00BTJRMP35','XMME.MI','Xtrackers MSCI Emerging Markets UCITS ETF',84,4570.70),
  ('IE00BGV5VN51','XAIX.MI','Xtrackers Artificial Intelligence and Big Data UCITS ETF',19,2407.59)
) AS v(isin, ticker, name, qty, cost)
ON CONFLICT (user_id, isin) DO NOTHING;

-- Impostazioni iniziali: capitale Fineco 15.842,23 (costi base ETF 15.400,67 + liquidità residua 441,56)
INSERT INTO app_settings (user_id, key, value)
SELECT u.id, s.key, s.value FROM users u CROSS JOIN (VALUES
  ('fineco_base_capital','15842.23'),
  ('fineco_cash_residual','441.56'),
  ('fineco_base_date','2023-01-01'),
  ('kraken_initial_capital_adjust','0'),
  ('ai_lookback_days','30')
) AS s(key, value)
ON CONFLICT DO NOTHING;

CREATE TRIGGER update_holdings_updated_at BEFORE UPDATE ON holdings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_recurring_updated_at BEFORE UPDATE ON recurring_expenses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_merchant_rules_updated_at BEFORE UPDATE ON merchant_rules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
