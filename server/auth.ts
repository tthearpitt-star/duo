import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { q } from './db';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const DAYS = 90;
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function hashSecret(secret: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scryptAsync(secret, salt, 32)).toString('hex')}`;
}
export async function checkSecret(secret: string, stored: string) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(await scryptAsync(secret, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const code = (n: number) => [...randomBytes(n)].map((b) => ALPHABET[b % ALPHABET.length]).join('');

export async function createSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await q(`INSERT INTO duo.auth_sessions VALUES ($1,$2, now() + interval '${DAYS} days')`, [sha(token), userId]);
  return token;
}
export const tokenFrom = (cookie = '') => /(?:^|;\s*)duo=([\w-]+)/.exec(cookie)?.[1];
export async function userFrom(cookie?: string): Promise<string | null> {
  const token = tokenFrom(cookie);
  if (!token) return null;
  const [row] = await q('SELECT user_id FROM duo.auth_sessions WHERE token_hash=$1 AND expires_at > now()', [sha(token)]);
  return row?.user_id ?? null;
}

/** Tiny in-memory limiter for login and pairing guesses. */
const hits = new Map<string, number[]>();
export function limited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}
