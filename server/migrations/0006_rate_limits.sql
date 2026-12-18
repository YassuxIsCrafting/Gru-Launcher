-- Attempt counters (login, password reset, promo codes...). key = "<action>:<email | ip | user id>".
CREATE TABLE IF NOT EXISTS rate_limits (
  key       TEXT PRIMARY KEY,
  count     INTEGER NOT NULL,
  reset_at  TEXT NOT NULL
);
