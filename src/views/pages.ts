import { html } from '../html';
import { icon } from '../icons';
import type { Stats } from '../db';
import type { Kind, Status, Tip } from '../types';
import { comboTable, historyList, longDate, resultCard, sportLabel, statsSection, subscribeBox, telegramBand, timeOf, type PayOptions } from './components';
import { layout, shiftDate, type Ctx } from './layout';

export function homePage(ctx: Ctx, d: {
  today: string; day: string; offer?: Kind; sport?: string; free: Tip[]; vip: Tip[]; until: string | null; history: Tip[]; stats: Stats;
  nextAt: string | null; pay: PayOptions; price: number; days: number; error?: string;
}) {
  const { tr } = ctx;
  const isPast = d.day < d.today;
  const lockVip = !d.until && !isPast;
  const next = d.nextAt && d.day === d.today ? html`<span class="date-chip">${icon.clock()}${tr.next_publication} : ${timeOf(ctx, d.nextAt)}</span>` : '';
  const q = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const m: Record<string, string | undefined> = { jour: d.day === d.today ? undefined : d.day, offre: d.offer, sport: d.sport, ...over };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, v);
    const str = p.toString();
    return `/${str ? `?${str}` : ''}#pronostics`;
  };
  const chip = (label: string, on: boolean, href: string) => html`<a class="${on ? 'on' : ''}" href="${href}">${label}</a>`;
  const yesterday = shiftDate(d.today, -1), tomorrow = shiftDate(d.today, 1);
  const all = [...d.free, ...d.vip];
  const sports = [...new Set(all.flatMap((t) => t.selections.map((s) => s.sport)).filter(Boolean))];
  const keep = (t: Tip) => !d.sport || t.selections.some((s) => s.sport === d.sport);
  const free = d.offer === 'vip' ? [] : d.free.filter(keep);
  const vip = d.offer === 'free' ? [] : d.vip.filter(keep);

  const body = html`
  <section class="hero compact">
    <div class="wrap">
      <span class="eyebrow">${icon.target()}${tr.hero_eyebrow}</span>
      <h1>${tr.hero_title_1} <span>${tr.hero_title_2}</span></h1>
      <p class="lead">${tr.hero_lead}</p>
      <div class="hero-actions">
        <a class="btn btn-green" href="#pronostics">${icon.gift()}${tr.hero_cta_free}</a>
        <a class="btn btn-gold" href="#abonnement">${icon.crown()}${tr.hero_cta_vip}</a>
        <a class="btn btn-tg" href="${ctx.env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}${tr.join_telegram}</a>
      </div>
      <div class="hero-points">
        <div class="hero-point">${icon.clock()}<b>${tr.point_daily}</b><span>${tr.point_daily_s}</span></div>
        <div class="hero-point">${icon.shield()}<b>${tr.point_transparent}</b><span>${tr.point_transparent_s}</span></div>
        <div class="hero-point">${icon.telegram()}<b>${tr.point_community}</b><span>${tr.point_community_s}</span></div>
      </div>
    </div>
  </section>

  <section class="section" id="pronostics">
    <div class="wrap">
      <div class="section-head">
        <div><h2>${icon.ball()}${tr.predictions_title}</h2><p>${tr.predictions_sub}</p></div>
      </div>
      <div class="pred-panel">
        <div class="date-bar">
          <div class="filters">
            ${chip(tr.day_yesterday, d.day === yesterday, q({ jour: yesterday }))}
            ${chip(tr.day_today, d.day === d.today, q({ jour: undefined }))}
            ${chip(tr.day_tomorrow, d.day === tomorrow, q({ jour: tomorrow }))}
          </div>
          <form class="date-pick" method="get" action="/">
            <label class="sr" for="jour">${tr.pick_date}</label>
            ${icon.calendar()}
            <input id="jour" type="date" name="jour" value="${d.day}" max="${tomorrow}" onchange="this.form.submit()">
            ${d.offer ? html`<input type="hidden" name="offre" value="${d.offer}">` : ''}
            <noscript><button class="btn btn-ghost btn-sm" type="submit">${tr.go}</button></noscript>
          </form>
        </div>
        <div class="day-banner">${icon.calendar()}<span>${longDate(ctx, d.day)}</span>${next}</div>
        <div class="tabs">
          ${chip(tr.filter_all, !d.offer, q({ offre: undefined }))}
          ${chip(tr.filter_free, d.offer === 'free', q({ offre: 'free' }))}
          ${chip(tr.filter_vip, d.offer === 'vip', q({ offre: 'vip' }))}
          ${sports.length > 1 ? html`<span class="tabs-sep"></span>
            ${chip(tr.all_sports, !d.sport, q({ sport: undefined }))}
            ${sports.map((sp) => chip(sportLabel(ctx, sp), d.sport === sp, q({ sport: sp })))}` : ''}
        </div>
        ${free.length || vip.length ? html`
          ${free.length ? html`<div class="combo-group" id="gratuit">
            <h3 class="group-head free">${icon.gift()}${tr.free_title}<small>${tr.free_sub}</small></h3>
            ${free.map((t) => comboTable(ctx, t))}
          </div>` : ''}
          ${vip.length ? html`<div class="combo-group" id="vip">
            <h3 class="group-head vip">${icon.crown()}${tr.vip_title}<small>${tr.vip_sub}</small></h3>
            ${vip.map((t) => comboTable(ctx, t, { locked: lockVip }))}
          </div>` : ''}`
        : html`<div class="empty">${icon.clock()}<h3>${d.day === d.today ? tr.free_empty_title : tr.no_tips_day_title}</h3>
            <p>${d.day === d.today ? tr.free_empty_text : tr.no_tips_day_text}</p>${next}</div>`}
        <div class="pred-actions">
          <a class="btn btn-tg btn-sm" href="${ctx.env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}${tr.join_telegram}</a>
          <a class="btn btn-gold btn-sm" href="#abonnement">${icon.crown()}${tr.hero_cta_vip}</a>
          <a class="btn btn-ghost btn-sm" href="/historique">${icon.history()}${tr.see_full_history}</a>
        </div>
      </div>
      ${subscribeBox(ctx, { price: d.price, days: d.days, pay: d.pay, error: d.error, until: d.until })}
    </div>
  </section>

  <section class="section" id="historique">
    <div class="wrap">
      <div class="section-head">
        <div><h2>${icon.history()}${tr.latest_results}</h2><p>${tr.latest_results_sub}</p></div>
        <a class="btn btn-ghost btn-sm" href="/historique">${tr.see_full_history}${icon.arrow()}</a>
      </div>
      ${d.history.length ? html`<div class="res-grid">${d.history.map((t) => resultCard(ctx, t))}</div>`
        : html`<div class="empty">${icon.history()}<p>${tr.history_empty}</p></div>`}
    </div>
  </section>

  <section class="section" id="stats">
    <div class="wrap">
      <div class="section-head"><div><h2>${icon.chart()}${tr.stats_title}</h2><p>${tr.stats_sub}</p></div></div>
      ${statsSection(ctx, d.stats)}
    </div>
  </section>

  <section class="section">
    <div class="wrap info-grid">
      <div class="panel">
        <h2>${icon.target()}${tr.method_title}</h2>
        ${tr.method_text.split('|').map((p) => html`<p class="muted">${p}</p>`)}
      </div>
      <div class="panel" id="jeu-responsable">
        <h2>${icon.shield()}${tr.responsible_title}</h2>
        <p><b>${tr.responsible_lead}</b></p>
        <details class="more"><summary>${tr.see_more}</summary>
          <ul class="benefits">${tr.responsible_text.split('|').map((b) => html`<li>${icon.check()}<span>${b}</span></li>`)}</ul>
        </details>
      </div>
    </div>
    <div class="wrap">${telegramBand(ctx)}</div>
  </section>`;
  return layout(ctx, { body });
}

