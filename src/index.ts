import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env, Kind, Selection, Status } from './types';
import * as DB from './db';
import { pickLang, t as translate } from './i18n';
import { todayIn, localToIso } from './time';
import { layout, type Ctx } from './views/layout';
import { homePage, historyPage, paymentReturnPage } from './views/pages';
import * as Admin from './views/admin';
import { ADMIN_COOKIE, checkPassword, checkSession, createSession, randomToken } from './auth';
import {
  payOptions, startCheckout, notchpayStatus, verifyNotchpay, verifyNowpayments, nowpaymentsState, type Method,
} from './payments';
import { html } from './html';

type App = { Bindings: Env };
const app = new Hono<App>();

const VIP_COOKIE = 'dv_vip';
const LANG_COOKIE = 'dv_lang';
const STATUSES: Status[] = ['pending', 'won', 'lost', 'void'];

// ---------- Outils ----------

function ctxOf(c: Context<App>): Ctx {
  const url = new URL(c.req.url);
  const q = url.searchParams.get('lang');
  const lang = pickLang(q, getCookie(c, LANG_COOKIE), c.req.header('accept-language'));
  if (q && q === lang) setCookie(c, LANG_COOKIE, lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'Lax', secure: url.protocol === 'https:' });
  return { env: c.env, lang, tr: translate(lang), tz: c.env.TIMEZONE || 'Africa/Douala', url };
}

function vipTokens(c: Context<App>): string[] {
  return (getCookie(c, VIP_COOKIE) ?? '').split('.').filter((x) => /^[A-Za-z0-9_-]{20,64}$/.test(x)).slice(-30);
}

function addVipToken(c: Context<App>, token: string) {
  const list = [...new Set([...vipTokens(c), token])].slice(-30);
  setCookie(c, VIP_COOKIE, list.join('.'), {
    path: '/', maxAge: 60 * 60 * 24 * 400, httpOnly: true, sameSite: 'Lax', secure: new URL(c.req.url).protocol === 'https:',
  });
}

function isEmail(s: string) { return /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(s); }

// ---------- En-têtes de sécurité ----------

app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'DENY');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

// ---------- Pages publiques ----------

app.get('/', async (c) => {
  const ctx = ctxOf(c);
  const today = todayIn(ctx.tz);
  const [free, vip, history, stats, nextAt] = await Promise.all([
    DB.getVisibleTipsForDate(c.env, today, 'free'),
    DB.getVisibleTipsForDate(c.env, today, 'vip'),
    DB.getHistory(c.env, today, { page: 1, perPage: 8 }),
    DB.getStats(c.env, today),
    DB.getNextPublishAt(c.env, today),
  ]);
  const unlocked = await DB.unlockedTipIds(c.env, vipTokens(c));
  // Un pronostic VIP masqué ne doit jamais partir dans le HTML : on retire les sélections côté serveur.
  const vipSafe = vip.map((t) => (unlocked.has(t.id) ? t : { ...t, analysis: null, selections: t.selections.map(() => ({} as Selection)) }));
  const err = c.req.query('erreur');
  const errTip = Number(c.req.query('pronostic'));
  return c.html(homePage(ctx, {
    today, free, vip: vipSafe, unlocked, history: history.tips, stats, nextAt, pay: payOptions(c.env),
    error: err && errTip ? { tipId: errTip, msg: err === 'email' ? ctx.tr.invalid_email : ctx.tr.pay_unavailable } : undefined,
  }).toString());
});

app.get('/historique', async (c) => {
  const ctx = ctxOf(c);
  const kind = (['free', 'vip'] as const).find((k) => k === c.req.query('type'));
  const status = STATUSES.find((s) => s === c.req.query('statut'));
  const page = Math.max(1, Number(c.req.query('page')) || 1);
  const perPage = 20;
  const { tips, total } = await DB.getHistory(c.env, todayIn(ctx.tz), { kind, status, page, perPage });
  return c.html(historyPage(ctx, { tips, total, page, perPage, kind, status }).toString());
});

// ---------- Paiement VIP ----------

