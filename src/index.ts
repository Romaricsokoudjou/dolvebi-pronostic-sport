import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env, Kind, Selection, Status } from './types';
import * as DB from './db';
import { pickLang, t as translate } from './i18n';
import { todayIn, localToIso } from './time';
import { layout, shiftDate, type Ctx } from './views/layout';
import { homePage, historyPage, paymentReturnPage } from './views/pages';
import * as Admin from './views/admin';
import {
  ADMIN_COOKIE, USER_COOKIE, USER_SESSION_MAX_AGE, checkAdminLogin, checkSession, createSession, createUserSession,
  hashPassword, randomToken, readUserSession, sha256Hex, verifyPassword,
} from './auth';
import { accountPage, authPage } from './views/account';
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

async function ctxOf(c: Context<App>): Promise<Ctx> {
  const url = new URL(c.req.url);
  const q = url.searchParams.get('lang');
  const lang = pickLang(q, getCookie(c, LANG_COOKIE), c.req.header('accept-language'));
  if (q && q === lang) setCookie(c, LANG_COOKIE, lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'Lax', secure: url.protocol === 'https:' });
  const uid = await readUserSession(c.env, getCookie(c, USER_COOKIE));
  const u = uid ? await DB.getUser(c.env, uid) : null;
  return { env: c.env, lang, tr: translate(lang), tz: c.env.TIMEZONE || 'Africa/Douala', url, user: u ? { id: u.id, email: u.email } : null };
}

async function setUserCookie(c: Context<App>, userId: number) {
  setCookie(c, USER_COOKIE, await createUserSession(c.env, userId), {
    path: '/', httpOnly: true, sameSite: 'Lax', secure: new URL(c.req.url).protocol === 'https:', maxAge: USER_SESSION_MAX_AGE,
  });
}