export function historyPage(ctx: Ctx, d: { tips: Tip[]; total: number; page: number; perPage: number; kind?: Kind; status?: Status }) {
  const { tr } = ctx;
  const q = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { type: d.kind, statut: d.status, page: d.page, ...over };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && !(k === 'page' && v === 1)) p.set(k, String(v));
    const s = p.toString();
    return `/historique${s ? `?${s}` : ''}`;
  };
  const f = (label: string, on: boolean, href: string) => html`<a class="${on ? 'on' : ''}" href="${href}">${label}</a>`;
  const pages = Math.max(1, Math.ceil(d.total / d.perPage));
  const body = html`<section class="section"><div class="wrap">
    <div class="section-head">
      <div><h2>${icon.history()}${tr.history_title}</h2><p>${tr.history_sub}</p></div>
    </div>
    <div class="filters" style="margin-bottom:10px">
      ${f(tr.filter_all, !d.kind, q({ type: undefined, page: 1 }))}
      ${f(tr.filter_free, d.kind === 'free', q({ type: 'free', page: 1 }))}
      ${f(tr.filter_vip, d.kind === 'vip', q({ type: 'vip', page: 1 }))}
    </div>
    <div class="filters" style="margin-bottom:24px">
      ${f(tr.filter_all, !d.status, q({ statut: undefined, page: 1 }))}
      ${f(tr.status_won, d.status === 'won', q({ statut: 'won', page: 1 }))}
      ${f(tr.status_lost, d.status === 'lost', q({ statut: 'lost', page: 1 }))}
      ${f(tr.status_pending, d.status === 'pending', q({ statut: 'pending', page: 1 }))}
      ${f(tr.status_void, d.status === 'void', q({ statut: 'void', page: 1 }))}
    </div>
    ${historyList(ctx, d.tips)}
    ${pages > 1 ? html`<div class="pager">
      ${d.page > 1 ? html`<a class="btn btn-ghost btn-sm" href="${q({ page: d.page - 1 })}">${tr.prev}</a>` : ''}
      <span class="date-chip">${d.page} / ${pages}</span>
      ${d.page < pages ? html`<a class="btn btn-ghost btn-sm" href="${q({ page: d.page + 1 })}">${tr.next}</a>` : ''}
    </div>` : ''}
    ${telegramBand(ctx)}
  </div></section>`;
  return layout(ctx, { title: tr.history_title, body });
}

