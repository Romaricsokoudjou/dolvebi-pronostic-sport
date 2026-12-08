import { html, odds, raw, Raw } from '../html';
import { icon, STATUS_LABEL } from '../icons';
import { pwInput } from './components';
import { MARKET_CODES, marketLabel } from '../i18n';
import type { Purchase } from '../db';
import type { Selection, Tip } from '../types';
import { isoToLocal, formatShortDate } from '../time';

const KIND_LABEL = { free: 'Gratuit', vip: 'VIP' };

function adminLayout(title: string, body: Raw, opts: { nav?: boolean } = { nav: true }) {
  return html`<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | Administration Dolvebi</title>
<link rel="icon" href="/img/ball.png">
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/app.css?v=7">
</head><body>
<header class="top"><div class="wrap">
  <a class="brand" href="/admin"><img class="brand-mark" src="/img/ball.png" alt="" width="34" height="34">
    <span class="brand-name"><b>DOLVEBI</b><small>Administration</small></span></a>
  ${opts.nav ? html`<nav class="nav">
    <a href="/admin">${icon.chart()} Tableau de bord</a>
    <a href="/admin/pronostics">${icon.list()} Pronostics</a>
    <a class="hide-sm" href="/admin/achats">${icon.card()} Paiements</a>
    <a class="hide-sm" href="/admin/membres">${icon.user()} Membres</a>
    <a class="hide-sm" href="/" target="_blank">${icon.eye()} Voir le site</a>
    <form method="post" action="/admin/logout" style="margin:0"><button class="btn btn-ghost btn-sm" type="submit">${icon.logout()}<span>Quitter</span></button></form>
  </nav>` : ''}
</div></header>
<main class="section"><div class="wrap">${body}</div></main>
</body></html>`;
}

export function loginPage(error?: string) {
  return adminLayout('Connexion', html`<div class="panel login-box">
    <h2 style="display:flex;gap:10px;align-items:center">${icon.lock()} Espace administrateur</h2>
    ${error ? html`<div class="alert err">${error}</div>` : ''}
    <form method="post" action="/admin/login">
      <div class="field"><label for="em">E-mail</label><input id="em" type="email" name="email" required autofocus autocomplete="username"></div>
      <div class="field"><label for="pw">Mot de passe</label>${pwInput({ id: 'pw', autocomplete: 'current-password', show: 'Afficher le mot de passe', hide: 'Masquer le mot de passe' })}</div>
      <button class="btn btn-green btn-block" type="submit">Se connecter</button>
    </form>
  </div>`, { nav: false });
}

function statusPill(s: string) {
  return html`<span class="pill ${s}">${STATUS_LABEL[s]}</span>`;
}

