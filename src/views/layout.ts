import { html, raw, Raw } from '../html';
import { icon } from '../icons';
import { LANGS, LANG_NAMES, type Lang, type T } from '../i18n';
import type { Env } from '../types';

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
<link rel="stylesheet" href="/css/app.css?v=5">
</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="/">
      <img class="brand-mark" src="/img/ball.png" alt="" width="34" height="34">
      <span class="brand-name"><b>DOLVEBI</b><small>Pronostic Sport</small></span>
    </a>
    <nav class="nav">
      <a class="hide-sm" href="/#gratuit">${tr.nav_today}</a>
      <a class="hide-sm" href="/#vip">${tr.nav_vip}</a>
      <a class="hide-sm" href="/historique">${tr.nav_history}</a>
      <a class="hide-sm" href="/#stats">${tr.nav_stats}</a>
      ${langSwitcher(ctx)}
      <a class="btn btn-ghost btn-sm nav-account" href="${ctx.user ? '/compte' : '/compte/connexion'}">${icon.user()}<span>${ctx.user ? tr.account : tr.login}</span></a>
      <a class="btn btn-tg btn-sm" href="${env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}<span>Telegram</span></a>
    </nav>
  </div>
</header>
<main>
${opts.body}
</main>
<footer class="foot">
  <div class="wrap">
    <div>
      <b>DOLVEBI PRONOSTIC SPORT</b><br>
      &copy; ${new Date().getFullYear()} Dolvebi Pronostic Sport. ${tr.footer_rights}<br>
      <a href="${env.TELEGRAM_URL}" target="_blank" rel="noopener" style="color:var(--blue)">t.me/dolvebipronosticsport</a>
    </div>
    <div class="warn"><span class="age">18+</span><span>${tr.footer_warning}</span></div>
  </div>
</footer>
<a class="tg-float" href="${env.TELEGRAM_URL}" target="_blank" rel="noopener" aria-label="${tr.join_telegram}">${icon.telegram()}</a>
</body>
</html>`;
}
