/* Authenticator-app codes (RFC 6238: HMAC-SHA1, 30 second steps, 6 digits). No dependencies. */
import crypto from 'node:crypto';
const A32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => { const b = crypto.randomBytes(20); let bits = '', out = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += A32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
const unb32 = s => { let bits = ''; for (const c of String(s).replace(/=+$/, '').toUpperCase()) { const i = A32.indexOf(c); if (i < 0) throw new Error('bad secret'); bits += i.toString(2).padStart(5, '0'); } const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export const hotp = (secret, counter, digits = 6) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(counter)); const h = crypto.createHmac('sha1', unb32(secret)).update(b).digest(), o = h[19] & 15, n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]; return String(n % 10 ** digits).padStart(digits, '0'); };
export const step = (now = Date.now()) => Math.floor(now / 30000);
/* Returns the step that matched (so the caller can refuse a replay), or -1. Accepts one step either side for clock drift. */
export function checkCode(secret, code, now = Date.now()) {
  const c = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) return -1;
  for (const d of [0, -1, 1]) { const s = step(now) + d; const a = Buffer.from(hotp(secret, s)), b = Buffer.from(c); if (a.length === b.length && crypto.timingSafeEqual(a, b)) return s; }
  return -1;
}
export const uri = (email, secret) => `otpauth://totp/FoodVerse:${encodeURIComponent(email)}?secret=${secret}&issuer=FoodVerse&digits=6&period=30`;
export const recoveryCodes = (n = 8) => Array.from({ length: n }, () => { const h = crypto.randomBytes(5).toString('hex'); return h.slice(0, 5) + '-' + h.slice(5); });
export const hashRec = c => crypto.createHash('sha256').update(String(c).trim().toLowerCase()).digest('hex');
