import type { Env } from './types';
import { safeEqual } from './payments';

const enc = new TextEncoder();

async function sign(secret: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(s))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export const ADMIN_COOKIE = 'dv_admin';
const SESSION_HOURS = 12;

export async function createSession(env: Env): Promise<string> {
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  return `${exp}.${await sign(env.SESSION_SECRET, `admin:${exp}`)}`;
}

export async function checkSession(env: Env, value: string | undefined): Promise<boolean> {
  if (!value || !env.SESSION_SECRET) return false;
  const [exp, sig] = value.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(await sign(env.SESSION_SECRET, `admin:${exp}`), sig);
}

export async function checkPassword(env: Env, given: string): Promise<boolean> {
  if (!env.ADMIN_PASSWORD) return false;
  // Comparaison sur les empreintes pour un temps constant quelle que soit la longueur.
  const a = await sign(env.SESSION_SECRET || 'x', `pw:${given}`);
  const b = await sign(env.SESSION_SECRET || 'x', `pw:${env.ADMIN_PASSWORD}`);
  return safeEqual(a, b);
}

export function randomToken(bytes = 24): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
