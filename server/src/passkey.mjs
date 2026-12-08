/* PAY WITH FINGERPRINT OR FACE (passkeys, WebAuthn). Zero dependencies.
   Nothing secret is typed or spoken: the phone checks the finger or face itself and signs a one-time challenge with a private key that never leaves the phone.
   The server keeps only the PUBLIC key. Each approval is tied to one exact payment (the route and its body, so the amount and the destination), is used once,
   and expires in two minutes, so it cannot be replayed or reused for a different payment. The phone must have verified the person (user verification), not merely seen a tap. */
import crypto from 'node:crypto';
import { bad, conflict } from './util.mjs';
import { checkPassword } from './auth.mjs';

const MAX_KEYS = 5, TTL = 2 * 60e3, FAILS = 5, LOCK = 10 * 60e3;
const b64u = b => Buffer.from(b).toString('base64url');
const sha = b => crypto.createHash('sha256').update(b).digest();

/* a tiny CBOR reader: only what a passkey registration uses (maps, arrays, integers, byte and text strings, true/false/null) */
export function cbor(buf) {
  let p = 0;
  const item = () => {
    if (p >= buf.length) throw new Error('short');
    const b = buf[p++], major = b >> 5, add = b & 31; let n = add;
    if (add === 24) n = buf[p++]; else if (add === 25) { n = buf.readUInt16BE(p); p += 2; } else if (add === 26) { n = buf.readUInt32BE(p); p += 4; } else if (add > 26) throw new Error('unsupported');
    if (major === 0) return n; if (major === 1) return -1 - n;
    if (major === 2) { const v = buf.subarray(p, p + n); if (v.length !== n) throw new Error('short'); p += n; return Buffer.from(v); }
    if (major === 3) { const v = buf.subarray(p, p + n); if (v.length !== n) throw new Error('short'); p += n; return v.toString('utf8'); }
    if (major === 4) { if (n > 64) throw new Error('big'); const a = []; for (let i = 0; i < n; i++) a.push(item()); return a; }
    if (major === 5) { if (n > 64) throw new Error('big'); const m = new Map(); for (let i = 0; i < n; i++) { const k = item(); m.set(k, item()); } return m; }
    if (major === 7) { if (add === 20) return false; if (add === 21) return true; if (add === 22) return null; }
    throw new Error('unsupported');
  };
  const v = item(); return { value: v, used: p };
}

/* the settings the server needs to know where it lives: the page address that people sign in on */
export function cfgOf(env = process.env, reqOrigin = '') {
  let rpId = '', origins = [];
  try { if (env.FV_APP_URL) { const u = new URL(env.FV_APP_URL); rpId = u.hostname; origins.push(u.origin); } } catch { /* ignore */ }
  for (const o of String(env.FV_PASSKEY_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean)) { try { origins.push(new URL(o).origin); } catch { /* ignore */ } }
  if (!rpId && env.NODE_ENV !== 'production' && reqOrigin) { try { const u = new URL(reqOrigin); rpId = u.hostname; origins.push(u.origin); } catch { /* ignore */ } }   /* only while testing: in production the address must be set */
  return { rpId, origins, ready: !!rpId };
}

const keyFromCose = m => {
  const kty = m.get(1), alg = m.get(3);
  if (kty === 2 && alg === -7 && m.get(-1) === 1) { const x = m.get(-2), y = m.get(-3); if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) throw new Error('bad key'); return { alg: -7, key: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(x), y: b64u(y) }, format: 'jwk' }) }; }
  if (kty === 3 && alg === -257) { const n = m.get(-1), e = m.get(-2); if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e) || n.length < 256) throw new Error('bad key'); return { alg: -257, key: crypto.createPublicKey({ key: { kty: 'RSA', n: b64u(n), e: b64u(e) }, format: 'jwk' }) }; }
  throw new Error('This phone uses a key type FoodVerse does not accept.');
};

/* one-time challenges, kept in memory for two minutes */
const chal = new Map();
const newChal = (uid, kind, intent, now) => { for (const [k, v] of chal) if (v.exp < now) chal.delete(k); if (chal.size > 5000) chal.delete(chal.keys().next().value); const c = crypto.randomBytes(32), id = b64u(c); chal.set(id, { uid, kind, intent, exp: now + TTL }); return id; };
const takeChal = (id, uid, kind, now) => { const c = chal.get(id); if (!c) return null; chal.delete(id); return c.uid === uid && c.kind === kind && c.exp >= now ? c : null; };

