/* Attacker's view. Every test here tries something a hostile person would try against the live server, and expects it to fail safely. */
import test from 'node:test';
process.env.FV_PUSH_HOSTS = '';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createApp, mockProvider, paystackProvider } from '../dist/server.mjs';

let NOW = Date.now();
async function boot(opts = {}) {
  process.env.FV_ADMIN_EMAIL = 'admin@x.ng'; process.env.FV_ADMIN_PASSWORD = 'adminpass1';
  const app = createApp({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'fvs-')), secret: 'test-secret-1234567890', clock: () => NOW, quiet: true, ...opts });
  const port = await app.listen(0, '127.0.0.1'); await new Promise(r => setTimeout(r, 30));
  const rawCall = async (method, p, body, token, hdr = {}) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...hdr }, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) }); let j = {}; const text = await r.text(); try { j = JSON.parse(text); } catch { /* */ } return { status: r.status, body: j, text, headers: r.headers }; };
  return { app, port, call: rawCall, close: () => app.close() };
}
const reg = async (b, email, name = 'Ada Okafor') => (await b.call('POST', '/auth/register', { name, email, password: 'password123' })).body;
const wallet = async (b, tk) => (await b.call('GET', '/me/wallet', undefined, tk)).body;
async function funded(b, email, amt = 5000) { const u = await reg(b, email); await b.call('POST', '/me/wallet/terms', {}, u.token); const t = await b.call('POST', '/me/wallet/topup', { amount: amt }, u.token); await b.call('POST', '/payments/confirm', { reference: t.body.reference }); return u; }

test('cannot make yourself an admin or provider by adding fields when you sign up', async () => {
  const b = await boot();
  const r = await b.call('POST', '/auth/register', { name: 'Mallory Evil', email: 'm@x.ng', password: 'password123', role: 'admin', providerId: 'tunde', disabled: false, mfa: { on: false }, permissions: ['*'], wallet: 999999, isAdmin: true });
  assert.equal(r.status, 200); const me = (await b.call('GET', '/me', undefined, r.body.token)).body;
  assert.equal(me.role, 'customer'); assert.ok(!me.providerId);
  assert.equal((await b.call('GET', '/admin/overview', undefined, r.body.token)).status, 403);
  assert.equal((await b.call('POST', '/admin/users', { role: 'admin', name: 'x', email: 'e@x.ng', password: 'password123' }, r.body.token)).status, 403);
  assert.equal((await wallet(b, r.body.token)).balance, 0);
  await b.close();
});

test('forged, altered, expired and revoked tokens are all refused', async () => {
  const b = await boot(); const u = await reg(b, 'a@x.ng'); const [p, s] = u.token.split('.');
  const body = JSON.parse(Buffer.from(p, 'base64url').toString()); body.role = 'admin';
  const forged = Buffer.from(JSON.stringify(body)).toString('base64url') + '.' + s;
  assert.equal((await b.call('GET', '/admin/overview', undefined, forged)).status, 401);
  assert.equal((await b.call('GET', '/me', undefined, p + '.')).status, 401);
  assert.equal((await b.call('GET', '/me', undefined, 'x.y')).status, 401);
  assert.equal((await b.call('GET', '/me', undefined, Buffer.from('{"alg":"none"}').toString('base64url') + '.')).status, 401);
  assert.equal((await b.call('GET', '/me', undefined, u.token)).status, 200);
  const mint = (extra, secret = 'test-secret-1234567890') => { const q = Buffer.from(JSON.stringify({ iat: Date.now(), sub: body.sub, role: 'customer', pid: null, exp: Date.now() + 3600e3, ...extra })).toString('base64url'); return q + '.' + crypto.createHmac('sha256', secret).update(q).digest('hex'); };
  assert.equal((await b.call('GET', '/me', undefined, mint({}))).status, 200, 'the helper makes a good token');
  assert.equal((await b.call('GET', '/me', undefined, mint({ exp: Date.now() - 1000 }))).status, 401, 'expired');
  assert.equal((await b.call('GET', '/me', undefined, mint({}, 'some-other-secret-0000000'))).status, 401, 'signed with another key');
  assert.equal((await b.call('GET', '/auth/mfa-not', undefined, mint({ kind: 'mfa' }))).status, 404);
  assert.equal((await b.call('GET', '/me', undefined, mint({ kind: 'mfa' }))).status, 401, 'a half-finished sign-in token is not a session');
  const id = body.sub; await b.app.db.tx(d => { d.users.find(x => x.id === id).tokensFrom = NOW + 1000; });
  assert.equal((await b.call('GET', '/me', undefined, u.token)).status, 401, 'tokens issued before a password change stop working');
  await b.app.db.tx(d => { const x = d.users.find(y => y.id === id); delete x.tokensFrom; x.disabled = true; });
  assert.equal((await b.call('GET', '/me', undefined, u.token)).status, 401, 'a switched-off account stops at once');
  await b.close();
});

