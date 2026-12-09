import crypto from 'node:crypto';
export class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
export const bad = (m, x) => new HttpError(400, m, x), forbid = m => new HttpError(403, m || 'Not allowed'), notFound = m => new HttpError(404, m || 'Not found'), conflict = m => new HttpError(409, m);
export const uid = (p, n = 5) => p + crypto.randomBytes(8).toString('hex').slice(0, n * 2).toUpperCase();
export const b64 = b => Buffer.from(b).toString('base64url');
export const unb64 = s => Buffer.from(s, 'base64url').toString('utf8');
export const hmac = (secret, data, algo = 'sha256') => crypto.createHmac(algo, secret).update(data).digest('hex');
export const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const isStr = (v, min = 1, max = 400) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
export const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
/* an amount in naira that is exact to the kobo (at most two decimals) */
export const isMoney = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 && v >= min && v <= max;
export const isDay = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00'));
export const isTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
