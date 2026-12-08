import { html, odds, raw } from '../html';
import { icon, statusIcon } from '../icons';
import { LOCALES, marketLabel, pickLabel } from '../i18n';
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

function dayShort(ctx: Ctx, iso: string) {
  return new Intl.DateTimeFormat(LOCALES[ctx.lang], { timeZone: ctx.tz, weekday: 'short', day: '2-digit', month: 'short' }).format(new Date(iso));
}

function selRow(ctx: Ctx, s: Selection, showResult: boolean) {
  return html`<li class="sel ${showResult ? s.result : ''}">
    <div class="sel-time" title="${ctx.tr.kickoff_label}"><b>${timeOf(ctx, s.kickoff)}</b><small>${dayShort(ctx, s.kickoff)}</small></div>
    <div class="sel-body">
      <div class="sel-comp">${icon.ball()}<span>${s.competition}</span></div>
      <div class="sel-teams"><span>${s.home_team}</span><em>-</em><span>${s.away_team}</span></div>
      <div class="sel-pick"><span class="mk">${marketLabel(ctx.lang, s.market)}</span><b>${pickLabel(ctx.lang, s.market, s.pick, s.home_team, s.away_team)}</b></div>
    </div>
    <div class="sel-odds">
      <span class="odd">${odds(s.odds)}</span>
      ${showResult ? html`<span class="res ${s.result}" title="${statusLabel(ctx, s.result)}">${statusIcon(s.result)}</span>` : ''}
    </div>
  </li>`;
}

const bySchedule = (list: Selection[]) => [...list].sort((a, b) => a.kickoff.localeCompare(b.kickoff) || a.position - b.position);

const FAKE: Selection = {
  position: 0, sport: 'football', competition: 'Championnat', home_team: 'Équipe domicile', away_team: 'Équipe extérieur',
  kickoff: new Date().toISOString(), market: '1x2', pick: 'Sélection', odds: 1.85, result: 'pending',
};

export type PayOptions = { card: boolean; crypto: boolean };

/** Carte de pronostic : gratuite, VIP réservée aux abonnés, ou VIP visible. */
export function tipCard(ctx: Ctx, tip: Tip, o: { locked?: boolean } = {}) {
  const { tr } = ctx;
  const isVip = tip.kind === 'vip';
  const showResult = tip.status !== 'pending' || tip.selections.some((s) => s.result !== 'pending');
  const head = html`<div class="tip-head">
      <span class="tip-badge ${tip.kind}">${isVip ? icon.crown() : icon.gift()}${isVip ? tr.badge_vip : tr.badge_free}</span>
      ${o.locked ? html`<span class="pill void">${icon.lock()}${tip.selections.length} ${tr.matches}</span>` : ''}
    </div>
    ${tip.title ? html`<h3 class="tip-title">${tip.title}</h3>` : ''}
    <div class="tip-meta">
      <span>${icon.calendar()}${longDate(ctx, tip.tip_date)}</span>
      <span>${icon.list()}${tip.selections.length} ${tr.matches}</span>
    </div>`;

  if (o.locked) {
    const fakes = Array.from({ length: Math.min(3, tip.selections.length || 3) }, () => FAKE);
    return html`<article class="tip-card vip locked" id="vip-${tip.id}">
      ${head}
      <ul class="sel-list blur" aria-hidden="true">${fakes.map((s) => selRow(ctx, s, false))}</ul>
      <div class="lock-mini">${icon.lock()}<span>${tr.locked_text}</span></div>
      <div class="tip-foot">
        <div class="total"><small>${tr.total_odds}</small><strong>${odds(tip.total_odds)}</strong></div>
        <a class="btn btn-gold btn-sm" href="#abonnement">${icon.crown()}${tr.hero_cta_vip}</a>
      </div>
    </article>`;
  }

  return html`<article class="tip-card ${tip.kind}" id="${isVip ? `vip-${tip.id}` : `tip-${tip.id}`}">
    ${head}
    <ul class="sel-list">${bySchedule(tip.selections).map((s) => selRow(ctx, s, showResult))}</ul>
    ${tip.analysis ? html`<div class="analysis"><b>${tr.analysis}.</b> ${tip.analysis}</div>` : ''}
    <div class="tip-foot">
      <div class="total"><small>${tr.total_odds}</small><strong>${odds(tip.total_odds)}</strong></div>
      ${pill(ctx, tip.status)}
    </div>
  </article>`;
}