/** Fin d'accès VIP : liens d'accès enregistrés sur l'appareil ou abonnement du compte connecté. */
async function vipUntil(c: Context<App>, ctx: Ctx): Promise<string | null> {
  const [a, b] = await Promise.all([
    DB.activeUntil(c.env, vipTokens(c)),
    ctx.user ? DB.userActiveUntil(c.env, ctx.user.id) : Promise.resolve(null),
  ]);
  if (a && b) return a > b ? a : b;
  return a ?? b;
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

// ---------- Mesure d'audience (sans cookie) ----------

const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless|monitor/i;

app.use('*', async (c, next) => {
  await next();
  try {
    const url = new URL(c.req.url);
    const p = url.pathname;
    if (c.req.method !== 'GET' || c.res.status !== 200) return;
    if (!(p === '/' || p === '/historique' || p.startsWith('/compte'))) return;
    const ua = c.req.header('user-agent') ?? '';
    if (!ua || BOT_RE.test(ua)) return;
    const tz = c.env.TIMEZONE || 'Africa/Douala';
    const day = todayIn(tz);
    const ip = c.req.header('cf-connecting-ip') ?? '';
    const visitor = (await sha256Hex(`${day}|${ip}|${ua}|${c.env.SESSION_SECRET}`)).slice(0, 20);
    const ref = c.req.header('referer');
    let refHost: string | null = null;
    if (ref) { try { const h = new URL(ref).hostname.replace(/^www\./, ''); if (h !== url.hostname) refHost = h; } catch { /* ignore */ } }
    const country = ((c.req.raw as any).cf?.country as string | undefined) ?? c.req.header('cf-ipcountry') ?? null;
    const device = /mobile|android|iphone/i.test(ua) ? 'Mobile' : /ipad|tablet/i.test(ua) ? 'Tablette' : 'Ordinateur';
    const lang = getCookie(c, LANG_COOKIE) ?? (c.req.header('accept-language') ?? '').slice(0, 2);
    const task = DB.recordVisit(c.env, { day, path: p, visitor, country, referrer: refHost, device, lang }).catch((e) => console.error('visit', e));
    try { c.executionCtx.waitUntil(task); } catch { await task; }
  } catch (e) {
    console.error('visit', e);
  }
});

// ---------- Pages publiques ----------

app.get('/', async (c) => {
  const ctx = await ctxOf(c);
  const today = todayIn(ctx.tz);
  const asked = c.req.query('jour');
  const maxDay = shiftDate(today, 1);
  const day = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= maxDay && asked >= '2024-01-01' ? asked : today;
  const offer = (['free', 'vip'] as const).find((k) => k === c.req.query('offre'));
  const sport = (c.req.query('sport') ?? '').slice(0, 30) || undefined;
  const [free, vip, history, stats, nextAt, settings, until] = await Promise.all([
    DB.getVisibleTipsForDate(c.env, day, 'free'),
    DB.getVisibleTipsForDate(c.env, day, 'vip'),
    DB.getHistory(c.env, today, { page: 1, perPage: 8 }),
    DB.getStats(c.env, today),
    DB.getNextPublishAt(c.env, today),
    DB.getSettings(c.env),
    vipUntil(c, ctx),
  ]);
  // Sans abonnement actif, le contenu des VIP du jour (et à venir) ne part jamais dans le HTML.
  // Les journées passées restent visibles en entier : c'est l'historique.
  const hide = !until && day >= today;
  const vipSafe = hide ? vip.map((t) => ({ ...t, analysis: null, selections: t.selections.map((s) => ({ sport: s.sport } as Selection)) })) : vip;
  const err = c.req.query('erreur');
  return c.html(homePage(ctx, {
    today, day, offer, sport, free, vip: vipSafe, until, history: history.tips, stats, nextAt, pay: payOptions(c.env),
    price: Number(settings.vip_price_usd ?? 30), days: Number(settings.vip_period_days ?? 30),
    error: err ? (err === 'email' ? ctx.tr.invalid_email : ctx.tr.pay_unavailable) : undefined,
  }).toString());
});

app.get('/historique', async (c) => {
  const ctx = await ctxOf(c);
  const kind = (['free', 'vip'] as const).find((k) => k === c.req.query('type'));
  const status = STATUSES.find((s) => s === c.req.query('statut'));
  const page = Math.max(1, Number(c.req.query('page')) || 1);
  const perPage = 20;
  const { tips, total } = await DB.getHistory(c.env, todayIn(ctx.tz), { kind, status, page, perPage });
  return c.html(historyPage(ctx, { tips, total, page, perPage, kind, status }).toString());
});

// ---------- Paiement VIP ----------

app.post('/vip/abonnement', async (c) => {
  const ctx = await ctxOf(c);
  if (!ctx.user) return c.redirect('/compte/inscription?suite=abonnement', 303);
  const body = await c.req.parseBody();
  const email = ctx.user.email;
  const method = (body.method === 'crypto' ? 'crypto' : 'card') as Method;
  if (!payOptions(c.env)[method]) return c.redirect('/?erreur=paiement#abonnement', 303);

  const settings = await DB.getSettings(c.env);
  const price = Number(settings.vip_price_usd ?? 30);
  const days = Number(settings.vip_period_days ?? 30);
  const purchase = await DB.createPurchase(c.env, {
    email, provider: method === 'card' ? 'notchpay' : 'nowpayments', amount: price, currency: 'USD', access_token: randomToken(), days,
    user_id: ctx.user.id,
  });
  try {
    const checkout = await startCheckout(c.env, method, {
      purchaseId: purchase.id, email, priceUsd: price, origin: ctx.url.origin, description: `Dolvebi VIP ${days} jours`,
    });
    await DB.setPurchaseRef(c.env, purchase.id, checkout.ref);
    return c.redirect(checkout.url, 303);
  } catch (e) {
    console.error('checkout', (e as Error).message);
    await DB.markPurchase(c.env, purchase.id, 'failed');
    return c.redirect('/?erreur=paiement#abonnement', 303);
  }
});

app.get('/paiement/retour', async (c) => {
  const ctx = await ctxOf(c);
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
    if (await DB.activeUntil(c.env, [token])) {
      addVipToken(c, token);
      return c.redirect('/#vip', 302);
    }
  }
  return c.redirect('/', 302);
});

// ---------- Comptes clients ----------

function nextUrl(c: Context<App>) {
  return c.req.query('suite') === 'abonnement' ? '/#abonnement' : '/compte';
}

app.get('/compte', async (c) => {
  const ctx = await ctxOf(c);
  if (!ctx.user) return c.redirect('/compte/connexion', 302);
  const [until, purchases] = await Promise.all([vipUntil(c, ctx), DB.userPurchases(c.env, ctx.user.id)]);
  return c.html(accountPage(ctx, { email: ctx.user.email, until, purchases }).toString());
});

app.get('/compte/inscription', async (c) => {
  const ctx = await ctxOf(c);
  if (ctx.user) return c.redirect(nextUrl(c), 302);
  return c.html(authPage(ctx, 'signup', { next: c.req.query('suite') }).toString());
});

app.post('/compte/inscription', async (c) => {
  const ctx = await ctxOf(c);
  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const next = c.req.query('suite');
  if (!isEmail(email)) return c.html(authPage(ctx, 'signup', { error: ctx.tr.invalid_email, email, next }).toString(), 422);
  if (password.length < 8 || password.length > 200) return c.html(authPage(ctx, 'signup', { error: ctx.tr.err_pw, email, next }).toString(), 422);
  if (c.env.ADMIN_EMAIL && email === c.env.ADMIN_EMAIL.trim().toLowerCase()) {
    return c.html(authPage(ctx, 'login', { error: ctx.tr.err_exists, email, next }).toString(), 409);
  }
  const user = await DB.createUser(c.env, email, await hashPassword(password));
  if (!user) return c.html(authPage(ctx, 'login', { error: ctx.tr.err_exists, email, next }).toString(), 409);
  await setUserCookie(c, user.id);
  return c.redirect(nextUrl(c), 303);
});

