-- Wallet: a balance in MAD (stored in centimes), topped up with codes, spent on games and subscriptions.
ALTER TABLE users ADD COLUMN wallet_cents INTEGER NOT NULL DEFAULT 0;

-- Value a code adds to the wallet. Codes made before the wallet have 0 and are no longer accepted.
ALTER TABLE promo_codes ADD COLUMN amount_cents INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS wallet_tx (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_cents  INTEGER NOT NULL,          -- + top-up, - purchase
  kind          TEXT NOT NULL,             -- topup | game | subscription | refund
  label         TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_tx(user_id, id);
