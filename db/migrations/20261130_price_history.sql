-- Price tracking: one point per store per day. The daily sync script appends
-- today's price; this migration creates the table, indexes, and a first point
-- for every price currently in the catalog so charts have a starting date.

CREATE TABLE IF NOT EXISTS price_history (
  game_id       TEXT NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  platform_id   INTEGER NOT NULL REFERENCES platforms (id),
  price         REAL,
  regular_price REAL,
  currency      TEXT NOT NULL DEFAULT 'USD',
  on_sale       INTEGER NOT NULL DEFAULT 0,
  recorded_at   TEXT NOT NULL,                 -- YYYY-MM-DD
  PRIMARY KEY (game_id, platform_id, recorded_at)
);

CREATE INDEX IF NOT EXISTS idx_history_game_date
  ON price_history (game_id, recorded_at);

INSERT OR IGNORE INTO price_history (
  game_id,
  platform_id,
  price,
  regular_price,
  currency,
  on_sale,
  recorded_at
)
SELECT
  game_id,
  platform_id,
  price,
  regular_price,
  currency,
  on_sale,
  COALESCE(date(updated_at), date('now'))
FROM game_prices
WHERE price IS NOT NULL;