export function tipsPage(d: { tips: Tip[]; total: number; page: number; tz: string; today: string; flash?: string }) {
  const rows = d.tips.map((t) => {
    const pub = isoToLocal(t.publish_at, d.tz);
    const visible = t.is_published && new Date(t.publish_at) <= new Date();
    return html`<tr>
      <td><b>${formatShortDate(t.tip_date)}</b> <span class="muted">n° ${t.id}</span><br><span class="muted" style="font-size:.8rem">${pub.time}</span></td>
      <td><span class="tip-badge ${t.kind}">${KIND_LABEL[t.kind]}</span></td>
      <td>${t.title || t.selections.map((s) => `${s.home_team} - ${s.away_team}`).slice(0, 2).join(', ')}${t.selections.length > 2 ? '…' : ''}<br>
        <span class="muted" style="font-size:.8rem">${t.selections.length} matchs</span></td>
      <td><b>${odds(t.total_odds)}</b></td>
      <td>${t.is_published ? (visible ? html`<span class="pill won">En ligne</span>` : html`<span class="pill pending">Programmé</span>`) : html`<span class="pill void">Brouillon</span>`}</td>
      <td>${statusPill(t.status)}</td>
      <td><div class="actions">
        <a class="btn btn-ghost btn-sm" href="/admin/pronostics/${t.id}">${icon.edit()}Modifier</a>
        <a class="btn btn-green btn-sm" href="/admin/pronostics/${t.id}/resultats">${icon.check()}Résultats</a>
        <form method="post" action="/admin/pronostics/${t.id}/supprimer" onsubmit="return confirm('Supprimer définitivement ce pronostic et ses matchs ?')" style="margin:0">
          <button class="btn btn-danger btn-sm" type="submit" title="Supprimer">${icon.trash()}</button></form>
      </div></td>
    </tr>`;
  });
  const pages = Math.max(1, Math.ceil(d.total / 30));
  return adminLayout('Pronostics', html`
    <div class="section-head">
      <div><h2>${icon.list()} Pronostics</h2><p>Aujourd’hui : ${formatShortDate(d.today)} (heure de Douala). Les pronostics des jours passés passent automatiquement dans l’historique du site.</p></div>
      <div class="actions">
        <a class="btn btn-green" href="/admin/pronostics/nouveau?type=free">${icon.plus()}Pronostic gratuit</a>
        <a class="btn btn-gold" href="/admin/pronostics/nouveau?type=vip">${icon.plus()}Pronostic VIP</a>
      </div>
    </div>
    ${d.flash ? html`<div class="alert ok">${d.flash}</div>` : ''}
    <div class="panel table-wrap">
      ${d.tips.length ? html`<table class="table">
        <thead><tr><th>Date</th><th>Type</th><th>Matchs</th><th>Cote</th><th>Publication</th><th>Résultat</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table>` : html`<p class="muted center">Aucun pronostic pour le moment. Commencez par en créer un.</p>`}
    </div>
    ${pages > 1 ? html`<div class="pager">
      ${d.page > 1 ? html`<a class="btn btn-ghost btn-sm" href="/admin/pronostics?page=${d.page - 1}">Précédent</a>` : ''}
      <span class="date-chip">${d.page} / ${pages}</span>
      ${d.page < pages ? html`<a class="btn btn-ghost btn-sm" href="/admin/pronostics?page=${d.page + 1}">Suivant</a>` : ''}
    </div>` : ''}`);
}

function opt(v: string, label: string, cur: string) {
  return html`<option value="${v}" ${v === cur ? raw('selected') : ''}>${label}</option>`;
}

function selEditor(s: Selection, i: number, tz: string) {
  const k = s.kickoff && !Number.isNaN(Date.parse(s.kickoff)) ? isoToLocal(s.kickoff, tz) : { date: '', time: '' };
  const known = (MARKET_CODES as readonly string[]).includes(s.market);
  return html`<div class="sel-editor" data-sel>
    <div class="sel-editor-head"><span>Match <span data-num>${i + 1}</span></span>
      <button class="btn btn-danger btn-sm" type="button" data-remove>${icon.trash()}Retirer</button></div>
    <div class="row">
      <div class="field"><label>Sport</label><select name="sport">
        ${['football', 'basketball', 'tennis', 'handball', 'volleyball', 'rugby', 'hockey', 'autre'].map((v) => opt(v, v.charAt(0).toUpperCase() + v.slice(1), s.sport))}
      </select></div>
      <div class="field"><label>Compétition</label><input name="competition" required value="${s.competition}" placeholder="Ligue des champions"></div>
      <div class="field"><label>Date du match</label><input type="date" name="kick_date" required value="${k.date}"></div>
      <div class="field"><label>Heure (Douala)</label><input type="time" name="kick_time" required value="${k.time}"></div>
    </div>
    <div class="row">
      <div class="field"><label>Équipe à domicile</label><input name="home_team" required value="${s.home_team}"></div>
      <div class="field"><label>Équipe à l’extérieur</label><input name="away_team" required value="${s.away_team}"></div>
    </div>
    <div class="row">
      <div class="field"><label>Type de pari</label><select name="market">
        ${MARKET_CODES.map((c) => opt(c, marketLabel('fr', c), known ? s.market : ''))}
        ${opt('autre', 'Autre (préciser)', known ? '' : 'autre')}
      </select></div>
      <div class="field"><label>Type de pari (si autre)</label><input name="market_custom" value="${known ? '' : s.market}"></div>
      <div class="field"><label>Sélection</label><input name="pick" required value="${s.pick}" placeholder="1, X2, Plus de 2.5, Oui…"></div>
      <div class="field"><label>Cote</label><input type="number" step="0.01" min="1.01" name="odds" required value="${s.odds ? odds(s.odds) : ''}" data-odds></div>
      <div class="field"><label>Résultat</label><select name="result">
        ${(['pending', 'won', 'lost', 'void'] as const).map((r) => opt(r, STATUS_LABEL[r], s.result))}
      </select></div>
    </div>
  </div>`;
}