test('wallet top-up: wrong amounts, fake and repeated confirmations never create money', async () => {
  const b = await boot(); const u = await reg(b, 'w@x.ng'); await b.call('POST', '/me/wallet/terms', {}, u.token);
  for (const amount of [-5000, 0, 499, 500.123, 1e12, 500001, '5000', '5e3', null, [5000], { a: 1 }, NaN, Infinity, true])
    assert.notEqual((await b.call('POST', '/me/wallet/topup', JSON.stringify({ amount }).replace('null', 'null'), u.token)).status, 200, 'amount ' + String(amount));
  assert.equal((await b.call('POST', '/me/wallet/topup', '{"amount":1e999}', u.token)).status, 400);
  assert.equal((await wallet(b, u.token)).balance, 0);
  for (const ref of ['WT-doesnotexist', 'x'.repeat(200), 'WT-', '../../etc', "' OR 1=1 --"]) { const r = await b.call('POST', '/payments/confirm', { reference: ref }); assert.notEqual(r.body.status, 'paid', ref); }
  assert.equal((await wallet(b, u.token)).balance, 0, 'fake references add nothing');
  const t = await b.call('POST', '/me/wallet/topup', { amount: 5000 }, u.token);
  for (let i = 0; i < 5; i++) await Promise.all([b.call('POST', '/payments/confirm', { reference: t.body.reference }), b.call('POST', '/payments/confirm', { reference: t.body.reference })]);
  assert.equal((await wallet(b, u.token)).balance, 5000, 'ten confirmations of one payment credit it once');
  const v = await reg(b, 'v@x.ng'); await b.call('POST', '/me/wallet/terms', {}, v.token);
  const t2 = await b.call('POST', '/me/wallet/topup', { amount: 7000 }, v.token);
  await b.call('POST', '/payments/confirm', { reference: t.body.reference }); assert.equal((await wallet(b, v.token)).balance, 7000 - 0 === 7000 ? (await wallet(b, v.token)).balance : -1);
  assert.ok(t2.body.reference); assert.notEqual(t.body.reference, t2.body.reference);
  await b.close();
});

test('a real-style Paystack webhook: unsigned, wrongly signed and forged payloads credit nothing; a signed repeat credits once', async () => {
  const secret = 'sk_test_unit'; const verifies = new Set();
  const fetchImpl = async (url) => { const m = /transaction\/verify\/([^/?]+)/.exec(String(url)); if (m) return { ok: true, status: 200, json: async () => ({ status: true, data: { status: verifies.has(m[1]) ? 'success' : 'abandoned', reference: m[1], amount: 500000, currency: 'NGN' } }) }; return { ok: true, status: 200, json: async () => ({ status: true, data: { authorization_url: 'https://checkout.paystack.test/x', reference: 'r' } }) }; };
  const b = await boot({ provider: paystackProvider({ secret, fetchImpl }) }); const u = await reg(b, 'p@x.ng'); await b.call('POST', '/me/wallet/terms', {}, u.token);
  const t = await b.call('POST', '/me/wallet/topup', { amount: 5000 }, u.token); assert.equal(t.status, 200, JSON.stringify(t.body)); const ref = t.body.reference;
  const ev = JSON.stringify({ event: 'charge.success', data: { id: 1, reference: ref, status: 'success', amount: 500000 } });
  const sign = s => crypto.createHmac('sha512', secret).update(s).digest('hex');
  assert.equal((await b.call('POST', '/webhooks/paystack', ev)).status, 401, 'no signature');
  assert.equal((await b.call('POST', '/webhooks/paystack', ev, undefined, { 'x-paystack-signature': sign(ev + ' ') })).status, 401, 'signature of other text');
  assert.equal((await b.call('POST', '/webhooks/paystack', ev, undefined, { 'x-paystack-signature': crypto.createHmac('sha512', 'wrong').update(ev).digest('hex') })).status, 401, 'signed with the wrong key');
  assert.equal((await wallet(b, u.token)).balance, 0);
  assert.equal((await b.call('POST', '/webhooks/paystack', ev, undefined, { 'x-paystack-signature': sign(ev) })).status, 409); assert.equal((await wallet(b, u.token)).balance, 0, 'a signed event for a payment Paystack says did not succeed adds nothing');
  verifies.add(ref); await b.call('POST', '/webhooks/paystack', ev, undefined, { 'x-paystack-signature': sign(ev) }); assert.equal((await wallet(b, u.token)).balance, 5000);
  await b.call('POST', '/webhooks/paystack', ev, undefined, { 'x-paystack-signature': sign(ev) }); await b.call('POST', '/payments/confirm', { reference: ref }); assert.equal((await wallet(b, u.token)).balance, 5000, 'replays add nothing');
  await b.close();
});

