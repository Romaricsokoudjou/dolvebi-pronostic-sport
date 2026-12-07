-- Dolvebi Pronostic Sport : schéma initial

CREATE TABLE IF NOT EXISTS tips (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('free','vip')),
  tip_date DATE NOT NULL,
  publish_at TIMESTAMPTZ NOT NULL,
  title TEXT,
  analysis TEXT,
  total_odds NUMERIC(10,2) NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','won','lost','void')),
  is_published BOOLEAN NOT NULL DEFAULT false,
  author TEXT NOT NULL DEFAULT 'admin',
  price_usd NUMERIC(10,2) NOT NULL DEFAULT 2,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tips_date_idx ON tips (tip_date DESC, kind);

CREATE TABLE IF NOT EXISTS selections (
  id SERIAL PRIMARY KEY,
  tip_id INTEGER NOT NULL REFERENCES tips(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  sport TEXT NOT NULL DEFAULT 'football',
  competition TEXT NOT NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  kickoff TIMESTAMPTZ NOT NULL,
  market TEXT NOT NULL,
  pick TEXT NOT NULL,
  odds NUMERIC(8,2) NOT NULL,
  result TEXT NOT NULL DEFAULT 'pending' CHECK (result IN ('pending','won','lost','void'))
);
CREATE INDEX IF NOT EXISTS selections_tip_idx ON selections (tip_id, position);

CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tip_id INTEGER NOT NULL REFERENCES tips(id),
  email TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT,
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed')),
  access_token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS purchases_tip_idx ON purchases (tip_id, status);

-- Historique permanent : un pronostic publié ne peut pas être supprimé.
CREATE OR REPLACE FUNCTION protect_published_tips() RETURNS trigger AS $$
BEGIN
  IF OLD.is_published THEN
    RAISE EXCEPTION 'Un pronostic publie ne peut pas etre supprime (historique permanent)';
  END IF;
  RETURN OLD;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tips_no_delete ON tips;
CREATE TRIGGER tips_no_delete BEFORE DELETE ON tips FOR EACH ROW EXECUTE FUNCTION protect_published_tips();

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('vip_min_odds','30'), ('free_min_odds','5'), ('vip_price_usd','2')
ON CONFLICT (key) DO NOTHING;
