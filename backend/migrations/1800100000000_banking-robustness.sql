-- Banking sync robustness: tombstones, split matches, PayPal funding links.

-- 1) Entries the user deleted must not be re-imported by the 30-day lookback.
CREATE TABLE IF NOT EXISTS banking_ignored_entries (
    user_id UUID NOT NULL,
    banking_entry_reference TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, banking_entry_reference)
);

CREATE OR REPLACE FUNCTION remember_deleted_banking_entries() RETURNS trigger AS $$
BEGIN
  -- Sources re-pointed to another transaction (merges) are no longer attached to OLD.id.
  INSERT INTO banking_ignored_entries (user_id, banking_entry_reference)
  SELECT OLD.user_id, s.banking_entry_reference
  FROM banking_transaction_sources s WHERE s.transaction_id = OLD.id
  ON CONFLICT DO NOTHING;
  IF OLD.banking_entry_reference IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM banking_transaction_sources s
    WHERE s.banking_account_uid = OLD.banking_account_uid
      AND s.banking_entry_reference = OLD.banking_entry_reference
      AND s.transaction_id <> OLD.id
  ) THEN
    INSERT INTO banking_ignored_entries (user_id, banking_entry_reference)
    VALUES (OLD.user_id, OLD.banking_entry_reference) ON CONFLICT DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_remember_deleted_banking_entries ON transactions;
CREATE TRIGGER trg_remember_deleted_banking_entries
  BEFORE DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION remember_deleted_banking_entries();

-- 2) One bank movement covering several manual entries (e.g. 12.00 = 8.00 + 4.00 loan repayments).
CREATE TABLE IF NOT EXISTS banking_entry_parts (
    banking_account_uid UUID NOT NULL,
    banking_entry_reference TEXT NOT NULL,
    transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (banking_account_uid, banking_entry_reference, transaction_id)
);
CREATE INDEX IF NOT EXISTS idx_banking_entry_parts_tx ON banking_entry_parts(transaction_id);

-- 3) PayPal purchase paid partly with balance and partly with a card: the two rows belong together.
CREATE TABLE IF NOT EXISTS banking_paypal_funding (
    card_transaction_id INTEGER PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
    paypal_transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4) Connections the user removed or that were replaced are dead rows: drop them.
DELETE FROM banking_sessions WHERE status IN ('revoked', 'replaced');
