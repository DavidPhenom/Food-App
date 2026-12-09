import crypto from 'node:crypto';
import { b64, unb64, hmac, safeEq, HttpError } from './util.mjs';
export const hashPassword = (pw, salt = crypto.randomBytes(16).toString('hex')) => `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
export const checkPassword = (pw, stored) => { const [salt, h] = String(stored).split(':'); if (!salt || !h) return false; return safeEq(crypto.scryptSync(pw, salt, 64).toString('hex'), h); };
export function makeAuth(secret, ttlMs = 12 * 3600e3) {
  return {
    sign(u, extra = {}) { const p = b64(JSON.stringify({ iat: Date.now(), sub: u.id, role: u.role, pid: u.providerId || null, exp: Date.now() + (extra.ttl || ttlMs), ...(extra.mfa ? { mfa: 1 } : {}), ...(extra.kind ? { kind: extra.kind } : {}) })); return p + '.' + hmac(secret, p); },
    verify(token) {
      const [p, sig] = String(token || '').split('.'); if (!p || !sig || !safeEq(hmac(secret, p), sig)) throw new HttpError(401, 'Sign in again.');
      const d = JSON.parse(unb64(p)); if (d.exp < Date.now()) throw new HttpError(401, 'Your session expired. Sign in again.'); return d;
    },
  };
}
/* Fixed-window limiter for sign-in attempts, per key (IP + email). */
export function limiter(max = 8, windowMs = 60e3) {
  const hits = new Map();
  return key => { const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < windowMs); if (h.length >= max) throw new HttpError(429, 'Too many attempts. Wait a minute and try again.'); h.push(now); hits.set(key, h); if (hits.size > 5000) hits.clear(); };
}
