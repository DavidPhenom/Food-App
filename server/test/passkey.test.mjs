import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createApp } from '../dist/server.mjs';
import * as PK from '../src/passkey.mjs';

const ORIGIN = 'https://app.foodverse.test', RPID = 'app.foodverse.test';
let NOW = (() => { const d = new Date(); d.setUTCHours(14, 0, 0, 0); return d.getTime(); })();
const sha = b => crypto.createHash('sha256').update(b).digest(), b64u = b => Buffer.from(b).toString('base64url');
async function boot() {
  process.env.FV_ADMIN_EMAIL = 'admin@x.ng'; process.env.FV_ADMIN_PASSWORD = 'adminpass1'; process.env.FV_APP_URL = ORIGIN;
  const app = createApp({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'fv-pk-')), secret: 'test-secret-1234567890', clock: () => NOW, quiet: true });
  const port = await app.listen(0, '127.0.0.1'); await new Promise(r => setTimeout(r, 30));
  const call = async (method, p, body, token, headers = {}) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch { /* empty */ } return { status: r.status, body: j }; };
  return { app, call };
}
/* a software phone: a P-256 key, and the bytes a real phone would send */
const cbLen = (major, n) => (n < 24 ? Buffer.from([major << 5 | n]) : n < 256 ? Buffer.from([major << 5 | 24, n]) : Buffer.from([major << 5 | 25, n >> 8, n & 255]));
const cbText = s => Buffer.concat([cbLen(3, Buffer.byteLength(s)), Buffer.from(s)]), cbBytes = b => Buffer.concat([cbLen(2, b.length), b]);
function phone() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), jwk = publicKey.export({ format: 'jwk' }), id = crypto.randomBytes(32); let counter = 0;
  const cose = Buffer.concat([Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]), cbBytes(Buffer.from(jwk.x, 'base64url')), Buffer.from([0x22]), cbBytes(Buffer.from(jwk.y, 'base64url'))]);
  const ctr = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  return {
    id: b64u(id),
    create(challenge, { origin = ORIGIN, flags = 0x45 } = {}) {
      const ad = Buffer.concat([sha(RPID), Buffer.from([flags]), ctr(0), Buffer.alloc(16), Buffer.from([id.length >> 8, id.length & 255]), id, cose]);
      const att = Buffer.concat([Buffer.from([0xa3]), cbText('fmt'), cbText('none'), cbText('attStmt'), Buffer.from([0xa0]), cbText('authData'), cbBytes(ad)]);
      return { id: b64u(id), clientDataJSON: b64u(JSON.stringify({ type: 'webauthn.create', challenge, origin })), attestationObject: b64u(att) };
    },
    sign(challenge, { origin = ORIGIN, flags = 0x05, count } = {}) {
      counter = count == null ? counter + 1 : count; const ad = Buffer.concat([sha(RPID), Buffer.from([flags]), ctr(counter)]), cd = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin }));
      const sig = crypto.sign('sha256', Buffer.concat([ad, sha(cd)]), { key: privateKey, dsaEncoding: 'der' });
      return b64u(JSON.stringify({ id: b64u(id), clientDataJSON: b64u(cd), authenticatorData: b64u(ad), signature: b64u(sig) }));
    },
  };
}
async function setup() {
  const b = await boot(); const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token;
  await b.call('POST', '/admin/dispatch', { cfg: { on: false } }, adm);
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, adm);
  const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token; await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const cust = (await b.call('POST', '/auth/register', { name: 'Ada Okafor', email: 'ada@x.ng', password: 'password123' })).body.token, ph = phone();
  const order = id => ({ id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 500, cust: 'Ada O.', drop: '12 Adeola Rd, VI', dist: 4 });
  const enrol = async () => { const o = await b.call('POST', '/me/passkey/begin', { loginPassword: 'password123' }, cust); assert.equal(o.status, 200, JSON.stringify(o.body)); const f = await b.call('POST', '/me/passkey/finish', ph.create(o.body.publicKey.challenge), cust, { Origin: ORIGIN }); assert.equal(f.status, 200, JSON.stringify(f.body)); return f; };
  const ask = async (method, p, body) => (await b.call('POST', '/me/passkey/challenge', { method, path: p, body }, cust)).body.challenge;
  return { b, cust, ph, order, enrol, ask, adm };
}

test('passkey: the CBOR reader and the payment fingerprint are stable', () => {
  assert.equal(PK.intentOf('post', '/orders?x=1', { b: 1, a: [2, { z: 1, y: 2 }] }), PK.intentOf('POST', '/orders', { a: [2, { y: 2, z: 1 }], b: 1, passkey: 'x', payPw: 'y' }), 'order of fields, query and the approval itself do not change what is being approved');
  assert.notEqual(PK.intentOf('POST', '/orders', { total: 3600 }), PK.intentOf('POST', '/orders', { total: 36000 }), 'a different amount is a different payment');
  assert.deepEqual([...PK.cbor(Buffer.from([0xa2, 0x01, 0x02, 0x26, 0x41, 0xff])).value.entries()], [[1, 2], [-7, Buffer.from([0xff])]]);
});

