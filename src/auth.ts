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

// ---------- Mots de passe (PBKDF2-SHA256) ----------

const PBKDF2_ITER = 100000;

function b64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function unb64(s: string): Uint8Array {
  const n = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(n + '='.repeat((4 - (n.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
}

async function derive(password: string, salt: Uint8Array, iter: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return ['pbkdf2', PBKDF2_ITER, b64(salt), b64(await derive(password, salt, PBKDF2_ITER))].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, iter, salt, hash] = stored.split('$');
  if (algo !== 'pbkdf2' || !iter || !salt || !hash) return false;
  return safeEqual(b64(await derive(password, unb64(salt), Number(iter))), hash);
}

/** Connexion administrateur : e-mail + mot de passe (empreinte stockée en secret). */
export async function checkAdminLogin(env: Env, email: string, password: string): Promise<boolean> {
  const emailOk = !!env.ADMIN_EMAIL && safeEqual(email.trim().toLowerCase(), env.ADMIN_EMAIL.trim().toLowerCase());
  const pwOk = env.ADMIN_PASSWORD_HASH ? await verifyPassword(password, env.ADMIN_PASSWORD_HASH) : await checkPassword(env, password);
  return emailOk && pwOk;
}

// ---------- Session client ----------

export const USER_COOKIE = 'dv_user';
const USER_DAYS = 60;
export const USER_SESSION_MAX_AGE = USER_DAYS * 86400;

export async function createUserSession(env: Env, userId: number): Promise<string> {
  const exp = Date.now() + USER_DAYS * 86400 * 1000;
  return [userId, exp, await sign(env.SESSION_SECRET, `user:${userId}:${exp}`)].join('.');
}

export async function readUserSession(env: Env, value: string | undefined): Promise<number | null> {
  if (!value || !env.SESSION_SECRET) return null;
  const [id, exp, sig] = value.split('.');
  if (!id || !exp || !sig || Number(exp) < Date.now()) return null;
  return safeEqual(await sign(env.SESSION_SECRET, `user:${id}:${exp}`), sig) ? Number(id) : null;
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