/** Encart d'abonnement VIP (30 USD pour 30 jours). */
export function subscribeBox(ctx: Ctx, o: { price: number; days: number; pay: PayOptions; error?: string; until: string | null }) {
  const { tr } = ctx;
  if (o.until) {
    const d = new Intl.DateTimeFormat(LOCALES[ctx.lang], { timeZone: ctx.tz, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(o.until));
    return html`<div class="sub-active">${icon.check()}<span>${tr.sub_active} <b>${d}</b></span></div>`;
  }
  const any = o.pay.card || o.pay.crypto;
  return html`<div class="sub-box" id="abonnement">
    <div class="sub-left">
      <span class="tip-badge vip">${icon.crown()}${tr.badge_vip}</span>
      <div class="price">${String(o.price).replace(/\.0+$/, '')} $<small>${tr.per_month}</small></div>
      <p class="muted">${tr.sub_period}</p>
      <ul class="benefits">${tr.vip_benefits.split('|').map((b) => html`<li>${icon.check()}<span>${b}</span></li>`)}</ul>
    </div>
    <div class="sub-right">
      ${o.error ? html`<div class="alert err">${o.error}</div>` : ''}
      ${!any ? html`<div class="alert info">${tr.pay_unavailable}</div>
          <a class="btn btn-tg btn-block" href="${ctx.env.TELEGRAM_URL}" target="_blank" rel="noopener">${icon.telegram()}${tr.join_telegram}</a>`
        : !ctx.user ? html`<p class="muted" style="margin-top:0">${tr.subscribe_login}</p>
          <div class="pay-form">
            <a class="btn btn-gold btn-block" href="/compte/inscription?suite=abonnement">${icon.user()}${tr.signup}</a>
            <a class="btn btn-ghost btn-block" href="/compte/connexion?suite=abonnement">${tr.login}</a>
          </div>`
        : html`<form class="pay-form" method="post" action="/vip/abonnement">
            <p class="muted" style="margin:0">${ctx.user.email}</p>
            ${o.pay.card ? html`<button class="btn btn-gold btn-block" name="method" value="card" type="submit">${icon.card()}${tr.pay_card}</button>` : ''}
            ${o.pay.crypto ? html`<button class="btn btn-ghost btn-block" name="method" value="crypto" type="submit">${icon.zap()}${tr.pay_crypto}</button>` : ''}
          </form>
          <div class="pay-methods"><span>${icon.shield()}${tr.pay_secure}</span><span>${icon.zap()}${tr.instant_access}</span></div>`}
    </div>
  </div>`;
}

/** Ligne d'historique repliable. */
export function historyItem(ctx: Ctx, tip: Tip) {
  const { tr } = ctx;
  const isVip = tip.kind === 'vip';
  const first = bySchedule(tip.selections)[0];
  const summary = tip.title || (first ? `${first.home_team} - ${first.away_team}${tip.selections.length > 1 ? ` +${tip.selections.length - 1}` : ''}` : '');
  return html`<details class="hist-card ${tip.kind}">
    <summary>
      <span class="kind-dot ${tip.kind}">${isVip ? icon.crown() : icon.gift()}</span>
      <span class="sum-main"><b>${summary}</b><span>${isVip ? tr.badge_vip : tr.badge_free} · ${tip.selections.length} ${tr.matches}</span></span>
      <span class="sum-odds">${odds(tip.total_odds)}</span>
      ${pill(ctx, tip.status)}
    </summary>
    <ul class="sel-list">${bySchedule(tip.selections).map((s) => selRow(ctx, s, true))}</ul>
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

/** Champ mot de passe avec bouton œil pour afficher ou masquer la saisie. */
export function pwInput(o: { id: string; autocomplete: string; minlength?: number; show: string; hide: string }) {
  const toggle = `var i=this.parentNode.querySelector('input'),s=i.type==='password';i.type=s?'text':'password';this.classList.toggle('on',s);this.setAttribute('aria-label',s?this.dataset.hide:this.dataset.show);this.setAttribute('aria-pressed',s)`;
  return html`<div class="pw-wrap">
    <input id="${o.id}" type="password" name="password" required ${o.minlength ? raw(`minlength="${o.minlength}"`) : ''} autocomplete="${o.autocomplete}">
    <button type="button" class="pw-toggle" aria-label="${o.show}" aria-pressed="false" data-show="${o.show}" data-hide="${o.hide}" onclick="${toggle}">${icon.eye('ic pw-eye')}${icon.eyeOff('ic pw-eye-off')}</button>
  </div>`;
}

export const SPORT_LABEL: Record<string, Record<string, string>> = {
  football: { fr: 'Football', en: 'Football', es: 'Fútbol', pt: 'Futebol' },
  basketball: { fr: 'Basketball', en: 'Basketball', es: 'Baloncesto', pt: 'Basquetebol' },
  tennis: { fr: 'Tennis', en: 'Tennis', es: 'Tenis', pt: 'Ténis' },
  handball: { fr: 'Handball', en: 'Handball', es: 'Balonmano', pt: 'Andebol' },
  volleyball: { fr: 'Volleyball', en: 'Volleyball', es: 'Voleibol', pt: 'Voleibol' },
  rugby: { fr: 'Rugby', en: 'Rugby', es: 'Rugby', pt: 'Râguebi' },
  hockey: { fr: 'Hockey', en: 'Hockey', es: 'Hockey', pt: 'Hóquei' },
  autre: { fr: 'Autre', en: 'Other', es: 'Otro', pt: 'Outro' },
};
export const sportLabel = (ctx: Ctx, s: string) => SPORT_LABEL[s]?.[ctx.lang] ?? s;

function tableRow(ctx: Ctx, s: Selection, showResult: boolean) {
  return html`<tr class="${showResult ? s.result : ''}">
    <td class="c-time"><b>${timeOf(ctx, s.kickoff)}</b><small>${sportLabel(ctx, s.sport)}</small></td>
    <td class="c-comp">${s.competition}</td>
    <td class="c-match"><span>${s.home_team}</span><em>VS</em><span>${s.away_team}</span></td>
    <td class="c-pick"><small>${marketLabel(ctx.lang, s.market)}</small><b>${pickLabel(ctx.lang, s.market, s.pick, s.home_team, s.away_team)}</b></td>
    <td class="c-odds"><span class="odd">${odds(s.odds)}</span></td>
    <td class="c-res">${showResult ? html`<span class="res ${s.result}" title="${statusLabel(ctx, s.result)}">${statusIcon(s.result)}</span>` : html`<span class="res pending" title="${statusLabel(ctx, 'pending')}">${statusIcon('pending')}</span>`}</td>
  </tr>`;
}

/** Combiné présenté en tableau (heure, compétition, match, pronostic, cote, résultat). */
export function comboTable(ctx: Ctx, tip: Tip, o: { locked?: boolean } = {}) {
  const { tr } = ctx;
  const isVip = tip.kind === 'vip';
  const showResult = tip.status !== 'pending' || tip.selections.some((s) => s.result !== 'pending');
  const rows = o.locked
    ? Array.from({ length: Math.max(1, tip.selections.length) }, () => tableRow(ctx, FAKE, false))
    : bySchedule(tip.selections).map((s) => tableRow(ctx, s, showResult));
  return html`<article class="combo ${tip.kind}${o.locked ? ' locked' : ''}" id="${isVip ? `vip-${tip.id}` : `tip-${tip.id}`}">
    <header class="combo-head">
      <span class="tip-badge ${tip.kind}">${isVip ? icon.crown() : icon.gift()}${isVip ? tr.badge_vip : tr.badge_free}</span>
      <span class="combo-title">${tip.title || `${tip.selections.length} ${tr.matches}`}</span>
      <span class="combo-total"><small>${tr.total_odds}</small><strong>${odds(tip.total_odds)}</strong></span>
      ${o.locked ? html`<span class="pill void">${icon.lock()}${tr.badge_vip}</span>` : pill(ctx, tip.status)}
    </header>
    <div class="ptable-wrap">
      <table class="ptable${o.locked ? ' blur' : ''}" ${o.locked ? raw('aria-hidden="true"') : ''}>
        <thead><tr><th>${tr.col_time}</th><th>${tr.col_comp}</th><th>${tr.col_match}</th><th>${tr.col_pick}</th><th>${tr.col_odds}</th><th>${tr.col_result}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${o.locked ? html`<div class="lock-over">
        <span class="lock-circle">${icon.lock()}</span>
        <p>${tr.locked_text}</p>
        <a class="btn btn-gold btn-sm" href="#abonnement">${icon.crown()}${tr.hero_cta_vip}</a>
      </div>` : ''}
    </div>
    ${!o.locked && tip.analysis ? html`<details class="crit"><summary>${icon.target()}${tr.see_analysis}</summary><p>${tip.analysis}</p></details>` : ''}
  </article>`;
}

/** Carte compacte d'un résultat passé. */
export function resultCard(ctx: Ctx, tip: Tip) {
  const { tr } = ctx;
  const isVip = tip.kind === 'vip';
  const first = bySchedule(tip.selections)[0];
  const summary = tip.title || (first ? `${first.home_team} - ${first.away_team}${tip.selections.length > 1 ? ` +${tip.selections.length - 1}` : ''}` : '');
  return html`<a class="res-card ${tip.status}" href="/?jour=${tip.tip_date}#pronostics">
    <span class="kind-dot ${tip.kind}">${isVip ? icon.crown() : icon.gift()}</span>
    <span class="rc-main"><b>${summary}</b><small>${longDate(ctx, tip.tip_date)} · ${tip.selections.length} ${tr.matches}</small></span>
    <span class="rc-side"><strong>${odds(tip.total_odds)}</strong>${pill(ctx, tip.status)}</span>
  </a>`;
}