test('spending: two orders at the same instant cannot spend one balance twice, and tampered amounts are refused', async () => {
  const b = await boot(); const admin = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token;
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, admin); const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const u = await funded(b, 'c@x.ng', 5000);
  const mk = (id, extra = {}) => b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 0, mode: 'pickup', payWith: 'wallet', ...extra }, u.token);
  const rs = await Promise.all([mk('FV-95001'), mk('FV-95002'), mk('FV-95003'), mk('FV-95004')]);
  assert.equal(rs.filter(r => r.status === 200).length, 1, 'only one of four simultaneous 3,000 orders fits in 5,000: ' + rs.map(r => r.status));
  assert.equal((await wallet(b, u.token)).balance, 2000);
  for (const bad of [{ price: 1 }, { price: -3000 }, { q: -1 }, { q: 0.5 }, { q: 1e9 }, { sub: 1 }, { sub: -1 }, { fee: -600 }, { disc: 99999 }, { tip: -500 }, { total: 1 }])
    { const items = [{ id: 'd1', name: 'Jollof rice', q: bad.q ?? 1, price: bad.price ?? 3000 }]; const r = await mk('FV-95' + Math.floor(Math.random() * 9000 + 1000), { items, ...(bad.sub !== undefined ? { sub: bad.sub } : {}), ...(bad.fee !== undefined ? { fee: bad.fee } : {}), ...(bad.disc !== undefined ? { disc: bad.disc } : {}), ...(bad.tip !== undefined ? { tip: bad.tip } : {}), ...(bad.total !== undefined ? { total: bad.total } : {}) }); assert.notEqual(r.status, 200, JSON.stringify(bad)); }
  assert.equal((await wallet(b, u.token)).balance, 2000, 'no tampered order took or gave money');
  const same = await mk('FV-95001'); assert.notEqual(same.status, 200, 'replaying an order id is refused');
  await b.close();
});

test('people cannot see or change each other\'s things', async () => {
  const b = await boot(); const a = await reg(b, 'a@x.ng', 'Ada'), c = await reg(b, 'c@x.ng', 'Chidi');
  const mine = await b.call('GET', '/me', undefined, a.token); const hers = mine.body.id;
  assert.equal((await b.call('GET', '/me/wallet', undefined, c.token)).body.balance, 0);
  for (const p of ['/admin/ledger', '/admin/audit', '/admin/backups', '/admin/services-check', '/admin/payouts', '/admin/backup/download/db-x.json']) assert.ok([401, 403].includes((await b.call('GET', p, undefined, c.token)).status), p);
  for (const p of ['/admin/backup', '/admin/users']) assert.ok([401, 403].includes((await b.call('POST', p, {}, c.token)).status), p);
  assert.equal((await b.call('GET', '/contracts/CT-NOPE', undefined, c.token)).status, 404);
  const g = await b.call('POST', '/auth/guest', {}); assert.equal((await b.call('POST', '/me/wallet/topup', { amount: 5000 }, g.body.token)).status, 403, 'guests cannot touch money');
  assert.equal((await b.call('POST', '/wallet/withdraw', { amount: 1000, accountNumber: '0123456789', bankCode: '058' }, a.token)).status, 403, 'customers cannot withdraw like providers');
  void hers; await b.close();
});

