-- Subscription plans: Diamant, Gold, Essentiel, billed every 1, 3 or 12 months.
ALTER TABLE subscriptions ADD COLUMN period_months INTEGER NOT NULL DEFAULT 1;

-- Essentiel members pick up to 3 games to play for free while subscribed.
CREATE TABLE IF NOT EXISTS subscription_claims (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id    INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, game_id)
);