const EMPTY_SEL: Selection = { position: 0, sport: 'football', competition: '', home_team: '', away_team: '', kickoff: '', market: '1x2', pick: '', odds: 0, result: 'pending' };

export function editorPage(d: { tip: Partial<Tip> & { kind: 'free' | 'vip'; selections: Selection[] }; tz: string; today: string; errors?: string[]; vipMin: number; freeMin: number; defaultPrice: number }) {
  const t = d.tip;
  const pub = t.publish_at ? isoToLocal(t.publish_at, d.tz) : { date: '', time: '' };
  const publishChecked = t.id ? t.is_published : t.is_published !== false;
  const sels = t.selections.length ? t.selections : Array.from({ length: t.kind === 'vip' ? 5 : 2 }, () => EMPTY_SEL);
  const rules = t.kind === 'vip'
    ? `5 à 7 matchs${d.vipMin > 1 ? `, cote totale d’au moins ${odds(d.vipMin)}` : ''}.`
    : `2 à 3 matchs, cote totale d’au moins ${odds(d.freeMin)}.`;
  return adminLayout(t.id ? 'Modifier un pronostic' : 'Nouveau pronostic', html`
    <div class="section-head"><div>
      <h2>${t.kind === 'vip' ? icon.crown() : icon.gift()} ${t.id ? 'Modifier' : 'Nouveau'} pronostic ${KIND_LABEL[t.kind]}</h2>
      <p>Règle : ${rules} Les règles sont vérifiées au moment de la publication.</p></div>
      <a class="btn btn-ghost btn-sm" href="/admin/pronostics">Retour</a></div>
    ${d.errors?.length ? html`<div class="alert err"><div>${d.errors.map((e) => html`<div>${e}</div>`)}</div></div>` : ''}
    <form method="post" action="${t.id ? `/admin/pronostics/${t.id}` : '/admin/pronostics'}" id="tip-form">
      <input type="hidden" name="kind" value="${t.kind}">
      <div class="panel">
        <div class="row">
          <div class="field"><label>Journée du pronostic</label><input type="date" name="tip_date" required value="${t.tip_date ?? d.today}"></div>
          <div class="field"><label>Programmer : date (facultatif)</label><input type="date" name="publish_date" value="${pub.date}"></div>
          <div class="field"><label>Programmer : heure de Douala (facultatif)</label><input type="time" name="publish_time" value="${pub.time}"></div>
        </div>
        <div class="field"><label>Titre (facultatif)</label><input name="title" value="${t.title ?? ''}" placeholder="Combiné Ligue des champions"></div>
        <div class="field"><label>Analyse (facultative, visible avec le pronostic)</label><textarea name="analysis" rows="3">${t.analysis ?? ''}</textarea></div>
      </div>

      <div class="panel">
        <h3>Matchs du combiné</h3>
        <div id="sels">${sels.map((s, i) => selEditor(s, i, d.tz))}</div>
        <template id="sel-tpl">${selEditor(EMPTY_SEL, 0, d.tz)}</template>
        <button class="btn btn-ghost" type="button" id="add-sel">${icon.plus()}Ajouter un match</button>
      </div>

      <div class="panel">
        <div class="row">
          <div class="field"><label>Cote totale du combiné</label>
            <input type="number" step="0.01" min="1" name="total_odds" id="total" value="${t.total_odds ? odds(t.total_odds) : ''}" required>
            <span class="muted" style="font-size:.8rem">Calculée automatiquement : <b id="calc">–</b> <button class="btn btn-ghost btn-sm" type="button" id="use-calc">Utiliser</button></span></div>
          <div class="field"><label>Statut du pronostic</label><select name="status">
            ${(['pending', 'won', 'lost', 'void'] as const).map((r) => opt(r, STATUS_LABEL[r], t.status ?? 'pending'))}
          </select></div>
        </div>
        <label class="check"><input type="checkbox" name="is_published" value="1" ${publishChecked ? raw('checked') : ''}>
          Publier sur le site</label>
        <p class="muted" style="font-size:.85rem">Coché : le pronostic est visible dès l’enregistrement (ou à l’heure programmée si vous en avez indiqué une). Décoché : il reste un brouillon invisible.</p>
        <div class="actions mt">
          <button class="btn btn-green" type="submit">${icon.check()}Enregistrer</button>
          <a class="btn btn-ghost" href="/admin/pronostics">Annuler</a>
        </div>
      </div>
    </form>
    ${t.id ? html`<form method="post" action="/admin/pronostics/${t.id}/supprimer" onsubmit="return confirm('Supprimer définitivement ce pronostic ?')" class="mt">
      <button class="btn btn-danger btn-sm" type="submit">${icon.trash()}Supprimer ce pronostic</button></form>` : ''}
    <script>
    (function () {
      var box = document.getElementById('sels'), tpl = document.getElementById('sel-tpl');
      function renumber() { box.querySelectorAll('[data-sel]').forEach(function (el, i) { el.querySelector('[data-num]').textContent = i + 1; }); calc(); }
      function calc() {
        var p = 1, n = 0;
        box.querySelectorAll('[data-odds]').forEach(function (i) { var v = parseFloat(i.value); if (v > 0) { p *= v; n++; } });
        document.getElementById('calc').textContent = n ? p.toFixed(2) : '–';
        return n ? p.toFixed(2) : '';
      }
      document.getElementById('add-sel').onclick = function () { box.appendChild(tpl.content.cloneNode(true)); renumber(); };
      box.addEventListener('click', function (e) { var b = e.target.closest('[data-remove]'); if (b && box.children.length > 1) { b.closest('[data-sel]').remove(); renumber(); } });
      box.addEventListener('input', calc);
      document.getElementById('use-calc').onclick = function () { var v = calc(); if (v) document.getElementById('total').value = v; };
      var tot = document.getElementById('total');
      box.addEventListener('change', function () { if (!tot.dataset.touched) { var v = calc(); if (v) tot.value = v; } });
      tot.addEventListener('input', function () { tot.dataset.touched = '1'; });
      calc();
    })();
    </script>`);
}

