import type { Env } from './types';

export type Method = 'card' | 'crypto';

export function payOptions(env: Env) {
  return { card: !!env.NOTCHPAY_PUBLIC_KEY, crypto: !!env.NOWPAYMENTS_API_KEY };
}

export type Checkout = { url: string; ref: string; amount: number; currency: string };

/** NotchPay : carte bancaire internationale et Mobile Money. Encaissement en XAF. */
async function notchpayCheckout(env: Env, o: { purchaseId: string; email: string; priceUsd: number; origin: string; description: string }): Promise<Checkout> {
  const rate = Number(env.USD_XAF_RATE || '600');
  const amount = Math.ceil((o.priceUsd * rate) / 5) * 5;
  const res = await fetch('https://api.notchpay.co/payments', {
    method: 'POST',
    headers: { Authorization: env.NOTCHPAY_PUBLIC_KEY!, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      amount, currency: 'XAF', email: o.email, reference: o.purchaseId,
      callback: `${o.origin}/paiement/retour?p=${o.purchaseId}`, description: o.description,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || !data.authorization_url) throw new Error(`NotchPay ${res.status}: ${data.message ?? 'erreur'}`);
  return { url: data.authorization_url, ref: data.transaction?.reference ?? data.transaction ?? o.purchaseId, amount, currency: 'XAF' };
}

/** NOWPayments : facture crypto en USD. */
async function nowpaymentsCheckout(env: Env, o: { purchaseId: string; email: string; priceUsd: number; origin: string; description: string }): Promise<Checkout> {
  const res = await fetch('https://api.nowpayments.io/v1/invoice', {
    method: 'POST',
    headers: { 'x-api-key': env.NOWPAYMENTS_API_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      price_amount: o.priceUsd, price_currency: 'usd', order_id: o.purchaseId, order_description: o.description,
      ipn_callback_url: `${o.origin}/webhooks/nowpayments`,
      success_url: `${o.origin}/paiement/retour?p=${o.purchaseId}`,
      cancel_url: `${o.origin}/#vip`,
      is_fee_paid_by_user: false,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || !data.invoice_url) throw new Error(`NOWPayments ${res.status}: ${data.message ?? 'erreur'}`);
  return { url: data.invoice_url, ref: String(data.id), amount: o.priceUsd, currency: 'USD' };
}

export function startCheckout(env: Env, method: Method, o: Parameters<typeof notchpayCheckout>[1]) {
  return method === 'card' ? notchpayCheckout(env, o) : nowpaymentsCheckout(env, o);
}

/** Vérifie auprès de NotchPay le statut réel d'un paiement. */
export async function notchpayStatus(env: Env, reference: string): Promise<'paid' | 'failed' | 'pending'> {
  const res = await fetch(`https://api.notchpay.co/payments/${encodeURIComponent(reference)}`, {
    headers: { Authorization: env.NOTCHPAY_PUBLIC_KEY!, Accept: 'application/json' },
  });
  if (!res.ok) return 'pending';
  const data = (await res.json().catch(() => ({}))) as any;
  const s = data.transaction?.status;
  if (s === 'complete') return 'paid';
  if (s === 'failed' || s === 'canceled' || s === 'expired') return 'failed';
  return 'pending';
}

// ---------- Vérification des notifications (webhooks) ----------

const enc = new TextEncoder();

async function hmacHex(algo: 'SHA-256' | 'SHA-512', key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: algo }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function verifyNotchpay(env: Env, rawBody: string, signature: string | null): Promise<boolean> {
  if (!env.NOTCHPAY_HASH_KEY || !signature) return false;
  return safeEqual(await hmacHex('SHA-256', env.NOTCHPAY_HASH_KEY, rawBody), signature.toLowerCase());
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as any)[k])]));
  }
  return v;
}

export async function verifyNowpayments(env: Env, rawBody: string, signature: string | null): Promise<boolean> {
  if (!env.NOWPAYMENTS_IPN_SECRET || !signature) return false;
  let parsed: unknown;
  try { parsed = JSON.parse(rawBody); } catch { return false; }
  const expected = await hmacHex('SHA-512', env.NOWPAYMENTS_IPN_SECRET, JSON.stringify(sortKeys(parsed)));
  return safeEqual(expected, signature.toLowerCase());
}

export function nowpaymentsState(status: string): 'paid' | 'failed' | 'pending' {
  if (status === 'finished') return 'paid';
  if (status === 'failed' || status === 'expired' || status === 'refunded') return 'failed';
  return 'pending';
}