app.post('/vip/:id/payer', async (c) => {
  const ctx = ctxOf(c);
  const id = Number(c.req.param('id'));
  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const method = (body.method === 'crypto' ? 'crypto' : 'card') as Method;
  if (!isEmail(email)) return c.redirect(`/?erreur=email&pronostic=${id}#vip-${id}`, 303);

  const tip = await DB.getTip(c.env, id);
  if (!tip || tip.kind !== 'vip' || !tip.is_published || new Date(tip.publish_at) > new Date()) return c.notFound();
  const opts = payOptions(c.env);
  if (!opts[method]) return c.redirect(`/?erreur=paiement&pronostic=${id}#vip-${id}`, 303);

  const purchase = await DB.createPurchase(c.env, {
    tip_id: tip.id, email, provider: method === 'card' ? 'notchpay' : 'nowpayments',
    amount: tip.price_usd, currency: 'USD', access_token: randomToken(),
  });
  try {
    const checkout = await startCheckout(c.env, method, {
      purchaseId: purchase.id, email, priceUsd: tip.price_usd, origin: ctx.url.origin,
      description: `Dolvebi VIP ${tip.tip_date}`,
    });
    await DB.setPurchaseRef(c.env, purchase.id, checkout.ref);
    return c.redirect(checkout.url, 303);
  } catch (e) {
    console.error('checkout', (e as Error).message);
    await DB.markPurchase(c.env, purchase.id, 'failed');
    return c.redirect(`/?erreur=paiement&pronostic=${id}#vip-${id}`, 303);
  }
});

app.get('/paiement/retour', async (c) => {
  const ctx = ctxOf(c);
  const pid = c.req.query('p') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(pid)) return c.redirect('/', 302);
  let p = await DB.getPurchase(c.env, pid);
  if (!p) return c.redirect('/', 302);
  if (p.status === 'pending' && p.provider === 'notchpay' && p.provider_ref) {
    const s = await notchpayStatus(c.env, p.provider_ref);
    if (s !== 'pending') { await DB.markPurchase(c.env, p.id, s); p = await DB.getPurchase(c.env, pid); }
  }
  if (p!.status === 'paid') {
    addVipToken(c, p!.access_token);
    return c.html(paymentReturnPage(ctx, { status: 'paid', accessUrl: `${ctx.url.origin}/acces/${p!.access_token}` }).toString());
  }
  return c.html(paymentReturnPage(ctx, { status: p!.status }).toString());
});

/** Lien d'accès personnel : redonne l'accès sur un autre appareil. */
app.get('/acces/:token', async (c) => {
  const token = c.req.param('token');
  if (/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
    const ids = await DB.unlockedTipIds(c.env, [token]);
    if (ids.size) {
      addVipToken(c, token);
      return c.redirect(`/#vip-${[...ids][0]}`, 302);
    }
  }
  return c.redirect('/', 302);
});

app.post('/webhooks/notchpay', async (c) => {
  const raw = await c.req.text();
  if (!(await verifyNotchpay(c.env, raw, c.req.header('x-notch-signature') ?? null))) return c.text('signature', 401);
  const evt = JSON.parse(raw) as any;
  const d = evt.data ?? {};
  const p = await DB.findPurchase(c.env, 'notchpay', [d.reference, d.merchant_reference, d.trxref, d.id].map((x) => (x ? String(x) : '')));
  if (p && p.status !== 'paid' && p.provider_ref) {
    // On confirme toujours auprès de NotchPay avant d'accorder l'accès.
    const s = await notchpayStatus(c.env, p.provider_ref);
    if (s !== 'pending') await DB.markPurchase(c.env, p.id, s);
  }
  return c.text('ok');
});

app.post('/webhooks/nowpayments', async (c) => {
  const raw = await c.req.text();
  if (!(await verifyNowpayments(c.env, raw, c.req.header('x-nowpayments-sig') ?? null))) return c.text('signature', 401);
  const evt = JSON.parse(raw) as any;
  const p = await DB.findPurchase(c.env, 'nowpayments', [String(evt.order_id ?? ''), String(evt.invoice_id ?? '')]);
  if (p && p.status !== 'paid') {
    const s = nowpaymentsState(String(evt.payment_status ?? ''));
    const paidEnough = Number(evt.price_amount ?? 0) >= p.amount - 0.001;
    if (s === 'paid' && paidEnough) await DB.markPurchase(c.env, p.id, 'paid');
    else if (s === 'failed') await DB.markPurchase(c.env, p.id, 'failed');
  }
  return c.text('ok');
});

// ---------- Saisie et validation d'un pronostic ----------

