-- Wiki content: official media, system requirements, long descriptions and
-- Wikipedia overviews for every game.

ALTER TABLE games ADD COLUMN steam_app_id INTEGER;
ALTER TABLE games ADD COLUMN screenshots TEXT;
ALTER TABLE games ADD COLUMN videos TEXT;
ALTER TABLE games ADD COLUMN requirements TEXT;
ALTER TABLE games ADD COLUMN languages TEXT;
ALTER TABLE games ADD COLUMN description_sections TEXT;
ALTER TABLE games ADD COLUMN wiki TEXT;
ALTER TABLE games ADD COLUMN recommendations INTEGER;
ALTER TABLE games ADD COLUMN achievements INTEGER;
