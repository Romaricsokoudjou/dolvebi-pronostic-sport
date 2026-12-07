import { html } from '../html';
import { icon } from '../icons';
import type { Stats } from '../db';
import type { Kind, Status, Tip } from '../types';
import { historyList, longDate, statsSection, subscribeBox, telegramBand, timeOf, tipCard, type PayOptions } from './components';
import { layout, type Ctx } from './layout';

export function homePage(ctx: Ctx, d: {
  today: string; free: Tip[]; vip: Tip[]; until: string | null; history: Tip[]; stats: Stats;
  nextAt: string | null; pay: PayOptions; price: number; days: number; error?: string;
}) {
  const { tr } = ctx;
  const next = d.nextAt ? html`<span class="date-chip">${icon.clock()}${tr.next_publication} : ${timeOf(ctx, d.nextAt)}</span>` : '';
  const body = html`
  <section class="hero">
    <div class="wrap hero-grid">
      <div>
        <span class="eyebrow">${icon.target()}${tr.hero_eyebrow}</span>
        <h1>${tr.hero_title_1} <span>${tr.hero_title_2}</span></h1>
        <p class="lead">${tr.hero_lead}</p>
        <div class="hero-actions">
          <a class="btn btn-green" href="#gratuit">${icon.gift()}${tr.hero_cta_free}</a>
          <a class="btn btn-gold" href="#abonnement">${icon.crown()}${tr.hero_cta_vip}</a>
          <a class="btn btn-tg" href="${ctx.env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}${tr.join_telegram}</a>
        </div>
      </div>
      <div class="hero-logo"><img src="/img/logo.jpg" alt="Dolvebi Pronostic Sport" width="1185" height="300"></div>
    </div>
    <div class="wrap hero-points">
      <div class="hero-point">${icon.clock()}<b>${tr.point_daily}</b><span>${tr.point_daily_s}</span></div>
      <div class="hero-point">${icon.shield()}<b>${tr.point_transparent}</b><span>${tr.point_transparent_s}</span></div>
      <div class="hero-point">${icon.telegram()}<b>${tr.point_community}</b><span>${tr.point_community_s}</span></div>
    </div>
  </section>

  <section class="section" id="pronostics">
    <div class="wrap">
      <div class="day-banner">${icon.calendar()}<span>${longDate(ctx, d.today)}</span></div>
      <div class="board">
        <div class="board-col" id="gratuit">
          <div class="col-head free">
            <h2>${icon.gift()}${tr.free_title}</h2>
            <p>${tr.free_sub}</p>
          </div>
          ${d.free.length
            ? html`<div class="stack">${d.free.map((t) => tipCard(ctx, t))}</div>`
            : html`<div class="empty">${icon.clock()}<h3>${tr.free_empty_title}</h3><p>${tr.free_empty_text}</p>${next}</div>`}
        </div>
        <div class="board-col" id="vip">
          <div class="col-head vip">
            <h2>${icon.crown()}${tr.vip_title}</h2>
            <p>${tr.vip_sub}</p>
          </div>
          ${d.vip.length
            ? html`<div class="stack">${d.vip.map((t) => tipCard(ctx, t, { locked: !d.until }))}</div>`
            : html`<div class="empty vip">${icon.crown()}<h3>${tr.vip_empty_title}</h3><p>${tr.vip_empty_text}</p>${next}</div>`}
        </div>
      </div>
      ${subscribeBox(ctx, { price: d.price, days: d.days, pay: d.pay, error: d.error, until: d.until })}
    </div>
  </section>

  <section class="section" id="historique">
    <div class="wrap">
      <div class="section-head">
        <div><h2>${icon.history()}${tr.history_title}</h2><p>${tr.history_sub}</p></div>
        <a class="btn btn-ghost btn-sm" href="/historique">${tr.see_full_history}${icon.arrow()}</a>
      </div>
      ${historyList(ctx, d.history)}
    </div>
  </section>

  <section class="section" id="stats">
    <div class="wrap">
      <div class="section-head"><div><h2>${icon.chart()}${tr.stats_title}</h2><p>${tr.stats_sub}</p></div></div>
      ${statsSection(ctx, d.stats)}
      ${telegramBand(ctx)}
    </div>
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