export function resultsPage(d: { tip: Tip; tz: string; flash?: string }) {
  const t = d.tip;
  return adminLayout('Résultats', html`
    <div class="section-head"><div>
      <h2>${icon.check()} Résultats : ${KIND_LABEL[t.kind]} du ${formatShortDate(t.tip_date)}</h2>
      <p>Cote totale ${odds(t.total_odds)}. Le statut se calcule seul : Gagné si toutes les sélections sont gagnantes (ou annulées), Perdu dès qu’une sélection est perdante.</p></div>
      <a class="btn btn-ghost btn-sm" href="/admin/pronostics">Retour</a></div>
    ${d.flash ? html`<div class="alert ok">${d.flash}</div>` : ''}
    <form method="post" action="/admin/pronostics/${t.id}/resultats" class="panel">
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Match</th><th>Pari</th><th>Cote</th><th>Résultat</th></tr></thead>
        <tbody>${t.selections.map((s) => html`<tr>
          <td><b>${s.home_team} - ${s.away_team}</b><br><span class="muted" style="font-size:.8rem">${s.competition} · ${isoToLocal(s.kickoff, d.tz).date} ${isoToLocal(s.kickoff, d.tz).time}</span></td>
          <td>${marketLabel('fr', s.market)} : <b>${s.pick}</b></td>
          <td>${odds(s.odds)}</td>
          <td><select name="r_${s.id}" style="min-width:130px">${(['pending', 'won', 'lost', 'void'] as const).map((r) => opt(r, STATUS_LABEL[r], s.result))}</select></td>
        </tr>`)}</tbody></table></div>
      <div class="row mt">
        <div class="field"><label>Statut du combiné</label><select name="status">
          ${opt('auto', 'Automatique (selon les sélections)', 'auto')}
          ${(['pending', 'won', 'lost', 'void'] as const).map((r) => opt(r, `Forcer : ${STATUS_LABEL[r]}`, ''))}
        </select></div>
      </div>
      <p class="muted" style="font-size:.85rem">Forcer « Annulé » sert lorsque le bookmaker annule tout le pari. Actuellement : ${STATUS_LABEL[t.status]}.</p>
      <button class="btn btn-green" type="submit">${icon.check()}Enregistrer les résultats</button>
    </form>`);
}