type Parsed = { input: DB.TipInput; errors: string[] };

function validate(input: DB.TipInput, settings: Record<string, string>): string[] {
  const errors: string[] = [];
  const n = input.selections.length;
  if (!n) errors.push('Ajoutez au moins un match.');
  input.selections.forEach((s, i) => {
    if (!s.competition || !s.home_team || !s.away_team || !s.pick || !s.market) errors.push(`Match ${i + 1} : informations incomplètes.`);
    if (!(s.odds > 1)) errors.push(`Match ${i + 1} : cote invalide.`);
    if (Number.isNaN(new Date(s.kickoff).getTime())) errors.push(`Match ${i + 1} : date ou heure invalide.`);
  });
  if (!(input.total_odds >= 1)) errors.push('Cote totale invalide.');
  if (input.is_published) {
    if (input.kind === 'free') {
      const min = Number(settings.free_min_odds ?? 5);
      if (n < 2 || n > 3) errors.push('Le pronostic gratuit doit contenir 2 ou 3 matchs.');
      if (input.total_odds < min) errors.push(`La cote totale du pronostic gratuit doit être d’au moins ${min.toFixed(2)}.`);
    } else {
      const min = Number(settings.vip_min_odds ?? 30);
      if (n < 5 || n > 7) errors.push('Le pronostic VIP doit contenir 5 à 7 matchs.');
      if (input.total_odds < min) errors.push(`La cote totale du pronostic VIP doit être d’au moins ${min.toFixed(2)}.`);
    }
  }
  return errors;
}

function computeStatus(sels: Selection[]): Status {
  if (!sels.length) return 'pending';
  if (sels.some((s) => s.result === 'lost')) return 'lost';
  if (sels.some((s) => s.result === 'pending')) return 'pending';
  if (sels.every((s) => s.result === 'void')) return 'void';
  return 'won';
}

function arr(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x ?? ''));
  return v === undefined ? [] : [String(v)];
}

function parseForm(body: Record<string, unknown>, tz: string, settings: Record<string, string>): Parsed {
  const kind: Kind = body.kind === 'vip' ? 'vip' : 'free';
  const f = (k: string) => arr(body[k]);
  const comps = f('competition');
  const selections: Selection[] = comps.map((_, i) => {
    const market = f('market')[i] === 'autre' ? (f('market_custom')[i] ?? '').trim() : (f('market')[i] ?? '');
    let kickoff = '';
    try { kickoff = localToIso(f('kick_date')[i], f('kick_time')[i], tz); } catch { kickoff = 'invalid'; }
    return {
      position: i,
      sport: (f('sport')[i] || 'football').slice(0, 40),
      competition: (comps[i] ?? '').trim().slice(0, 120),
      home_team: (f('home_team')[i] ?? '').trim().slice(0, 120),
      away_team: (f('away_team')[i] ?? '').trim().slice(0, 120),
      kickoff,
      market: market.slice(0, 80),
      pick: (f('pick')[i] ?? '').trim().slice(0, 120),
      odds: Number(f('odds')[i]),
      result: STATUSES.find((s) => s === f('result')[i]) ?? 'pending',
    };
  });
  let publishAt = '';
  try { publishAt = localToIso(String(body.publish_date ?? ''), String(body.publish_time ?? '09:00'), tz); } catch { publishAt = ''; }
  const input: DB.TipInput = {
    kind,
    tip_date: String(body.tip_date ?? ''),
    publish_at: publishAt,
    title: String(body.title ?? '').trim().slice(0, 160) || null,
    analysis: String(body.analysis ?? '').trim().slice(0, 4000) || null,
    total_odds: Math.round(Number(body.total_odds) * 100) / 100,
    status: STATUSES.find((s) => s === body.status) ?? 'pending',
    is_published: body.is_published === '1',
    price_usd: kind === 'vip' ? Number(body.price_usd) || Number(settings.vip_price_usd ?? 2) : 0,
    selections,
  };
  const errors = validate(input, settings);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tip_date)) errors.push('Journée du pronostic invalide.');
  if (!publishAt) errors.push('Date ou heure de publication invalide.');
  return { input, errors };
}

// ---------- Administration ----------

const admin = new Hono<App>();

