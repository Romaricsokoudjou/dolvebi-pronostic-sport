import { neon } from '@neondatabase/serverless';
import type { Env, Kind, Selection, Status, Tip } from './types';

export function db(env: Env) {
  return neon(env.DATABASE_URL);
}

type Row = Record<string, any>;

function toTip(r: Row): Tip {
  return {
    id: r.id,
    kind: r.kind,
    tip_date: typeof r.tip_date === 'string' ? r.tip_date.slice(0, 10) : new Date(r.tip_date).toISOString().slice(0, 10),
    publish_at: new Date(r.publish_at).toISOString(),
    title: r.title,
    analysis: r.analysis,
    total_odds: Number(r.total_odds),
    status: r.status,
    is_published: r.is_published,
    price_usd: Number(r.price_usd),
    created_at: new Date(r.created_at).toISOString(),
    updated_at: new Date(r.updated_at).toISOString(),
    selections: [],
  };
}

function toSel(r: Row): Selection {
  return {
    id: r.id,
    tip_id: r.tip_id,
    position: r.position,
    sport: r.sport,
    competition: r.competition,
    home_team: r.home_team,
    away_team: r.away_team,
    kickoff: new Date(r.kickoff).toISOString(),
    market: r.market,
    pick: r.pick,
    odds: Number(r.odds),
    result: r.result,
  };
}

async function attachSelections(env: Env, tips: Tip[]): Promise<Tip[]> {
  if (!tips.length) return tips;
  const sql = db(env);
  const ids = tips.map((t) => t.id);
  const rows = await sql.query('SELECT * FROM selections WHERE tip_id = ANY($1) ORDER BY tip_id, position, id', [ids]);
  const byTip = new Map<number, Selection[]>();
  for (const r of rows as Row[]) {
    const list = byTip.get(r.tip_id) ?? [];
    list.push(toSel(r));
    byTip.set(r.tip_id, list);
  }
  for (const t of tips) t.selections = byTip.get(t.id) ?? [];
  return tips;
}

/** Pronostics publiés et visibles (heure de publication atteinte) pour une date donnée. */
export async function getVisibleTipsForDate(env: Env, date: string, kind: Kind): Promise<Tip[]> {
  const rows = await db(env).query(
    `SELECT * FROM tips WHERE tip_date = $1 AND kind = $2 AND is_published AND publish_at <= now()
     ORDER BY publish_at, id`,
    [date, kind],
  );
  return attachSelections(env, (rows as Row[]).map(toTip));
}

export async function getNextPublishAt(env: Env, date: string): Promise<string | null> {
  const rows = (await db(env).query(
    `SELECT min(publish_at) AS next FROM tips WHERE tip_date = $1 AND is_published AND publish_at > now()`,
    [date],
  )) as Row[];
  return rows[0]?.next ? new Date(rows[0].next).toISOString() : null;
}

export type HistoryFilter = { kind?: Kind; status?: Status; page: number; perPage: number };