/* what a payment request means, the same on the phone and on the server: method, path, and the body without the approval itself */
const canon = v => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
export const intentOf = (method, path, body) => { const b = { ...(body && typeof body === 'object' ? body : {}) }; delete b.passkey; delete b.payPw; return b64u(sha(String(method).toUpperCase() + ' ' + String(path).split('?')[0] + ' ' + canon(b))); };

const me = (d, actor) => d.users.find(u => u.id === actor.sub);
export const list = (d, actor) => { const u = me(d, actor); return { keys: ((u && u.passkeys) || []).map(k => ({ id: k.id.slice(0, 12), name: k.name, ts: k.ts, last: k.last || null })), only: !!(u && u.payBioOnly) }; };
export const has = (d, actor) => { const u = me(d, actor); return !!(u && u.passkeys && u.passkeys.length); };

function proveOwner(d, u, b, now, PPverify) {
  if (!checkPassword(String(b.loginPassword || ''), u.pw)) throw bad('Your login password is not right.');
  if (u.payPw && PPverify) { const m = PPverify(d, { sub: u.id }, b.payPw, now); if (m) throw bad(m); }
}

export function begin(d, actor, b, now, cfg, PPverify) {
  if (!cfg.ready) throw conflict('Fingerprint and face payment is not set up on this server yet.');
  const u = me(d, actor); if (!u) throw bad('No such account.'); proveOwner(d, u, b, now, PPverify);
  if ((u.passkeys || []).length >= MAX_KEYS) throw conflict('You already have ' + MAX_KEYS + ' devices. Remove one first.');
  return { publicKey: { challenge: newChal(u.id, 'create', '', now), rp: { id: cfg.rpId, name: 'FoodVerse' }, user: { id: b64u(sha('fv-user:' + u.id).subarray(0, 16)), name: u.email, displayName: u.name || u.email },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, attestation: 'none', timeout: 60000,
    excludeCredentials: (u.passkeys || []).map(k => ({ type: 'public-key', id: k.id })) } };
}

function parseAuthData(ad, cfg, needCred) {
  if (!Buffer.isBuffer(ad) || ad.length < 37) throw bad('That approval was not understood.');
  if (!ad.subarray(0, 32).equals(sha(cfg.rpId))) throw bad('That approval was made for a different website.');
  const flags = ad[32]; if (!(flags & 1)) throw bad('Touch or look at the phone to approve.'); if (!(flags & 4)) throw bad('The phone did not check your fingerprint or face. Set one up in the phone settings.');
  const counter = ad.readUInt32BE(33); if (!needCred) return { counter };
  if (!(flags & 64) || ad.length < 55) throw bad('That approval has no key in it.');
  const idLen = ad.readUInt16BE(53), id = ad.subarray(55, 55 + idLen); if (id.length !== idLen || idLen < 16 || idLen > 1024) throw bad('That key is not valid.');
  const { value } = cbor(ad.subarray(55 + idLen)); if (!(value instanceof Map)) throw bad('That key is not valid.');
  return { counter, id: b64u(id), cose: value };
}
function clientOf(raw, type, cfg) {
  let c; try { c = JSON.parse(Buffer.from(String(raw || ''), 'base64url').toString('utf8')); } catch { throw bad('That approval was not understood.'); }
  if (!c || c.type !== type) throw bad('That approval was not understood.'); if (!cfg.origins.includes(c.origin)) throw bad('That approval came from an address FoodVerse does not accept.'); if (c.crossOrigin === true) throw bad('That approval came from inside another page.');
  return c;
}

