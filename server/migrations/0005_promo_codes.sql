-- Every paid purchase (game or subscription) needs a promo code created by an admin.
CREATE TABLE IF NOT EXISTS promo_codes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  -- 'all' | 'games' | 'plans' | 'game' (target = game slug) | 'plan' (target = plan id)
  scope       TEXT NOT NULL DEFAULT 'all',
  target      TEXT,
  max_uses    INTEGER NOT NULL DEFAULT 1, -- 0 = unlimited
  uses        INTEGER NOT NULL DEFAULT 0,
  expires_at  TEXT,
  note        TEXT NOT NULL DEFAULT '',
  disabled    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Who used which code, for what. Kept when a code is deleted.
CREATE TABLE IF NOT EXISTS promo_redemptions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code_id     INTEGER REFERENCES promo_codes(id) ON DELETE SET NULL,
  code        TEXT NOT NULL,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  item        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_redemptions_code ON promo_redemptions(code_id);