async function setAdminCookie(c: Context<{ Bindings: Env }>) {
  setCookie(c, ADMIN_COOKIE, await createSession(c.env), {
    path: '/', httpOnly: true, sameSite: 'Strict', secure: new URL(c.req.url).protocol === 'https:', maxAge: 12 * 3600,
  });
}

app.get('/compte/connexion', async (c) => {
  const ctx = await ctxOf(c);
  if (ctx.user) return c.redirect(nextUrl(c), 302);
  return c.html(authPage(ctx, 'login', { next: c.req.query('suite') }).toString());
});

app.post('/compte/connexion', async (c) => {
  const ctx = await ctxOf(c);
  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  // Les identifiants de l'administrateur, saisis ici, ouvrent directement son portail.
  if (await checkAdminLogin(c.env, email, password)) {
    await setAdminCookie(c);
    return c.redirect('/admin', 303);
  }
  const user = isEmail(email) ? await DB.findUserByEmail(c.env, email) : null;
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await new Promise((r) => setTimeout(r, 600));
    return c.html(authPage(ctx, 'login', { error: ctx.tr.err_login, email, next: c.req.query('suite') }).toString(), 401);
  }
  await DB.touchLogin(c.env, user.id);
  await setUserCookie(c, user.id);
  return c.redirect(nextUrl(c), 303);
});

app.post('/compte/deconnexion', (c) => {
  deleteCookie(c, USER_COOKIE, { path: '/' });
  return c.redirect('/', 303);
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
      if (min > 1 && input.total_odds < min) errors.push(`La cote totale du pronostic VIP doit être d’au moins ${min.toFixed(2)}.`);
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
  const pDate = String(body.publish_date ?? '').trim();
  const pTime = String(body.publish_time ?? '').trim();
  if (!pDate && !pTime) publishAt = new Date(Date.now() - 1000).toISOString();
  else { try { publishAt = localToIso(pDate || todayIn(tz), pTime || '00:00', tz); } catch { publishAt = ''; } }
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
  if (!(await checkAdminLogin(c.env, String(body.email ?? ''), String(body.password ?? '')))) {
    await new Promise((r) => setTimeout(r, 800));
    return c.html(Admin.loginPage('E-mail ou mot de passe incorrect.').toString(), 401);
  }
  await setAdminCookie(c);
  return c.redirect('/admin', 303);
});

admin.post('/logout', (c) => { deleteCookie(c, ADMIN_COOKIE, { path: '/' }); return c.redirect('/', 303); });

admin.get('/', async (c) => {
  const tz = c.env.TIMEZONE;
  const today = todayIn(tz);
  const [dash, purchases] = await Promise.all([DB.getDashboard(c.env, today), DB.listPurchases(c.env, 8)]);
  return c.html(Admin.dashboardPage({ dash, purchases, tz, today }).toString());
});

admin.get('/pronostics', async (c) => {
  const tz = c.env.TIMEZONE;
  const page = Math.max(1, Number(c.req.query('page')) || 1);
  const { tips, total } = await DB.adminListTips(c.env, page);
  const flash = c.req.query('ok') === '1' ? 'Pronostic enregistré.' : c.req.query('ok') === 'del' ? 'Pronostic supprimé.' : undefined;
  return c.html(Admin.tipsPage({ tips, total, page, tz, today: todayIn(tz), flash }).toString());
});

admin.get('/membres', async (c) => {
  const members = await DB.listMembers(c.env);
  return c.html(Admin.membersPage({ members, tz: c.env.TIMEZONE }).toString());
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
  return c.redirect('/admin/pronostics?ok=1', 303);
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
  if (errors.length) return c.html(Admin.editorPage({ ...p, errors, tip: { ...input, id } as any }).toString(), 422);
  await DB.saveTip(c.env, input, id);
  return c.redirect('/admin/pronostics?ok=1', 303);
});

admin.post('/pronostics/:id/supprimer', async (c) => {
  await DB.deleteTip(c.env, Number(c.req.param('id')));
  return c.redirect('/admin/pronostics?ok=del', 303);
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
  const days = Math.min(366, Math.max(1, Number(body.days) || 30));
  if (!isEmail(email)) return c.redirect('/admin/achats', 303);
  const member = await DB.findUserByEmail(c.env, email);
  await DB.createPurchase(c.env, { email, provider: 'manuel', amount: 0, currency: 'USD', access_token: randomToken(), days, status: 'paid', user_id: member?.id ?? null });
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
    kind: b.kind, tip_date: b.tip_date ?? todayIn(c.env.TIMEZONE), publish_date: b.publish_date ?? '',
    publish_time: b.publish_time ?? '', title: b.title, analysis: b.analysis, status: 'pending',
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

app.notFound(async (c) => {
  const ctx = await ctxOf(c);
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

