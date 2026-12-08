import { html, raw, Raw } from '../html';
import { icon } from '../icons';
import { LANGS, LANG_NAMES, LOCALES, type Lang, type T } from '../i18n';
import type { Env } from '../types';
import { todayIn } from '../time';

export function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Les sept derniers jours (lundi à dimanche), du plus ancien au plus récent par ordre de la semaine. */
function lastWeek(ctx: Ctx, today: string) {
  const fmt = new Intl.DateTimeFormat(LOCALES[ctx.lang], { weekday: 'long', timeZone: 'UTC' });
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(today, -i)).map((date) => {
    const d = new Date(`${date}T12:00:00Z`);
    const label = fmt.format(d);
    return { date, dow: (d.getUTCDay() + 6) % 7, label: label.charAt(0).toUpperCase() + label.slice(1) };
  });
  return days.sort((a, b) => a.dow - b.dow);
}

function navLinks(ctx: Ctx) {
  const { tr } = ctx;
  const here = ctx.url.pathname;
  const a = (href: string, label: string, on: boolean) => html`<a href="${href}" class="${on ? 'on' : ''}">${label}</a>`;
  return html`${a('/', tr.nav_home, here === '/')}${a('/#pronostics', tr.nav_today, false)}${a('/#abonnement', tr.nav_vip, false)}${a('/historique', tr.nav_results, here === '/historique')}${a('/#stats', tr.nav_stats, false)}`;
}

export type Ctx = { env: Env; lang: Lang; tr: T; tz: string; url: URL; user: { id: number; email: string } | null };

function langSwitcher(ctx: Ctx) {
  const opts = LANGS.map((l) => html`<option value="${l}" ${l === ctx.lang ? raw('selected') : ''}>${LANG_NAMES[l]}</option>`);
  return html`<form class="lang" method="get" action="${ctx.url.pathname}">
    <label class="sr" for="lang-select">${ctx.tr.language}</label>
    <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/></svg>
    <select id="lang-select" name="lang" onchange="this.form.submit()">${opts}</select>
    <noscript><button class="btn btn-sm btn-ghost" type="submit">OK</button></noscript>
  </form>`;
}

export function layout(ctx: Ctx, opts: { title?: string; description?: string; body: Raw; refresh?: number }) {
  const { tr, env } = ctx;
  const today = todayIn(ctx.tz);
  const title = opts.title ? `${opts.title} | ${env.SITE_NAME}` : `${env.SITE_NAME} | ${tr.tagline}`;
  const desc = opts.description ?? tr.hero_lead;
  return html`<!doctype html>
<html lang="${ctx.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${ctx.url.origin}/img/logo.jpg">
<meta name="theme-color" content="#121312">
${opts.refresh ? raw(`<meta http-equiv="refresh" content="${opts.refresh}">`) : ''}
<link rel="icon" href="/img/ball.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/app.css?v=7">
</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="/">
      <img class="brand-mark" src="/img/ball.png" alt="" width="34" height="34">
      <span class="brand-name"><b>DOLVEBI</b><small>Pronostic Sport</small></span>
    </a>
    <nav class="nav main-nav" aria-label="${tr.menu}">
      ${navLinks(ctx)}
    </nav>
    <div class="nav">
      ${langSwitcher(ctx)}
      <a class="btn btn-ghost btn-sm nav-account" href="${ctx.user ? '/compte' : '/compte/connexion'}">${icon.user()}<span>${ctx.user ? tr.account : tr.login}</span></a>
      <a class="btn btn-tg btn-sm hide-sm" href="${env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}<span>Telegram</span></a>
      <details class="drawer">
        <summary class="btn btn-ghost btn-sm" aria-label="${tr.menu}">${icon.menu()}</summary>
        <div class="drawer-panel">
          ${navLinks(ctx)}
          <a href="${env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}Telegram</a>
        </div>
      </details>
    </div>
  </div>
</header>
<main>
${opts.body}
</main>
<footer class="foot">
  <div class="wrap foot-grid">
    <div class="foot-about">
      <a class="brand" href="/"><img class="brand-mark" src="/img/ball.png" alt="" width="34" height="34"><span class="brand-name"><b>DOLVEBI</b><small>Pronostic Sport</small></span></a>
      <p>${tr.footer_about}</p>
      <a class="btn btn-tg btn-sm" href="${env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}${tr.join_telegram}</a>
    </div>
    <div>
      <h4>${tr.footer_quick}</h4>
      <a href="/">${tr.nav_home}</a>
      <a href="/#abonnement">${tr.nav_vip}</a>
      <a href="/historique">${tr.nav_history}</a>
      <a href="/#stats">${tr.nav_stats}</a>
      <a href="${ctx.user ? '/compte' : '/compte/connexion'}">${ctx.user ? tr.account : tr.login}</a>
    </div>
    <div>
      <h4>${tr.footer_predictions}</h4>
      <a href="/?jour=${shiftDate(today, -1)}#pronostics">${tr.day_yesterday}</a>
      <a href="/#pronostics">${tr.day_today}</a>
      <a href="/?jour=${shiftDate(today, 1)}#pronostics">${tr.day_tomorrow}</a>
      <a href="/historique?type=free">${tr.filter_free}</a>
      <a href="/historique?statut=won">${tr.won_only}</a>
    </div>
    <div>
      <h4>${tr.footer_by_day}</h4>
      ${lastWeek(ctx, today).map((d) => html`<a href="/?jour=${d.date}#pronostics">${d.label}</a>`)}
    </div>
    <div>
      <h4>${tr.footer_contact}</h4>
      <a href="${env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}Telegram</a>
      <a href="/#jeu-responsable">${tr.responsible_title}</a>
    </div>
  </div>
  <div class="wrap foot-bottom">
    <div class="warn"><span class="age">18+</span><span>${tr.footer_warning}</span></div>
    <div>&copy; ${new Date().getFullYear()} Dolvebi Pronostic Sport. ${tr.footer_rights}</div>
  </div>
</footer>
<a class="tg-float" href="${env.TELEGRAM_URL}" target="_blank" rel="noopener" aria-label="${tr.join_telegram}">${icon.telegram()}</a>
</body>
</html>`;
}
