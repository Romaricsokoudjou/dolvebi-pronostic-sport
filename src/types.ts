export type Env = {
  DATABASE_URL: string;
  ADMIN_PASSWORD?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
  SESSION_SECRET: string;
  API_TOKEN?: string;
  NOTCHPAY_PUBLIC_KEY?: string;
  NOTCHPAY_HASH_KEY?: string;
  NOWPAYMENTS_API_KEY?: string;
  NOWPAYMENTS_IPN_SECRET?: string;
  SITE_NAME: string;
  TELEGRAM_URL: string;
  TIMEZONE: string;
  USD_XAF_RATE: string;
  ASSETS: Fetcher;
};

export type Status = 'pending' | 'won' | 'lost' | 'void';
export type Kind = 'free' | 'vip';

export type Selection = {
  id?: number;
  tip_id?: number;
  position: number;
  sport: string;
  competition: string;
  home_team: string;
  away_team: string;
  kickoff: string;
  market: string;
  pick: string;
  odds: number;
  result: Status;
};

export type Tip = {
  id: number;
  kind: Kind;
  tip_date: string;
  publish_at: string;
  title: string | null;
  analysis: string | null;
  total_odds: number;
  status: Status;
  is_published: boolean;
  price_usd: number;
  created_at: string;
  updated_at: string;
  selections: Selection[];
};