export function purchasesPage(d: { purchases: Purchase[]; tz: string; flash?: string }) {
  return adminLayout('Paiements', html`
    <div class="section-head"><div><h2>${icon.card()} Paiements et abonnements VIP</h2><p>Les 100 derniers paiements. L’accès à tous les VIP est ouvert automatiquement dès la confirmation du prestataire, pour la durée achetée.</p></div></div>
    ${d.flash ? html`<div class="alert ok">${d.flash}</div>` : ''}
    <div class="panel table-wrap">${d.purchases.length ? html`<table class="table">
      <thead><tr><th>Date</th><th>E-mail</th><th>Fin d’accès</th><th>Moyen</th><th>Montant</th><th>Statut</th><th></th></tr></thead>
      <tbody>${d.purchases.map((p) => html`<tr>
        <td>${isoToLocal(p.created_at, d.tz).date} ${isoToLocal(p.created_at, d.tz).time}</td>
        <td>${p.email}</td>
        <td>${p.expires_at ? html`${isoToLocal(p.expires_at, d.tz).date}${new Date(p.expires_at) < new Date() ? html` <span class="muted">(expiré)</span>` : ''}` : '–'}</td>
        <td>${p.provider === 'notchpay' ? 'Carte / Mobile Money' : p.provider === 'nowpayments' ? 'Crypto' : 'Manuel'}</td>
        <td>${p.amount} ${p.currency}</td>
        <td>${p.status === 'paid' ? html`<span class="pill won">Payé</span>` : p.status === 'failed' ? html`<span class="pill lost">Échoué</span>` : html`<span class="pill pending">En attente</span>`}</td>
        <td>${p.status === 'paid' ? html`<input readonly value="/acces/${p.access_token}" onclick="this.select()" style="min-width:200px;font-size:.8rem">` : ''}</td>
      </tr>`)}</tbody></table>` : html`<p class="muted center">Aucun achat pour le moment.</p>`}</div>
    <div class="panel">
      <h3>Accorder un accès manuellement</h3>
      <p class="muted">En cas de paiement reçu hors du site. Si le client a un compte avec cet e-mail, l’accès s’ajoute à son compte. Un lien d’accès est aussi créé : vous pouvez l’envoyer au client.</p>
      <form method="post" action="/admin/achats/manuel" class="row">
        <div class="field"><label>E-mail du client</label><input type="email" name="email" required></div>
        <div class="field"><label>Durée (jours)</label><input type="number" name="days" value="30" required min="1" max="366"></div>
        <div class="field" style="align-self:end"><button class="btn btn-gold" type="submit">${icon.unlock()}Accorder l’accès</button></div>
      </form>
    </div>`);
}

function eur(n: number) { return `${n.toFixed(2).replace('.00', '')} $`; }

function topList(items: { label: string; n: number }[], empty = 'Pas encore de données') {
  if (!items.length) return html`<p class="muted">${empty}</p>`;
  const max = Math.max(...items.map((i) => i.n), 1);
  return html`<ul class="toplist">${items.map((i) => html`<li><span>${i.label}</span><b>${i.n}</b><div class="meter"><i style="width:${(i.n / max) * 100}%"></i></div></li>`)}</ul>`;
}