admin.use('*', async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (c.req.method === 'POST') {
    const origin = c.req.header('origin');
    if (origin && origin !== new URL(c.req.url).origin) return c.text('Origine refusée', 403);
  }
  if (path === '/admin/login') return next();
  if (!(await checkSession(c.env, getCookie(c, ADMIN_COOKIE)))) return c.redirect('/admin/login', 302);
  return next();
});

admin.get('/login', (c) => c.html(Admin.loginPage().toString()));

admin.post('/login', async (c) => {
  const body = await c.req.parseBody();
  if (!(await checkPassword(c.env, String(body.password ?? '')))) {
    await new Promise((r) => setTimeout(r, 800));
    return c.html(Admin.loginPage('Mot de passe incorrect.').toString(), 401);
  }
  setCookie(c, ADMIN_COOKIE, await createSession(c.env), {
    path: '/', httpOnly: true, sameSite: 'Strict', secure: new URL(c.req.url).protocol === 'https:', maxAge: 12 * 3600,
  });
  return c.redirect('/admin', 303);
});

admin.post('/logout', (c) => { deleteCookie(c, ADMIN_COOKIE, { path: '/' }); return c.redirect('/', 303); });

admin.get('/', async (c) => {
  const tz = c.env.TIMEZONE;
  const page = Math.max(1, Number(c.req.query('page')) || 1);
  const { tips, total } = await DB.adminListTips(c.env, page);
  const flash = c.req.query('ok') === '1' ? 'Pronostic enregistré.' : c.req.query('ok') === 'del' ? 'Brouillon supprimé.' : undefined;
  return c.html(Admin.dashboardPage({ tips, total, page, tz, today: todayIn(tz), flash }).toString());
});

async function editorProps(c: Context<App>) {
  const s = await DB.getSettings(c.env);
  return { tz: c.env.TIMEZONE, today: todayIn(c.env.TIMEZONE), vipMin: Number(s.vip_min_odds ?? 30), freeMin: Number(s.free_min_odds ?? 5), defaultPrice: Number(s.vip_price_usd ?? 2), settings: s };
}

admin.get('/pronostics/nouveau', async (c) => {
  const kind: Kind = c.req.query('type') === 'vip' ? 'vip' : 'free';
  const p = await editorProps(c);
  return c.html(Admin.editorPage({ ...p, tip: { kind, selections: [] } }).toString());
});

admin.post('/pronostics', async (c) => {
  const p = await editorProps(c);
  const { input, errors } = parseForm(await c.req.parseBody({ all: true }), p.tz, p.settings);
  if (errors.length) return c.html(Admin.editorPage({ ...p, errors, tip: input as any }).toString(), 422);
  await DB.saveTip(c.env, input);
  return c.redirect('/admin?ok=1', 303);
});

admin.get('/pronostics/:id', async (c) => {
  const tip = await DB.getTip(c.env, Number(c.req.param('id')));
  if (!tip) return c.notFound();
  const p = await editorProps(c);
  return c.html(Admin.editorPage({ ...p, tip }).toString());
});

admin.post('/pronostics/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await DB.getTip(c.env, id);
  if (!existing) return c.notFound();
  const p = await editorProps(c);
  const { input, errors } = parseForm(await c.req.parseBody({ all: true }), p.tz, p.settings);
  // Un pronostic déjà publié reste publié : l'historique ne se masque pas.
  if (existing.is_published && !input.is_published) errors.push('Un pronostic publié ne peut pas être repassé en brouillon.');
  if (errors.length) return c.html(Admin.editorPage({ ...p, errors, tip: { ...input, id } as any }).toString(), 422);
  await DB.saveTip(c.env, input, id);
  return c.redirect('/admin?ok=1', 303);
});

admin.post('/pronostics/:id/supprimer', async (c) => {
  await DB.deleteDraft(c.env, Number(c.req.param('id')));
  return c.redirect('/admin?ok=del', 303);
});

admin.get('/pronostics/:id/resultats', async (c) => {
  const tip = await DB.getTip(c.env, Number(c.req.param('id')));
  if (!tip) return c.notFound();
  return c.html(Admin.resultsPage({ tip, tz: c.env.TIMEZONE, flash: c.req.query('ok') ? 'Résultats enregistrés.' : undefined }).toString());
});

