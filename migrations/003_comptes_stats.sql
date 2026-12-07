-- Comptes clients, suppression des pronostics autorisée, statistiques de visites

DROP TRIGGER IF EXISTS tips_no_delete ON tips;
DROP FUNCTION IF EXISTS protect_published_tips();

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

ALTER TABLE purchases ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS purchases_user_idx ON purchases (user_id, status);

CREATE TABLE IF NOT EXISTS visits (
  id BIGSERIAL PRIMARY KEY,
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  day DATE NOT NULL,
  path TEXT NOT NULL,
  visitor TEXT NOT NULL,
  country TEXT,
  referrer TEXT,
  device TEXT,
  lang TEXT
);
CREATE INDEX IF NOT EXISTS visits_day_idx ON visits (day);