export function dashboardPage(d: { dash: import('../db').Dashboard; purchases: Purchase[]; tz: string; today: string }) {
  const x = d.dash;
  const max = Math.max(...x.daily.map((r) => r.visitors), 1);
  const dayLbl = (day: string) => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
  return adminLayout('Tableau de bord', html`
    <div class="section-head"><div><h2>${icon.chart()} Tableau de bord</h2><p>${formatShortDate(d.today)}, heure de Douala. Visiteurs comptés sans cookie, une fois par jour et par appareil.</p></div>
      <div class="actions">
        <a class="btn btn-green" href="/admin/pronostics/nouveau?type=free">${icon.plus()}Pronostic gratuit</a>
        <a class="btn btn-gold" href="/admin/pronostics/nouveau?type=vip">${icon.plus()}Pronostic VIP</a>
      </div></div>
    <div class="kpis">
      <div class="stat"><div class="k">${icon.user()}Visiteurs aujourd’hui</div><div class="v">${x.visitors.today}</div><div class="s">${x.views.today} pages vues</div></div>
      <div class="stat"><div class="k">${icon.eye()}Visiteurs 7 / 30 jours</div><div class="v">${x.visitors.d7}</div><div class="s">${x.visitors.d30} sur 30 jours · ${x.views.d30} pages vues</div></div>
      <div class="stat"><div class="k">${icon.card()}Revenus</div><div class="v gold">${eur(x.revenue.month)}</div><div class="s">ce mois · ${eur(x.revenue.total)} au total (${x.revenue.count} paiements)</div></div>
      <div class="stat"><div class="k">${icon.crown()}Abonnés actifs</div><div class="v green">${x.activeSubs}</div><div class="s">${x.members} membres inscrits · ${x.newMembers7} nouveaux en 7 jours</div></div>
    </div>
    <div class="panel">
      <h3>Visiteurs par jour (14 derniers jours)</h3>
      <div class="bars">${x.daily.map((r) => html`<div class="b" title="${r.visitors} visiteurs, ${r.views} pages vues"><em>${r.visitors || ''}</em><i style="height:${(r.visitors / max) * 120}px"></i><span>${dayLbl(r.day)}</span></div>`)}</div>
    </div>
    <div class="grid-3 mt">
      <div class="panel" style="margin:0"><h3>Pages les plus vues</h3>${topList(x.pages)}</div>
      <div class="panel" style="margin:0"><h3>Pays</h3>${topList(x.countries)}</div>
      <div class="panel" style="margin:0"><h3>Provenance</h3>${topList(x.referrers)}</div>
      <div class="panel" style="margin:0"><h3>Appareils</h3>${topList(x.devices)}</div>
    </div>
    <div class="panel mt">
      <div class="section-head" style="margin-bottom:8px"><h3 style="margin:0">Derniers paiements</h3><a class="btn btn-ghost btn-sm" href="/admin/achats">Tout voir</a></div>
      ${paymentsTable(d.purchases.slice(0, 8), d.tz)}
    </div>`);
}

function paymentsTable(list: Purchase[], tz: string) {
  if (!list.length) return html`<p class="muted center">Aucun paiement pour le moment.</p>`;
  return html`<div class="table-wrap"><table class="table">
    <thead><tr><th>Date</th><th>E-mail</th><th>Moyen</th><th>Montant</th><th>Statut</th><th>Fin d’accès</th></tr></thead>
    <tbody>${list.map((p) => html`<tr>
      <td>${isoToLocal(p.created_at, tz).date} ${isoToLocal(p.created_at, tz).time}</td>
      <td>${p.email}</td>
      <td>${p.provider === 'notchpay' ? 'Carte / Mobile Money' : p.provider === 'nowpayments' ? 'Crypto' : 'Manuel'}</td>
      <td>${p.amount} ${p.currency}</td>
      <td>${p.status === 'paid' ? html`<span class="pill won">Payé</span>` : p.status === 'failed' ? html`<span class="pill lost">Échoué</span>` : html`<span class="pill pending">En attente</span>`}</td>
      <td>${p.expires_at ? isoToLocal(p.expires_at, tz).date : '–'}</td>
    </tr>`)}</tbody></table></div>`;
}

export function membersPage(d: { members: import('../db').Member[]; tz: string }) {
  const active = d.members.filter((m) => m.until).length;
  return adminLayout('Membres', html`
    <div class="section-head"><div><h2>${icon.user()} Membres</h2><p>${d.members.length} comptes, dont ${active} avec un abonnement VIP actif.</p></div></div>
    <div class="panel table-wrap">${d.members.length ? html`<table class="table">
      <thead><tr><th>E-mail</th><th>Inscrit le</th><th>Dernière connexion</th><th>Abonnement</th><th>Total payé</th></tr></thead>
      <tbody>${d.members.map((m) => html`<tr>
        <td>${m.email}</td>
        <td>${isoToLocal(m.created_at, d.tz).date}</td>
        <td>${m.last_login_at ? isoToLocal(m.last_login_at, d.tz).date : '–'}</td>
        <td>${m.until ? html`<span class="pill won">Actif jusqu’au ${isoToLocal(m.until, d.tz).date}</span>` : html`<span class="pill void">Aucun</span>`}</td>
        <td>${eur(m.paid_total)}</td>
      </tr>`)}</tbody></table>` : html`<p class="muted center">Aucun membre inscrit pour le moment.</p>`}</div>`);
}
