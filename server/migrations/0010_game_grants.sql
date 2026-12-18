-- In-game items an admin gives to a player for one game (for now: the exclusive Battle Pass).
-- The game sees them in GET /api/game/me (perks.battle_pass = true, gifts: ["battle_pass"]).
CREATE TABLE IF NOT EXISTS game_grants (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id     INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  perk        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, game_id, perk)
);
