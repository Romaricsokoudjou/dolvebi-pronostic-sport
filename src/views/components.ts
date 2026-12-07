import { html, odds, raw } from '../html';
import { icon, statusIcon } from '../icons';
import { LOCALES, marketLabel } from '../i18n';
import type { KindStats, Stats } from '../db';
import type { Selection, Status, Tip } from '../types';
import type { Ctx } from './layout';

export function statusLabel(ctx: Ctx, s: Status) {
  return ({ won: ctx.tr.status_won, lost: ctx.tr.status_lost, pending: ctx.tr.status_pending, void: ctx.tr.status_void })[s];
}

export function pill(ctx: Ctx, s: Status) {
  return html`<span class="pill ${s}">${statusIcon(s)}${statusLabel(ctx, s)}</span>`;
}

export function kickoff(ctx: Ctx, iso: string) {
  return new Intl.DateTimeFormat(LOCALES[ctx.lang], {
    timeZone: ctx.tz, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(iso));
}

export function longDate(ctx: Ctx, date: string) {
  const s = new Intl.DateTimeFormat(LOCALES[ctx.lang], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${date}T12:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function timeOf(ctx: Ctx, iso: string) {
  return new Intl.DateTimeFormat(LOCALES[ctx.lang], { timeZone: ctx.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

function selRow(ctx: Ctx, s: Selection, showResult: boolean) {
  return html`<li class="sel">
    <div class="sel-comp">${icon.ball()}<span>${s.competition}</span><i class="dot"></i><span>${kickoff(ctx, s.kickoff)}</span></div>
    <div class="sel-teams">${s.home_team}<em>vs</em>${s.away_team}</div>
    <div class="sel-odds">
      <span class="odd">${odds(s.odds)}</span>
      ${showResult ? html`<span class="res ${s.result}" title="${statusLabel(ctx, s.result)}">${statusIcon(s.result)}</span>` : ''}
    </div>
    <div class="sel-pick">${marketLabel(ctx.lang, s.market)} <b>${s.pick}</b></div>
  </li>`;
}

const FAKE: Selection = {
  position: 0, sport: 'football', competition: 'Championnat', home_team: 'Équipe domicile', away_team: 'Équipe extérieur',
  kickoff: new Date().toISOString(), market: '1x2', pick: 'Sélection', odds: 1.85, result: 'pending',
};

export type PayOptions = { card: boolean; crypto: boolean };

/** Carte de pronostic : gratuite, VIP débloquée ou VIP masquée. */
export function tipCard(ctx: Ctx, tip: Tip, o: { locked?: boolean; pay?: PayOptions; error?: string } = {}) {
  const { tr } = ctx;
  const isVip = tip.kind === 'vip';
  const showResult = tip.status !== 'pending' || tip.selections.some((s) => s.result !== 'pending');
  const head = html`<div class="tip-head">
      <span class="tip-badge ${tip.kind}">${isVip ? icon.crown() : icon.gift()}${isVip ? tr.badge_vip : tr.badge_free}</span>
      ${o.locked ? html`<span class="pill void">${icon.lock()}${tip.selections.length} ${tr.matches}</span>`
        : isVip ? html`<span class="pill won">${icon.unlock()}${tr.unlocked}</span>` : pill(ctx, tip.status)}
    </div>
    ${tip.title ? html`<h3 class="tip-title">${tip.title}</h3>` : ''}
    <div class="tip-meta">
      <span>${icon.calendar()}${longDate(ctx, tip.tip_date)}</span>
      <span>${icon.clock()}${tr.published_at} ${timeOf(ctx, tip.publish_at)}</span>
      <span>${icon.list()}${tip.selections.length} ${tr.matches}</span>
    </div>`;

  if (o.locked) {
    const fakes = Array.from({ length: Math.min(3, tip.selections.length || 3) }, () => FAKE);
    const pay = o.pay ?? { card: false, crypto: false };
    const any = pay.card || pay.crypto;
    return html`<article class="tip-card vip locked" id="vip-${tip.id}">
      ${head}
      <div class="lock-overlay">
        <div class="lock-circle">${icon.lock()}</div>
        <h3>${tr.locked_title}</h3>
        <p>${tr.locked_text}</p>
        <div class="price">${odds(tip.price_usd).replace('.00', '')} $<small>USD</small></div>
        <p class="muted" style="font-size:.85rem">${tr.unlock_once}</p>
        ${o.error ? html`<div class="alert err">${o.error}</div>` : ''}
        ${any ? html`<form class="pay-form" method="post" action="/vip/${tip.id}/payer">
            <label class="sr" for="em-${tip.id}">${tr.your_email}</label>
            <input id="em-${tip.id}" type="email" name="email" required placeholder="${tr.your_email}" autocomplete="email">
            ${pay.card ? html`<button class="btn btn-gold" name="method" value="card" type="submit">${icon.card()}${tr.pay_card}</button>` : ''}
            ${pay.crypto ? html`<button class="btn btn-ghost" name="method" value="crypto" type="submit">${icon.zap()}${tr.pay_crypto}</button>` : ''}
          </form>
          <div class="pay-methods"><span>${icon.shield()}${tr.pay_secure}</span><span>${icon.zap()}${tr.instant_access}</span></div>`
        : html`<div class="alert info">${tr.pay_unavailable}</div>`}
      </div>
      <ul class="sel-list blur" aria-hidden="true">${fakes.map((s) => selRow(ctx, s, false))}</ul>
      <div class="tip-foot">
        <div class="total"><small>${tr.total_odds}</small><strong>${odds(tip.total_odds)}</strong></div>
        <a class="btn btn-tg btn-sm" href="${ctx.env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}Telegram</a>
      </div>
    </article>`;
  }

  return html`<article class="tip-card ${tip.kind}" id="${isVip ? `vip-${tip.id}` : `tip-${tip.id}`}">
    ${head}
    ${tip.analysis ? html`<div class="analysis"><b>${tr.analysis}.</b> ${tip.analysis}</div>` : ''}
    <ul class="sel-list">${tip.selections.map((s) => selRow(ctx, s, showResult))}</ul>
    <div class="tip-foot">
      <div class="total"><small>${tr.total_odds}</small><strong>${odds(tip.total_odds)}</strong></div>
      ${pill(ctx, tip.status)}
    </div>
  </article>`;
}

/** Ligne d'historique repliable. */
export function historyItem(ctx: Ctx, tip: Tip) {
  const { tr } = ctx;
  const isVip = tip.kind === 'vip';
  const first = tip.selections[0];
  const summary = tip.title || (first ? `${first.home_team} - ${first.away_team}${tip.selections.length > 1 ? ` +${tip.selections.length - 1}` : ''}` : '');
  return html`<details class="hist-card ${tip.kind}">
    <summary>
      <span class="kind-dot ${tip.kind}">${isVip ? icon.crown() : icon.gift()}</span>
      <span class="sum-main"><b>${summary}</b><span>${isVip ? tr.badge_vip : tr.badge_free} · ${tip.selections.length} ${tr.matches}</span></span>
      <span class="sum-odds">${odds(tip.total_odds)}</span>
      ${pill(ctx, tip.status)}
    </summary>
    <ul class="sel-list">${tip.selections.map((s) => selRow(ctx, s, true))}</ul>
  </details>`;
}

export function historyList(ctx: Ctx, tips: Tip[]) {
  if (!tips.length) return html`<div class="empty">${icon.history()}<p>${ctx.tr.history_empty}</p></div>`;
  const byDay = new Map<string, Tip[]>();
  for (const t of tips) byDay.set(t.tip_date, [...(byDay.get(t.tip_date) ?? []), t]);
  return html`${[...byDay.entries()].map(([d, list]) => html`<div class="day">
    <h3 class="day-head">${icon.calendar()}${longDate(ctx, d)}</h3>
    <div class="stack" style="gap:10px">${list.map((t) => historyItem(ctx, t))}</div>
  </div>`)}`;
}

function pct(n: number | null) { return n === null ? '–' : `${n.toFixed(1).replace('.0', '')} %`; }
function num(n: number | null) { return n === null ? '–' : odds(n); }

function kindBlock(ctx: Ctx, label: string, ic: ReturnType<typeof raw>, s: KindStats) {
  const { tr } = ctx;
  const decided = s.won + s.lost;
  return html`<div class="stat">
    <h3>${ic}${label}</h3>
    <div class="kv"><span>${tr.stat_total}</span><b>${s.total}</b></div>
    <div class="kv"><span>${tr.stat_won_lost}</span><b><span style="color:var(--green)">${s.won}</span> / <span style="color:var(--red)">${s.lost}</span></b></div>
    <div class="kv"><span>${tr.stat_winrate}</span><b>${pct(s.winRate)}</b></div>
    <div class="kv"><span>${tr.stat_avg_odds}</span><b>${num(s.avgWonOdds)}</b></div>
    <div class="kv"><span>${tr.stat_profit}</span><b style="color:${s.profitUnits >= 0 ? 'var(--green)' : 'var(--red)'}">${s.profitUnits > 0 ? '+' : ''}${s.profitUnits.toFixed(2)} ${tr.stat_units}</b></div>
    <div class="bar">${decided ? html`<i class="w" style="width:${(s.won / decided) * 100}%"></i><i class="l" style="width:${(s.lost / decided) * 100}%"></i>` : ''}</div>
  </div>`;
}

export function statsSection(ctx: Ctx, st: Stats) {
  const { tr } = ctx;
  const a = st.all;
  return html`<div class="stats-grid">
      <div class="stat"><div class="k">${icon.list()}${tr.stat_total}</div><div class="v">${a.total}</div>
        <div class="s">${a.pending} ${tr.stat_pending} · ${a.void} ${tr.stat_void}</div></div>
      <div class="stat"><div class="k">${icon.target()}${tr.stat_winrate}</div><div class="v green">${pct(a.winRate)}</div>
        <div class="s">${a.won} ${tr.wins} · ${a.lost} ${tr.losses}</div></div>
      <div class="stat"><div class="k">${icon.trophy()}${tr.stat_best}</div><div class="v gold">${num(a.bestOdds)}</div>
        <div class="s">${tr.stat_avg_odds} : ${num(a.avgWonOdds)}</div></div>
      <div class="stat"><div class="k">${icon.chart()}${tr.stat_last30}</div><div class="v">${pct(st.last30.winRate)}</div>
        <div class="s">${st.last30.won} ${tr.wins} · ${st.last30.lost} ${tr.losses}</div></div>
    </div>
    <div class="compare">
      ${kindBlock(ctx, tr.badge_free, icon.gift(), st.free)}
      ${kindBlock(ctx, tr.badge_vip, icon.crown(), st.vip)}
      <div class="stat">
        <h3>${icon.history()}${tr.stat_recent}</h3>
        <div class="form-dots">${st.recent.length ? st.recent.map((s) => html`<span class="res ${s}" title="${statusLabel(ctx, s)}">${statusIcon(s)}</span>`) : html`<span class="muted">–</span>`}</div>
        <div class="kv mt"><span>${tr.stat_streak}</span><b style="color:${st.streak.kind === 'lost' ? 'var(--red)' : 'var(--green)'}">${st.streak.kind ? `${st.streak.count} × ${st.streak.kind === 'won' ? tr.status_won : tr.status_lost}` : '–'}</b></div>
      </div>
    </div>
    <p class="stats-note">${icon.shield()}<span>${tr.stats_note}</span></p>`;
}

export function telegramBand(ctx: Ctx) {
  return html`<div class="tg-band">
    <div><h3>${ctx.tr.tg_title}</h3><p>${ctx.tr.tg_text}</p></div>
    <a class="btn btn-tg" href="${ctx.env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}${ctx.tr.join_telegram}</a>
  </div>`;
}