export function finish(d, actor, b, now, cfg) {
  if (!cfg.ready) throw conflict('Fingerprint and face payment is not set up on this server yet.');
  const u = me(d, actor); if (!u) throw bad('No such account.'); if ((u.passkeys || []).length >= MAX_KEYS) throw conflict('You already have ' + MAX_KEYS + ' devices. Remove one first.');
  const c = clientOf(b.clientDataJSON, 'webauthn.create', cfg); if (!takeChal(c.challenge, u.id, 'create', now)) throw bad('That took too long. Start again.');
  let att; try { att = cbor(Buffer.from(String(b.attestationObject || ''), 'base64url')).value; } catch { throw bad('That registration was not understood.'); }
  if (!(att instanceof Map) || !Buffer.isBuffer(att.get('authData'))) throw bad('That registration was not understood.');
  const p = parseAuthData(att.get('authData'), cfg, true); let k; try { k = keyFromCose(p.cose); } catch (e) { throw bad(e.message === 'bad key' ? 'That key is not valid.' : e.message); }
  if (String(b.id || '') !== p.id) throw bad('That key is not valid.'); if ((u.passkeys || []).some(x => x.id === p.id)) throw conflict('This device is already added.');
  (u.passkeys = u.passkeys || []).push({ id: p.id, alg: k.alg, pub: k.key.export({ type: 'spki', format: 'der' }).toString('base64'), counter: p.counter, name: String(b.name || 'This phone').replace(/[^\w .'-]/g, '').slice(0, 40) || 'This phone', ts: now });
  return { added: true, ...list(d, actor) };
}
export function remove(d, actor, b, now, PPverify) {
  const u = me(d, actor); if (!u || !(u.passkeys || []).length) throw conflict('No fingerprint or face device is set.'); proveOwner(d, u, b, now, PPverify);
  const before = u.passkeys.length; u.passkeys = u.passkeys.filter(k => !k.id.startsWith(String(b.id || '\0'))); if (u.passkeys.length === before) throw bad('No such device.'); if (!u.passkeys.length) u.payBioOnly = false; return list(d, actor);
}
export function policy(d, actor, b, now, PPverify) {
  const u = me(d, actor); if (!u || !(u.passkeys || []).length) throw conflict('Add a fingerprint or face device first.'); proveOwner(d, u, b, now, PPverify); u.payBioOnly = !!b.only; return list(d, actor);
}

/* a challenge for one exact payment */
export function challenge(d, actor, b, now, cfg) {
  if (!cfg.ready) throw conflict('Fingerprint and face payment is not set up on this server yet.');
  const u = me(d, actor); if (!u || !(u.passkeys || []).length) throw conflict('No fingerprint or face device is set.');
  const m = String(b.method || 'POST').toUpperCase(), path = String(b.path || ''); if (!/^\/[\w\-/.:]{1,120}$/.test(path) || !['POST', 'PUT'].includes(m)) throw bad('That is not a payment request.');
  return { challenge: newChal(u.id, 'pay', intentOf(m, path, b.body), now), rpId: cfg.rpId, allow: u.passkeys.map(k => k.id), timeout: 60000 };
}

/* The gate every payment goes through. Returns null when allowed, or the sentence to show. Never throws, so the failure counter is saved. */
export function gate(d, actor, { passkey, intent, pw, now, cfg, PPverify }) {
  const u = me(d, actor); if (!u) return 'No such account.';
  if (!(u.passkeys || []).length) return PPverify(d, actor, pw, now);
  if (u.payLock && now < u.payLock) return 'Too many wrong tries. Try again in ' + Math.ceil((u.payLock - now) / 60000) + ' minutes.';
  const fail = msg => { u.payFails = (u.payFails || 0) + 1; if (u.payFails >= FAILS) { u.payLock = now + LOCK; u.payFails = 0; return 'Too many wrong tries. Payments are locked for 10 minutes.'; } return msg; };
  if (!passkey) { if (pw && u.payPw && !u.payBioOnly) return PPverify(d, actor, pw, now); return 'Approve this payment with your fingerprint or face.'; }
  try {
    const p = typeof passkey === 'string' ? JSON.parse(Buffer.from(passkey, 'base64url').toString('utf8')) : passkey; if (!p || typeof p !== 'object') throw bad('That approval was not understood.');
    if (!cfg.ready) throw bad('Fingerprint and face payment is not set up on this server yet.');
    const c = clientOf(p.clientDataJSON, 'webauthn.get', cfg), ch = takeChal(c.challenge, u.id, 'pay', now); if (!ch) throw bad('That approval expired. Try again.'); if (ch.intent !== intent) throw bad('That approval was for a different payment.');
    const k = u.passkeys.find(x => x.id === String(p.id || '')); if (!k) throw bad('This device is not on your account.');
    const ad = Buffer.from(String(p.authenticatorData || ''), 'base64url'), a = parseAuthData(ad, cfg, false);
    if ((a.counter || k.counter) && a.counter <= k.counter) throw bad('This device looks copied. Payment refused.');
    const signed = Buffer.concat([ad, sha(Buffer.from(String(p.clientDataJSON), 'base64url'))]), pub = crypto.createPublicKey({ key: Buffer.from(k.pub, 'base64'), format: 'der', type: 'spki' }), sig = Buffer.from(String(p.signature || ''), 'base64url');
    const ok = k.alg === -7 ? crypto.verify('sha256', signed, { key: pub, dsaEncoding: 'der' }, sig) : crypto.verify('sha256', signed, pub, sig);
    if (!ok) throw bad('That approval did not match.');
    k.counter = a.counter; k.last = now; u.payFails = 0; return null;
  } catch (e) { return fail(e && e.status ? e.message : 'That approval was not understood.'); }
}
