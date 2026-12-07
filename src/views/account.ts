import { html } from '../html';
import { icon } from '../icons';
import { pwInput } from './components';
import { LOCALES } from '../i18n';
import type { Purchase } from '../db';
import { layout, type Ctx } from './layout';

function fmtDate(ctx: Ctx, iso: string) {
  return new Intl.DateTimeFormat(LOCALES[ctx.lang], { timeZone: ctx.tz, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

export function authPage(ctx: Ctx, mode: 'login' | 'signup', o: { error?: string; email?: string; next?: string } = {}) {
  const { tr } = ctx;
  const isLogin = mode === 'login';
  const next = o.next ? `?suite=${encodeURIComponent(o.next)}` : '';
  const body = html`<section class="section"><div class="wrap">
    <div class="panel login-box">
      <h2 style="display:flex;gap:10px;align-items:center">${icon.user()} ${isLogin ? tr.login : tr.signup}</h2>
      <p class="muted">${isLogin ? tr.login_lead : tr.signup_lead}</p>
      ${o.error ? html`<div class="alert err">${o.error}</div>` : ''}
      <form method="post" action="${isLogin ? '/compte/connexion' : '/compte/inscription'}${next}">
        <div class="field"><label for="em">${tr.your_email}</label><input id="em" type="email" name="email" required autocomplete="email" value="${o.email ?? ''}"></div>
        <div class="field"><label for="pw">${tr.password}</label>
          ${pwInput({ id: 'pw', minlength: 8, autocomplete: isLogin ? 'current-password' : 'new-password', show: tr.show_pw, hide: tr.hide_pw })}
          ${isLogin ? '' : html`<span class="muted" style="font-size:.8rem">${tr.password_hint}</span>`}</div>
        <button class="btn btn-green btn-block" type="submit">${isLogin ? tr.login : tr.signup}</button>
      </form>
      <p class="muted center mt">${isLogin ? tr.no_account : tr.have_account}
        <a style="color:var(--green);font-weight:600" href="${isLogin ? '/compte/inscription' : '/compte/connexion'}${next}">${isLogin ? tr.signup : tr.login}</a></p>
    </div>
  </div></section>`;
  return layout(ctx, { title: isLogin ? tr.login : tr.signup, body });
}

export function accountPage(ctx: Ctx, d: { email: string; until: string | null; purchases: Purchase[] }) {
  const { tr } = ctx;
  const st = (p: Purchase) => (p.status === 'paid' ? html`<span class="pill won">${tr.paid}</span>`
    : p.status === 'failed' ? html`<span class="pill lost">${tr.failed_pay}</span>` : html`<span class="pill pending">${tr.pending_pay}</span>`);
  const body = html`<section class="section"><div class="wrap" style="max-width:760px">
    <div class="section-head">
      <div><h2>${icon.user()}${tr.account}</h2><p>${tr.welcome}, ${d.email}</p></div>
      <form method="post" action="/compte/deconnexion"><button class="btn btn-ghost btn-sm" type="submit">${icon.logout()}${tr.logout}</button></form>
    </div>
    ${d.until
      ? html`<div class="sub-active" style="margin-top:0">${icon.crown()}<span>${tr.sub_active} <b>${fmtDate(ctx, d.until)}</b></span></div>
        <div class="actions mt"><a class="btn btn-gold" href="/#vip">${icon.eye()}${tr.view_tip}</a></div>`
      : html`<div class="panel"><p>${tr.sub_none}</p><a class="btn btn-gold" href="/#abonnement">${icon.crown()}${tr.subscribe_now}</a></div>`}
    <div class="panel mt">
      <h3>${tr.my_payments}</h3>
      ${d.purchases.length ? html`<div class="table-wrap"><table class="table"><tbody>
        ${d.purchases.map((p) => html`<tr>
          <td>${fmtDate(ctx, p.created_at)}</td>
          <td>${p.amount} ${p.currency}</td>
          <td>${st(p)}</td>
          <td>${p.expires_at ? html`${tr.until_label} ${fmtDate(ctx, p.expires_at)}` : ''}</td>
        </tr>`)}</tbody></table></div>` : html`<p class="muted">–</p>`}
    </div>
  </div></section>`;
  return layout(ctx, { title: tr.account, body });
}