test('passkey: enrol, then a payment needs the phone to approve that exact payment, once', async () => {
  const { b, cust, ph, order, enrol, ask } = await setup();
  assert.equal((await b.call('POST', '/orders', order('FV-93001'), cust)).status, 200, 'without a device, payments work as before');
  const bad = await b.call('POST', '/me/passkey/begin', { loginPassword: 'wrong' }, cust); assert.equal(bad.status, 400, 'adding a device needs the login password');
  await enrol(); assert.equal((await b.call('GET', '/me/passkey', undefined, cust)).body.keys.length, 1); assert.equal(JSON.stringify((await b.call('GET', '/me', undefined, cust)).body).includes('"pub"'), false, 'the key is not sent back in the profile');
  const o2 = order('FV-93002'), need = await b.call('POST', '/orders', o2, cust); assert.equal(need.status, 403); assert.match(need.body.error, /fingerprint or face/i);
  const hdr = ph.sign(await ask('POST', '/orders', o2)), ok = await b.call('POST', '/orders', o2, cust, { 'x-pay-passkey': hdr }); assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await b.call('POST', '/orders', order('FV-93003'), cust, { 'x-pay-passkey': hdr })).status, 403, 'the same approval cannot be used again');
  const o4 = order('FV-93004'), h4 = ph.sign(await ask('POST', '/orders', o4)); assert.equal((await b.call('POST', '/orders', { ...o4, items: [{ id: 'd1', name: 'Jollof rice', q: 5, price: 3000 }], sub: 15000 }, cust, { 'x-pay-passkey': h4 })).status, 403, 'an approval for one payment is refused for a bigger one');
  await b.app.close();
});

test('passkey: forged, wrong-site, unverified, copied and expired approvals are refused', async () => {
  const { b, cust, ph, order, enrol, ask } = await setup(); await enrol(); const tryIt = async (id, mk) => { const o = order(id), ch = await ask('POST', '/orders', o); return (await b.call('POST', '/orders', o, cust, { 'x-pay-passkey': mk(ch) })).status; };
  assert.equal(await tryIt('FV-93011', ch => ph.sign(ch, { origin: 'https://evil.example' })), 403, 'an approval made on another website');
  assert.equal(await tryIt('FV-93012', ch => ph.sign(ch, { flags: 0x01 })), 403, 'a tap without the phone checking the finger or face');
  assert.equal(await tryIt('FV-93013', ch => ph.sign(ch, { flags: 0x04 })), 403, 'no touch');
  assert.equal(await tryIt('FV-93020', ch => ph.sign(ch, { count: 2 })), 200, 'a real approval works in between (and resets the failure count)');
  assert.equal(await tryIt('FV-93014', ch => { const x = JSON.parse(Buffer.from(ph.sign(ch), 'base64url')); x.signature = b64u(crypto.randomBytes(70)); return b64u(JSON.stringify(x)); }), 403, 'a made-up signature');
  assert.equal(await tryIt('FV-93015', () => ph.sign('not-a-challenge')), 403, 'a challenge the server never made');
  assert.equal(await tryIt('FV-93017', ch => ph.sign(ch, { count: 10 })), 200, 'a real approval still works after the failures');
  assert.equal(await tryIt('FV-93018', ch => ph.sign(ch, { count: 9 })), 403, 'a counter that goes backwards means a copied key');
  const o = order('FV-93019'), ch = await ask('POST', '/orders', o); NOW += 3 * 60e3; assert.equal((await b.call('POST', '/orders', o, cust, { 'x-pay-passkey': ph.sign(ch, { count: 11 }) })).status, 403, 'an approval older than two minutes');
  await b.app.close();
});

test('passkey: five wrong tries lock payments; only-biometric refuses the typed password; removing a device needs the login password', async () => {
  const { b, cust, ph, order, enrol, ask } = await setup(); await enrol();
  assert.equal((await b.call('POST', '/me/paypw', { loginPassword: 'password123', next: 'secret99' }, cust)).status, 200);
  const o = order('FV-93021'), typed = await b.call('POST', '/orders', o, cust, { 'x-pay-pw': 'secret99' }); assert.equal(typed.status, 200, 'the payment password still works as a back-up by default');
  assert.equal((await b.call('POST', '/me/passkey/policy', { only: true, loginPassword: 'password123', payPw: 'secret99' }, cust)).status, 200);
  assert.equal((await b.call('POST', '/orders', order('FV-93022'), cust, { 'x-pay-pw': 'secret99' })).status, 403, 'in only-biometric mode a typed or spoken password is refused');
  const o3 = order('FV-93023'); assert.equal((await b.call('POST', '/orders', o3, cust, { 'x-pay-passkey': ph.sign(await ask('POST', '/orders', o3)) })).status, 200);
  for (let i = 0; i < 5; i++) await b.call('POST', '/orders', order('FV-9303' + i), cust, { 'x-pay-passkey': b64u('{}') });
  const o4 = order('FV-93024'), locked = await b.call('POST', '/orders', o4, cust, { 'x-pay-passkey': ph.sign(await ask('POST', '/orders', o4)) }); assert.equal(locked.status, 403); assert.match(locked.body.error, /locked|too many/i);
  NOW += 11 * 60e3; const o5 = order('FV-93025'); assert.equal((await b.call('POST', '/orders', o5, cust, { 'x-pay-passkey': ph.sign(await ask('POST', '/orders', o5)) })).status, 200, 'after the lock ends it works again');
  const id = (await b.call('GET', '/me/passkey', undefined, cust)).body.keys[0].id; assert.equal((await b.call('POST', '/me/passkey/remove', { id, loginPassword: 'wrong' }, cust)).status, 400);
  assert.equal((await b.call('POST', '/me/passkey/remove', { id, loginPassword: 'password123', payPw: 'secret99' }, cust)).status, 200); assert.equal((await b.call('GET', '/me/passkey', undefined, cust)).body.keys.length, 0);
  const au = (await b.call('GET', '/admin/audit', undefined, (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token)).body.audit.map(a => a.action); assert.ok(au.includes('passkey:added') && au.includes('passkey:removed'));
  await b.app.close();
});
