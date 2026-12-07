import { html, odds, raw, Raw } from '../html';
import { icon, STATUS_LABEL } from '../icons';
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
<link rel="stylesheet" href="/css/app.css?v=3">
</head><body>
<header class="top"><div class="wrap">
  <a class="brand" href="/admin"><img class="brand-mark" src="/img/ball.png" alt="" width="34" height="34">
    <span class="brand-name"><b>DOLVEBI</b><small>Administration</small></span></a>
  ${opts.nav ? html`<nav class="nav">
    <a href="/admin">${icon.list()} Pronostics</a>
    <a class="hide-sm" href="/admin/achats">${icon.card()} Achats</a>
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
      <div class="field"><label for="pw">Mot de passe</label><input id="pw" type="password" name="password" required autofocus autocomplete="current-password"></div>
      <button class="btn btn-green btn-block" type="submit">Se connecter</button>
    </form>
  </div>`, { nav: false });
}

function statusPill(s: string) {
  return html`<span class="pill ${s}">${STATUS_LABEL[s]}</span>`;
}

export function dashboardPage(d: { tips: Tip[]; total: number; page: number; tz: string; today: string; flash?: string }) {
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
      </div></td>
    </tr>`;
  });
  const pages = Math.max(1, Math.ceil(d.total / 30));
  return adminLayout('Pronostics', html`
    <div class="section-head">
      <div><h2>${icon.list()} Pronostics</h2><p>Aujourd’hui : ${formatShortDate(d.today)} (heure de Douala)</p></div>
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
      ${d.page > 1 ? html`<a class="btn btn-ghost btn-sm" href="/admin?page=${d.page - 1}">Précédent</a>` : ''}
      <span class="date-chip">${d.page} / ${pages}</span>
      ${d.page < pages ? html`<a class="btn btn-ghost btn-sm" href="/admin?page=${d.page + 1}">Suivant</a>` : ''}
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
  const pub = t.publish_at ? isoToLocal(t.publish_at, d.tz) : { date: d.today, time: '09:00' };
  const sels = t.selections.length ? t.selections : Array.from({ length: t.kind === 'vip' ? 5 : 2 }, () => EMPTY_SEL);
  const rules = t.kind === 'vip'
    ? `5 à 7 matchs, cote totale d’au moins ${odds(d.vipMin)}.`
    : `2 à 3 matchs, cote totale d’au moins ${odds(d.freeMin)}.`;
  return adminLayout(t.id ? 'Modifier un pronostic' : 'Nouveau pronostic', html`
    <div class="section-head"><div>
      <h2>${t.kind === 'vip' ? icon.crown() : icon.gift()} ${t.id ? 'Modifier' : 'Nouveau'} pronostic ${KIND_LABEL[t.kind]}</h2>
      <p>Règle : ${rules} Les règles sont vérifiées au moment de la publication.</p></div>
      <a class="btn btn-ghost btn-sm" href="/admin">Retour</a></div>
    ${d.errors?.length ? html`<div class="alert err"><div>${d.errors.map((e) => html`<div>${e}</div>`)}</div></div>` : ''}
    <form method="post" action="${t.id ? `/admin/pronostics/${t.id}` : '/admin/pronostics'}" id="tip-form">
      <input type="hidden" name="kind" value="${t.kind}">
      <div class="panel">
        <div class="row">
          <div class="field"><label>Journée du pronostic</label><input type="date" name="tip_date" required value="${t.tip_date ?? d.today}"></div>
          <div class="field"><label>Date de publication</label><input type="date" name="publish_date" required value="${pub.date}"></div>
          <div class="field"><label>Heure de publication (Douala)</label><input type="time" name="publish_time" required value="${pub.time}"></div>
          ${t.kind === 'vip' ? html`<div class="field"><label>Prix de déblocage (USD)</label><input type="number" step="0.01" min="0.5" name="price_usd" value="${odds(t.price_usd ?? d.defaultPrice)}"></div>` : ''}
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
        <label class="check"><input type="checkbox" name="is_published" value="1" ${t.is_published ? raw('checked') : ''}>
          Valider la publication (visible sur le site à l’heure indiquée)</label>
        <p class="muted" style="font-size:.85rem">Sans cette case, le pronostic reste un brouillon modifiable et invisible. Une fois publié, il ne peut plus être supprimé : il reste dans l’historique.</p>
        <div class="actions mt">
          <button class="btn btn-green" type="submit">${icon.check()}Enregistrer</button>
          <a class="btn btn-ghost" href="/admin">Annuler</a>
        </div>
      </div>
    </form>
    ${t.id && !t.is_published ? html`<form method="post" action="/admin/pronostics/${t.id}/supprimer" onsubmit="return confirm('Supprimer ce brouillon ?')" class="mt">
      <button class="btn btn-danger btn-sm" type="submit">${icon.trash()}Supprimer ce brouillon</button></form>` : ''}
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
      <a class="btn btn-ghost btn-sm" href="/admin">Retour</a></div>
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

export function purchasesPage(d: { purchases: (Purchase & { tip_date: string })[]; tz: string; flash?: string }) {
  return adminLayout('Achats', html`
    <div class="section-head"><div><h2>${icon.card()} Achats VIP</h2><p>Les 100 derniers paiements. L’accès est accordé automatiquement dès la confirmation du prestataire.</p></div></div>
    ${d.flash ? html`<div class="alert ok">${d.flash}</div>` : ''}
    <div class="panel table-wrap">${d.purchases.length ? html`<table class="table">
      <thead><tr><th>Date</th><th>E-mail</th><th>Pronostic</th><th>Moyen</th><th>Montant</th><th>Statut</th><th></th></tr></thead>
      <tbody>${d.purchases.map((p) => html`<tr>
        <td>${isoToLocal(p.created_at, d.tz).date} ${isoToLocal(p.created_at, d.tz).time}</td>
        <td>${p.email}</td>
        <td>VIP du ${formatShortDate(p.tip_date)}</td>
        <td>${p.provider === 'notchpay' ? 'Carte / Mobile Money' : p.provider === 'nowpayments' ? 'Crypto' : 'Manuel'}</td>
        <td>${p.amount} ${p.currency}</td>
        <td>${p.status === 'paid' ? html`<span class="pill won">Payé</span>` : p.status === 'failed' ? html`<span class="pill lost">Échoué</span>` : html`<span class="pill pending">En attente</span>`}</td>
        <td>${p.status === 'paid' ? html`<input readonly value="/acces/${p.access_token}" onclick="this.select()" style="min-width:200px;font-size:.8rem">` : ''}</td>
      </tr>`)}</tbody></table>` : html`<p class="muted center">Aucun achat pour le moment.</p>`}</div>
    <div class="panel">
      <h3>Accorder un accès manuellement</h3>
      <p class="muted">En cas de paiement reçu hors du site. Un lien d’accès est créé : envoyez-le au client.</p>
      <form method="post" action="/admin/achats/manuel" class="row">
        <div class="field"><label>E-mail du client</label><input type="email" name="email" required></div>
        <div class="field"><label>Numéro du pronostic VIP</label><input type="number" name="tip_id" required min="1"></div>
        <div class="field" style="align-self:end"><button class="btn btn-gold" type="submit">${icon.unlock()}Accorder l’accès</button></div>
      </form>
    </div>`);
}