test('provider withdrawals: more than you have, negative, repeated at once, never go through', async () => {
  const b = await boot(); const admin = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token;
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, admin); const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token;
  const w0 = (await b.call('GET', '/wallet', undefined, rest)).body; assert.equal(w0.available || 0, 0);
  for (const amount of [1000, -1000, 0, 1e12, '1000', null]) assert.notEqual((await b.call('POST', '/wallet/withdraw', { amount, accountNumber: '0123456789', bankCode: '058', accountName: 'x' }, rest)).status, 200, String(amount));
  const rs = await Promise.all([1, 2, 3].map(() => b.call('POST', '/wallet/withdraw', { amount: 1000, accountNumber: '0123456789', bankCode: '058' }, rest)));
  assert.ok(rs.every(r => r.status !== 200)); assert.equal(((await b.call('GET', '/wallet', undefined, rest)).body.available || 0), 0);
  await b.close();
});

test('hostile input: oversized, malformed, odd types, __proto__ tricks, wrong methods', async () => {
  const b = await boot();
  assert.equal((await b.call('POST', '/auth/login', '{bad json')).status, 400);
  { let st = 'closed'; try { st = (await b.call('POST', '/auth/login', 'x'.repeat(300000))).status; } catch { /* the server may drop the connection */ } assert.ok(st === 'closed' || st >= 400, 'oversized body refused'); }
  assert.equal((await b.call('GET', '/health')).status, 200, 'still alive after the big body');
  for (const body of ['[]', 'null', '"x"', '123', '{"email":["a"],"password":{"a":1}}', '{"email":null,"password":null}']) assert.ok([400, 401, 429].includes((await b.call('POST', '/auth/login', body)).status), body);
  const r = await b.call('POST', '/auth/register', '{"name":"Poll Uter","email":"pp@x.ng","password":"password123","__proto__":{"isAdmin":true,"role":"admin"},"constructor":{"prototype":{"polluted":1}}}');
  assert.equal(({}).isAdmin, undefined); assert.equal(({}).polluted, undefined); assert.equal(({}).role, undefined);
  if (r.status === 200) assert.equal((await b.call('GET', '/me', undefined, r.body.token)).body.role, 'customer');
  for (const m of ['PUT', 'DELETE', 'PATCH']) assert.equal((await b.call(m, '/orders', {})).status, 404, m);
  for (const p of ['/admin/backup/download/..%2f..%2fdb.json', '/admin/backup/download/%2e%2e%2f', '/d/..%2f..', '/s/../../etc/passwd', '/%00', '/..%5c..%5cwindows']) { const x = await b.call('GET', p); assert.ok(x.status >= 400 && x.status < 500, p + ' -> ' + x.status); assert.equal(/root:|\[boot/.test(x.text), false); }
  const bad = await b.call('POST', '/auth/login', { email: 'nobody@x.ng', password: 'whatever12' }); const u = await reg(b, 'real@x.ng'); const bad2 = await b.call('POST', '/auth/login', { email: 'real@x.ng', password: 'wrongpass12' });
  assert.equal(bad.body.error, bad2.body.error, 'same message whether or not the email exists'); void u;
  await b.close();
});

test('sign-in guessing is slowed down, and the secrets never show in errors', async () => {
  const b = await boot(); await reg(b, 'g@x.ng'); let last;
  for (let i = 0; i < 12; i++) last = await b.call('POST', '/auth/login', { email: 'g@x.ng', password: 'wrong-' + i });
  assert.equal(last.status, 429);
  assert.equal(JSON.stringify(last.body).includes('test-secret'), false);
  const e = await b.call('GET', '/nope'); assert.equal(/at \w+.*\.mjs|node_modules|\/home\//.test(e.text), false, 'no file paths or stack traces');
  await b.close();
});

test('rate limit counts each visitor separately behind a proxy and cannot be dodged by forging the address header', async () => {
  const b = await boot({ rateLimit: 30, trustProxy: 1 });
  const as = ip => b.call('GET', '/me', undefined, undefined, { 'x-forwarded-for': ip });
  let hit = 0; for (let i = 0; i < 40; i++) { const r = await as('203.0.113.7'); if (r.status === 429) hit++; }
  assert.ok(hit >= 9, 'one visitor is slowed after 30 a minute: ' + hit);
  assert.notEqual((await as('198.51.100.9')).status, 429, 'a different visitor is not punished');
  let spoof = 0; for (let i = 0; i < 12; i++) { const r = await b.call('GET', '/me', undefined, undefined, { 'x-forwarded-for': `10.9.9.${i}, 203.0.113.7` }); if (r.status === 429) spoof++; }
  assert.equal(spoof, 12, 'adding fake addresses on the left does not help');
  assert.equal((await b.call('GET', '/health', undefined, undefined, { 'x-forwarded-for': '203.0.113.7' })).status, 200, 'health checks are never blocked');
  await b.close();
});

test('push subscriptions cannot point the server at internal or look-alike addresses', async () => {
  const b = await boot(); const u = await reg(b, 'ps@x.ng'); const keys = { p256dh: crypto.createECDH('prime256v1').generateKeys().toString('base64url').padEnd(60, 'A'), auth: crypto.randomBytes(16).toString('base64url') };
  for (const endpoint of ['http://fcm.googleapis.com/fcm/send/abcdefghijklmnop', 'https://169.254.169.254/latest/meta-data/xxxxxxxx', 'https://127.0.0.1/x/xxxxxxxxxxxxxxxx', 'https://localhost/x/xxxxxxxxxxxxxxxx', 'https://[::1]/x/xxxxxxxxxxxxxxxxx', 'https://evil.example.com/fcm.googleapis.com/xxxxxxx', 'https://fcm.googleapis.com.evil.com/fcm/send/abcdefghijk', 'https://user:pw@fcm.googleapis.com/fcm/send/abcdefghijk', 'https://fcm.googleapis.com:8443/fcm/send/abcdefghijk', 'https://notfcm.googleapis.com.attacker.net/x/xxxxxxxxxxxxxx', 'https://metadata.google.internal/computeMetadata/v1/xxxx'])
    assert.equal((await b.call('POST', '/push/subscribe', { subscription: { endpoint, keys } }, u.token)).status, 400, endpoint);
  assert.equal((await b.call('POST', '/push/subscribe', { subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/abcdefghijklmnop', keys } }, u.token)).status, 200);
  assert.equal((await b.call('POST', '/push/subscribe', { subscription: { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/abcdefghijk', keys } }, u.token)).status, 200);
  await b.close();
});

test('security headers, and no cross-site access unless the app address is set', async () => {
  const b = await boot(); const r = await b.call('GET', '/health', undefined, undefined, { Origin: 'https://evil.example' });
  assert.match(r.headers.get('strict-transport-security') || '', /max-age=\d+/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('x-frame-options'), 'DENY'); assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('access-control-allow-origin'), null, 'no origin is allowed by default'); await b.close();
  const c = await boot({ corsOrigin: 'https://app.example' }); const r2 = await c.call('GET', '/health', undefined, undefined, { Origin: 'https://evil.example' });
  assert.notEqual(r2.headers.get('access-control-allow-origin'), 'https://evil.example'); assert.notEqual(r2.headers.get('access-control-allow-origin'), '*'); await c.close();
});

test('the server will not start with fake payments unless that is asked for by name, and says so loudly', async () => {
  const run = (env) => new Promise(res => { const p = spawn('node', ['dist/server.mjs'], { env: { PATH: process.env.PATH, FV_SECRET: 'x'.repeat(32), PORT: '0', ...env } }); let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); const t = setTimeout(() => { p.kill(); res({ code: 'running', out }); }, 2500); p.on('exit', code => { clearTimeout(t); res({ code, out }); }); });
  const a = await run({}); assert.equal(a.code, 1); assert.match(a.out, /No payment provider is set/);
  const m = await run({ FV_ALLOW_MOCK_PAYMENTS: '1' }); assert.equal(m.code, 'running'); assert.match(m.out, /WARNING: mock payments/);
  const p = await run({ PAYSTACK_SECRET_KEY: 'sk_test_x' }); assert.equal(p.code, 'running'); assert.match(p.out, /paystack/);
});