export function paymentReturnPage(ctx: Ctx, d: { status: 'paid' | 'pending' | 'failed'; accessUrl?: string }) {
  const { tr } = ctx;
  const title = d.status === 'paid' ? tr.return_title_paid : d.status === 'pending' ? tr.return_title_pending : tr.return_title_failed;
  const text = d.status === 'paid' ? tr.return_text_paid : d.status === 'pending' ? tr.return_text_pending : tr.return_text_failed;
  const ic = d.status === 'paid' ? icon.check() : d.status === 'pending' ? icon.clock() : icon.x();
  const color = d.status === 'paid' ? 'var(--green)' : d.status === 'pending' ? 'var(--blue)' : 'var(--red)';
  const body = html`<section class="section"><div class="wrap" style="max-width:640px">
    <div class="panel center">
      <div class="lock-circle" style="margin:0 auto 14px;color:${color};border-color:${color};background:transparent">${ic}</div>
      <h2>${title}</h2>
      <p class="muted">${text}</p>
      ${d.accessUrl ? html`<input readonly value="${d.accessUrl}" onclick="this.select()" style="text-align:center;margin:10px 0 18px">` : ''}
      <div class="actions" style="justify-content:center">
        ${d.status === 'paid' ? html`<a class="btn btn-gold" href="/#vip">${icon.eye()}${tr.view_tip}</a>` : ''}
        <a class="btn btn-ghost" href="/">${tr.back_home}</a>
      </div>
    </div>
  </div></section>`;
  return layout(ctx, { title, body, refresh: d.status === 'pending' ? 6 : undefined });
}
