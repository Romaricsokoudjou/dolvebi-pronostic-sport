-- Passage du VIP en abonnement mensuel (30 USD pour 30 jours d'accès à tous les VIP)
ALTER TABLE purchases ALTER COLUMN tip_id DROP NOT NULL;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS days INTEGER NOT NULL DEFAULT 30;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS purchases_token_idx ON purchases (access_token);
INSERT INTO settings (key, value) VALUES ('vip_price_usd','30'), ('vip_period_days','30'), ('vip_min_odds','0')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