/** Historique : tous les pronostics publiés des jours précédents. Rien n'est jamais masqué. */
export async function getHistory(env: Env, before: string, f: HistoryFilter): Promise<{ tips: Tip[]; total: number }> {
  const where = ['is_published', 'publish_at <= now()', 'tip_date < $1'];
  const params: unknown[] = [before];
  if (f.kind) { params.push(f.kind); where.push(`kind = $${params.length}`); }
  if (f.status) { params.push(f.status); where.push(`status = $${params.length}`); }
  const w = where.join(' AND ');
  const sql = db(env);
  const countRows = (await sql.query(`SELECT count(*)::int AS n FROM tips WHERE ${w}`, params)) as Row[];
  params.push(f.perPage, (f.page - 1) * f.perPage);
  const rows = await sql.query(
    `SELECT * FROM tips WHERE ${w} ORDER BY tip_date DESC, kind ASC, id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { tips: await attachSelections(env, (rows as Row[]).map(toTip)), total: countRows[0]?.n ?? 0 };
}

export type KindStats = {
  total: number; won: number; lost: number; void: number; pending: number;
  winRate: number | null; avgWonOdds: number | null; profitUnits: number; bestOdds: number | null;
};
export type Stats = {
  all: KindStats; free: KindStats; vip: KindStats;
  last30: KindStats; streak: { kind: 'won' | 'lost' | null; count: number };
  recent: Status[];
};

function emptyStats(): KindStats {
  return { total: 0, won: 0, lost: 0, void: 0, pending: 0, winRate: null, avgWonOdds: null, profitUnits: 0, bestOdds: null };
}

function accumulate(rows: { status: Status; total_odds: number }[]): KindStats {
  const s = emptyStats();
  let wonOddsSum = 0;
  for (const r of rows) {
    s.total++;
    s[r.status]++;
    if (r.status === 'won') {
      wonOddsSum += r.total_odds;
      s.profitUnits += r.total_odds - 1;
      s.bestOdds = Math.max(s.bestOdds ?? 0, r.total_odds);
    } else if (r.status === 'lost') {
      s.profitUnits -= 1;
    }
  }
  const decided = s.won + s.lost;
  s.winRate = decided ? (s.won / decided) * 100 : null;
  s.avgWonOdds = s.won ? wonOddsSum / s.won : null;
  s.profitUnits = Math.round(s.profitUnits * 100) / 100;
  return s;
}

/** Statistiques calculées uniquement à partir des résultats réellement enregistrés. */
export async function getStats(env: Env, today: string): Promise<Stats> {
  const rows = ((await db(env).query(
    `SELECT kind, status, total_odds, tip_date FROM tips WHERE is_published AND publish_at <= now()
     ORDER BY tip_date DESC, id DESC`,
  )) as Row[]).map((r) => ({
    kind: r.kind as Kind, status: r.status as Status, total_odds: Number(r.total_odds),
    tip_date: typeof r.tip_date === 'string' ? r.tip_date.slice(0, 10) : new Date(r.tip_date).toISOString().slice(0, 10),
  }));
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const decided = rows.filter((r) => r.status === 'won' || r.status === 'lost');
  let streak: Stats['streak'] = { kind: null, count: 0 };
  for (const r of decided) {
    if (!streak.kind) streak = { kind: r.status as 'won' | 'lost', count: 1 };
    else if (r.status === streak.kind) streak.count++;
    else break;
  }
  return {
    all: accumulate(rows),
    free: accumulate(rows.filter((r) => r.kind === 'free')),
    vip: accumulate(rows.filter((r) => r.kind === 'vip')),
    last30: accumulate(rows.filter((r) => r.tip_date >= cutoffStr)),
    streak,
    recent: decided.slice(0, 10).map((r) => r.status),
  };
}

// ---------- Administration ----------

export async function adminListTips(env: Env, page: number, perPage = 30): Promise<{ tips: Tip[]; total: number }> {
  const sql = db(env);
  const c = (await sql.query('SELECT count(*)::int AS n FROM tips')) as Row[];
  const rows = await sql.query('SELECT * FROM tips ORDER BY tip_date DESC, kind, id DESC LIMIT $1 OFFSET $2', [perPage, (page - 1) * perPage]);
  return { tips: await attachSelections(env, (rows as Row[]).map(toTip)), total: c[0]?.n ?? 0 };
}

export async function getTip(env: Env, id: number): Promise<Tip | null> {
  const rows = (await db(env).query('SELECT * FROM tips WHERE id = $1', [id])) as Row[];
  if (!rows.length) return null;
  const [t] = await attachSelections(env, [toTip(rows[0])]);
  return t;
}

export type TipInput = {
  kind: Kind; tip_date: string; publish_at: string; title: string | null; analysis: string | null;
  total_odds: number; status: Status; is_published: boolean; price_usd: number; author?: string;
  selections: Selection[];
};

export async function saveTip(env: Env, input: TipInput, id?: number): Promise<number> {
  const sql = db(env);
  let tipId = id;
  if (tipId) {
    await sql.query(
      `UPDATE tips SET kind=$1, tip_date=$2, publish_at=$3, title=$4, analysis=$5, total_odds=$6, status=$7,
       is_published=$8, price_usd=$9, updated_at=now() WHERE id=$10`,
      [input.kind, input.tip_date, input.publish_at, input.title, input.analysis, input.total_odds, input.status,
        input.is_published, input.price_usd, tipId],
    );
  } else {
    const r = (await sql.query(
      `INSERT INTO tips (kind, tip_date, publish_at, title, analysis, total_odds, status, is_published, price_usd, author)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [input.kind, input.tip_date, input.publish_at, input.title, input.analysis, input.total_odds, input.status,
        input.is_published, input.price_usd, input.author ?? 'admin'],
    )) as Row[];
    tipId = r[0].id as number;
  }
  const queries = [sql.query('DELETE FROM selections WHERE tip_id = $1', [tipId])];
  input.selections.forEach((s, i) => {
    queries.push(sql.query(
      `INSERT INTO selections (tip_id, position, sport, competition, home_team, away_team, kickoff, market, pick, odds, result)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [tipId, i, s.sport, s.competition, s.home_team, s.away_team, s.kickoff, s.market, s.pick, s.odds, s.result],
    ));
  });
  await sql.transaction(queries);
  return tipId!;
}

export async function saveResults(env: Env, tipId: number, results: Record<number, Status>, status: Status): Promise<void> {
  const sql = db(env);
  const queries = Object.entries(results).map(([selId, res]) =>
    sql.query('UPDATE selections SET result = $1 WHERE id = $2 AND tip_id = $3', [res, Number(selId), tipId]));
  queries.push(sql.query('UPDATE tips SET status = $1, updated_at = now() WHERE id = $2', [status, tipId]));
  await sql.transaction(queries);
}

/** Supprime un pronostic et ses matchs (action manuelle de l'administrateur). */
export async function deleteTip(env: Env, tipId: number): Promise<void> {
  await db(env).query('DELETE FROM tips WHERE id = $1', [tipId]);
}

// ---------- Comptes clients ----------

export type User = { id: number; email: string; password_hash: string; created_at: string; last_login_at: string | null };

export async function findUserByEmail(env: Env, email: string): Promise<User | null> {
  const r = (await db(env).query('SELECT * FROM users WHERE email = $1', [email])) as Row[];
  return r.length ? (r[0] as User) : null;
}

export async function getUser(env: Env, id: number): Promise<User | null> {
  const r = (await db(env).query('SELECT * FROM users WHERE id = $1', [id])) as Row[];
  return r.length ? (r[0] as User) : null;
}

export async function createUser(env: Env, email: string, passwordHash: string): Promise<User | null> {
  const r = (await db(env).query(
    'INSERT INTO users (email, password_hash, last_login_at) VALUES ($1, $2, now()) ON CONFLICT (email) DO NOTHING RETURNING *',
    [email, passwordHash],
  )) as Row[];
  return r.length ? (r[0] as User) : null;
}

export async function touchLogin(env: Env, id: number): Promise<void> {
  await db(env).query('UPDATE users SET last_login_at = now() WHERE id = $1', [id]);
}

export async function userActiveUntil(env: Env, userId: number): Promise<string | null> {
  const r = (await db(env).query(
    `SELECT max(expires_at) AS until FROM purchases WHERE status = 'paid' AND user_id = $1 AND expires_at > now()`,
    [userId],
  )) as Row[];
  return r[0]?.until ? new Date(r[0].until).toISOString() : null;
}

export async function userPurchases(env: Env, userId: number): Promise<Purchase[]> {
  const r = (await db(env).query('SELECT * FROM purchases WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId])) as Row[];
  return r.map(toPurchase);
}

export type Member = { id: number; email: string; created_at: string; last_login_at: string | null; until: string | null; paid_total: number };

export async function listMembers(env: Env, limit = 300): Promise<Member[]> {
  const r = (await db(env).query(
    `SELECT u.id, u.email, u.created_at, u.last_login_at,
       (SELECT max(expires_at) FROM purchases p WHERE p.user_id = u.id AND p.status = 'paid' AND p.expires_at > now()) AS until,
       coalesce((SELECT sum(amount) FROM purchases p WHERE p.user_id = u.id AND p.status = 'paid'), 0) AS paid_total
     FROM users u ORDER BY u.created_at DESC LIMIT $1`,
    [limit],
  )) as Row[];
  return r.map((x) => ({
    id: x.id, email: x.email, created_at: new Date(x.created_at).toISOString(),
    last_login_at: x.last_login_at ? new Date(x.last_login_at).toISOString() : null,
    until: x.until ? new Date(x.until).toISOString() : null, paid_total: Number(x.paid_total),
  }));
}

// ---------- Visites ----------

export async function recordVisit(env: Env, v: { day: string; path: string; visitor: string; country: string | null; referrer: string | null; device: string; lang: string }): Promise<void> {
  await db(env).query(
    'INSERT INTO visits (day, path, visitor, country, referrer, device, lang) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [v.day, v.path, v.visitor, v.country, v.referrer, v.device, v.lang],
  );
}

export type Dashboard = {
  visitors: { today: number; d7: number; d30: number }; views: { today: number; d30: number };
  daily: { day: string; visitors: number; views: number }[];
  pages: { label: string; n: number }[]; countries: { label: string; n: number }[];
  referrers: { label: string; n: number }[]; devices: { label: string; n: number }[];
  revenue: { total: number; month: number; count: number }; activeSubs: number; members: number; newMembers7: number;
};

export async function getDashboard(env: Env, today: string): Promise<Dashboard> {
  const sql = db(env);
  const n = (rows: Row[], k = 'n') => Number(rows[0]?.[k] ?? 0);
  const [vt, v7, v30, pv, daily, pages, countries, refs, devices, rev, subs, mem] = await Promise.all([
    sql.query('SELECT count(DISTINCT visitor) n, count(*) views FROM visits WHERE day = $1', [today]),
    sql.query(`SELECT count(DISTINCT visitor) n FROM visits WHERE day > $1::date - 7`, [today]),
    sql.query(`SELECT count(DISTINCT visitor) n, count(*) views FROM visits WHERE day > $1::date - 30`, [today]),
    sql.query('SELECT 1'),
    sql.query(`SELECT d::date AS day, coalesce(v.visitors, 0) visitors, coalesce(v.views, 0) views
               FROM generate_series($1::date - 13, $1::date, interval '1 day') d
               LEFT JOIN (SELECT day, count(DISTINCT visitor) visitors, count(*) views FROM visits WHERE day > $1::date - 14 GROUP BY day) v ON v.day = d::date
               ORDER BY d`, [today]),
    sql.query(`SELECT path label, count(*) n FROM visits WHERE day > $1::date - 30 GROUP BY path ORDER BY n DESC LIMIT 8`, [today]),
    sql.query(`SELECT coalesce(country, 'Inconnu') label, count(DISTINCT visitor) n FROM visits WHERE day > $1::date - 30 GROUP BY 1 ORDER BY n DESC LIMIT 8`, [today]),
    sql.query(`SELECT coalesce(referrer, 'Accès direct') label, count(DISTINCT visitor) n FROM visits WHERE day > $1::date - 30 GROUP BY 1 ORDER BY n DESC LIMIT 8`, [today]),
    sql.query(`SELECT device label, count(DISTINCT visitor) n FROM visits WHERE day > $1::date - 30 GROUP BY 1 ORDER BY n DESC`, [today]),
    sql.query(`SELECT coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0) total,
                      coalesce(sum(amount) FILTER (WHERE status = 'paid' AND paid_at >= date_trunc('month', now())), 0) month_total,
                      count(*) FILTER (WHERE status = 'paid' AND provider <> 'manuel') count FROM purchases`),
    sql.query(`SELECT count(DISTINCT coalesce(user_id::text, email)) n FROM purchases WHERE status = 'paid' AND expires_at > now()`),
    sql.query(`SELECT count(*) n, count(*) FILTER (WHERE created_at > now() - interval '7 days') new7 FROM users`),
  ]);
  void pv;
  const list = (rows: Row[]) => rows.map((r) => ({ label: String(r.label), n: Number(r.n) }));
  const r0 = (rev as Row[])[0] ?? {};
  return {
    visitors: { today: n(vt as Row[]), d7: n(v7 as Row[]), d30: n(v30 as Row[]) },
    views: { today: n(vt as Row[], 'views'), d30: n(v30 as Row[], 'views') },
    daily: (daily as Row[]).map((r) => ({ day: new Date(r.day).toISOString().slice(0, 10), visitors: Number(r.visitors), views: Number(r.views) })),
    pages: list(pages as Row[]), countries: list(countries as Row[]), referrers: list(refs as Row[]), devices: list(devices as Row[]),
    revenue: { total: Number(r0.total ?? 0), month: Number(r0.month_total ?? 0), count: Number(r0.count ?? 0) },
    activeSubs: n(subs as Row[]), members: n(mem as Row[]), newMembers7: n(mem as Row[], 'new7'),
  };
}

// ---------- Abonnements VIP ----------

export type Purchase = {
  id: string; tip_id: number | null; email: string; provider: string; provider_ref: string | null;
  amount: number; currency: string; status: 'pending' | 'paid' | 'failed'; access_token: string;
  days: number; expires_at: string | null; created_at: string; paid_at: string | null;
};

function toPurchase(r: Row): Purchase {
  const d = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  return { ...r, amount: Number(r.amount), created_at: d(r.created_at)!, paid_at: d(r.paid_at), expires_at: d(r.expires_at) } as Purchase;
}

export async function createPurchase(env: Env, p: { email: string; provider: string; amount: number; currency: string; access_token: string; days: number; status?: string; user_id?: number | null }): Promise<Purchase> {
  const r = (await db(env).query(
    `INSERT INTO purchases (email, provider, amount, currency, access_token, days, status, user_id, paid_at, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, CASE WHEN $7 = 'paid' THEN now() END, CASE WHEN $7 = 'paid' THEN now() + make_interval(days => $6) END)
     RETURNING *`,
    [p.email, p.provider, p.amount, p.currency, p.access_token, p.days, p.status ?? 'pending', p.user_id ?? null],
  )) as Row[];
  return toPurchase(r[0]);
}

export async function setPurchaseRef(env: Env, id: string, ref: string): Promise<void> {
  await db(env).query('UPDATE purchases SET provider_ref = $1 WHERE id = $2', [ref, id]);
}

export async function getPurchase(env: Env, id: string): Promise<Purchase | null> {
  const r = (await db(env).query('SELECT * FROM purchases WHERE id = $1', [id])) as Row[];
  return r.length ? toPurchase(r[0]) : null;
}

/** Marque un paiement. Un paiement confirmé ouvre l'accès VIP pour la durée achetée. */
export async function markPurchase(env: Env, id: string, status: 'paid' | 'failed'): Promise<void> {
  await db(env).query(
    `UPDATE purchases SET status = $1,
       paid_at = CASE WHEN $1 = 'paid' THEN coalesce(paid_at, now()) ELSE paid_at END,
       expires_at = CASE WHEN $1 = 'paid' THEN coalesce(expires_at, now() + make_interval(days => days)) ELSE expires_at END
     WHERE id = $2 AND status <> 'paid'`,
    [status, id],
  );
}

/** Date de fin de l'abonnement actif le plus long parmi ces jetons, sinon null. */
export async function activeUntil(env: Env, tokens: string[]): Promise<string | null> {
  if (!tokens.length) return null;
  const r = (await db(env).query(
    `SELECT max(expires_at) AS until FROM purchases WHERE status = 'paid' AND access_token = ANY($1) AND expires_at > now()`,
    [tokens],
  )) as Row[];
  return r[0]?.until ? new Date(r[0].until).toISOString() : null;
}

export async function listPurchases(env: Env, limit = 100): Promise<Purchase[]> {
  const r = (await db(env).query('SELECT * FROM purchases ORDER BY created_at DESC LIMIT $1', [limit])) as Row[];
  return r.map(toPurchase);
}

export async function getSettings(env: Env): Promise<Record<string, string>> {
  const r = (await db(env).query('SELECT key, value FROM settings')) as Row[];
  return Object.fromEntries(r.map((x) => [x.key, x.value]));
}

export async function findPurchase(env: Env, provider: string, refs: string[]): Promise<Purchase | null> {
  const clean = refs.filter(Boolean);
  if (!clean.length) return null;
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ids = clean.filter((r) => uuidRe.test(r));
  const r = (await db(env).query(
    `SELECT * FROM purchases WHERE provider = $1 AND (provider_ref = ANY($2) OR id = ANY($3::uuid[])) LIMIT 1`,
    [provider, clean, ids],
  )) as Row[];
  return r.length ? toPurchase(r[0]) : null;
}
