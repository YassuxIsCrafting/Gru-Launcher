-- Profile cosmetics (ids from the catalogue in src/index.ts; some are Diamant-only).
ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN banner TEXT NOT NULL DEFAULT '';

-- "Offres membres": news only subscribers can see.
ALTER TABLE news ADD COLUMN members_only INTEGER NOT NULL DEFAULT 0;

-- Short-lived tokens the launcher hands to a game when it starts it. They can only read
-- the player's perks for that game (GET /api/game/me), nothing else on the account.
CREATE TABLE IF NOT EXISTS game_sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id     INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);