admin.post('/pronostics/:id/resultats', async (c) => {
  const id = Number(c.req.param('id'));
  const tip = await DB.getTip(c.env, id);
  if (!tip) return c.notFound();
  const body = await c.req.parseBody();
  const results: Record<number, Status> = {};
  for (const s of tip.selections) {
    const v = STATUSES.find((x) => x === body[`r_${s.id}`]);
    if (v) { results[s.id!] = v; s.result = v; }
  }
  const forced = STATUSES.find((x) => x === body.status);
  await DB.saveResults(c.env, id, results, forced ?? computeStatus(tip.selections));
  return c.redirect(`/admin/pronostics/${id}/resultats?ok=1`, 303);
});

admin.get('/achats', async (c) => {
  const purchases = await DB.listPurchases(c.env);
  return c.html(Admin.purchasesPage({ purchases, tz: c.env.TIMEZONE, flash: c.req.query('ok') ? 'Accès accordé : copiez le lien dans la liste.' : undefined }).toString());
});

admin.post('/achats/manuel', async (c) => {
  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const tip = await DB.getTip(c.env, Number(body.tip_id));
  if (!isEmail(email) || !tip || tip.kind !== 'vip') return c.redirect('/admin/achats', 303);
  await DB.createPurchase(c.env, { tip_id: tip.id, email, provider: 'manuel', amount: 0, currency: 'USD', access_token: randomToken(), status: 'paid' });
  return c.redirect('/admin/achats?ok=1', 303);
});

app.route('/admin', admin);

// ---------- API (publication automatisée) ----------

const api = new Hono<App>();
api.use('*', async (c, next) => {
  const auth = c.req.header('authorization') ?? '';
  if (!c.env.API_TOKEN || auth !== `Bearer ${c.env.API_TOKEN}`) return c.json({ error: 'unauthorized' }, 401);
  return next();
});

/** Indique si des pronostics existent déjà pour une date (par défaut aujourd'hui, heure de Douala). */
api.get('/pronostics', async (c) => {
  const date = c.req.query('date') ?? todayIn(c.env.TIMEZONE);
  const rows = (await DB.db(c.env).query('SELECT id, kind, is_published, publish_at, total_odds, status FROM tips WHERE tip_date = $1 ORDER BY id', [date]));
  return c.json({ date, tips: rows });
});

/** Crée un pronostic. Corps JSON : kind, tip_date, publish_time, title, analysis, total_odds, is_published, selections[{competition, home_team, away_team, kick_date, kick_time, market, pick, odds, sport}] */
api.post('/pronostics', async (c) => {
  const b = (await c.req.json().catch(() => null)) as any;
  if (!b || !Array.isArray(b.selections)) return c.json({ error: 'invalid body' }, 400);
  const s = await DB.getSettings(c.env);
  const form: Record<string, unknown> = {
    kind: b.kind, tip_date: b.tip_date ?? todayIn(c.env.TIMEZONE), publish_date: b.publish_date ?? b.tip_date ?? todayIn(c.env.TIMEZONE),
    publish_time: b.publish_time ?? '09:00', title: b.title, analysis: b.analysis, status: 'pending',
    is_published: b.is_published === false ? '' : '1', price_usd: b.price_usd,
  };
  const keys = ['sport', 'competition', 'home_team', 'away_team', 'kick_date', 'kick_time', 'market', 'market_custom', 'pick', 'odds', 'result'];
  for (const k of keys) form[k] = b.selections.map((x: any) => (k === 'result' ? 'pending' : String(x[k] ?? '')));
  const product = b.selections.reduce((p: number, x: any) => p * Number(x.odds || 1), 1);
  form.total_odds = b.total_odds ?? product.toFixed(2);
  const { input, errors } = parseForm(form, c.env.TIMEZONE, s);
  if (errors.length) return c.json({ errors }, 422);
  input.author = 'auto';
  const id = await DB.saveTip(c.env, input);
  return c.json({ id }, 201);
});

app.route('/api', api);

app.notFound((c) => {
  const ctx = ctxOf(c);
  return c.html(layout(ctx, {
    title: '404',
    body: html`<section class="section"><div class="wrap center"><h2>404</h2><p class="muted"><a href="/">${ctx.tr.back_home}</a></p></div></section>`,
  }).toString(), 404);
});

app.onError((err, c) => {
  console.error(err);
  return c.text('Erreur interne. Merci de réessayer dans un instant.', 500);
});

export default app;

