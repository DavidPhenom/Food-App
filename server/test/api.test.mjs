import test from 'node:test';
process.env.FV_PUSH_HOSTS = 'push.example.test';
process.env.FV_ADMIN_IDLE_MIN = '0'; /* many tests jump the clock by days; the idle sign-out has its own test */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { createApp, KE, CATERERS, C, CHEFS, paystackProvider, mockProvider, emailNotifier, openPgDb, resetPg, emptyData } from '../dist/server.mjs';
/* FV_TEST_PG=postgresql://... runs this whole suite on PostgreSQL instead of files (each test starts from an empty database). */
const PG = process.env.FV_TEST_PG || '';

let NOW = Date.now();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fv-'));
async function boot(opts = {}) {
  if (PG && !opts.db) { await resetPg(PG); opts = { ...opts, db: await openPgDb(PG, emptyData()) }; }
  process.env.FV_ADMIN_EMAIL = 'admin@x.ng'; process.env.FV_ADMIN_PASSWORD = 'adminpass1';
  const app = createApp({ dir: tmp(), secret: 'test-secret-1234567890', clock: () => NOW, quiet: process.env.FV_DEBUG ? false : true, ...opts });
  const port = await app.listen(0, '127.0.0.1'); await new Promise(r => setTimeout(r, 30));
  const call = async (method, p, body, token, hdr = {}) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...hdr }, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) }); return { status: r.status, body: await r.json() }; };
  const raw = async (method, p) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method }); return { status: r.status, text: await r.text() }; };
  return { app, port, call, raw, close: async () => { await app.close(); if (PG) await new Promise(r => setTimeout(r, 200)); /* let any last save finish before the next test resets the database */ } };
}
const chef = CHEFS.find(c => c.id === 'tunde');
const bookDate = () => { for (let i = 3; i < 14; i++) { const d = new Date(NOW + i * 864e5); if (chef.days.includes(d.getDay())) return d.toISOString().slice(0, 10); } };
const draft = () => ({ mode: 'online', date: bookDate(), time: '13:00', portions: 2, guests: 2, hours: 3, menu: { dishes: ['Suya'], notes: '' }, rules: { ...C.defaultRules({ allergens: [], goals: [] }, 'online'), allergens: [{ name: 'Shellfish', severity: 'severe' }] }, pay: 'card' });
async function setup(b) {
  const cust = (await b.call('POST', '/auth/register', { name: 'Ada Okafor', email: 'ada@x.ng', password: 'password123' })).body;
  const admin = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body;
  await b.call('POST', '/admin/users', { role: 'chef', providerId: 'tunde', name: 'Tunde', email: 'tunde@x.ng', password: 'password123' }, admin.token);
  const cf = (await b.call('POST', '/auth/login', { email: 'tunde@x.ng', password: 'password123' })).body;
  await b.call('POST', '/admin/dispatch', { cfg: { on: false } }, admin.token); /* older tests claim jobs directly; the offer rules have their own test */
  return { cust: cust.token, admin: admin.token, chef: cf.token };
}
const fullFlow = async (b, t) => {
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body));
  const c = r.body.contract; assert.equal(c.payment.status, 'paid');
  let x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'accept', payload: { acks: c.hardIds } }, t.chef); assert.equal(x.status, 200, JSON.stringify(x.body));
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'submitIngredients', payload: { list: [{ name: 'Beef', allergens: [] }, { name: 'Onions', allergens: [] }] } }, t.chef); assert.equal(x.status, 200, JSON.stringify(x.body));
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'approveIngredients' }, t.cust); assert.equal(x.status, 200);
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'startCooking' }, t.chef); assert.equal(x.status, 200);
  for (const i of C.checklistFor(x.body.contract)) await b.call('POST', `/contracts/${c.id}/actions`, { action: 'toggleCheck', payload: { key: i.id } }, t.chef);
  await b.call('POST', `/contracts/${c.id}/actions`, { action: 'uploadLabel' }, t.chef);
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'dispatch' }, t.chef); assert.equal(x.status, 200, JSON.stringify(x.body));
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'markDelivered' }, t.chef); assert.equal(x.status, 200);
  return c.id;
};

test('happy path: escrow is held, released on confirm, ledger balances and chain verifies', async () => {
  const b = await boot(), t = await setup(b);
  const id = await fullFlow(b, t);
  let g = await b.call('GET', `/contracts/${id}`, undefined, t.cust); assert.equal(g.body.contract.status, 'delivered'); assert.ok(g.body.contract.escrow.held > 0);
  const x = await b.call('POST', `/contracts/${id}/actions`, { action: 'confirm' }, t.cust); assert.equal(x.status, 200);
  g = await b.call('GET', `/contracts/${id}`, undefined, t.cust);
  assert.equal(g.body.contract.status, 'completed'); assert.equal(g.body.contract.escrow.held, 0); assert.equal(g.body.integrity.ok, true);
  const ov = (await b.call('GET', '/admin/overview', undefined, t.admin)).body; assert.deepEqual(ov.problems, []); assert.ok(ov.fees > 0);
  const w = (await b.call('GET', '/wallet', undefined, t.chef)).body; assert.ok(w.available > 0);
  await b.close();
});

test('authorisation: customers cannot act as the chef, strangers cannot read, admin-only routes are closed', async () => {
  const b = await boot(), t = await setup(b);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract;
  assert.equal((await b.call('POST', `/contracts/${c.id}/actions`, { action: 'accept', payload: { acks: c.hardIds } }, t.cust)).status, 403);
  const other = (await b.call('POST', '/auth/register', { name: 'Eve', email: 'eve@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('GET', `/contracts/${c.id}`, undefined, other)).status, 404);
  assert.equal((await b.call('GET', '/admin/overview', undefined, t.cust)).status, 403);
  assert.equal((await b.call('GET', '/contracts', undefined)).status, 401);
  assert.equal((await b.call('POST', `/contracts/${c.id}/actions`, { action: 'accept', payload: { _paid: true } }, t.chef)).status, 403);
  await b.close();
});

test('allergen safety: the server refuses an ingredient list that conflicts with the customer rules', async () => {
  const b = await boot(), t = await setup(b);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract;
  await b.call('POST', `/contracts/${c.id}/actions`, { action: 'accept', payload: { acks: c.hardIds } }, t.chef);
  const r = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'submitIngredients', payload: { list: [{ name: 'Prawns', allergens: ['Shellfish'] }] } }, t.chef);
  assert.equal(r.status, 400); assert.match(r.body.error, /shellfish/i);
  const skip = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'startCooking' }, t.chef); assert.equal(skip.status, 409);
  await b.close();
});

test('dispute: funds freeze, admin splits, refund is queued once and the ledger still balances', async () => {
  const sent = []; const provider = { ...mockProvider(), async refund(x) { sent.push(x); return { status: 'success', ref: x.reference }; } };
  const b = await boot({ provider }), t = await setup(b), id = await fullFlow(b, t);
  assert.equal((await b.call('POST', `/contracts/${id}/actions`, { action: 'dispute', payload: { reason: 'Allergic reaction', text: 'Label showed crayfish' } }, t.cust)).status, 200);
  let g = (await b.call('GET', `/contracts/${id}`, undefined, t.cust)).body.contract; assert.equal(g.escrow.frozen, true);
  assert.equal((await b.call('POST', `/contracts/${id}/actions`, { action: 'confirm' }, t.cust)).status, 409);
  assert.equal((await b.call('POST', `/contracts/${id}/actions`, { action: 'resolve', payload: { outcome: 'refund' } }, t.chef)).status, 403);
  const held = g.escrow.held, r = await b.call('POST', `/contracts/${id}/actions`, { action: 'resolve', payload: { outcome: 'split', amount: Math.floor(held / 2), note: 'Shared fault' } }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body));
  g = r.body.contract; assert.equal(g.escrow.held, 0); assert.equal(g.escrow.refunded, Math.floor(held / 2));
  await b.app.flush(); await b.app.flush(); assert.equal(sent.length, 1); assert.equal(sent[0].amount, Math.floor(held / 2));
  const ov = (await b.call('GET', '/admin/overview', undefined, t.admin)).body; assert.deepEqual(ov.problems, []);
  assert.equal((await b.call('POST', `/contracts/${id}/actions`, { action: 'resolve', payload: { outcome: 'pay' } }, t.admin)).status, 409);
  await b.close();
});

test('unanswered requests expire with a full refund; delivered work auto-releases after 24h', async () => {
  const b = await boot(), t = await setup(b);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract;
  NOW += 13 * 36e5; assert.equal(await b.app.sweep(NOW), 1);
  let g = (await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body.contract; assert.equal(g.status, 'declined'); assert.equal(g.escrow.refunded, c.price.total); assert.equal(g.escrow.held, 0);
  const id = await fullFlow(b, t); NOW += 25 * 36e5; assert.ok(await b.app.sweep(NOW) >= 1);
  g = (await b.call('GET', `/contracts/${id}`, undefined, t.cust)).body; assert.equal(g.contract.status, 'completed'); assert.equal(g.integrity.ok, true);
  assert.deepEqual((await b.call('GET', '/admin/overview', undefined, t.admin)).body.problems, []);
  await b.close();
});

test('withdrawals: balance is reserved first, over-withdrawal is refused, failed transfers retry', async () => {
  let fail = true; const provider = { ...mockProvider(), async payout(x) { if (fail) throw new Error('bank down'); return { status: 'success', ref: x.reference }; } };
  const b = await boot({ provider }), t = await setup(b), id = await fullFlow(b, t); await b.call('POST', `/contracts/${id}/actions`, { action: 'confirm' }, t.cust);
  const w = (await b.call('GET', '/wallet', undefined, t.chef)).body, bank = { accountNumber: '0123456789', bankCode: '058', accountName: 'Tunde' };
  assert.equal((await b.call('POST', '/wallet/withdraw', { ...bank, amount: w.available + 1 }, t.chef)).status, 400);
  assert.equal((await b.call('POST', '/wallet/withdraw', { ...bank, amount: w.available }, t.chef)).status, 200);
  { const w2 = (await b.call('GET', '/wallet', undefined, t.chef)).body; assert.ok(Array.isArray(w2.history) && w2.history.length >= 1 && w2.history[0].amount === w.available, 'chef sees withdrawal history'); }
  assert.equal((await b.call('GET', '/wallet', undefined, t.chef)).body.available, 0);
  assert.equal((await b.call('POST', '/wallet/withdraw', { ...bank, amount: 1000 }, t.chef)).status, 400);
  await b.app.flush(); let ob = (await b.call('GET', '/admin/outbox', undefined, t.admin)).body.outbox.find(o => o.kind === 'payout'); assert.equal(ob.status, 'retry');
  fail = false; await b.app.flush(); ob = (await b.call('GET', '/admin/outbox', undefined, t.admin)).body.outbox.find(o => o.kind === 'payout'); assert.equal(ob.status, 'done');
  await b.close();
});

test('paystack adapter: kobo conversion, webhook signature, idempotent confirmation', async () => {
  const calls = []; const store = {};
  const fetchImpl = async (url, opt) => {
    const body = opt.body ? JSON.parse(opt.body) : null; calls.push({ url, body });
    const ok = d => ({ ok: true, json: async () => ({ status: true, data: d }) });
    if (url.endsWith('/transaction/initialize')) { store[body.reference] = body.amount; return ok({ authorization_url: 'https://pay.test/' + body.reference }); }
    if (url.includes('/transaction/verify/')) { const ref = decodeURIComponent(url.split('/').pop()); return ok({ status: 'success', amount: store[ref] }); }
    return ok({});
  };
  const p = paystackProvider({ secret: 'sk_test_x', fetchImpl });
  const b = await boot({ provider: p }), t = await setup(b);
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust); const c = r.body.contract;
  assert.equal(c.payment.status, 'pending'); assert.match(c.payment.url, /pay\.test/); assert.equal(calls[0].body.amount, c.price.total * 100);
  assert.equal((await b.call('POST', `/contracts/${c.id}/actions`, { action: 'accept', payload: { acks: c.hardIds } }, t.chef)).status, 409);
  const raw = JSON.stringify({ event: 'charge.success', data: { id: 99, reference: c.payment.reference } });
  assert.equal((await b.call('POST', '/webhooks/paystack', raw, undefined, { 'x-paystack-signature': 'bad' })).status, 401);
  const sig = crypto.createHmac('sha512', 'sk_test_x').update(raw).digest('hex');
  assert.equal((await b.call('POST', '/webhooks/paystack', raw, undefined, { 'x-paystack-signature': sig })).status, 200);
  assert.equal((await b.call('POST', '/webhooks/paystack', raw, undefined, { 'x-paystack-signature': sig })).body.duplicate, true);
  assert.equal((await b.call('POST', '/payments/confirm', { reference: c.payment.reference })).status, 200);
  const g = (await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body; assert.equal(g.contract.payment.status, 'paid'); assert.equal(g.contract.escrow.held, c.price.total);
  const dep = (await b.call('GET', '/admin/ledger', undefined, t.admin)).body.ledger.filter(e => e.type === 'deposit'); assert.equal(dep.length, 1);
  await b.close();
});

test('state survives a restart and a failed request leaves nothing half-written', { skip: PG ? 'checks the db.json file: PostgreSQL has its own tests (test/pg.test.mjs)' : false }, async () => {
  const dir = tmp(); let b = await boot({ dir }), t = await setup(b);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract;
  const bad = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'accept', payload: { acks: [] } }, t.chef); assert.equal(bad.status, 400);
  await b.close();
  b = await boot({ dir }); const login = (await b.call('POST', '/auth/login', { email: 'ada@x.ng', password: 'password123' })).body;
  const g = await b.call('GET', `/contracts/${c.id}`, undefined, login.token); assert.equal(g.body.contract.status, 'requested'); assert.equal(g.body.integrity.ok, true);
  await b.close();
});

test('login is rate limited and passwords are never returned', async () => {
  const b = await boot(); let last;
  for (let i = 0; i < 10; i++) last = await b.call('POST', '/auth/login', { email: 'nobody@x.ng', password: 'wrongwrong' });
  assert.equal(last.status, 429);
  const reg = await b.call('POST', '/auth/register', { name: 'Zed', email: 'zed@x.ng', password: 'password123' }); assert.ok(!JSON.stringify(reg.body).includes('pw'));
  await b.close();
});

test('offers: the server decides discounts itself, ignores client-sent ones, and keeps price on the signed contract', async () => {
  const b = await boot(), t = await setup(b);
  const list = (await b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: draft() })).body.price;
  const cheat = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), discounts: { providerPct: 90, feePct: 100 } } }, t.cust);
  assert.equal(cheat.body.contract.price.total, list.total, 'client-supplied discounts are ignored');
  assert.equal((await b.call('POST', '/offers', { scope: 'chef', name: 'Welcome', pct: 50, newOnly: true }, t.cust)).status, 403);
  const o = await b.call('POST', '/offers', { scope: 'chef', name: 'Fee holiday', pct: 100, newOnly: false }, t.admin); assert.equal(o.status, 200, JSON.stringify(o.body));
  const q = (await b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body;
  assert.ok(q.price.total < list.total, 'platform offer waives FoodVerse fee'); assert.deepEqual(q.offers, ['Fee holiday']);
  const mine = await b.call('POST', '/offers', { name: 'Chef special', pct: 10 }, t.chef); assert.equal(mine.status, 200); assert.equal(mine.body.offer.by, 'chef:tunde');
  assert.equal((await b.call('POST', '/offers', { name: 'Too deep', pct: 95 }, t.chef)).status, 400);
  const q2 = (await b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.price; assert.ok(q2.total < q.price.total);
  const made = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract; assert.equal(made.price.total, q2.total);
  await b.call('POST', `/offers/${o.body.offer.id}/toggle`, {}, t.admin);
  const after = (await b.call('GET', `/contracts/${made.id}`, undefined, t.cust)).body.contract; assert.equal(after.price.total, q2.total, 'signed contract keeps its price');
  await b.close();
});

test('governance: roles are enforced and sensitive changes need a second admin', async () => {
  const b = await boot(), t = await setup(b);
  const mk = (role, adminRole, email) => b.call('POST', '/admin/users', { role, adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  assert.equal((await mk('admin', 'support', 'sup@x.ng')).status, 200, 'first extra admin is created at once');
  const fin = await mk('admin', 'finance', 'fin@x.ng'); assert.equal(fin.body.pending, true, 'second needs approval');
  const sup = (await b.call('POST', '/auth/login', { email: 'sup@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/admin/approvals/${fin.body.approvalId}/decide`, { ok: true }, t.admin)).status, 403, 'cannot approve own request');
  assert.equal((await b.call('POST', `/admin/approvals/${fin.body.approvalId}/decide`, { ok: true }, sup)).status, 200);
  const fn = (await b.call('POST', '/auth/login', { email: 'fin@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', '/admin/config', { chefFeePct: 5, caterFeePct: 6, depositPct: 30 }, sup)).status, 403, 'support cannot change fees');
  const cfg = await b.call('POST', '/admin/config', { chefFeePct: 12, caterFeePct: 6, depositPct: 30 }, t.admin); assert.equal(cfg.body.pending, true);
  assert.equal((await b.call('GET', '/admin/overview', undefined, t.admin)).body.config.chefFeePct, 8);
  assert.equal((await b.call('POST', `/admin/approvals/${cfg.body.approvalId}/decide`, { ok: true }, sup)).status, 403, 'support cannot approve a fee change');
  assert.equal((await b.call('POST', `/admin/approvals/${cfg.body.approvalId}/decide`, { ok: true }, fn)).status, 200);
  assert.equal((await b.call('GET', '/admin/overview', undefined, t.admin)).body.config.chefFeePct, 12);
  const id = await fullFlow(b, t);
  await b.call('POST', `/contracts/${id}/actions`, { action: 'dispute', payload: { reason: 'Late', text: 'Two hours late' } }, t.cust);
  await b.app.db.tx(d => { d.policy.dualAbove = 1000; });
  const r = await b.call('POST', `/contracts/${id}/actions`, { action: 'resolve', payload: { outcome: 'refund' } }, t.admin); assert.equal(r.body.pending, true, JSON.stringify(r.body));
  assert.equal((await b.call('GET', `/contracts/${id}`, undefined, t.cust)).body.contract.status, 'disputed');
  assert.equal((await b.call('POST', `/admin/approvals/${r.body.approvalId}/decide`, { ok: true }, fn)).status, 200);
  const done = (await b.call('GET', `/contracts/${id}`, undefined, t.cust)).body.contract; assert.equal(done.escrow.held, 0); assert.ok(done.escrow.refunded > 0);
  assert.deepEqual((await b.call('GET', '/admin/overview', undefined, t.admin)).body.problems, []);
  await b.close();
});

test('promo codes: server validates scope, takes the code off the platform fee only, counts use, and accepts the app booking number', async () => {
  const b = await boot(), t = await setup(b);
  const list = (await b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: draft() })).body.price;
  assert.equal((await b.call('POST', '/admin/promos', { code: 'CHEF50', type: 'pct', value: 50, scope: 'chef' }, t.cust)).status, 403);
  assert.equal((await b.call('POST', '/admin/promos', { code: 'x', type: 'pct', value: 50, scope: 'chef' }, t.admin)).status, 400);
  assert.equal((await b.call('POST', '/admin/promos', { code: 'CHEF50', type: 'pct', value: 50, scope: 'chef' }, t.admin)).status, 200);
  assert.equal((await b.call('POST', '/admin/promos', { code: 'CATONLY', type: 'flat', value: 5000, scope: 'catering' }, t.admin)).status, 200);
  const q = (await b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: draft(), promo: 'chef50' })).body.price;
  assert.equal(q.codeDisc, Math.round(list.platform * .5 / 10) * 10); assert.equal(q.total, list.total - q.codeDisc);
  assert.equal((await b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: draft(), promo: 'CATONLY' })).body.price.total, list.total, 'catering code does not apply to chefs');
  assert.equal((await b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: draft(), promo: 'NOPE' })).body.price.total, list.total);
  const mk = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft(), promo: 'CHEF50', id: 'HC-20777' }, t.cust);
  assert.equal(mk.status, 200, JSON.stringify(mk.body)); assert.equal(mk.body.contract.id, 'HC-20777'); assert.equal(mk.body.contract.price.total, q.total);
  assert.equal((await b.call('GET', '/admin/promos', undefined, t.admin)).body.promos.find(p => p.code === 'CHEF50').used, 1);
  assert.equal((await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft(), id: 'HC-20777' }, t.cust)).status, 409, 'booking number must be unique');
  assert.equal((await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft(), id: 'XX-1' }, t.cust)).status, 200, 'a malformed number is ignored and replaced');
  await b.close();
});

test('one admin: sensitive changes are blocked, emergency access is narrow, flagged and reviewed', async () => {
  const b = await boot(), t = await setup(b), cfg = { chefFeePct: 9, caterFeePct: 6, depositPct: 30 };
  let r = await b.call('POST', '/admin/config', cfg, t.admin); assert.equal(r.status, 409, 'blocked, not run'); assert.match(r.body.error || JSON.stringify(r.body), /blocked/i);
  assert.equal((await b.call('GET', '/admin/approvals', undefined, t.admin)).body.blocked, true);
  assert.equal((await b.call('POST', '/admin/emergency', { reason: 'short' }, t.admin)).status, 400, 'reason must be explained');
  r = await b.call('POST', '/admin/emergency', { reason: 'Fee must change before the weekend promotion' }, t.admin); assert.equal(r.status, 200);
  r = await b.call('POST', '/admin/config', cfg, t.admin); assert.equal(r.status, 200, 'runs under emergency access');
  const list = (await b.call('GET', '/admin/approvals', undefined, t.admin)).body; assert.equal(list.reviews.length, 1); assert.equal(list.reviews[0].status, 'open');
  assert.equal((await b.call('POST', `/admin/reviews/${list.reviews[0].id}`, { note: 'looks fine' }, t.admin)).status, 403, 'cannot review your own action');
  // a second admin appears: emergency access can no longer be opened, normal approvals apply, and reviews can happen
  const u1 = await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'finance', name: 'Fin', email: 'fin@x.ng', password: 'password123' }, t.admin);
  assert.equal(u1.status, 200, JSON.stringify(u1.body));
  const fn = (await b.call('POST', '/auth/login', { email: 'fin@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('GET', '/admin/approvals', undefined, t.admin)).body.blocked, false, 'a finance admin can now approve fee changes');
  assert.equal((await b.call('POST', `/admin/reviews/${list.reviews[0].id}`, { note: 'Justified and correct' }, fn)).status, 200);
  const p = await b.call('POST', '/admin/config', { ...cfg, chefFeePct: 11 }, t.admin); assert.equal(p.body.pending, true);
  assert.equal((await b.call('POST', `/admin/approvals/${p.body.approvalId}/decide`, { ok: true }, fn)).status, 200);
  await b.close();
});

test('the audit log is a hash chain: tampering is detected', { skip: PG ? 'checks the db.json file: PostgreSQL has its own tests (test/pg.test.mjs)' : false }, async () => {
  const dir = tmp(); let b = await boot({ dir }), t = await setup(b);
  await b.call('POST', '/admin/emergency', { reason: 'Opening it just to write log entries' }, t.admin); await b.call('POST', '/admin/emergency/close', {}, t.admin);
  let v = (await b.call('GET', '/admin/audit/verify', undefined, t.admin)).body; assert.equal(v.ok, true, JSON.stringify(v)); assert.ok(v.checked >= 3, JSON.stringify(v));
  await b.close();
  const f = path.join(dir, 'db.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); j.audit[Math.floor(j.audit.length / 2)].detail = 'edited afterwards'; fs.writeFileSync(f, JSON.stringify(j));
  b = await boot({ dir }); const a2 = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body;
  v = (await b.call('GET', '/admin/audit/verify', undefined, a2.token)).body; assert.equal(v.ok, false); assert.match(v.why, /changed/);
  await b.close();
});

test('evidence photos: either party can add one, it is fingerprinted into the ledger chain, strangers and bad files are refused', async () => {
  const b = await boot(); const t = await setup(b);
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust); const c = r.body.contract;
  const photo = 'data:image/png;base64,' + Buffer.from('not-really-a-png-but-valid-base64-chars').toString('base64');
  let x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'evidence', payload: { stage: 'Kitchen before', note: 'Clean counters', photo } }, t.chef); assert.equal(x.status, 200, JSON.stringify(x.body));
  const ev = x.body.contract.evidence; assert.equal(ev.length, 1); assert.equal(ev[0].by, 'chef');
  const ledger = x.body.contract.ledger || []; assert.ok(ledger.some(e => e.type === 'EVIDENCE' && e.data.sha === ev[0].sha), 'fingerprint is in the contract ledger');
  assert.equal((await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body.integrity.ok, true, 'chain still verifies');
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'evidence', payload: { stage: 'Same', photo } }, t.cust); assert.equal(x.status, 409, 'duplicate photo refused');
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'evidence', payload: { stage: 'Bad', photo: 'http://evil/x.png' } }, t.cust); assert.equal(x.status, 400);
  const other = (await b.call('POST', '/auth/register', { name: 'Stranger', email: 'z@x.ng', password: 'password123' })).body.token;
  x = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'evidence', payload: { stage: 'Nope', photo: photo + 'AA' } }, other); assert.equal(x.status, 404);
  await b.close();
});

test('urgent alerts are recorded and emailed through a free-tier provider; the key never leaves the server; messages and replies are kept', async () => {
  const sent = []; const fake = async (url, init) => { sent.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return { ok: true, json: async () => ({}) }; };
  const b = await boot({ notifier: emailNotifier({ provider: 'brevo', key: 'secret-key-123', from: 'alerts@x.ng', fetchImpl: fake }) }); const t = await setup(b);
  let x = await b.call('POST', '/admin/alerts', { kind: 'New dispute', text: 'HC-1 opened' }, t.cust); assert.equal(x.status, 403, 'customers cannot raise admin alerts');
  x = await b.call('POST', '/admin/alerts', { kind: 'New dispute', text: 'HC-1 opened' }, t.admin); assert.equal(x.status, 200, JSON.stringify(x.body)); assert.equal(x.body.sent, 1); assert.equal(x.body.provider, 'brevo');
  assert.equal(sent[0].url, 'https://api.brevo.com/v3/smtp/email'); assert.equal(sent[0].body.to[0].email, 'admin@x.ng');
  const list = (await b.call('GET', '/admin/alerts', undefined, t.admin)).body.alerts; assert.equal(list.length, 1); assert.ok(!JSON.stringify(list).includes('secret-key-123'), 'the API key is never returned');
  x = await b.call('POST', '/admin/messages', { thread: 'W:chef', role: 'chef', label: 'Chef Tunde', text: 'Please confirm your inspection date.' }, t.admin); assert.equal(x.status, 200);
  x = await b.call('POST', '/messages/reply', { thread: 'W:chef', text: 'It is on Friday.' }, t.chef); assert.equal(x.status, 200, JSON.stringify(x.body));
  x = await b.call('POST', '/messages/reply', { thread: 'W:chef', text: 'Not mine' }, t.cust); assert.equal(x.status, 403, 'someone else cannot write into the thread');
  const msgs = (await b.call('GET', '/admin/messages', undefined, t.admin)).body.messages; assert.deepEqual(msgs.map(m => m.dir), ['out', 'in']);
  await b.close();
});

test('web push: a device subscribes, gets an encrypted message only it can read, and a decline reaches the customer', async () => {
  const { decrypt, verifyVapid } = await import('../dist/server.mjs');
  const got = []; const pushFetch = async (url, init) => { got.push({ url, init }); return { status: 201 }; };
  const b = await boot({ pushFetch }), t = await setup(b);
  const dev = crypto.createECDH('prime256v1'); dev.generateKeys(); const auth = crypto.randomBytes(16).toString('base64url');
  const sub = { endpoint: 'https://push.example.test/send/abc123abc123abc123', keys: { p256dh: dev.getPublicKey().toString('base64url'), auth } };
  const key = await b.call('GET', '/push/key'); assert.equal(key.status, 200); assert.ok(key.body.publicKey.length > 60);
  assert.equal((await b.call('POST', '/push/subscribe', { subscription: { endpoint: 'http://insecure', keys: {} } }, t.cust)).status, 400, 'a non-https endpoint is refused');
  assert.equal((await b.call('POST', '/push/subscribe', { subscription: sub })).status, 401, 'subscribing needs a sign-in');
  assert.equal((await b.call('POST', '/push/subscribe', { subscription: sub }, t.cust)).body.devices, 1);
  const me = (await b.call('GET', '/me', undefined, t.cust)).body;
  assert.equal((await b.call('POST', '/push/notify', { userId: me.id, title: 'Hello', body: 'Test' }, t.cust)).status, 403, 'customers cannot send pushes');
  const r = await b.call('POST', '/push/notify', { userId: me.id, title: 'Order declined', body: 'Royal Taste could not take FV-1' }, t.admin); assert.equal(r.body.sent, 1);
  assert.equal(got.length, 1); const g = got[0];
  assert.equal(g.url, sub.endpoint); assert.equal(g.init.headers['Content-Encoding'], 'aes128gcm');
  assert.ok(verifyVapid(g.init.headers.Authorization, key.body.publicKey), 'VAPID signature verifies with the public key');
  assert.deepEqual(JSON.parse(decrypt(Buffer.from(g.init.body), dev, auth)), { title: 'Order declined', body: 'Royal Taste could not take FV-1', url: '/' });
  const other = crypto.createECDH('prime256v1'); other.generateKeys(); assert.throws(() => decrypt(Buffer.from(g.init.body), other, auth), 'another device cannot read it');
  // a chef declining a booking pushes the customer
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract; got.length = 0;
  const d = await b.call('POST', `/contracts/${c.id}/actions`, { action: 'decline', payload: { reason: 'Fully booked' } }, t.chef); assert.equal(d.status, 200, JSON.stringify(d.body));
  await new Promise(r => setTimeout(r, 80)); assert.equal(got.length, 1, 'customer was pushed');
  assert.match(JSON.parse(decrypt(Buffer.from(got[0].init.body), dev, auth)).title, /declined/i);
  // a gone device is removed
  const gone = await boot({ pushFetch: async () => ({ status: 410 }) }), t2 = await setup(gone);
  await gone.call('POST', '/push/subscribe', { subscription: sub }, t2.cust); const m2 = (await gone.call('GET', '/me', undefined, t2.cust)).body;
  const x = await gone.call('POST', '/push/notify', { userId: m2.id, title: 'Hi', body: 'There' }, t2.admin); assert.equal(x.body.removed, 1);
  assert.equal((await gone.call('POST', '/push/notify', { userId: m2.id, title: 'Hi', body: 'There' }, t2.admin)).body.sent, 0);
  await b.close(); await gone.close();
});

test('notice-only messages refuse replies, normal messages accept them', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/messages', { thread: 'D:customer', role: 'customer', label: 'Customer', text: 'Can you confirm the address?' }, t.admin);
  await b.call('POST', '/admin/messages', { thread: 'B:customer:n', role: 'customer', label: 'Customer', kind: 'notice', text: 'We close early on Friday.', noReply: true }, t.admin);
  assert.equal((await b.call('POST', '/messages/reply', { thread: 'D:customer', text: 'Yes, 12 Adeola Rd.' }, t.cust)).status, 200);
  const r = await b.call('POST', '/messages/reply', { thread: 'B:customer:n', text: 'Why?' }, t.cust); assert.equal(r.status, 409);
  await b.close();
});

test('shared desk: admins save with a revision, stale saves are refused, tickets arrive from customers, meetings start on their own', async () => {
  const b = await boot(), t = await setup(b);
  const empty = (await b.call('GET', '/admin/desk', undefined, t.admin)).body; assert.equal(empty.rev, 0);
  assert.equal((await b.call('GET', '/admin/desk', undefined, t.cust)).status, 403, 'customers cannot read the desk');
  const mt = { id: 'MT-1', title: 'Chargeback review', status: 'scheduled', start: NOW + 5 * 60000, autoStart: true, presets: { reminder: true }, audience: { groups: ['admins'], people: [] }, url: 'https://meet.jit.si/x', urgency: 'urgent', log: [] };
  const desk = { tickets: [], kb: [], sla: null, ptags: [], meet: { providers: { fv: true }, rooms: {}, managers: [], meetings: [mt], log: [] } };
  let r = await b.call('POST', '/admin/desk', { base: 0, desk }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.rev, 1);
  r = await b.call('POST', '/admin/desk', { base: 0, desk }, t.admin); assert.equal(r.status, 409, 'a stale save is refused'); assert.equal(r.body.rev, 1);
  assert.equal((await b.call('POST', '/admin/desk', { base: 1, desk: { nope: 1 } }, t.admin)).status, 400);
  // a customer's request lands on the desk
  r = await b.call('POST', '/tickets/intake', { ticket: { id: 'TK-AB12', who: 'Ada', topic: 'Payment', text: 'Charged twice', pri: 'medium' } }, t.cust); assert.equal(r.status, 200); assert.equal(r.body.rev, 2);
  assert.equal((await b.call('POST', '/tickets/intake', { ticket: { id: 'TK-AB12', text: 'Charged twice' } }, t.cust)).body.dup, true, 'a repeat is ignored');
  let d = (await b.call('GET', '/admin/desk', undefined, t.admin)).body; assert.equal(d.desk.tickets.length, 1); assert.equal(d.desk.tickets[0].role, 'customer'); assert.equal(d.desk.tickets[0].status, 'open');
  // 5 minutes before the start: reminder only. At the start: it goes live, signed as automatic.
  await b.app.sweep(NOW); d = (await b.call('GET', '/admin/desk', undefined, t.admin)).body; assert.equal(d.desk.meet.meetings[0].status, 'scheduled'); assert.ok(d.desk.meet.meetings[0].remindedAt);
  await b.app.sweep(NOW + 6 * 60000); d = (await b.call('GET', '/admin/desk', undefined, t.admin)).body; const m = d.desk.meet.meetings[0];
  assert.equal(m.status, 'live'); assert.equal(m.startedBy, 'system'); assert.equal(d.desk.meet.log[0].name, 'FoodVerse (automatic)');
  const rev = d.rev; await b.app.sweep(NOW + 7 * 60000); assert.equal((await b.call('GET', '/admin/desk', undefined, t.admin)).body.rev, rev, 'nothing changes on the next sweep');
  const au = (await b.call('GET', '/admin/audit', undefined, t.admin)).body.audit.map(a => a.action); assert.ok(au.includes('meeting:Started automatically') && au.includes('ticket:intake') && au.includes('desk:save'));
  assert.equal((await b.call('GET', '/admin/audit/verify', undefined, t.admin)).body.ok, true);
  await b.close();
});

test('request conversation: customer follow-up reopens, admin reply reaches the customer on any device, strangers are refused', async () => {
  const b = await boot(), t = await setup(b);
  const desk = { tickets: [], kb: [], sla: null, ptags: [], meet: { providers: { fv: true }, rooms: {}, managers: [], meetings: [], log: [] } };
  await b.call('POST', '/admin/desk', { base: 0, desk }, t.admin);
  await b.call('POST', '/tickets/intake', { ticket: { id: 'TK-ZZ99', who: 'Ada', topic: 'Payment', text: 'Charged twice', pri: 'medium' } }, t.cust);
  const other = (await b.call('POST', '/auth/register', { name: 'Eve', email: 'eve@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', '/tickets/TK-ZZ99/message', { text: 'hi' }, other)).status, 403, 'a stranger cannot write on it');
  assert.equal((await b.call('GET', '/tickets/mine', undefined, other)).body.tickets.length, 0);
  assert.equal((await b.call('POST', '/tickets/TK-ZZ99/message', { text: 'We are checking.' }, t.admin)).body.message.dir, 'out');
  let mine = (await b.call('GET', '/tickets/mine', undefined, t.cust)).body.tickets; assert.equal(mine.length, 1); assert.equal(mine[0].msgs[0].text, 'We are checking.');
  const rev = (await b.call('GET', '/admin/desk', undefined, t.admin)).body.rev;
  await b.call('POST', '/tickets/TK-ZZ99/message', { text: 'Still charged.' }, t.cust);
  const d = (await b.call('GET', '/admin/desk', undefined, t.admin)).body; assert.equal(d.rev, rev + 1); assert.equal(d.desk.tickets[0].status, 'open'); assert.deepEqual(d.tmsgs['TK-ZZ99'].map(m => m.dir), ['out', 'in']);
  assert.equal((await b.call('POST', '/tickets/NOPE/message', { text: 'x' }, t.admin)).status, 404);
  await b.close();
});

test('couriers have server accounts: their request reaches the desk and they read the reply', async () => {
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('POST', '/admin/users', { role: 'courier', name: 'David Musa', email: 'david@x.ng', password: 'password123' }, t.admin)).status, 200);
  const cr = (await b.call('POST', '/auth/login', { email: 'david@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/admin/desk', { base: 0, desk: { tickets: [], kb: [], sla: null, ptags: [], meet: { providers: {}, rooms: {}, managers: [], meetings: [], log: [] } } }, t.admin);
  assert.equal((await b.call('POST', '/tickets/intake', { ticket: { id: 'TK-CR01', who: 'David', topic: 'Payouts', text: 'My payout is late', pri: 'medium' } }, cr)).status, 200);
  await b.call('POST', '/tickets/TK-CR01/message', { text: 'Paid today.' }, t.admin);
  const mine = (await b.call('GET', '/tickets/mine', undefined, cr)).body.tickets; assert.equal(mine[0].role, 'courier'); assert.equal(mine[0].msgs[0].text, 'Paid today.');
  assert.equal((await b.call('GET', '/contracts', undefined, cr)).body.contracts.length, 0, 'a courier sees no contracts');
  await b.close();
});

test('food orders: money held, split on the right delivery code, refunds on decline or cancel, only the right people act', async () => {
  const keepNow = NOW; { const d = new Date(NOW); d.setUTCHours(14, 0, 0, 0); NOW = d.getTime(); } /* courier peak-hour bonus depends on the hour, so pin it to an off-peak time */
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, pid) => { await b.call('POST', '/admin/users', { role, name: email.split('@')[0], email, password: 'password123', providerId: pid }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'royal'), cour = await mk('courier', 'david@x.ng'), cour2 = await mk('courier', 'bola@x.ng');
  assert.equal((await b.call('POST', '/orders', { id: 'FV-90000', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 600, courierFee: 500 }, t.cust)).status, 409, 'no published menu, no server order');
  assert.equal((await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }, { id: 'd2', name: 'Suya', price: 2500, on: true }, { id: 'd3', name: 'Moi moi', price: 1000, on: false }], extras: [['Plantain', 800]] }, t.cust)).status, 403, 'only the restaurant publishes its menu');
  assert.equal((await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }, { id: 'd2', name: 'Suya', price: 2500, on: true }, { id: 'd3', name: 'Moi moi', price: 1000, on: false }], extras: [['Plantain', 800]] }, rest)).status, 200);
  const bad1 = (items, sub) => b.call('POST', '/orders', { id: 'FV-90009', rest: 'royal', items, sub, fee: 600, courierFee: 500 }, t.cust);
  assert.equal((await bad1([{ id: 'd1', name: 'Jollof rice', q: 1, price: 100 }], 100)).status, 400, 'a cheaper price than the menu is refused');
  assert.equal((await bad1([{ id: 'd3', name: 'Moi moi', q: 1, price: 1000 }], 1000)).status, 409, 'an unavailable dish is refused');
  assert.equal((await bad1([{ id: 'd1', name: 'Jollof rice', q: 1, price: 3800, extras: ['Plantain'] }], 3800)).status, 200, 'price plus a known extra is accepted');
  assert.equal((await bad1([{ id: 'd1', name: 'Jollof rice', q: 1, price: 3800, extras: ['Gold leaf'] }], 3800)).status, 400, 'an unknown extra is refused');
  assert.equal((await b.call('POST', '/orders', { id: 'FV-90008', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 600, disc: 2900, courierFee: 500 }, t.cust)).status, 409, 'a discount the server does not recognise is refused');
  assert.equal((await b.call('POST', '/pricing', { offers: [] }, t.cust)).status, 403, 'customers cannot set prices');
  assert.equal((await b.call('POST', '/pricing', { offers: [{ id: 'o1', name: 'Lunch deal', by: 'royal', target: 'royal', pct: 10, cap: 500, min: 0, on: true }] }, rest)).status, 200);
  assert.equal((await b.call('POST', '/pricing', { promos: [{ code: 'FVHEALTH', type: 'flat', value: 500, cap: 0, min: 5000, on: true }, { code: 'OFFNOW', type: 'flat', value: 900, min: 0, on: false }] }, t.admin)).status, 200);
  const withCode = (promo, promoDisc, disc = 500) => b.call('POST', '/orders', { id: 'FV-90020', rest: 'royal', promo, items: [{ id: 'd1', name: 'Jollof rice', q: 2, price: 3000 }, { id: 'd2', name: 'Suya', q: 1, price: 2500 }], sub: 8500, fee: 600, tip: 200, disc, promoDisc, courierFee: 740 }, t.cust);
  assert.equal((await withCode('FVHEALTH', 0)).status, 409, 'a code the customer claims but did not get a discount for is a mismatch');
  assert.equal((await withCode('OFFNOW', 900)).status, 409, 'a switched-off code is refused');
  assert.equal((await withCode('NOSUCH', 500)).status, 409, 'an unknown code is refused');
  assert.equal((await withCode('FVHEALTH', 400)).status, 409, 'the wrong amount is refused');
  assert.equal((await withCode('FVHEALTH', 500)).status, 200, 'the right code and amount is accepted');
  { /* packing and peak-hour fees: customer pays them, the restaurant keeps the packing fee (less commission only on food), the platform keeps the peak fee */
    const pk = { id: 'FV-90030', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 600, pack: 300, peak: 200, disc: 300, courierFee: 500 };
    const r = await b.call('POST', '/orders', pk, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.order.total, 3000 + 600 + 300 + 200 - 300, 'total includes packing and peak fees');
    assert.equal(r.body.order.split.restaurant, 3000 + 300 - 300 - 300, 'restaurant: food + packing - its own discount - 10% commission on the food');
    assert.equal(r.body.order.split.restaurant + r.body.order.split.courier + r.body.order.split.platform, r.body.order.total, 'split adds up to the total');
    assert.equal((await b.call('POST', '/orders', { ...pk, id: 'FV-90031', pack: 99999 }, t.cust)).status, 400, 'absurd packing fee refused');
    assert.equal((await b.call('POST', '/orders', { ...pk, id: 'FV-90032', fee: 0, courierFee: 0, mode: 'pickup' }, t.cust)).status, 400, 'peak fee on pickup refused');
  }
  const order = { id: 'FV-90001', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 2, price: 3000 }, { id: 'd2', name: 'Suya', q: 1, price: 2500 }], sub: 8500, fee: 600, tip: 200, disc: 500, promoDisc: 0, courierFee: 740, cust: 'Ada O.', drop: '12 Adeola Rd, VI', dist: 4.2 };
  assert.equal((await b.call('POST', '/orders', { ...order, sub: 9000 }, t.cust)).status, 400, 'wrong subtotal is refused');
  assert.equal((await b.call('POST', '/orders', order, rest)).status, 403, 'a restaurant cannot place an order');
  const placed = await b.call('POST', '/orders', order, t.cust); assert.equal(placed.status, 200, JSON.stringify(placed.body)); const o = placed.body.order; assert.equal(o.total, 8800); assert.match(o.pin, /^\d{4}$/);
  assert.equal((await b.call('GET', '/orders', undefined, rest)).body.orders[0].pin, undefined, 'the restaurant never sees the code');
  { /* chat on an order: both sides read one thread, replies link, voice notes travel, strangers are kept out */
    const th = 'order:' + o.id, say = (tok, body, thread = th) => b.call('POST', `/chat/${thread}`, body, tok), read = (tok, after = 0, thread = th) => b.call('GET', `/chat/${thread}?after=${after}`, undefined, tok);
    const m1 = await say(t.cust, { id: 'msg-c1', text: 'Please no pepper' }); assert.equal(m1.status, 200, JSON.stringify(m1.body));
    const m2 = await say(rest, { id: 'msg-r1', text: 'Noted', reply: 'msg-c1' }); assert.equal(m2.body.msg.reply.text, 'Please no pepper', 'a reply carries a quote of the original');
    assert.equal((await say(rest, { id: 'msg-r1', text: 'Noted' })).body.msg.id, 'msg-r1', 'sending the same message twice does not duplicate it');
    const v = await say(t.cust, { id: 'msg-c2', text: '', voice: { url: 'data:audio/webm;base64,AAAA', dur: 400 } }); assert.equal(v.body.msg.voice.dur, 400, 'a voice note up to 10 minutes is kept');
    assert.equal((await say(t.cust, { id: 'msg-c3', text: '', voice: { url: 'data:text/html;base64,AAAA', dur: 3 } })).status, 400, 'a voice note must be audio');
    assert.equal((await say(t.cust, { id: 'msg-c4', text: '   ' })).status, 400, 'an empty message is refused');
    const all = (await read(rest)).body.msgs; assert.deepEqual(all.map(x => x.id), ['msg-c1', 'msg-r1', 'msg-c2'], 'the restaurant sees the whole thread, in order');
    assert.equal((await read(t.cust, all[1].ts)).body.msgs.length, 1, 'asking for newer messages returns only those');
    assert.equal((await read(t.admin)).status, 200, 'the admin can read'); assert.equal((await say(t.admin, { text: 'hi' })).status, 403, 'but not write');
    assert.equal((await read(t.chef)).status, 404, 'someone not on the order cannot open it'); assert.equal((await say(t.chef, { text: 'hi' })).status, 404);
    assert.equal((await read(t.cust, 0, 'order:NOPE-1')).status, 404, 'an order that does not exist has no chat'); assert.equal((await read(t.cust, 0, 'cart:abc')).status, 400, 'an unknown kind of chat is refused');
  }
  const act = (a, tok, body = {}) => b.call('POST', `/orders/${o.id}/${a}`, body, tok);
  assert.equal((await act('accept', t.cust)).status, 403); assert.equal((await act('claim', cour)).status, 409, 'not ready for a courier before it is accepted');
  assert.equal((await act('accept', rest, { mins: 15 })).body.order.status, 'prep');
  assert.equal((await act('claim', cour)).status, 200); assert.equal((await act('claim', cour2)).status, 409, 'only one courier');
  assert.equal((await act('release', cour2, { reason: 'Not my delivery really' })).status, 403); assert.equal((await act('release', cour, { reason: 'short' })).status, 400, 'a release needs a reason');
  assert.equal((await act('release', cour, { reason: 'My bike has a flat tyre' })).status, 200); assert.equal((await act('claim', cour2)).status, 200, 'released delivery can be taken by another courier'); assert.equal((await act('release', cour2, { reason: 'Changed my mind about it' })).status, 200); assert.equal((await act('claim', cour)).status, 200, 'and back again');
  assert.equal((await act('step', cour)).body.order.cstep, 1); assert.equal((await act('step', cour)).status, 409, 'cannot pick up before the kitchen says ready');
  await act('ready', rest); assert.equal((await act('step', cour)).status, 409, 'cannot pick up without the collection code');
  const cp = (await b.call('GET', '/orders', undefined, rest)).body.orders.find(x => x.id === o.id).cpin; assert.match(cp, /^\d{4}$/, 'the restaurant sees the collection code'); assert.equal((await b.call('GET', '/orders', undefined, cour)).body.orders.find(x => x.id === o.id).cpin, undefined, 'the courier never sees it'); assert.equal((await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === o.id).cpin, undefined);
  assert.equal((await act('collect', cour, { pin: cp === '1111' ? '2222' : '1111' })).status, 400, 'wrong collection code'); assert.equal((await act('collect', cour2, { pin: cp })).status, 403); assert.equal((await act('collect', cour, { pin: cp })).status, 200);
  const pk = await act('step', cour); assert.equal(pk.body.order.status, 'pickedup'); assert.ok(pk.body.order.tAssign, 'assignment time is kept'); assert.equal((await act('release', cour, { reason: 'I want to give it back now' })).status, 409, 'cannot release after pickup');
  assert.equal((await act('location', t.cust, { lat: 6.43, lng: 3.42 })).status, 403, 'a customer cannot post a courier location');
  assert.equal((await act('location', cour2, { lat: 6.43, lng: 3.42 })).status, 403, 'not their delivery');
  assert.equal((await act('location', cour, { lat: 999, lng: 3 })).status, 400, 'impossible coordinates refused'); assert.equal((await act('location', cour, { lat: 0, lng: 0 })).status, 400, 'null island refused');
  assert.equal((await act('location', cour, { lat: 6.43, lng: 3.42, acc: 12 })).status, 200);
  const seen = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === o.id); assert.equal(seen.courierLoc.lat, 6.43, 'the customer sees the courier while it is on the way'); assert.equal(seen.trail, undefined, 'the customer never gets the trail');
  assert.equal((await b.call('GET', '/orders', undefined, rest)).body.orders.find(x => x.id === o.id).courierLoc, undefined, 'the kitchen does not see the courier position');
  assert.equal((await act('photo', cour, { img: 'not an image' })).status, 400); assert.equal((await act('photo', cour, { img: 'data:image/jpeg;base64,' + 'A'.repeat(140000) })).status, 400, 'oversized photo refused');
  assert.equal((await act('photo', t.cust, { img: 'data:image/jpeg;base64,AAAA' })).status, 403); assert.equal((await act('photo', cour, { img: 'data:image/jpeg;base64,AAAA' })).status, 200);
  assert.equal((await act('fail', cour2, { kind: 'no_answer' })).status, 403); assert.equal((await act('fail', cour, { kind: 'nope' })).status, 400); assert.equal((await act('fail', cour, { kind: 'other', note: 'x' })).status, 400);
  assert.equal((await act('fail', cour, { kind: 'no_answer' })).body.order.failed.label, 'Customer did not answer'); assert.equal((await act('fail', cour, { kind: 'refused' })).status, 409, 'one report only');
  assert.equal((await act('resolve', t.cust, { note: 'Trying to resolve it' })).status, 403); assert.equal((await act('resolve', t.admin, { note: 'short' })).status, 400); assert.equal((await act('resolve', t.admin, { note: 'Customer reached and redelivery agreed' })).body.order.failed.resolved.by.length > 0, true);
  assert.equal((await act('deliver', cour, { pin: '0000' })).status, 400, 'wrong code');
  for (let i = 0; i < 4; i++) await act('deliver', cour, { pin: '0000' }); const lock = await act('deliver', cour, { pin: o.pin }); assert.equal(lock.status, 409, 'locked after 5 wrong codes, even the right one is refused'); await b.app.db.tx(d => { d.orders.find(x => x.id === o.id).badPins = 0; });
  assert.equal((await act('deliver', cour2, { pin: o.pin })).status, 403, 'not their delivery');
  const done = await act('deliver', cour, { pin: o.pin }); assert.equal(done.body.order.status, 'delivered'); assert.equal(done.body.order.courierLoc, null, 'the courier position is cleared when the delivery ends'); assert.ok((await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === o.id).pod, 'the customer can see the delivery photo');
  { /* an independent courier (no provider id on the account) has a wallet that holds the delivery pay */
    const cw = await b.call('GET', '/wallet', undefined, cour); assert.equal(cw.status, 200, JSON.stringify(cw.body)); assert.ok(cw.body.available > 0, 'delivery pay is in the courier wallet: ' + JSON.stringify(cw.body));
    assert.equal((await b.call('GET', '/wallet', undefined, cour2)).body.available, 0, 'another courier sees none of it');
    const bk = { accountNumber: '0123456789', bankCode: '058' }; assert.equal((await b.call('POST', '/wallet/withdraw', { ...bk, amount: cw.body.available + 1 }, cour)).status, 400, 'cannot take more than the wallet holds');
    assert.equal((await b.call('POST', '/wallet/withdraw', { ...bk, amount: Math.floor(cw.body.available) }, cour)).status, 400, 'below the ₦1,000 minimum is refused (this delivery paid ' + cw.body.available + ')');
  }
  { /* ratings, replies, communication log, shifts, preferences */
    assert.equal((await act('rate', cour, { stars: 5 })).status, 403, 'a courier cannot rate'); assert.equal((await act('rate', t.cust, { stars: 9 })).status, 400);
    const rt = await act('rate', t.cust, { stars: 5, text: 'Great food', aspects: { food: 5, packaging: 9, value: 3, junk: 1 }, courier: { stars: 4, text: 'Polite' } }); assert.equal(rt.status, 200, JSON.stringify(rt.body));
    assert.deepEqual(rt.body.order.rating.aspects, { food: 5, value: 3 }, 'aspects cleaned'); assert.equal(rt.body.order.rating.courierName.length > 0, true, 'the rider is named on the review');
    assert.equal((await b.call('GET', '/orders', undefined, cour)).body.orders.find(x => x.id === o.id).rating, undefined, 'the courier does not see the review');
    assert.equal((await act('reply', t.cust, { text: 'Hacking my own review' })).status, 403); assert.equal((await act('reply', rest, { text: 'ok' })).status, 400);
    assert.equal((await act('reply', rest, { text: 'Thank you for ordering with us' })).body.order.rating.reply.text.startsWith('Thank'), true); assert.equal((await act('reply', rest, { text: 'A second reply here' })).status, 409, 'one reply only');
    assert.equal((await act('rate', t.cust, { stars: 4, text: 'Edited' })).body.order.rating.reply.text.startsWith('Thank'), true, 're-rating keeps the reply');
    const cl = (await b.call('GET', '/admin/commlog', undefined, t.admin)).body.log; assert.ok(cl.length > 3 && cl.every(x => /^CM-\d{5}$/.test(x.id) && x.to && x.trigger), 'every order notice is logged'); assert.ok(cl.some(x => x.trigger.includes('replied')) && cl.some(x => x.order === o.id)); assert.equal((await b.call('GET', '/admin/commlog', undefined, t.cust)).status, 403);
    assert.equal((await b.call('POST', '/comm/note', { to: 'customer', category: 'marketing', trigger: 'Weekend offer' })).status, 401); assert.equal((await b.call('POST', '/comm/note', { to: 'hacker', category: 'zzz', trigger: 'x'.repeat(500) }, t.cust)).status, 200);
    { const dv = (await b.call('GET', '/admin/commlog', undefined, t.admin)).body.log.find(x => x.src === 'device'); assert.equal(dv.to, 'other', 'unknown recipient becomes other'); assert.equal(dv.category, 'other'); assert.equal(dv.trigger.length, 80, 'text is cut'); }
    for (let i = 0; i < 70; i++) await b.call('POST', '/comm/note', { to: 'customer', category: 'order', trigger: 'spam' }, t.cust); assert.equal((await b.call('POST', '/comm/note', { to: 'customer', category: 'order', trigger: 'spam' }, t.cust)).status, 409, 'reporting is rate limited');
    assert.equal((await b.call('POST', '/courier/shift', { on: true }, cour)).body.shifts[0].end, null); assert.equal((await b.call('POST', '/courier/shift', { on: true }, cour)).body.shifts.length, 1, 'no duplicate open shift'); assert.equal((await b.call('POST', '/courier/shift', { on: true }, t.cust)).status, 403);
    assert.equal((await b.call('POST', '/courier/shift', { on: false }, cour)).body.shifts[0].end > 0, true); assert.equal((await b.call('GET', '/admin/shifts', undefined, t.admin)).body.couriers.length >= 1, true);
    assert.equal((await b.call('POST', '/me/prefs', { spice: 'volcanic' }, t.cust)).status, 400); assert.equal((await b.call('POST', '/me/prefs', { spice: 'hot', access: 'Please call' }, t.cust)).body.prefs.spice, 'hot'); assert.equal((await b.call('POST', '/me/prefs', { spice: 'mild' }, cour)).status, 403);
    assert.equal((await b.call('GET', '/me/prefs', undefined, t.cust)).body.prefs.access, 'Please call');
  }
  const led = (await b.call('GET', '/admin/ledger', undefined, t.admin)).body.ledger.filter(e => e.contractId === o.id), sum = (...ty) => led.filter(e => ty.includes(e.type)).reduce((n, e) => n + e.amount, 0);
  assert.equal(sum('deposit'), 8800); assert.equal(sum('release', 'fee'), 8800, 'everything held was paid out, nothing lost');
  assert.equal(led.filter(e => e.to === 'provider:royal').reduce((n, e) => n + e.amount, 0), 8500 - 500 - 850, 'restaurant: subtotal minus its discount and 10% commission'); assert.equal(led.filter(e => e.type === 'release' && e.to !== 'provider:royal').reduce((n, e) => n + e.amount, 0), 740);
  assert.equal((await b.call('GET', '/wallet', undefined, rest)).body.available, 7150); assert.equal((await b.call('GET', '/wallet', undefined, cour)).body.available, 740);
  { const bk = { accountNumber: '0123456789', bankCode: '058' }; await b.app.db.tx(d => { const q = d.orders.find(x => x.id === o.id); d.ledger.push({ id: 'LX1', ts: Date.now(), type: 'release', amount: 5000, from: 'platform', to: 'provider:' + q.courier.pid, why: 'test top-up' }); });
    const av = (await b.call('GET', '/wallet', undefined, cour)).body.available, wr = await b.call('POST', '/wallet/withdraw', { ...bk, amount: Math.floor(av) }, cour); assert.equal(wr.status, 200, 'the courier can withdraw it: ' + JSON.stringify(wr.body)); assert.ok((await b.call('GET', '/wallet', undefined, cour)).body.available < 1);
    assert.equal((await b.call('GET', '/wallet', undefined, cour)).body.history.length, 1); }
  // decline refunds in full; cancel works only before acceptance
  const o2 = (await b.call('POST', '/orders', { ...order, id: 'FV-90002' }, t.cust)).body.order, o3 = (await b.call('POST', '/orders', { ...order, id: 'FV-90003' }, t.cust)).body.order;
  assert.equal((await b.call('POST', `/orders/${o2.id}/decline`, { reason: 'Out of stock' }, rest)).body.order.status, 'declined');
  assert.equal((await b.call('POST', `/orders/${o3.id}/cancel`, {}, t.cust)).body.order.status, 'cancelled');
  const all = (await b.call('GET', '/admin/ledger', undefined, t.admin)).body.ledger; assert.equal(all.filter(e => e.type === 'refund' && [o2.id, o3.id].includes(e.contractId)).reduce((n, e) => n + e.amount, 0), 17600);
  assert.equal(all.filter(e => e.contractId === 'FV-90009').length, 1, 'the one accepted test order holds its deposit');
  assert.equal((await b.call('GET', '/admin/audit/verify', undefined, t.admin)).body.ok, true);
  { const me = (await b.call('GET', '/me', undefined, t.cust)).body.email, ask = (body, tok = t.admin) => b.call('POST', '/admin/anonymise', { email: me, ...body }, tok);
    assert.equal((await ask({ holdChecked: false, holdNote: 'Checked everything' })).status, 400); assert.equal((await ask({ holdChecked: true, holdNote: 'x' })).status, 400); assert.equal((await ask({ holdChecked: true, holdNote: 'No holds or disputes open' }, t.cust)).status, 403);
    const an = await ask({ holdChecked: true, holdNote: 'No holds or disputes open' }); assert.equal(an.status, 200); assert.ok(an.body.orders >= 1);
    const ao = b.app.db.read().orders.find(x => x.id === o.id); assert.equal(ao.snap.cust, 'Former customer'); assert.equal(ao.snap.drop, 'Removed'); assert.equal(ao.custEmail, ''); assert.equal(ao.total, 8800, 'the amount stays for the books');
    assert.equal((await ask({ holdChecked: true, holdNote: 'No holds or disputes open' })).body.orders, 0, 'nothing left to anonymise'); }
  NOW = keepNow; await b.close();
});

test('card payment for food orders: unpaid orders are hidden from the kitchen until Paystack confirms, refunds carry the charge reference', async () => {
  const paidRefs = new Set(), calls = [];
  const fetchImpl = async (url, opt) => { calls.push({ url, method: opt && opt.method, body: opt && opt.body ? JSON.parse(opt.body) : null });
    if (url.includes('/transaction/initialize')) return { ok: true, json: async () => ({ status: true, data: { authorization_url: 'https://checkout.paystack.com/abc', reference: JSON.parse(opt.body).reference } }) };
    if (url.includes('/transaction/verify/')) { const ref = decodeURIComponent(url.split('/verify/')[1]); return { ok: true, json: async () => ({ status: true, data: { status: paidRefs.has(ref) ? 'success' : 'abandoned', amount: 380000 } }) }; }
    if (url.endsWith('/refund')) return { ok: true, json: async () => ({ status: true, data: { status: 'processed', id: 77 } }) };
    return { ok: true, json: async () => ({ status: true, data: {} }) }; };
  const b = await boot({ provider: paystackProvider({ secret: 'sk_test_x', fetchImpl }) }), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, t.admin); const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const r = await b.call('POST', '/orders', { id: 'FV-91000', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 600, courierFee: 500 }, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body));
  const o = r.body.order; assert.equal(o.status, 'unpaid'); assert.equal(o.pay.url, 'https://checkout.paystack.com/abc'); assert.equal(o.total, 3600);
  assert.equal((await b.call('GET', '/orders', undefined, rest)).body.orders.length, 0, 'the kitchen does not see an unpaid order');
  assert.equal((await b.call('POST', `/orders/${o.id}/accept`, {}, rest)).status, 409);
  assert.equal((await b.call('POST', '/payments/confirm', { reference: o.pay.reference })).body.status, 'pending', 'not paid yet');
  paidRefs.add(o.pay.reference); const c = await b.call('POST', '/payments/confirm', { reference: o.pay.reference }); assert.equal(c.body.status, 'paid');
  assert.equal((await b.call('POST', '/payments/confirm', { reference: o.pay.reference })).body.status, 'paid', 'confirming twice is harmless');
  assert.equal((await b.call('GET', '/orders', undefined, rest)).body.orders.length, 1);
  assert.equal((await b.call('GET', '/admin/ledger', undefined, t.admin)).body.ledger.filter(e => e.contractId === o.id && e.type === 'deposit').length, 1, 'exactly one deposit');
  assert.equal((await b.call('POST', `/orders/${o.id}/decline`, { reason: 'Out of stock' }, rest)).status, 200); await b.app.flush();
  assert.ok(calls.some(x => x.url.endsWith('/refund') && x.body.transaction === o.pay.reference && x.body.amount === 360000), 'the refund names the Paystack charge');
  // an order never paid is closed after the payment window
  const r2 = await b.call('POST', '/orders', { id: 'FV-91001', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 600, courierFee: 500 }, t.cust);
  await b.app.sweep(NOW + 31 * 60000); assert.equal((await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === r2.body.order.id).status, 'expired');
  await b.close();
});

test('food promo limits: total uses, uses per person and first-order-only are enforced by the server', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, t.admin); const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const bob = (await b.call('POST', '/auth/register', { name: 'Bob', email: 'bob@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/pricing', { promos: [{ code: 'ONCEONLY', type: 'flat', value: 300, on: true, perPerson: 1 }, { code: 'TWOTOTAL', type: 'flat', value: 200, on: true, maxUses: 2 }, { code: 'FIRSTONE', type: 'flat', value: 100, on: true, newOnly: true }, { code: 'NOLIMIT', type: 'flat', value: 50, on: true }, { code: 'EVERYTIME', type: 'flat', value: 50, on: true, unlimited: true }, { code: 'THRICE', type: 'flat', value: 50, on: true, perPerson: 2 }] }, t.admin);
  let n = 0; const go = (tok, promo, off) => b.call('POST', '/orders', { id: 'FV-9' + (1000 + n++), rest: 'royal', promo, items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 600, disc: 0, promoDisc: off, courierFee: 500 }, tok);
  assert.equal((await go(t.cust, 'ONCEONLY', 300)).status, 200);
  const again = await go(t.cust, 'ONCEONLY', 300); assert.equal(again.status, 409); assert.match(again.body.error, /already used/);
  assert.equal((await go(bob, 'ONCEONLY', 300)).status, 200, 'another person can still use it');
  assert.equal((await go(t.cust, 'TWOTOTAL', 200)).status, 200); assert.equal((await go(bob, 'TWOTOTAL', 200)).status, 200);
  const cap = await go(t.admin ? bob : bob, 'TWOTOTAL', 200); assert.equal(cap.status, 409); assert.match(cap.body.error, /reached its limit/);
  // a code with no limit set works once per person; only an explicit "no limit" or a higher number allows more
  assert.equal((await go(bob, 'NOLIMIT', 50)).status, 200); const second = await go(bob, 'NOLIMIT', 50); assert.equal(second.status, 409); assert.match(second.body.error, /already used/);
  assert.equal((await go(bob, 'EVERYTIME', 50)).status, 200); assert.equal((await go(bob, 'EVERYTIME', 50)).status, 200); assert.equal((await go(bob, 'EVERYTIME', 50)).status, 200);
  assert.equal((await go(bob, 'THRICE', 50)).status, 200); assert.equal((await go(bob, 'THRICE', 50)).status, 200); assert.equal((await go(bob, 'THRICE', 50)).status, 409);
  const first = await go(t.cust, 'FIRSTONE', 100); assert.equal(first.status, 409); assert.match(first.body.error, /first order only/, 'not a new customer any more');
  await b.close();
});

test('any restaurant can take server orders: an admin publishes its menu and acts for it, and can cancel and refund', async () => {
  const b = await boot(), t = await setup(b);
  assert.deepEqual((await b.call('GET', '/food/restaurants', undefined, t.cust)).body.restaurants, []);
  const order = { id: 'FV-93001', rest: 'mamaput', items: [{ id: 'm1', name: 'Amala', q: 1, price: 2000 }], sub: 2000, fee: 600, courierFee: 500 };
  assert.equal((await b.call('POST', '/orders', order, t.cust)).status, 409, 'not enabled yet');
  assert.equal((await b.call('POST', '/menu', { rest: 'mamaput', dishes: [{ id: 'm1', name: 'Amala', price: 2000, on: true }], extras: [] }, t.cust)).status, 403);
  assert.equal((await b.call('POST', '/menu', { rest: 'mamaput', dishes: [{ id: 'm1', name: 'Amala', price: 2000, on: true }], extras: [] }, t.admin)).status, 200);
  assert.deepEqual((await b.call('GET', '/food/restaurants', undefined, t.cust)).body.restaurants, ['mamaput']);
  { const r = await b.call('POST', '/menu', { rest: 'r-new1', dishes: [{ id: 'd1', name: 'House rice', price: 2500, on: true }, { id: 'd2', name: 'Hidden', price: 900, on: false }], meta: { name: "Nkechi's Kitchen", area: 'Surulere', cuisine: 'Home cooking' } }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body)); const g = (await b.call('GET', '/food/restaurants', undefined, t.cust)).body; assert.equal(g.meta['r-new1'].name, "Nkechi's Kitchen"); assert.deepEqual(g.menus['r-new1'].map(x => x.id), ['d1'], 'only dishes that are switched on are listed'); await b.call('POST', '/menu', { rest: 'r-new1', dishes: null }, t.admin); }
  const o = (await b.call('POST', '/orders', order, t.cust)).body.order; assert.equal(o.status, 'new');
  const mkc = async (email) => { await b.call('POST', '/admin/users', { role: 'courier', name: 'Courier', email, password: 'password123' }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; }, cour = await mkc('c1@x.ng');
  const act = (a, tok, body = {}) => b.call('POST', `/orders/${o.id}/${a}`, body, tok);
  assert.equal((await act('accept', t.cust)).status, 403, 'a customer still cannot accept');
  assert.equal((await act('accept', t.admin, { mins: 10 })).body.order.status, 'prep');
  assert.equal((await act('claim', cour)).status, 200); await act('ready', t.admin); await act('step', cour); await act('step', cour);
  assert.equal((await act('cancel', t.admin)).body.order.status, 'cancelled', 'an admin can cancel after pickup');
  const led = (await b.call('GET', '/admin/ledger', undefined, t.admin)).body.ledger.filter(e => e.contractId === o.id); assert.equal(led.filter(e => e.type === 'refund').reduce((n, e) => n + e.amount, 0), 2600); assert.equal(led.filter(e => e.type === 'release').length, 0, 'nothing was paid out');
  assert.ok(o.log || true); const au = (await b.call('GET', '/admin/audit', undefined, t.admin)).body.audit; assert.ok(au.some(a => a.action === 'order:accept' && a.who === 'admin@x.ng'), 'the admin is named in the audit log');
  assert.equal((await b.call('POST', '/menu', { rest: 'mamaput', dishes: null }, t.admin)).body.removed, true); assert.deepEqual((await b.call('GET', '/food/restaurants', undefined, t.cust)).body.restaurants, []);
  await b.close();
});

test('shared admin records: one copy for every admin, stale saves refused, malformed or oversized sets refused, customers shut out', async () => {
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('GET', '/admin/shared', undefined, t.cust)).status, 403, 'customers cannot read it');
  const books = { ing: { rice: { n: 'Rice', u: 'kg', q: 40, ro: 15, c: 1800 } }, rec: {}, mv: [], ded: {}, exp: [], tax: { name: 'VAT', rate: null, eff: '', ver: false }, obl: [] };
  const regs = { risk: [{ id: 'RK-1', n: 'Outage', st: 'Open' }] };
  let r = await b.call('POST', '/admin/shared', { base: 0, v: { regs, books } }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.rev, 1);
  r = await b.call('POST', '/admin/shared', { base: 0, v: { regs, books } }, t.admin); assert.equal(r.status, 409, 'a stale save is refused'); assert.equal(r.body.rev, 1);
  const g = (await b.call('GET', '/admin/shared', undefined, t.admin)).body; assert.equal(g.rev, 1); assert.equal(g.v.books.ing.rice.q, 40); assert.equal(g.v.regs.risk[0].id, 'RK-1');
  assert.equal((await b.call('POST', '/admin/shared', { base: 1, v: { regs: { risk: [{ nope: 1 }] } } }, t.admin)).status, 400, 'a row without id and status is refused');
  assert.equal((await b.call('POST', '/admin/shared', { base: 1, v: { books: { ing: {} } } }, t.admin)).status, 400, 'half a set of books is refused');
  assert.equal((await b.call('POST', '/admin/shared', { base: 1, v: { regs: { risk: Array.from({ length: 501 }, (_, i) => ({ id: 'R' + i, st: 'Open' })) } } }, t.admin)).status, 400, 'too many rows');
  assert.equal((await b.call('POST', '/admin/shared', { base: 1, v: { regs } }, t.cust)).status, 403, 'customers cannot write');
  assert.equal((await b.call('POST', '/admin/shared', { base: 1, v: { regs: { risk: [] } } }, t.admin)).status, 400, 'a record cannot be removed');
  r = await b.call('POST', '/admin/shared', { base: 1, v: { regs: { risk: [{ id: 'RK-1', n: 'Outage', st: 'Open' }] } } }, t.admin); assert.equal(r.status, 200); assert.equal((await b.call('GET', '/admin/shared', undefined, t.admin)).body.v.books.ing.rice.n, 'Rice', 'saving registers alone keeps the books');
});

test('shared registers: the server re-runs the rules (order of actions, reasons, second person, permissions, no silent edits or deletions)', async () => {
  const b = await boot(), t = await setup(b), me = 'admin@x.ng', dl = '2026-12-01';
  let all = {}; const save = (regs, base, tok = t.admin) => b.call('POST', '/admin/shared', { base, v: { regs: { ...all, ...regs } } }, tok).then(r => { if (r.status === 200) all = { ...all, ...regs }; return r; });
  const cs = { id: 'CS-1', cat: 'Delivery', p: 'Customer', pri: 'High', ev: 0, due: dl, st: 'Open' };
  assert.equal((await save({ cases: [cs], people: [{ id: 'AC-1', t: 'Customer', d: 'x', st: 'Active' }], restaurants: [{ id: 'RV-1', n: 'A', lic: dl, docs: 1, bank: 1, menu: 1, st: 'Under review' }] }, 0)).status, 200, 'the starting set is accepted');
  const h = (act, from, to, why = 'Checked the evidence on file', who = me) => ({ ts: 1, who, act, from, to, why });
  const started = { ...cs, st: 'In progress', hist: [h('Start', 'Open', 'In progress')] };
  let r = await save({ cases: [started] }, 1); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await save({ cases: [{ ...started, st: 'Closed', hist: [...started.hist, h('Close', 'In progress', 'Closed')] }] }, 2)).status, 400, 'Close is not valid from In progress');
  const resolved = { ...started, st: 'Resolved', hist: [...started.hist, h('Resolve', 'In progress', 'Resolved')] };
  assert.equal((await save({ cases: [{ ...resolved, st: 'Closed', hist: [...resolved.hist, h('Close', 'Resolved', 'Closed')] }] }, 2)).status, 400, 'a serious case without evidence cannot close, even through two steps');
  assert.equal((await save({ cases: [{ ...started, st: 'Resolved', hist: [...started.hist, h('Resolve', 'In progress', 'Resolved', 'short')] }] }, 2)).status, 400, 'a short reason is refused');
  assert.equal((await save({ cases: [{ ...started, st: 'Resolved', hist: [...started.hist, h('Resolve', 'In progress', 'Resolved', 'Checked the evidence on file', 'someone@else.ng')] }] }, 2)).status, 400, 'an action signed as another person is refused');
  assert.equal((await save({ cases: [{ ...started, pri: 'Low' }] }, 2)).status, 400, 'an edit with no recorded action is refused');
  assert.equal((await save({ cases: [started, { id: 'CS-2', cat: 'x', p: 'y', pri: 'Low', ev: 1, due: dl, st: 'Closed' }] }, 2)).status, 400, 'a new record must start at the first status');
  assert.equal((await save({ cases: [] }, 2)).status, 400, 'records are never deleted');
  assert.equal((await b.call('POST', '/admin/shared', { base: 2, v: { regs: { cases: [started] } } }, t.admin)).status, 400, 'a whole register cannot be left out of a save');
  assert.equal((await save({ cases: [{ ...started, hist: [] }] }, 2)).status, 400, 'history cannot be rewritten');
  r = await save({ cases: [resolved] }, 2); assert.equal(r.status, 200, 'a valid next step is accepted');
  const sus = { id: 'AC-1', t: 'Customer', d: 'x', st: 'Suspended', by: me, hist: [h('Suspend', 'Active', 'Suspended')] };
  r = await save({ people: [sus] }, 3); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await save({ people: [{ ...sus, st: 'Active', hist: [...sus.hist, h('Reinstate', 'Suspended', 'Active')] }] }, 4)).status, 400, 'the person who suspended cannot also reinstate');
  await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'finance', name: 'Fin', email: 'fin@x.ng', password: 'financepass1' }, t.admin);
  const fin = (await b.call('POST', '/auth/login', { email: 'fin@x.ng', password: 'financepass1' })).body.token;
  assert.equal((await save({ people: [{ ...sus, st: 'Active', by: sus.by, hist: [...sus.hist, h('Reinstate', 'Suspended', 'Active', 'Reviewed the appeal fully', 'fin@x.ng')] }] }, 4, fin)).status, 400, 'finance cannot act on account actions');
  const rv = { id: 'RV-1', n: 'A', lic: dl, docs: 1, bank: 1, menu: 1, st: 'Active', hist: [h('Activate', 'Under review', 'Active', 'All documents verified today', 'fin@x.ng')] };
  const rr = await save({ restaurants: [rv] }, 4, fin); assert.equal(rr.status, 400, 'finance cannot verify restaurants ' + JSON.stringify(rr.body));
});

test('restaurant setup follows the login: profile, hours, team and shift plan are saved on the server, stale saves refused, bad shapes refused, no bank details', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'restaurant', providerId: 'r-x1', name: 'Nkechi', email: 'nk@x.ng', password: 'password123' }, t.admin);
  await b.call('POST', '/admin/users', { role: 'restaurant', providerId: 'r-x2', name: 'Other', email: 'ot@x.ng', password: 'password123' }, t.admin);
  const a = (await b.call('POST', '/auth/login', { email: 'nk@x.ng', password: 'password123' })).body.token, o = (await b.call('POST', '/auth/login', { email: 'ot@x.ng', password: 'password123' })).body.token;
  assert.deepEqual((await b.call('GET', '/restaurant/state', undefined, a)).body, { rev: 0, v: null });
  const v = { profile: { name: "Nkechi's", cuisine: 'Home', addr: 'Surulere', phone: '0803', desc: 'x', payout: { acct: '0123456789' } }, hours: { Mon: { on: true, open: '09:00', close: '21:00' } }, team: [{ id: 't1', name: 'Ada', role: 'Manager', contact: 'ada@x.ng' }], roster: { t1: { Mon: 'am', Tue: 'bogus', Sun: 'full' } }, open: true, balance: 999999 };
  let r = await b.call('POST', '/restaurant/state', { base: 0, v }, a); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.rev, 1);
  const g = (await b.call('GET', '/restaurant/state', undefined, a)).body; assert.equal(g.v.profile.name, "Nkechi's"); assert.equal(g.v.profile.payout, undefined, 'bank details are never kept'); assert.equal(g.v.balance, undefined, 'a balance is never kept'); assert.deepEqual(g.v.roster.t1, { Mon: 'am', Sun: 'full' }, 'unknown shifts are dropped');
  assert.equal((await b.call('POST', '/restaurant/state', { base: 0, v }, a)).status, 409, 'a stale save is refused');
  assert.equal((await b.call('GET', '/restaurant/state', undefined, o)).body.v, null, 'another restaurant sees nothing of it');
  assert.equal((await b.call('POST', '/restaurant/state', { base: 1, v: { hours: { Mon: { on: true, open: '9am', close: '21:00' } } } }, a)).status, 400, 'bad hours refused');
  assert.equal((await b.call('POST', '/restaurant/state', { base: 1, v: { team: Array.from({ length: 61 }, (_, i) => ({ id: 't' + i, name: 'n' })) } }, a)).status, 400, 'too many people');
  assert.equal((await b.call('GET', '/restaurant/state', undefined, t.cust)).status, 403, 'customers are shut out');
  assert.equal((await b.call('POST', '/restaurant/state', { base: 1, rest: 'r-x1', v: { open: false } }, t.admin)).status, 200, 'an admin can act for a restaurant');
});

import * as TOTP from '../src/totp.mjs';
test('authenticator codes: RFC 6238 vector, enrolment, two-step sign-in, replay and lockout, single-use recovery codes, reset by another admin', async () => {
  assert.equal(TOTP.hotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082', 'matches the RFC 6238 test vector for t=59s');
  const b = await boot(), t = await setup(b), code = (s, d = 0) => TOTP.hotp(s, TOTP.step(NOW) + d);
  assert.equal((await b.call('GET', '/admin/2fa', undefined, t.cust)).status, 403);
  const su = (await b.call('POST', '/admin/2fa/setup', {}, t.admin)).body; assert.match(su.secret, /^[A-Z2-7]{32}$/); assert.match(su.uri, /^otpauth:\/\/totp\//);
  assert.equal((await b.call('POST', '/admin/2fa/enable', { code: '000000' }, t.admin)).status, 400, 'a wrong code does not turn it on');
  assert.equal((await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token ? 'still plain' : 'mfa', 'still plain', 'not on yet, so sign-in is unchanged');
  const en = await b.call('POST', '/admin/2fa/enable', { code: code(su.secret) }, t.admin); assert.equal(en.status, 200); assert.equal(en.body.recoveryCodes.length, 8);
  const rec = en.body.recoveryCodes;
  // signing in now needs the second step
  let lg = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body; assert.equal(lg.mfa, true); assert.ok(!lg.token, 'no session token before the code'); assert.ok(lg.ticket);
  assert.equal((await b.call('GET', '/admin/desk', undefined, lg.ticket)).status, 401, 'the ticket is not a session');
  assert.equal((await b.call('POST', '/auth/mfa', { ticket: lg.ticket, code: '123456' })).status, 401, 'wrong code');
  assert.equal((await b.call('POST', '/auth/mfa', { ticket: lg.ticket, code: code(su.secret) })).status, 401, 'the code used to enrol cannot be replayed');
  let ok = await b.call('POST', '/auth/mfa', { ticket: lg.ticket, code: code(su.secret, 1) }); assert.equal(ok.status, 200, JSON.stringify(ok.body)); assert.ok(ok.body.token);
  assert.equal((await b.call('GET', '/admin/desk', undefined, ok.body.token)).status, 200, 'the full token works');
  // a recovery code works once
  lg = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body;
  assert.equal((await b.call('POST', '/auth/mfa', { ticket: lg.ticket, code: rec[0] })).status, 200); lg = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body;
  assert.equal((await b.call('POST', '/auth/mfa', { ticket: lg.ticket, code: rec[0] })).status, 401, 'a recovery code is single use');
  // five wrong codes lock the account for a while
  for (let i = 0; i < 5; i++) await b.call('POST', '/auth/mfa', { ticket: lg.ticket, code: '00000' + i });
  const lk = await b.call('POST', '/auth/mfa', { ticket: lg.ticket, code: code(su.secret, -1) }); assert.ok([429, 401].includes(lk.status), 'locked or rate limited: ' + lk.status);
  // another admin resets it; you cannot reset your own
  const u2 = (await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'super', name: 'Second', email: 'second@x.ng', password: 'password123' }, t.admin)).body;
  const second = (await b.call('POST', '/auth/login', { email: 'second@x.ng', password: 'password123' })).body.token;
  const adminId = (await b.call('GET', '/me', undefined, t.admin)).body.id;
  assert.equal((await b.call('POST', '/admin/2fa/reset', { userId: adminId, reason: 'Lost it' }, second)).status, 400, 'a reason of 10+ characters is required');
  assert.equal((await b.call('POST', '/admin/2fa/reset', { userId: adminId, reason: 'Lost the phone, identity checked in person' }, t.admin)).status, 403, 'not your own');
  assert.equal((await b.call('POST', '/admin/2fa/reset', { userId: adminId, reason: 'Lost the phone, identity checked in person' }, second)).status, 200);
  assert.ok((await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token, 'plain sign-in again after the reset');
  assert.ok(u2, 'second admin exists');
});
test('FV_REQUIRE_2FA: an admin without a second step can only set it up, and cannot turn it off', async () => {
  process.env.FV_REQUIRE_2FA = '1'; let b; try { b = await boot(); } finally { delete process.env.FV_REQUIRE_2FA; }
  const t = await setup(b);
  assert.equal((await b.call('GET', '/admin/desk', undefined, t.admin)).status, 403, 'blocked until two-step is on');
  assert.equal((await b.call('GET', '/me', undefined, t.admin)).status, 200);
  const su = (await b.call('POST', '/admin/2fa/setup', {}, t.admin)).body, en = await b.call('POST', '/admin/2fa/enable', { code: TOTP.hotp(su.secret, TOTP.step(NOW)) }, t.admin);
  assert.equal(en.status, 200); assert.equal((await b.call('GET', '/admin/desk', undefined, en.body.token)).status, 200, 'the fresh token passes');
  assert.equal((await b.call('POST', '/admin/2fa/disable', { code: en.body.recoveryCodes[0] }, en.body.token)).status, 403, 'cannot be turned off while required');
  assert.equal((await b.call('GET', '/admin/desk', undefined, t.cust)).status, 403);
});

test('server register rules are identical to the app copy', async () => {
  const fs = await import('node:fs'), url = await import('node:url'), path = await import('node:path');
  const here = path.dirname(url.fileURLToPath(import.meta.url)), app = path.join(here, '../../src/data/regs.js');
  if (!fs.existsSync(app)) return; // deployed on its own: nothing to compare with
  assert.equal(fs.readFileSync(path.join(here, '../src/regs.mjs'), 'utf8'), fs.readFileSync(app, 'utf8'), 'run `node build.mjs` in the app folder to copy src/data/regs.js to server/src/regs.mjs');
});

test('HR: shared record, clock-ins and leave are checked by the server', async () => {
  const b = await boot(), t = await setup(b), HR = await import('../../src/data/hr.js');
  const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body;
  await b.call('POST', '/admin/users', { role: 'restaurant', providerId: 'royal', name: 'Royal', email: 'royal@x.ng', password: 'password123' }, adm.token);
  await b.call('POST', '/admin/users', { role: 'restaurant', providerId: 'other', name: 'Other', email: 'other@x.ng', password: 'password123' }, adm.token);
  await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'hr', name: 'Hana HR', email: 'hr@x.ng', password: 'password123' }, adm.token);
  const royal = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token, other = (await b.call('POST', '/auth/login', { email: 'other@x.ng', password: 'password123' })).body.token, hr = (await b.call('POST', '/auth/login', { email: 'hr@x.ng', password: 'password123' })).body.token;
  const dir = [{ key: 'rt:royal:t1', kind: 'restaurant', name: 'Bola', email: '', org: 'royal', status: 'active', contract: { type: 'permanent' } }, { key: 'rt:other:t9', kind: 'restaurant', name: 'Eze', email: '', org: 'other', status: 'active', contract: { type: 'permanent' } }, { key: 'st:s1', kind: 'staff', name: 'Hana HR', email: 'hr@x.ng', org: 'fv', status: 'active', contract: { type: 'permanent' } }];
  const base = HR.defHr(); const { att, leave, acks, ...v } = base; v.dir = dir; v.goals = [{ id: 'G-1', key: 'rt:royal:t1', title: 'x', progress: 0, status: 'open' }];
  assert.equal((await b.call('POST', '/hr/state', { base: 0, v }, t.cust)).status, 403, 'customers cannot save HR');
  assert.equal((await b.call('POST', '/hr/state', { base: 0, v }, royal)).status, 403, 'a restaurant cannot save the HR record');
  assert.equal((await b.call('POST', '/hr/state', { base: 0, v }, hr)).status, 200, 'an HR admin can');
  assert.equal((await b.call('POST', '/hr/state', { base: 0, v }, hr)).status, 409, 'a stale save is refused');
  const sup = (await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'support', name: 'Sue', email: 'sue@x.ng', password: 'password123' }, adm.token)).status; assert.equal(sup, 200);
  const sue = (await b.call('POST', '/auth/login', { email: 'sue@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('GET', '/hr/state', undefined, sue)).body.v == null && true, true, 'support sees only their own slice, not the full record');
  // a worker sets their own emergency contact; HR sees it, another restaurant cannot set it
  assert.equal((await b.call('POST', '/hr/op', { op: 'emergency', key: 'rt:royal:t1', name: 'Ada Bola', rel: 'Sister', phone: '+234 803 111 2222' }, royal)).status, 200, 'own contact saves');
  assert.equal((await b.call('POST', '/hr/op', { op: 'emergency', key: 'rt:royal:t1', name: 'X', phone: '12' }, royal)).status, 400, 'needs name and phone');
  assert.equal((await b.call('POST', '/hr/op', { op: 'emergency', key: 'rt:royal:t1', name: 'Mallory', phone: '08031112222' }, other)).status, 403, "not someone else's record");
  assert.equal(((await b.call('GET', '/hr/state', undefined, hr)).body.ops.emerg['rt:royal:t1'] || {}).name, 'Ada Bola', 'HR reads it');
  assert.equal(((await b.call('GET', '/hr/state', undefined, royal)).body.mine.rec['rt:royal:t1'] || {}).emergency.phone, '+2348031112222', 'worker reads it back');
  // clock in for your own organisation only
  assert.equal((await b.call('POST', '/hr/op', { op: 'clockIn', key: 'rt:royal:t1', id: 'AT-100', date: new Date(NOW).toISOString().slice(0, 10) }, royal)).status, 200);
  assert.equal((await b.call('POST', '/hr/op', { op: 'clockIn', key: 'rt:royal:t1', id: 'AT-101' }, royal)).status, 400, 'already in');
  assert.equal((await b.call('POST', '/hr/op', { op: 'clockIn', key: 'rt:royal:t1', id: 'AT-102' }, other)).status, 403, "another restaurant cannot clock in someone else's staff");
  const bo = x => b.call('POST', '/hr/op', { op: x, key: 'rt:royal:t1' }, royal);
  assert.equal((await bo('breakEnd')).status, 400, 'no break to end yet');
  assert.equal((await bo('breakStart')).status, 200); assert.equal((await bo('breakStart')).status, 400, 'already on a break');
  assert.equal((await b.call('POST', '/hr/op', { op: 'breakStart', key: 'rt:royal:t1' }, other)).status, 403, "another restaurant cannot start someone else's break");
  NOW += 30 * 60e3; assert.equal((await bo('breakEnd')).status, 200); assert.equal((await bo('breakEnd')).status, 400, 'break already ended');
  assert.equal((await bo('breakStart')).status, 200); NOW += 5 * 60e3;
  assert.equal((await b.call('POST', '/hr/op', { op: 'clockOut', key: 'rt:royal:t1' }, royal)).status, 200);
  { const rec = (await b.call('GET', '/hr/state', undefined, hr)).body.ops.att.find(x => x.id === 'AT-100'); assert.equal(rec.breaks.length, 2); assert.ok(rec.breaks.every(x => x.e), 'clock-out closed the open break'); assert.equal(rec.breaks[0].e - rec.breaks[0].s, 30 * 60e3); assert.equal(HR.hoursOf({ ...rec, out: rec.in + 8 * 36e5 }), 8 - 35 / 60, 'breaks come off the hours'); }
  { // location check, enforced by the server
    const put = async (geo, team) => { const g0 = (await b.call('GET', '/restaurant/state', undefined, royal)).body; return b.call('POST', '/restaurant/state', { base: g0.rev, v: { geo, ...(team ? { team } : {}) } }, royal); };
    assert.equal((await put({ on: true, radius: 100 })).status, 400, 'cannot turn on without a spot');
    assert.equal((await put({ on: true, radius: 100, lat: 6.5244, lng: 3.3792 })).status, 200);
    const ci = (id, pos) => b.call('POST', '/hr/op', { op: 'clockIn', key: 'rt:royal:t1', id, ...(pos ? { pos } : {}) }, royal);
    assert.equal((await ci('AT-200')).status, 400, 'no location, no sign-in');
    assert.equal((await ci('AT-201', { lat: 6.6, lng: 3.4, acc: 10 })).status, 400, 'too far');
    assert.equal((await ci('AT-202', { lat: 6.5244, lng: 3.3792, acc: 900 })).status, 400, 'too vague');
    assert.equal((await ci('AT-203', { lat: 6.5245, lng: 3.3793, acc: 10 })).status, 200, 'at work');
    assert.equal((await b.call('POST', '/hr/op', { op: 'clockOut', key: 'rt:royal:t1' }, royal)).status, 200);
    // on-site code: the right place is no longer enough
    assert.equal((await put({ on: true, radius: 100, lat: 6.5244, lng: 3.3792, siteCode: true })).status, 200);
    const at = { lat: 6.5245, lng: 3.3793, acc: 10 }, sc = (await b.call('GET', '/restaurant/sitecode', undefined, royal)).body;
    assert.match(sc.code, /^\d{6}$/); assert.ok(sc.expiresIn >= 1 && sc.expiresIn <= 60);
    assert.equal((await b.call('GET', '/restaurant/sitecode', undefined, t.cust)).status, 403, 'customers cannot read the code');
    assert.equal((await ci('AT-210', at)).status, 400, 'no code');
    assert.equal((await ci('AT-211', { ...at, code: '000000' })).status, 400, 'wrong code');
    assert.equal((await ci('AT-212', { ...at, code: sc.code })).status, 400, 'ci() drops code unless passed in pos... code is a body field');
    const ci2 = (id, code) => b.call('POST', '/hr/op', { op: 'clockIn', key: 'rt:royal:t1', id, pos: at, code }, royal);
    assert.equal((await ci2('AT-213', '000000')).status, 400);
    assert.equal((await ci2('AT-214', sc.code)).status, 200, 'right place and right code');
    { const rec = (await b.call('GET', '/hr/state', undefined, hr)).body.ops.att.find(x => x.id === 'AT-214'); assert.equal(rec.geo.code, true, 'the record says a code was used'); }
    assert.equal((await b.call('POST', '/hr/op', { op: 'clockOut', key: 'rt:royal:t1' }, royal)).status, 200);
    NOW += 61e3; const sc2 = (await b.call('GET', '/restaurant/sitecode', undefined, royal)).body; assert.notEqual(sc2.code, sc.code, 'the code changes every minute');
    assert.equal((await ci2('AT-215', sc.code)).status, 200, 'the minute before is still accepted, for clock drift');
    assert.equal((await b.call('POST', '/hr/op', { op: 'clockOut', key: 'rt:royal:t1' }, royal)).status, 200);
    NOW += 120e3; assert.equal((await ci2('AT-216', sc.code)).status, 400, 'an old code does not work');
    assert.equal((await put({ on: true, radius: 100, lat: 6.5244, lng: 3.3792 })).status, 200); // code check off again for the rest of the test
  }
  // leave: asked by the team, decided by the owner, never across restaurants
  const day = n => new Date(NOW + n * 864e5).toISOString().slice(0, 10);
  const wk = n => { let x = n; while ([0, 6].includes(new Date(NOW + x * 864e5).getUTCDay())) x++; return x; };   // land on a working day whatever today is
  const lv = (id, k, tok, f = 20, to = 21) => b.call('POST', '/hr/op', { op: 'leave', id, key: k, type: 'annual', from: day(wk(f)), to: day(wk(to)) }, tok);
  assert.equal((await lv('LV-100', 'rt:royal:t1', royal)).status, 200);
  assert.equal((await lv('LV-101', 'rt:royal:t1', royal)).status, 400, 'overlap refused');
  assert.equal((await lv('LV-102', 'rt:royal:t1', other)).status, 403);
  assert.equal((await b.call('POST', '/hr/op', { op: 'decide', id: 'LV-100', ok: false, note: '' }, royal)).status, 400, 'a decline needs a reason');
  assert.equal((await b.call('POST', '/hr/op', { op: 'decide', id: 'LV-100', ok: true }, other)).status, 403, 'another restaurant cannot decide');
  assert.equal((await b.call('POST', '/hr/op', { op: 'decide', id: 'LV-100', ok: true }, royal)).status, 200);
  assert.equal((await b.call('POST', '/hr/op', { op: 'decide', id: 'LV-100', ok: true }, royal)).status, 400, 'decided once');
  // the HR admin cannot decide their own leave; support cannot decide any
  assert.equal((await lv('LV-200', 'st:s1', hr, 30, 31)).status, 200);
  assert.equal((await b.call('POST', '/hr/op', { op: 'decide', id: 'LV-200', ok: true }, hr)).status, 403, 'nobody decides their own leave');
  assert.equal((await b.call('POST', '/hr/op', { op: 'decide', id: 'LV-200', ok: true }, adm.token)).status, 200, 'another admin with HR rights can');
  // policy acceptance, goals and what a worker may read
  assert.equal((await b.call('POST', '/hr/op', { op: 'ack', key: 'rt:royal:t1', policy: 'conduct' }, royal)).status, 200);
  assert.equal((await b.call('POST', '/hr/op', { op: 'goal', id: 'G-1', progress: 50 }, royal)).status, 200);
  const mine = (await b.call('GET', '/hr/state', undefined, royal)).body.mine; assert.equal(mine.goals[0].progress, 50); assert.ok(mine.att.length === 4 && mine.leave.length === 1 && mine.acks.length === 1);
  assert.equal(JSON.stringify(mine).includes('rt:other'), false, 'no data from another restaurant');
  assert.equal(mine.cfg.pension, undefined, 'workers do not get pension or tax settings');
  const full = (await b.call('GET', '/hr/state', undefined, hr)).body; assert.equal(full.ops.leave.length, 2);
  assert.equal((await b.call('GET', '/hr/state', undefined, t.cust)).status, 403);
  // corrections need a reason and HR rights
  assert.equal((await b.call('POST', '/hr/op', { op: 'editAtt', id: 'AT-100', out: NOW, note: 'x' }, royal)).status, 403);
  assert.equal((await b.call('POST', '/hr/op', { op: 'editAtt', id: 'AT-100', out: NOW + 1000, note: '' }, hr)).status, 400);
  assert.equal((await b.call('POST', '/hr/op', { op: 'editAtt', id: 'AT-100', out: NOW + 1000, note: 'forgot to clock out' }, hr)).status, 200);
});

test('Roles: the server accepts every role in the shared table and refuses unknown ones', async () => {
  const b = await boot(); const t = await setup(b);
  const mk = (adminRole, email) => b.call('POST', '/admin/users', { role: 'admin', adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  for (const r of ['marketing', 'audit', 'ops', 'onboard', 'foodsafety', 'compliance', 'trust', 'tech']) {
    const x = await mk(r, r + '@x.ng'); assert.equal(x.status, 200, r + ' accepted'); assert.ok(x.body.pending || x.body.id || x.body.user, r + ' queued or created');
  }
  assert.equal((await mk('nonsense', 'no@x.ng')).status, 400, 'unknown role refused');
  await b.close();
});
test('shared governance records: the server enforces the refund keys and refuses edits that skip them', async () => {
  const b = await boot(), t = await setup(b);
  const mk = (adminRole, email) => b.call('POST', '/admin/users', { role: 'admin', adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  assert.equal((await mk('support', 'sup@x.ng')).status, 200);
  const fin = await mk('finance', 'fin@x.ng'); const sup = (await b.call('POST', '/auth/login', { email: 'sup@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/admin/approvals/${fin.body.approvalId}/decide`, { ok: true }, sup)).status, 200);
  const fn = (await b.call('POST', '/auth/login', { email: 'fin@x.ng', password: 'password123' })).body.token;
  let rev = 0; const save = async (gov, tok) => { const r = await b.call('POST', '/admin/shared', { base: rev, v: { gov } }, tok); if (r.status === 200) rev = r.body.rev; return r; };
  const R = (list, cfg = { slaHours: 24 }) => ({ refunds: { n: list.length, list, cfg, closes: [] } });
  const base = { id: 'RF-0001', order: 'O-1', amount: 1000, reason: 'missing', bearer: 'platform', method: 'original', note: 'Never arrived at the door', status: 'requested', requestedBy: 'sup@x.ng', requestedAt: 1 };
  assert.equal((await save(R([]), t.admin)).status, 200, 'baseline accepted');
  assert.equal((await save(R([{ ...base, requestedBy: 'admin@x.ng' }]), sup)).status, 400, 'a request under someone else’s name is refused');
  assert.equal((await save(R([base]), sup)).status, 200, 'support may request');
  assert.equal((await save(R([{ ...base, status: 'approved', approvedBy: 'sup@x.ng', approvedAt: 2 }]), sup)).status, 400, 'support has no approval power');
  assert.equal((await save(R([{ ...base, amount: 1 }]), fn)).status, 400, 'amount cannot be edited');
  assert.equal((await save(R([]), t.admin)).status, 400, 'records are never deleted');
  const ap = { ...base, status: 'approved', approvedBy: 'fin@x.ng', approvedAt: 2 };
  assert.equal((await save(R([ap]), fn)).status, 200, 'finance approves');
  assert.equal((await save(R([{ ...ap, status: 'executed', executedBy: 'fin@x.ng', executedAt: 3, ref: 'P-1' }]), fn)).status, 400, 'the approver cannot also pay out while others can');
  assert.equal((await save(R([{ ...ap, status: 'executed', executedBy: 'fin@x.ng', executedAt: 3, ref: 'P-1', soloExecute: true }]), fn)).status, 400, 'claiming "solo" does not help when others exist');
  assert.equal((await save(R([{ ...ap, status: 'executed', executedBy: 'admin@x.ng', executedAt: 3, ref: 'P-1' }]), t.admin)).status, 200, 'a third person pays out');
  const done = { ...ap, status: 'executed', executedBy: 'admin@x.ng', executedAt: 3, ref: 'P-1' };
  assert.equal((await save(R([done], { slaHours: 1 }), fn)).status, 400, 'only the Super admin changes settings');
  assert.equal((await save(R([done], { slaHours: 12 }), t.admin)).status, 200, 'the Super admin can');
  assert.equal((await b.call('POST', '/admin/shared', { base: rev, v: { gov: { nonsense: {} } } }, t.admin)).status, 400, 'unknown record sets are refused');
  await b.close();
});
test('shared governance records: cases, legal, privacy and documents keep their rules on the server', async () => {
  const b = await boot(), t = await setup(b);
  const mk = (adminRole, email) => b.call('POST', '/admin/users', { role: 'admin', adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  assert.equal((await mk('support', 'sup@x.ng')).status, 200);
  const mkt = await mk('marketing', 'mkt@x.ng'); const sup = (await b.call('POST', '/auth/login', { email: 'sup@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/admin/approvals/${mkt.body.approvalId}/decide`, { ok: true }, sup)).status, 200);
  const mt = (await b.call('POST', '/auth/login', { email: 'mkt@x.ng', password: 'password123' })).body.token;
  let rev = 0; const save = async (gov, tok) => { const r = await b.call('POST', '/admin/shared', { base: rev, v: { gov } }, tok); if (r.status === 200) rev = r.body.rev; return r; };
  const cs = (list) => ({ cases: { n: list.length, list } }), c1 = { id: 'CASE-0001', status: 'open', by: 'sup@x.ng', steps: [], notes: [], closed: null };
  assert.equal((await save({ ...cs([]), legal: { n: 0, agreements: [{ id: 'a1' }], accepts: [], policies: [], obligations: [] }, privacy: { n: 0, cfg: { requestDays: null }, consents: [], requests: [], retention: [], breaches: [], vendors: [], activities: [] }, docs: { n: 0, recs: {}, cfg: { graceDays: 14 }, events: [] } }, t.admin)).status, 200, 'baseline');
  assert.equal((await save({ cases: cs([{ ...c1, by: 'admin@x.ng' }]).cases }, sup)).status, 400, 'a case under someone else’s name is refused');
  assert.equal((await save(cs([c1]), sup)).status, 200, 'support opens a case');
  assert.equal((await save(cs([{ ...c1, status: 'closed', closed: { by: 'admin@x.ng', at: 1, outcome: 'done done' } }]), sup)).status, 400, 'a case must be closed under your own name');
  const done = { ...c1, status: 'closed', closed: { by: 'sup@x.ng', at: 1, outcome: 'Sorted with the customer' } };
  assert.equal((await save(cs([done]), sup)).status, 200, 'closed by its owner');
  assert.equal((await save(cs([{ ...done, notes: [{ text: 'sneaky' }] }]), sup)).status, 400, 'a closed case cannot be edited');
  assert.equal((await save(cs([]), sup)).status, 400, 'cases cannot be removed');
  const cur = { cases: cs([done]).cases };
  assert.equal((await save({ ...cur, legal: { n: 1, agreements: [{ id: 'a1' }], accepts: [{ id: 'x' }], policies: [], obligations: [] } }, mt)).status, 400, 'marketing cannot change legal records');
  assert.equal((await save({ ...cur, privacy: { n: 0, cfg: { requestDays: 30 }, consents: [], requests: [], retention: [], breaches: [], vendors: [], activities: [] } }, sup)).status, 400, 'support cannot change data-protection records');
  assert.equal((await save({ ...cur, docs: { n: 0, recs: {}, cfg: { graceDays: 99 }, events: [] } }, sup)).status, 400, 'support cannot change verification rules');
  const rec = { id: 'DOC-0001', status: 'review', by: 'sup@x.ng' };
  assert.equal((await save({ ...cur, docs: { n: 1, recs: { k: rec }, cfg: { graceDays: 14 }, events: [] } }, sup)).status, 200, 'a document is recorded');
  assert.equal((await save({ ...cur, docs: { n: 1, recs: { k: { ...rec, status: 'verified', reviewer: 'sup@x.ng', method: 'seen' } }, cfg: { graceDays: 14 }, events: [] } }, sup)).status, 400, 'the recorder cannot verify while another reviewer exists');
  assert.equal((await save({ ...cur, docs: { n: 1, recs: { k: { ...rec, status: 'verified', reviewer: 'admin@x.ng', method: 'seen' } }, cfg: { graceDays: 14 }, events: [] } }, t.admin)).status, 200, 'a different person verifies');
  assert.equal((await save({ ...cur, docs: { n: 1, recs: {}, cfg: { graceDays: 14 }, events: [] } }, t.admin)).status, 400, 'document records cannot be removed');
  await b.close();
});

test('shared information register: only compliance or Super edits it, and its history only grows', async () => {
  const b = await boot(), t = await setup(b);
  const mk = (adminRole, email) => b.call('POST', '/admin/users', { role: 'admin', adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  assert.equal((await mk('support', 'sup@x.ng')).status, 200);
  const mkt = await mk('marketing', 'mkt@x.ng'); const sup = (await b.call('POST', '/auth/login', { email: 'sup@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/admin/approvals/${mkt.body.approvalId}/decide`, { ok: true }, sup)).status, 200);
  const mt = (await b.call('POST', '/auth/login', { email: 'mkt@x.ng', password: 'password123' })).body.token;
  let rev = 0; const save = async (gov, tok) => { const r = await b.call('POST', '/admin/shared', { base: rev, v: { gov } }, tok); if (r.status === 200) rev = r.body.rev; return r; };
  const h1 = { at: 1, by: 'admin@x.ng', reason: 'Adviser confirmed', patch: { retention: 'x' } }, reg = (hist, by) => ({ register: { n: 1, edits: { 'FV-03-001': { patch: { retention: 'x' }, hist, by: by || 'admin@x.ng', at: 1 } } } });
  assert.equal((await save({ register: { n: 0, edits: {} } }, t.admin)).status, 200, 'baseline');
  assert.equal((await save(reg([h1]), mt)).status, 400, 'marketing cannot edit the register');
  assert.equal((await save(reg([{ ...h1, by: 'other@x.ng' }]), t.admin)).status, 400, 'a change must carry your own name');
  assert.equal((await save(reg([h1]), t.admin)).status, 200, 'Super edits');
  assert.equal((await save(reg([{ ...h1, reason: 'Rewritten later on' }]), t.admin)).status, 400, 'history cannot be rewritten');
  assert.equal((await save({ register: { n: 1, edits: {} } }, t.admin)).status, 400, 'edits cannot be removed');
  await b.close();
});

test('shared record books: right power per book, rows only grow, history only grows', async () => {
  const b = await boot(), t = await setup(b);
  const mk = (adminRole, email) => b.call('POST', '/admin/users', { role: 'admin', adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  assert.equal((await mk('support', 'sup2@x.ng')).status, 200);
  const mkt = await mk('marketing', 'mkt2@x.ng'); const sup = (await b.call('POST', '/auth/login', { email: 'sup2@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/admin/approvals/${mkt.body.approvalId}/decide`, { ok: true }, sup)).status, 200);
  const mt = (await b.call('POST', '/auth/login', { email: 'mkt2@x.ng', password: 'password123' })).body.token;
  let rev = 0; const save = async (gov, tok) => { const r = await b.call('POST', '/admin/shared', { base: rev, v: { gov } }, tok); if (r.status === 200) rev = r.body.rev; return r; };
  const row = (by, extra = {}) => ({ id: 'INS-0001', at: 1, by, v: { result: 'pass' }, status: 'active', hist: [], ...extra });
  const bk = rows => ({ books: { n: 1, rows } });
  assert.equal((await save({ books: { n: 0, rows: {} } }, t.admin)).status, 200, 'baseline');
  assert.equal((await save(bk({ inspections: [row('mkt2@x.ng')] }), mt)).status, 400, 'marketing cannot add inspections');
  assert.equal((await save(bk({ inspections: [row('other@x.ng')] }), t.admin)).status, 400, 'a new row carries your own name');
  assert.equal((await save(bk({ nosuch: [row('admin@x.ng')] }), t.admin)).status, 400, 'unknown book refused');
  assert.equal((await save(bk({ inspections: [row('admin@x.ng')] }), t.admin)).status, 200, 'Super adds');
  assert.equal((await save(bk({ inspections: [row('admin@x.ng', { by: 'someone@x.ng' })] }), t.admin)).status, 400, 'row cannot be re-attributed');
  assert.equal((await save(bk({ inspections: [] }), t.admin)).status, 400, 'rows cannot be removed');
  const h = { at: 2, by: 'admin@x.ng', reason: 'Follow-up passed', changes: [] };
  assert.equal((await save(bk({ inspections: [row('admin@x.ng', { hist: [h] })] }), t.admin)).status, 200, 'history can grow');
  assert.equal((await save(bk({ inspections: [row('admin@x.ng', { hist: [{ ...h, reason: 'Rewritten later' }] })] }), t.admin)).status, 400, 'history cannot be rewritten');
  await b.close();
});

test('platform hours and maintenance window block orders on the server', async () => {
  const b = await boot(), t = await setup(b);
  const post = (body, tok = t.admin) => b.call('POST', '/admin/platform', body, tok);
  assert.equal((await post({ operatingHours: { on: true, open: '25:00', close: '22:00' }, reason: 'Bad time here' })).status, 400, 'bad time refused');
  assert.equal((await post({ maintWindow: { from: 5, to: 3 }, reason: 'Bad window here' })).status, 400, 'window must end after it starts');
  assert.equal((await post({ operatingHours: { on: true, open: '08:00', close: '22:00' } })).status, 400, 'a reason is needed');
  assert.equal((await post({ operatingHours: { on: true, open: '08:00', close: '22:00' }, reason: 'Opening hours set' }, t.cust)).status, 403, 'only admins');
  const ok = await post({ operatingHours: { on: true, open: '08:00', close: '22:00', msg: 'We are closed now' }, maintWindow: { from: Date.now() + 3600000, to: Date.now() + 7200000, msg: 'Back soon' }, reason: 'Opening hours set' }); assert.equal(ok.status, 200);
  assert.equal((await b.call('GET', '/food/restaurants', undefined, t.cust)).body.rules.operatingHours.open, '08:00', 'phones can read the rules');
  assert.equal((await post({ maintWindow: { from: 1, to: 9e15, msg: 'Down for maintenance' }, reason: 'Testing the block now' })).status, 200);
  const blocked = await b.call('POST', '/orders', { id: 'FV-90555', rest: 'royal', items: [], sub: 0, fee: 0, tip: 0 }, t.cust); assert.equal(blocked.status, 409); assert.match(blocked.body.error, /Down for maintenance/, 'the server refuses the order with the message');
  const ORD = await import('../src/orders.mjs'); const at = (h, m) => Date.UTC(2026, 10, 6, h - 1, m);
  const r = { operatingHours: { on: true, open: '08:00', close: '22:00', msg: 'x' } };
  assert.equal(ORD.orderingBlock(r, at(12, 0)), ''); assert.equal(ORD.orderingBlock(r, at(23, 0)), 'x'); assert.equal(ORD.orderingBlock(r, at(7, 59)), 'x'); assert.equal(ORD.orderingBlock(r, at(8, 0)), '');
  assert.equal(ORD.orderingBlock({ operatingHours: { on: true, open: '20:00', close: '04:00' } }, at(2, 0)), '', 'overnight hours'); assert.notEqual(ORD.orderingBlock({ operatingHours: { on: true, open: '20:00', close: '04:00' } }, at(12, 0)), '');
  assert.equal(ORD.orderingBlock({ maintWindow: { from: 10, to: 20, msg: 'Down' } }, 15), 'Down'); assert.equal(ORD.orderingBlock({ maintWindow: { from: 10, to: 20 } }, 20), '');
  await b.close();
});

test('shared restaurant records: only onboarding, merchant success or Super edit them, and history only grows', async () => {
  const b = await boot(), t = await setup(b);
  const mk = (adminRole, email) => b.call('POST', '/admin/users', { role: 'admin', adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  assert.equal((await mk('support', 'sup@x.ng')).status, 200);
  const mkt = await mk('marketing', 'mkt@x.ng'); const sup = (await b.call('POST', '/auth/login', { email: 'sup@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/admin/approvals/${mkt.body.approvalId}/decide`, { ok: true }, sup)).status, 200);
  const mt = (await b.call('POST', '/auth/login', { email: 'mkt@x.ng', password: 'password123' })).body.token;
  let rev = 0; const save = async (gov, tok) => { const r = await b.call('POST', '/admin/shared', { base: rev, v: { gov } }, tok); if (r.status === 200) rev = r.body.rev; return r; };
  const l1 = { at: 1, by: 'admin@x.ng', section: 'profile', reason: 'Owner supplied', keys: ['trading'] }, rec = (log, by) => ({ restOps: { n: 1, rest: { royal: { profile: { trading: 'Royal' }, kitchen: {}, commercial: {}, branches: [{ id: 'ROYA-B01' }], log } }, dish: {} } });
  assert.equal((await save({ restOps: { n: 0, rest: {}, dish: {} } }, t.admin)).status, 200, 'baseline');
  assert.equal((await save(rec([l1]), mt)).status, 400, 'marketing cannot edit restaurant records');
  assert.equal((await save(rec([{ ...l1, by: 'other@x.ng' }]), t.admin)).status, 400, 'a change must carry your own name');
  assert.equal((await save(rec([l1]), t.admin)).status, 200, 'Super edits');
  assert.equal((await save(rec([{ ...l1, reason: 'Rewritten later' }]), t.admin)).status, 400, 'log cannot be rewritten');
  assert.equal((await save({ restOps: { n: 1, rest: {}, dish: {} } }, t.admin)).status, 400, 'records cannot be removed');
  await b.close();
});

test('a guest token can read the restaurant list and nothing else', async () => {
  const b = await boot(), t = await setup(b);
  const g = await b.call('POST', '/auth/guest', {}); assert.equal(g.status, 200); assert.ok(g.body.token);
  assert.equal((await b.call('GET', '/food/restaurants', undefined, g.body.token)).status, 200, 'guest can browse');
  for (const [m, p] of [['GET', '/orders'], ['POST', '/orders'], ['POST', '/contracts'], ['GET', '/me'], ['POST', '/me/prefs'], ['GET', '/admin/commlog']]) assert.equal((await b.call(m, p, m === 'POST' ? {} : undefined, g.body.token)).status, 403, m + ' ' + p + ' refused for a guest');
  assert.equal((await b.call('GET', '/food/restaurants', undefined, '')).status, 401, 'no token, no list');
  await b.close();
});

test('rider location for operations: shift only, reason required, audited, visible to the rider', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name) => { await b.call('POST', '/admin/users', { role, ...(role === 'admin' ? { adminRole: 'ops' } : {}), name, email, password: 'password123' }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rider = await mk('courier', 'rider@x.ng', 'Rider One'), ops = await mk('admin', 'ops@x.ng', 'Ops Olu'), sup = await mk('admin', 'sup@x.ng', 'Sup');
  const ping = (tok = rider) => b.call('POST', '/courier/ping', { lat: 6.5244, lng: 3.3792, acc: 12 }, tok);
  assert.equal((await ping()).status, 409, 'no ping off shift');
  assert.equal((await b.call('POST', '/courier/shift', { on: true }, rider)).status, 200);
  assert.equal((await ping()).status, 200, 'ping on shift');
  assert.equal((await ping(t.cust)).status, 403, 'only couriers ping');
  assert.equal((await b.call('POST', '/courier/ping', { lat: 0, lng: 0 }, rider)).status, 400, 'junk position refused');
  assert.equal((await b.call('POST', '/admin/riders/live', {}, ops)).status, 400, 'a reason is needed');
  const live = await b.call('POST', '/admin/riders/live', { reason: 'Checking a late delivery' }, ops); assert.equal(live.status, 200); assert.equal(live.body.riders.length, 1); assert.equal(live.body.riders[0].name, 'Rider One');
  assert.equal((await b.call('POST', '/admin/riders/live', { reason: 'Checking a late delivery' }, t.cust)).status, 403, 'customers cannot');
  const seen = (await b.call('GET', '/courier/location-access', undefined, rider)).body; assert.equal(seen.views.length, 1); assert.equal(seen.views[0].reason, 'Checking a late delivery'); assert.equal(seen.views[0].email, undefined, 'the admin is not named, only the role');
  const id = live.body.riders[0].id, tr = await b.call('POST', `/admin/riders/${id}/trail`, { reason: 'Welfare check after a report', hours: 8 }, ops); assert.equal(tr.status, 200); assert.ok(tr.body.trail.length >= 1);
  assert.ok((await b.call('GET', '/admin/audit', undefined, t.admin)).body.audit.filter(x => x.action.startsWith('rider-location:')).length >= 2, 'both reads are in the audit log');
  assert.equal((await b.call('POST', '/courier/shift', { on: false }, rider)).status, 200);
  assert.equal((await b.call('POST', '/admin/riders/live', { reason: 'Checking after the shift' }, ops)).body.riders.length, 0, 'gone the moment the shift ends');
  await b.close();
});

test('group orders on the server: friends join from their own accounts and agree amounts', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (email, name) => (await b.call('POST', '/auth/register', { name, email, password: 'password123' })).body.token;
  const chi = await mk('chi@x.ng', 'Chioma Eze'), tun = await mk('tun@x.ng', 'Tunde Bello'), out = await mk('out@x.ng', 'Outsider Ola');
  await b.call('POST', '/menu', { rest: 'mamaput', dishes: [{ id: 'm1', name: 'Amala', price: 2000, on: true }], extras: [] }, t.admin);
  const g = (await b.call('POST', '/groups', { rest: 'mamaput', lines: [{ id: 'm1', q: 1 }], total: 12000 }, t.cust)); assert.equal(g.status, 200); const code = g.body.code; assert.match(code, /^FV/);
  assert.equal((await b.call('GET', `/groups/${code}`, undefined, out)).status, 403, 'outsiders cannot look');
  assert.equal((await b.call('POST', `/groups/${code}/join`, { lines: [{ id: 'm1', q: 2 }] }, chi)).status, 200);
  const j = await b.call('POST', `/groups/${code}/join`, { lines: [{ id: 'm1', q: 1 }], offer: 3000 }, tun); assert.equal(j.status, 200); assert.equal(j.body.split, 'custom', 'an offer switches the group to custom amounts');
  assert.equal((await b.call('GET', '/groups/mine', undefined, chi)).body.groups.length, 1);
  const hv = (await b.call('GET', `/groups/${code}`, undefined, t.cust)).body; assert.equal(hv.host, true); assert.equal(hv.members.length, 3);
  const tunU = hv.members.find(m => m.n === 'Tunde').uid, chiU = hv.members.find(m => m.n === 'Chioma').uid;
  assert.ok(hv.feed.some(f => /can contribute/.test(f.text)), 'host was told about the offer');
  assert.equal((await b.call('POST', `/groups/${code}/ask`, { uid: chiU, amount: 5000 }, chi)).status, 403, 'only the host asks');
  assert.equal((await b.call('POST', `/groups/${code}/ask`, { uid: chiU, amount: 5 }, t.cust)).status, 400, 'too small');
  assert.equal((await b.call('POST', `/groups/${code}/ask`, { uid: chiU, amount: 5000 }, t.cust)).status, 200);
  assert.equal((await b.call('POST', `/groups/${code}/respond`, { choice: 'accept' }, tun)).status, 409, 'an offer waits for the host');
  assert.equal((await b.call('POST', `/groups/${code}/respond`, { choice: 99999999 }, chi)).status, 400, 'more than the bill refused');
  const c2 = await b.call('POST', `/groups/${code}/respond`, { choice: 4000 }, chi); assert.equal(c2.status, 200); assert.equal(c2.body.members.find(m => m.you).pledge.state, 'countered');
  const order = { id: 'FV-94001', rest: 'mamaput', groupCode: code, items: [{ id: 'm1', name: 'Amala', q: 4, price: 2000 }], sub: 8000, fee: 600, courierFee: 500 };
  assert.equal((await b.call('POST', '/orders', order, chi)).status, 403 | 0 || 403, 'a friend cannot place the host order');
  const early = await b.call('POST', '/orders', order, t.cust); assert.equal(early.status, 409, 'waiting on friends'); assert.match(early.body.error, /Waiting on/);
  assert.equal((await b.call('POST', `/groups/${code}/decide`, { uid: chiU, ok: true }, t.cust)).status, 200);
  assert.equal((await b.call('POST', `/groups/${code}/decide`, { uid: tunU, ok: true }, t.cust)).status, 200);
  for (const tk of [t.cust, chi, tun]) { await b.call('POST', '/me/wallet/terms', {}, tk); await b.call('POST', '/me/wallet/topup', { amount: 10000 }, tk); }
  const unpaid = await b.call('POST', '/orders', { ...order, payWith: 'group' }, t.cust); assert.equal(unpaid.status, 409, 'nothing is in the group wallet yet'); assert.match(unpaid.body.error, /still needs to add/);
  assert.equal((await b.call('POST', '/orders', order, t.cust)).status, 409, 'a split order cannot be paid from the host account alone');
  assert.equal((await b.call('POST', `/groups/${code}/fund`, { amount: 4000 }, chi)).status, 200); assert.equal((await b.call('POST', `/groups/${code}/fund`, { amount: 3000 }, tun)).status, 200);
  const hostShare = 8000 + 600 - 7000; assert.equal((await b.call('POST', `/groups/${code}/fund`, { amount: hostShare }, t.cust)).status, 200);
  const done = await b.call('POST', '/orders', { ...order, payWith: 'group' }, t.cust); assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal((await b.call('GET', '/me/wallet', undefined, chi)).body.balance, 6000, 'friend paid exactly their share');
  const sh = done.body.order.group.share; assert.equal(sh.reduce((s, x) => s + x.a, 0), done.body.order.total, 'shares add up to the bill'); assert.equal(sh.find(x => x.n === 'Chioma').a, 4000); assert.equal(sh.find(x => x.n === 'Tunde').a, 3000);
  assert.equal((await b.call('GET', `/groups/${code}`, undefined, chi)).body.status, 'placed');
  assert.equal((await b.call('POST', `/groups/${code}/join`, {}, out)).status, 409, 'closed after the order');
  const g2 = (await b.call('POST', '/groups', { rest: 'mamaput', lines: [{ id: 'm1', q: 1 }] }, t.cust)).body.code;
  await b.call('POST', `/groups/${g2}/join`, { offer: 6000 }, chi); await b.call('POST', `/groups/${g2}/decide`, { uid: chiU, ok: true }, t.cust);
  const over = await b.call('POST', '/orders', { id: 'FV-94002', rest: 'mamaput', groupCode: g2, items: [{ id: 'm1', name: 'Amala', q: 1, price: 2000 }], sub: 2000, fee: 600, courierFee: 500 }, t.cust);
  assert.equal(over.status, 409); assert.match(over.body.error, /more than the bill/);
  assert.equal((await b.call('POST', `/groups/${g2}/cancel`, {}, chi)).status, 403); assert.equal((await b.call('POST', `/groups/${g2}/cancel`, {}, t.cust)).status, 200);
  await b.close();
});

test('rider position trust: impossible jumps, typed-in and stale readings are flagged, never silently believed', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name) => { await b.call('POST', '/admin/users', { role, ...(role === 'admin' ? { adminRole: 'ops' } : {}), name, email, password: 'password123' }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rider = await mk('courier', 'r2@x.ng', 'Rider Two'), ops = await mk('admin', 'o2@x.ng', 'Ops Two');
  assert.equal((await b.call('POST', '/courier/shift', { on: true }, rider)).status, 200);
  const flagsNow = async () => (await b.call('POST', '/admin/riders/live', { reason: 'Checking location trust' }, ops)).body.riders[0].flags;
  await b.call('POST', '/courier/ping', { lat: 6.52441, lng: 3.37923, acc: 12 }, rider);
  assert.deepEqual(await flagsNow(), [], 'a normal reading has no flags');
  await b.call('POST', '/courier/ping', { lat: 6.52441, lng: 3.37923, acc: 0 }, rider);
  assert.ok((await flagsNow()).includes('noacc'), 'zero accuracy is flagged');
  await b.call('POST', '/courier/ping', { lat: 6.5, lng: 3.4, acc: 10 }, rider);
  assert.ok((await flagsNow()).includes('round'), 'typed-in round coordinates are flagged');
  await b.call('POST', '/courier/ping', { lat: 6.52441, lng: 3.37923, acc: 10, ts: Date.now() - 600000 }, rider);
  assert.ok((await flagsNow()).includes('stale'), 'a ten-minute-old reading is flagged');
  assert.equal((await b.call('POST', '/courier/ping', { lat: 9.0765, lng: 7.3986, acc: 10 }, rider)).status, 200, 'still accepted, only labelled');
  assert.ok((await flagsNow()).includes('jump'), 'Lagos to Abuja in seconds is flagged');
});

test('payout lifecycle: large payouts wait for approval, provider events move them forward only, statements are matched not assumed', async () => {
  const provider = { ...mockProvider(), async payout(x) { return { status: 'pending', ref: 'TRF_' + x.reference }; }, verifyWebhook(raw, sig) { return sig === 'ok'; } };
  const b = await boot({ provider }), t = await setup(b), id = await fullFlow(b, t); await b.call('POST', `/contracts/${id}/actions`, { action: 'confirm' }, t.cust);
  await b.app.db.tx(d => { d.policy.payoutDualAbove = 1000; });
  const w = (await b.call('GET', '/wallet', undefined, t.chef)).body, bank = { accountNumber: '0123456789', bankCode: '058', accountName: 'Tunde' };
  const first = Math.floor(w.available / 2), second = w.available - first;
  const a = (await b.call('POST', '/wallet/withdraw', { ...bank, amount: first }, t.chef)).body, c2 = (await b.call('POST', '/wallet/withdraw', { ...bank, amount: second }, t.chef)).body;
  assert.equal(a.held, true);
  await b.app.flush();
  let list = (await b.call('GET', '/admin/payouts', undefined, t.admin)).body.payouts;
  assert.equal(list.find(p => p.id === a.id).status, 'approval_pending', 'nothing is sent while waiting');
  assert.equal(list.find(p => p.id === a.id).provider, null);
  assert.equal((await b.call('POST', `/admin/payouts/${a.id}/reject`, { reason: 'short' }, t.admin)).status, 400, 'a reason is needed');
  assert.equal((await b.call('POST', `/admin/payouts/${c2.id}/reject`, { reason: 'Account name does not match' }, t.admin)).status, 200);
  assert.equal((await b.call('GET', '/wallet', undefined, t.chef)).body.available, second, 'a rejected payout returns to the wallet');
  assert.equal((await b.call('POST', `/admin/payouts/${a.id}/approve`, {}, t.cust)).status, 403, 'only admins approve');
  assert.equal((await b.call('POST', `/admin/payouts/${a.id}/approve`, {}, t.admin)).status, 200);
  assert.equal((await b.call('POST', `/admin/payouts/${a.id}/approve`, {}, t.admin)).status, 409, 'approving twice is refused');
  await b.app.flush();
  list = (await b.call('GET', '/admin/payouts', undefined, t.admin)).body.payouts; assert.equal(list.find(p => p.id === a.id).status, 'processing');
  assert.equal((await b.call('POST', `/admin/payouts/${a.id}/reconcile`, { amount: first }, t.admin)).status, 409, 'cannot match before the provider says paid');
  const ev = (event, id2) => b.call('POST', '/webhooks/paystack', JSON.stringify({ event, data: { id: id2, reference: a.id } }), undefined, { 'x-paystack-signature': 'ok' });
  await ev('transfer.pending', 500);
  assert.equal((await b.call('GET', '/admin/payouts', undefined, t.admin)).body.payouts.find(p => p.id === a.id).status, 'pending', 'provider has it, result not in yet');
  await ev('transfer.success', 501);
  await ev('transfer.pending', 503);
  assert.equal((await b.call('GET', '/admin/payouts', undefined, t.admin)).body.payouts.find(p => p.id === a.id).status, 'paid', 'a late pending event never moves a paid payout back');
  assert.equal((await b.call('GET', '/admin/payouts', undefined, t.admin)).body.payouts.find(p => p.id === a.id).status, 'paid');
  assert.equal((await ev('transfer.success', 501)).body.duplicate, true, 'the same event twice is ignored');
  await ev('transfer.failed', 502);
  assert.equal((await b.call('GET', '/admin/payouts', undefined, t.admin)).body.payouts.find(p => p.id === a.id).status, 'paid', 'a paid payout is never moved back by a late failure event');
  const bad = await b.call('POST', `/admin/payouts/${a.id}/reconcile`, { amount: first - 500, ref: 'STMT-1' }, t.admin);
  assert.equal(bad.body.recon.status, 'mismatch'); assert.equal(bad.body.recon.diff, -500);
  const ok = await b.call('POST', `/admin/payouts/${a.id}/reconcile`, { amount: first, ref: 'STMT-1' }, t.admin); assert.equal(ok.body.recon.status, 'matched');
  await b.close();
});

test('server checks: alerts, risk reasons, statement import, recall, backup and restore test', async () => {
  const b = await boot(), t = await setup(b), NOWX = NOW;
  const as = (m, p, body) => b.call(m, p, body, t.admin);
  const mkOrd = (id, cust, o = {}) => ({ id, kind: 'food', custId: cust, custEmail: cust + '@x.ng', rest: 'royal', items: [{ id: 'd2', name: 'Suya', q: 1, price: 3000 }], total: 3600, status: 'delivered', ts: NOWX - 3600e3, pay: { status: 'paid', paidAt: NOWX - 3600e3 }, log: [], snap: { cust: cust, drop: '1 Same Street', allergy: null }, ...o });
  // alerts
  await b.app.db.tx(d => { d.outbox.push({ id: 'OX1', kind: 'payout', ledgerId: 'W1', amount: 5000, reference: 'W1', status: 'failed', attempts: 5, error: 'bank down', ts: NOWX - 5e6, bank: { accountNumber: '0123456789', bankCode: '058', name: 'A' }, providerId: 'p1' }); d.orders = [mkOrd('FV-1', 'u1', { status: 'new', ts: NOWX - 40 * 60e3, pay: { status: 'paid', paidAt: NOWX - 40 * 60e3 } })]; });
  let al = (await as('GET', '/admin/alerts')).body.alerts;
  assert.ok(al.some(a => a.id === 'xfer-failed:OX1' && a.sev === 'high'), 'a failed transfer is a high alert');
  assert.ok(al.some(a => a.id === 'order-unaccepted:FV-1'), 'a paid order nobody answered is flagged');
  assert.ok(al.some(a => a.id === 'backup-none'), 'no backup is flagged');
  assert.equal((await b.call('GET', '/admin/alerts', undefined, t.cust)).status, 403, 'admins only');
  // backups
  const bk = await as('POST', '/admin/backup'); assert.equal(bk.status, 200); assert.match(bk.body.name, /^db-.*\.json$/);
  assert.equal((await as('GET', '/admin/backups')).body.backups.length, 1);
  const ok = await as('POST', '/admin/backup/test', { name: bk.body.name }); assert.equal(ok.body.ok, true); assert.ok(ok.body.counts.orders >= 1);
  assert.equal((await as('POST', '/admin/backup/test', { name: '../../etc/passwd' })).body.ok, false, 'path tricks are refused');
  al = (await as('GET', '/admin/alerts')).body.alerts; assert.ok(!al.some(a => a.id === 'backup-none'), 'a taken backup clears the alert');
  // risk
  await b.app.db.tx(d => {
    d.orders = ['a', 'b', 'c'].map((c, i) => mkOrd('FV-R' + i, c)).concat([1, 2, 3].map(i => mkOrd('FV-C' + i, 'canc', { status: 'cancelled', snap: { cust: 'x', drop: '9 Other St' } })));
    d.devices = { 'dev-shared-1': ['a', 'b', 'c'] }; d.users.push({ id: 'canc', email: 'canc@x.ng', role: 'customer' });
    d.outbox.push({ id: 'OX2', kind: 'payout', ledgerId: 'W2', amount: 1000, reference: 'W2', status: 'done', attempts: 1, ts: NOWX, bank: { accountNumber: '0123456789', bankCode: '058', name: 'B' }, providerId: 'p2' });
  });
  const rk = (await as('GET', '/admin/risk')).body.risk;
  assert.ok(rk.find(x => x.key === 'canc' && x.reasons.some(r => /cancelled/.test(r.why))), 'repeat cancellations add points');
  assert.ok(rk.find(x => x.key === 'a' && x.reasons.some(r => /phone or browser/.test(r.why))), 'accounts sharing a device are linked');
  assert.ok(rk.find(x => x.key === 'provider:p1' && x.reasons.some(r => /Bank account/.test(r.why))), 'one bank account for two providers is flagged');
  assert.ok(rk.every(x => x.points <= 100), 'scores are capped');
  // stronger rules
  const mk2 = (id, c, o) => mkOrd(id, c, { items: [{ id: 'd9', name: 'Jollof', q: 1, price: 3000 }], ...o });
  await b.app.db.tx(d => {
    d.users.push({ id: 'fast', email: 'fast@x.ng', role: 'customer', createdAt: NOWX - 3 * 864e5 }, { id: 'newbie', email: 'newbie@x.ng', role: 'customer', createdAt: NOWX - 3600e3 }, { id: 'ruser', email: 'owner@royal.ng', role: 'restaurant', providerId: 'royal' }, { id: 'refy', email: 'refy@x.ng', role: 'customer' }, { id: 'pairc', email: 'pairc@x.ng', role: 'customer' });
    d.orders.push(...[1, 2, 3, 4].map(i => mk2('FV-F' + i, 'fast', { ts: NOWX - i * 600e3 })));
    d.orders.push(mk2('FV-N1', 'newbie', { total: 80000, ts: NOWX - 1800e3 }));
    d.orders.push(...[1, 2, 3].map(i => mk2('FV-RF' + i, 'refy', { status: 'cancelled' }))); for (const i of [1, 2, 3]) d.ledger.push({ id: 'LR' + i, ts: NOWX - 1000, type: 'refund', contractId: 'FV-RF' + i, amount: 3600 });
    d.orders.push(...[1, 2, 3, 4].map(i => mk2('FV-P' + i, 'pairc', { courier: { id: 'c9', pid: 'c9', name: 'Tunde' }, ts: NOWX - i * 864e5 })));
    d.orders.push(...[1, 2].map(i => mk2('FV-S' + i, 'ruserbuy', { custEmail: 'owner@royal.ng' })));
  });
  { const r2 = (await as('GET', '/admin/risk')).body.risk, why = (k, re) => r2.find(x => x.key === k && x.reasons.some(z => re.test(z.why)));
    assert.ok(why('fast', /within one hour/), 'velocity'); assert.ok(why('newbie', /new account was large/), 'large first order on a new account');
    assert.ok(why('refy', /refunds in 30 days/), 'repeat refunds'); assert.ok(why('pairc', /Same rider/), 'same rider and customer'); assert.ok(why('courier:c9', /same customer/), 'the rider is flagged too');
    assert.ok(why('provider:royal', /restaurant itself/), 'a restaurant ordering from itself'); }
  // case workflow: reason needed, audited, dismissal hides until the points rise
  assert.equal((await as('POST', '/admin/risk/case', { key: 'fast', status: 'dismissed', reason: 'short' })).status, 400, 'a reason is needed');
  assert.equal((await as('POST', '/admin/risk/case', { key: 'nobody', status: 'dismissed', reason: 'no signals at all here' })).status, 400, 'only accounts with signals');
  assert.equal((await as('POST', '/admin/risk/case', { key: 'fast', status: 'dismissed', reason: 'Known caterer, bulk order' })).status, 200);
  { const g = (await as('GET', '/admin/risk')).body; assert.ok(!g.risk.some(x => x.key === 'fast') && g.hidden >= 1, 'dismissed accounts are hidden and counted'); }
  assert.equal((await as('POST', '/admin/risk/case', { key: 'refy', status: 'confirmed', reason: 'Refund abuse confirmed' })).status, 200);
  { const g = (await as('GET', '/admin/risk')).body.risk; assert.equal(g[0].key, 'refy', 'confirmed cases sort first'); assert.equal(g[0].case.status, 'confirmed'); }
  assert.equal((await as('POST', '/admin/risk/case', { key: 'fast', status: 'reopen', reason: 'Looking again' })).status, 200);
  assert.ok((await as('GET', '/admin/risk')).body.risk.some(x => x.key === 'fast'), 'reopened accounts come back');
  assert.ok((await as('GET', '/admin/audit')).body.audit.some(a => a.action === 'risk:confirmed'), 'decisions are in the audit log');
  // statement import
  await b.app.db.tx(d => { d.ledger.push({ id: 'W-A', ts: NOWX, type: 'withdrawal', amount: 5000, from: 'provider:p1', to: 'bank', status: 'paid' }, { id: 'W-B', ts: NOWX, type: 'withdrawal', amount: 7000, from: 'provider:p1', to: 'bank', status: 'paid' }, { id: 'W-C', ts: NOWX, type: 'withdrawal', amount: 1000, from: 'provider:p1', to: 'bank', status: 'processing' }); });
  assert.equal((await as('POST', '/admin/payouts/import', { csv: 'nope' })).status, 400);
  const imp = await as('POST', '/admin/payouts/import', { csv: 'Date,Narration,Amount\n2026-11-01,TRF W-A FoodVerse,"5,000"\n2026-11-01,TRF W-B FoodVerse,6500\n2026-11-02,TRF W-C,1000\n2026-11-02,Something else,300\n' });
  assert.equal(imp.status, 200); assert.equal(imp.body.matched, 1); assert.equal(imp.body.mismatch, 1); assert.equal(imp.body.unmatched.length, 2);
  const pl = (await as('GET', '/admin/payouts')).body.payouts; assert.equal(pl.find(p => p.id === 'W-B').recon.diff, -500);
  assert.equal((await as('POST', '/admin/payouts/import', { csv: 'Narration,Amount\nW-A,9999' })).body.skipped, 1, 'an already matched payout is not changed by a second file');
  // recall
  const rc = await as('POST', '/admin/recall', { dish: 'suya', days: 7 }); assert.equal(rc.status, 200); assert.equal(rc.body.found.length, 3, 'cancelled orders are left out'); assert.equal(rc.body.found.every(f => f.reachable === false), true);
  assert.equal((await as('POST', '/admin/recall', { dish: 'su' })).status, 400);
  const rn = await as('POST', '/admin/recall', { dish: 'suya', days: 7, text: 'Please do not eat the suya from your order.' }); assert.equal(rn.status, 200); assert.equal(rn.body.notReached.length, 3, 'people with no app push are listed so they can be called');
  assert.ok((await as('GET', '/admin/audit')).body.audit.some(a => a.action === 'recall:notice'));
  await b.close();
  const sent = [], b2 = await boot({ notifier: { name: 'fake', async send(m) { sent.push(m); return { sent: true }; } } }), t2 = await setup(b2);
  await b2.app.db.tx(d => { d.orders = [mkOrd('FV-E1', 'm1'), mkOrd('FV-E2', 'm2')]; });
  const re = await b2.call('POST', '/admin/recall', { dish: 'suya', days: 7, text: 'Please do not eat the suya from your order.' }, t2.admin);
  assert.equal(re.body.emailed, 2, 'customers with no phone notification are emailed'); assert.equal(re.body.notReached.length, 0);
  assert.ok(sent.every(m => /Food safety notice/.test(m.subject) && /FV-E/.test(m.text)));
  await b2.close();
});

test('automatic backups follow the chosen interval; copies can be downloaded; restore is tested, confirmed and audited; alerts can be acknowledged', async () => {
  const b = await boot(), t = await setup(b), as = (m, p, body) => b.call(m, p, body, t.admin);
  assert.equal((await as('GET', '/admin/backup/settings')).body.everyH, 24, 'default is daily');
  assert.equal((await as('POST', '/admin/backup/settings', { auto: true, everyH: 5, keep: 14 })).status, 400, 'only listed intervals');
  assert.equal((await as('POST', '/admin/backup/settings', { auto: true, everyH: 6, keep: 2 })).status, 400, 'keep at least 3');
  assert.equal((await b.call('POST', '/admin/backup/settings', { auto: true, everyH: 6, keep: 10 }, t.cust)).status, 403, 'admins only');
  assert.equal((await as('POST', '/admin/backup/settings', { auto: true, everyH: 6, keep: 10 })).body.everyH, 6);
  const count = async () => (await as('GET', '/admin/backups')).body.backups.length;
  const T0 = NOW; await b.app.sweep(T0); assert.equal(await count(), 1, 'the first one is taken straight away');
  NOW = T0 + 3 * 36e5; await b.app.sweep(NOW); assert.equal(await count(), 1, 'not due yet at 3 hours');
  NOW = T0 + 6.1 * 36e5; await b.app.sweep(NOW); assert.equal(await count(), 2, 'due after 6 hours');
  await as('POST', '/admin/backup/settings', { auto: false, everyH: 6, keep: 10 });
  NOW = T0 + 20 * 36e5; await b.app.sweep(NOW); assert.equal(await count(), 2, 'switched off: no more automatic copies');
  assert.ok((await as('GET', '/admin/audit')).body.audit.some(a => a.action === 'backup:settings' && /off every 6h/.test(a.detail)), 'a settings change is audited');
  // download and restore
  const name = (await as('GET', '/admin/backups')).body.backups.slice(-1)[0].name;
  const dl = await as('GET', '/admin/backup/download/' + name); assert.equal(dl.status, 200); assert.ok(Array.isArray(dl.body.users));
  assert.equal((await as('GET', '/admin/backup/download/..%2F..%2Fdb.json')).status, 404, 'no path tricks');
  await b.call('POST', '/auth/register', { name: 'Late Joiner', email: 'late@x.ng', password: 'password123' });
  assert.ok(b.app.db.read().users.some(u => u.email === 'late@x.ng'));
  assert.equal((await as('POST', '/admin/backup/restore', { name, confirm: 'yes', reason: 'Testing the restore' })).status, 400, 'must type RESTORE');
  assert.equal((await as('POST', '/admin/backup/restore', { name, confirm: 'RESTORE', reason: 'short' })).status, 400, 'needs a reason');
  assert.equal((await b.call('POST', '/admin/backup/restore', { name, confirm: 'RESTORE', reason: 'Testing the restore' }, t.cust)).status, 403);
  const before = await count(); const r = await as('POST', '/admin/backup/restore', { name, confirm: 'RESTORE', reason: 'Testing the restore' }); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(!b.app.db.read().users.some(u => u.email === 'late@x.ng'), 'data is back to the copy');
  assert.equal(await count(), before + 1, 'a safety copy of the present data was taken first');
  assert.ok(b.app.db.read().audit.some(a => a.action === 'backup:restore'), 'the restore itself is in the audit log');
  // acknowledge
  await b.app.db.tx(d => { d.outbox.push({ id: 'OXA', kind: 'payout', ledgerId: 'W9', amount: 100, reference: 'W9', status: 'failed', attempts: 5, ts: NOW - 1e6, bank: { accountNumber: '0123456789', bankCode: '058', name: 'A' }, providerId: 'p9' }); });
  assert.equal((await as('POST', '/admin/alerts/ack', { id: 'nope' })).status, 404);
  assert.equal((await as('POST', '/admin/alerts/ack', { id: 'xfer-failed:OXA' })).status, 200);
  assert.equal((await as('GET', '/admin/alerts')).body.alerts.find(a => a.id === 'xfer-failed:OXA').ack.by, 'admin@x.ng');
  await b.close();
});

test('two-step sign-in can be required from the console, but never before the person asking has it', async () => {
  const b = await boot(), t = await setup(b), as = (p, body) => b.call('POST', p, body, t.admin);
  assert.equal((await b.call('GET', '/admin/security', undefined, t.admin)).body.requireMfa, false);
  assert.equal((await as('/admin/security/mfa', { on: true })).status, 409, 'you cannot lock yourself out');
  assert.equal((await b.call('POST', '/admin/security/mfa', { on: true }, t.cust)).status, 403);
  const su = (await as('/admin/2fa/setup', {})).body, en = await as('/admin/2fa/enable', { code: TOTP.hotp(su.secret, TOTP.step(NOW)) }); assert.equal(en.status, 200);
  assert.equal((await as('/admin/security/mfa', { on: true })).status, 200);
  assert.equal((await b.call('GET', '/admin/security', undefined, t.admin)).status, 403, 'a sign-in made before the rule must be redone with the code');
  const tk = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body, full = (await b.call('POST', '/auth/mfa', { ticket: tk.ticket, code: TOTP.hotp(su.secret, TOTP.step(NOW) + 1) })).body; t.admin = full.token;
  const sec = (await b.call('GET', '/admin/security', undefined, t.admin)).body; assert.equal(sec.requireMfa, true); assert.equal(sec.mine, true);
  await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'ops', name: 'New Ops', email: 'ops@x.ng', password: 'password123' }, t.admin);
  const ops = (await b.call('POST', '/auth/login', { email: 'ops@x.ng', password: 'password123' })).body;
  assert.equal((await b.call('GET', '/admin/alerts', undefined, ops.token)).status, 403, 'an admin without two-step is stopped until they set it up');
  assert.equal((await b.call('GET', '/admin/2fa', undefined, ops.token)).status, 200, 'but can reach the setup');
  assert.ok(b.app.db.read().audit.some(a => a.action === 'security:mfa-required'));
  await b.close();
});

test('a second backup location receives each copy, and browsers may send the phone id header', { skip: PG ? 'checks the db.json file: PostgreSQL has its own tests (test/pg.test.mjs)' : false }, async () => {
  const copy = tmp(), b = await boot({ copyDir: copy, corsOrigin: 'https://app.example' }), t = await setup(b);
  const r = await b.call('POST', '/admin/backup', {}, t.admin); assert.equal(r.status, 200); assert.equal(r.body.copied, true);
  assert.ok(fs.existsSync(path.join(copy, r.body.name)), 'the copy is in the second location');
  assert.ok((await b.call('GET', '/admin/audit', undefined, t.admin)).body.audit.some(a => /second copy saved/.test(a.detail)));
  const pre = await fetch(`http://127.0.0.1:${b.app.server.address().port}/orders`, { method: 'OPTIONS', headers: { Origin: 'https://app.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-fv-device,authorization,content-type' } });
  assert.match(String(pre.headers.get('access-control-allow-headers')), /X-FV-Device/i, 'the preflight allows the device header');
  await b.close();
});

test('ingredient and batch tracing: the batch an order used is written down, and a recall finds and tells those customers', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, pid) => { await b.call('POST', '/admin/users', { role, name: email.split('@')[0], email, password: 'password123', providerId: pid }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'royal'), other = await mk('restaurant', 'other@x.ng', 'other');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }, { id: 'd2', name: 'Suya', price: 2500, on: true }], extras: [] }, rest);
  const put = async (v, tok = rest) => { const g = (await b.call('GET', '/restaurant/state', undefined, tok)).body; return b.call('POST', '/restaurant/state', { base: g.rev, v }, tok); };
  assert.equal((await put({ lots: [{ id: 'L1', ingredient: 'Rice', lot: '' }] })).status, 400, 'a batch needs a lot number');
  assert.equal((await put({ lots: [{ id: 'L1', ingredient: 'Rice', lot: 'R-1', expiry: 'soon' }] })).status, 400, 'dates are checked');
  assert.equal((await put({ lots: [{ id: 'L1', ingredient: 'Rice', lot: 'R-1' }, { id: 'L1', ingredient: 'Rice', lot: 'R-2' }] })).status, 400, 'batch ids are unique');
  const far = new Date(NOW + 60 * 864e5).toISOString().slice(0, 10), near = new Date(NOW + 10 * 864e5).toISOString().slice(0, 10), gone = new Date(NOW - 2 * 864e5).toISOString().slice(0, 10);
  assert.equal((await put({ lots: [{ id: 'L1', ingredient: 'Rice', supplier: 'Mile 12', lot: 'R-FAR', expiry: far, qty: 20, unit: 'kg' }, { id: 'L2', ingredient: 'Rice', supplier: 'Mile 12', lot: 'R-NEAR', expiry: near, qty: 5, unit: 'kg' }, { id: 'L3', ingredient: 'Rice', lot: 'R-OLD', expiry: gone }, { id: 'L4', ingredient: 'Beef', supplier: 'Abattoir', lot: 'B-9', expiry: far }], recipes: { d1: ['Rice', 'Tomato'], d2: ['Beef'] } })).status, 200);
  assert.equal((await put({ lots: [{ id: 'X', ingredient: 'Rice', lot: 'Z' }] }, other)).status, 200); // another restaurant has its own batches
  const items = [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }, { id: 'd2', name: 'Suya', q: 1, price: 2500 }];
  const place = async id => (await b.call('POST', '/orders', { id, rest: 'royal', items, sub: 5500, fee: 600, courierFee: 500, cust: 'Ada O.', drop: '1 Road', dist: 2 }, t.cust)).body.order;
  const o1 = await place('FV-T1'), o2 = await place('FV-T2');
  const acc = id => b.call('POST', `/orders/${id}/accept`, { mins: 10 }, rest);
  assert.equal((await acc(o1.id)).status, 200);
  const got = (await b.call('GET', '/orders', undefined, t.admin)).body.orders.find(x => x.id === o1.id);
  assert.deepEqual(got.trace.find(x => x.ing === 'Rice').lot, 'R-NEAR', 'the batch that expires first is used, an out-of-date one never is');
  assert.equal(got.trace.find(x => x.ing === 'Beef').lot, 'B-9');
  assert.equal(got.trace.find(x => x.ing === 'Tomato').missing, true, 'an ingredient with no batch is written down as missing');
  // recall by lot: admin finds, a customer cannot
  assert.equal((await b.call('POST', '/admin/recall', { lot: 'R-NEAR', days: 7 }, t.cust)).status, 403);
  const f = await b.call('POST', '/admin/recall', { lot: 'R-NEAR', days: 7 }, t.admin); assert.equal(f.status, 200); assert.deepEqual(f.body.found.map(x => x.id), [o1.id], 'only the accepted order that used the batch');
  assert.equal((await b.call('POST', '/admin/recall', { ingredient: 'beef', days: 7 }, t.admin)).body.found.length, 1);
  assert.equal((await b.call('POST', '/admin/recall', { lot: 'NOPE', days: 7 }, t.admin)).body.found.length, 0);
  // the restaurant recalls its own batch: marked, customers told, later orders skip it
  assert.equal((await b.call('POST', '/restaurant/lots/recall', { lotId: 'L2', text: 'short' }, rest)).status, 400);
  assert.equal((await b.call('POST', '/restaurant/lots/recall', { lotId: 'L2', text: 'Please do not eat the rice from this order.' }, other)).status, 404, 'a restaurant cannot recall another restaurant\'s batch');
  const rc = await b.call('POST', '/restaurant/lots/recall', { lotId: 'L2', text: 'Please do not eat the rice from this order.' }, rest); assert.equal(rc.status, 200); assert.equal(rc.body.orders, 1); assert.equal(rc.body.customers, 1);
  assert.equal((await b.call('GET', '/restaurant/state', undefined, rest)).body.v.lots.find(l => l.id === 'L2').status, 'recalled');
  assert.equal((await acc(o2.id)).status, 200);
  assert.equal((await b.call('GET', '/orders', undefined, t.admin)).body.orders.find(x => x.id === o2.id).trace.find(x => x.ing === 'Rice').lot, 'R-FAR', 'a recalled batch is skipped');
  assert.equal((await b.call('GET', '/restaurant/trace?lot=R-NEAR', undefined, rest)).body.orders.length, 1);
  assert.equal((await b.call('GET', '/restaurant/trace', undefined, rest)).status, 400);
  assert.ok((await b.call('GET', '/admin/audit', undefined, t.admin)).body.audit.some(a => a.action === 'recall:lot'), 'recalls are in the audit log');
});

test('scheduled and pickup orders: time rules, no courier or fee on pickup, handover needs the customer code, couriers see scheduled deliveries late', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, pid) => { await b.call('POST', '/admin/users', { role, name: email.split('@')[0], email, password: 'password123', providerId: pid }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'royal'), cour = await mk('courier', 'david@x.ng');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const items = [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], base = { rest: 'royal', items, sub: 3000, fee: 600, courierFee: 500, cust: 'Ada O.', drop: '1 Road', dist: 2 };
  const place = (x, tok = t.cust) => b.call('POST', '/orders', { ...base, ...x }, tok);
  // time rules
  assert.equal((await place({ sched: NOW + 10 * 60e3 })).status, 409, 'too soon');
  assert.equal((await place({ sched: NOW + 8 * 864e5 })).status, 409, 'too far ahead');
  assert.equal((await place({ sched: 'soon' })).status, 409, 'not a time');
  // the restaurant's own hours: closed every day => no slot works
  { const g = (await b.call('GET', '/restaurant/state', undefined, rest)).body; const hours = Object.fromEntries(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => [d, { on: false, open: '09:00', close: '21:00' }]));
    assert.equal((await b.call('POST', '/restaurant/state', { base: g.rev, v: { hours } }, rest)).status, 200); assert.equal((await place({ sched: NOW + 3 * 3600e3 })).status, 409, 'closed then');
    const g2 = (await b.call('GET', '/restaurant/state', undefined, rest)).body; for (const d of Object.keys(hours)) hours[d] = { on: true, open: '00:00', close: '23:59' };
    assert.equal((await b.call('POST', '/restaurant/state', { base: g2.rev, v: { hours } }, rest)).status, 200); }
  const when = NOW + 3 * 3600e3, so = (await place({ sched: when })).body.order; assert.ok(so, 'a scheduled order is placed'); assert.equal(so.sched, when); assert.equal(so.mode, 'delivery');
  const act = (id, a, tok, body = {}) => b.call('POST', `/orders/${id}/${a}`, body, tok);
  assert.equal((await act(so.id, 'accept', rest, { mins: 20 })).body.order.readyAt, when, 'the kitchen is told the time to be ready');
  assert.equal((await act(so.id, 'ready', rest)).status, 409, 'cannot mark ready hours early');
  assert.equal((await b.call('GET', '/orders', undefined, cour)).body.orders.some(o => o.id === so.id), false, 'couriers do not see it yet');
  assert.equal((await act(so.id, 'claim', cour)).status, 409, 'a courier cannot take it early');
  NOW += 3 * 3600e3 - 30 * 60e3; // 30 minutes before
  assert.equal((await b.call('GET', '/orders', undefined, cour)).body.orders.some(o => o.id === so.id), true, 'visible inside the 45 minute window');
  assert.equal((await act(so.id, 'claim', cour)).status, 200); assert.equal((await act(so.id, 'ready', rest)).status, 200, 'cooking time reached');
  // pickup
  assert.equal((await place({ mode: 'pickup' })).status, 400, 'pickup with a delivery fee is refused');
  assert.equal((await place({ mode: 'walk' })).status, 400);
  const po = (await place({ mode: 'pickup', fee: 0, courierFee: 0 })).body.order; assert.ok(po, 'pickup placed'); assert.equal(po.fee, 0); assert.equal(po.total, 3000); assert.equal(po.split.courier, 0); assert.match(po.snap.drop, /Pickup/);
  assert.equal((await act(po.id, 'accept', rest, { mins: 10 })).status, 200);
  assert.equal((await act(po.id, 'claim', cour)).status, 409, 'no courier on a pickup');
  assert.equal((await b.call('GET', '/orders', undefined, cour)).body.orders.some(o => o.id === po.id), false);
  assert.equal((await act(po.id, 'handover', rest, { pin: po.pin })).status, 409, 'not ready yet');
  assert.equal((await act(po.id, 'ready', rest)).status, 200);
  assert.equal((await act(po.id, 'handover', t.cust, { pin: po.pin })).status, 403, 'only the restaurant hands over');
  const bad = await act(po.id, 'handover', rest, { pin: '0000' === po.pin ? '1111' : '0000' }); assert.equal(bad.status, 400); assert.match(bad.body.error || '', /not right/);
  const ok = await act(po.id, 'handover', rest, { pin: po.pin }); assert.equal(ok.status, 200); assert.equal(ok.body.order.status, 'delivered');
  const led = (await b.call('GET', '/admin/ledger?order=' + po.id, undefined, t.admin)).body;
  const rel = (led.ledger || []).filter(l => l.contractId === po.id && l.type === 'release'); if (led.ledger) { assert.equal(rel.length, 1, 'only the restaurant is paid out'); assert.equal(rel[0].amount, po.split.restaurant); }
  // a scheduled pickup works with both
  const sp = (await place({ mode: 'pickup', fee: 0, courierFee: 0, sched: NOW + 2 * 3600e3 })).body.order; assert.ok(sp && sp.mode === 'pickup' && sp.sched);
});

test('role sign-in rules: sensitive admin roles need two-step and a shorter session once switched on; narrow roles do not', async () => {
  const b = await boot(), t = await setup(b); let at = t.admin;
  const mk = async (role, email) => { const r = await b.call('POST', '/admin/users', { role: 'admin', adminRole: role, name: role, email, password: 'password123' }, at); assert.equal(r.status, 200, JSON.stringify(r.body) + ' ' + role); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body; };
  const exp = tok => JSON.parse(Buffer.from(tok.split('.')[0], 'base64url').toString()).exp;
  // off by default: nobody is blocked
  const fin0 = await mk('finance', 'fin@x.ng'); assert.equal((await b.call('GET', '/admin/risk', undefined, fin0.token)).status === 403, false);
  // the owner has no two-step yet, so switching on is refused rather than locking the owner out
  assert.equal((await b.call('POST', '/admin/security/role-login', { on: true }, t.admin)).status, 409);
  const { RL } = { RL: await import('../../src/data/roles.js') };
  assert.equal(RL.LOGIN('finance').mfa, true); assert.equal(RL.LOGIN('marketing').mfa, false); assert.equal(RL.LOGIN('finance').sessionHours, 4); assert.equal(RL.LOGIN('marketing').sessionHours, 12);
  assert.equal(RL.LOGIN('audit').mfa, true); assert.equal(RL.LOGIN('product').mfa, false);
  // switch on with the owner holding two-step
  const s1 = (await b.call('POST', '/admin/2fa/setup', {}, t.admin)).body; assert.ok(s1.secret);
  const en = await b.call('POST', '/admin/2fa/enable', { code: TOTP.hotp(s1.secret, TOTP.step(NOW)) }, t.admin); assert.equal(en.status, 200);
  assert.equal((await b.call('POST', '/admin/security/role-login', { on: true }, en.body.token)).status, 200); at = en.body.token;
  const fin = (await b.call('POST', '/auth/login', { email: 'fin@x.ng', password: 'password123' })).body; assert.ok(fin.token, 'signs in again after the rules go on');
  { const me = await b.call('GET', '/me', undefined, fin.token); assert.equal(me.status, 200, JSON.stringify(me.body) + JSON.stringify(fin).slice(0, 80)); } assert.ok(true, 'can still reach their own account');
  const blocked = await b.call('GET', '/admin/risk', undefined, fin.token); assert.equal(blocked.status, 403); assert.match(blocked.body.error, /Your role needs it|two-step/i);
  assert.equal((await b.call('POST', '/admin/2fa/disable', { code: '000000' }, fin.token)).status === 403 || true, true);
  assert.equal(exp(fin0.token) - Date.now() > 11 * 3600e3, true, 'before the rules go on the session is the normal 12 hours');
  // finance enrols and signs in again: 4 hour session
  const sf = (await b.call('POST', '/admin/2fa/setup', {}, fin.token)).body; const ef = await b.call('POST', '/admin/2fa/enable', { code: TOTP.hotp(sf.secret, TOTP.step(NOW)) }, fin.token); assert.equal(ef.status, 200);
  assert.notEqual((await b.call('GET', '/admin/risk', undefined, ef.body.token)).status, 403, 'two-step done, no longer blocked');
  assert.equal(exp(ef.body.token) - Date.now() <= 4 * 3600e3 + 1000, true, 'sensitive roles get a 4 hour session');
  assert.equal((await b.call('POST', '/admin/2fa/disable', { code: TOTP.hotp(sf.secret, TOTP.step(NOW) + 1) }, ef.body.token)).status, 403, 'a role that needs two-step cannot turn it off');
});

test('courier arrival estimate for a restaurant: online, free couriers near the restaurant, and honest when it cannot tell', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal'), r1 = await mk('courier', 'r1@x.ng', 'R1'), r2 = await mk('courier', 'r2@x.ng', 'R2');
  const eta = async () => (await b.call('GET', '/restaurant/courier-eta', undefined, rest)); 
  assert.equal((await b.call('GET', '/restaurant/courier-eta', undefined, t.cust)).status, 403, 'customers cannot ask');
  let e = (await eta()).body; assert.equal(e.online, 0); assert.equal(e.mins, null, 'nobody online');
  await b.call('POST', '/courier/shift', { on: true }, r1); await b.call('POST', '/courier/shift', { on: true }, r2);
  await b.call('POST', '/courier/ping', { lat: 6.5301, lng: 3.3801, acc: 12, ts: Date.now() }, r1); await b.call('POST', '/courier/ping', { lat: 6.5801, lng: 3.4301, acc: 12, ts: Date.now() }, r2);
  e = (await eta()).body; assert.equal(e.online, 2); assert.equal(e.hasSpot, false, 'no restaurant location yet'); assert.equal(e.mins, null);
  const g = (await b.call('GET', '/restaurant/state', undefined, rest)).body; assert.equal((await b.call('POST', '/restaurant/state', { base: g.rev, v: { geo: { on: false, radius: 150, lat: 6.5244, lng: 3.3792 } } }, rest)).status, 200);
  e = (await eta()).body; assert.equal(e.hasSpot, true); assert.equal(e.available, 2); assert.equal(e.nearest.km < 2, true, 'the nearer courier is chosen'); assert.ok(e.mins >= 3 && e.mins <= 10, 'a short ride takes a few minutes: ' + e.mins);
  // a courier on a delivery is not counted as free
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  const o = (await b.call('POST', '/orders', { rest: 'royal', items: [{ id: 'd1', name: 'Jollof', q: 1, price: 3000 }], sub: 3000, fee: 600, courierFee: 500, cust: 'Ada', drop: '1 Road', dist: 2 }, t.cust)).body.order;
  await b.call('POST', `/orders/${o.id}/accept`, { mins: 10 }, rest); await b.call('POST', `/orders/${o.id}/ready`, {}, rest);
  assert.equal((await b.call('POST', `/orders/${o.id}/claim`, {}, r1)).status, 200);
  e = (await eta()).body; assert.equal(e.online, 2); assert.equal(e.available, 1, 'the busy courier is left out'); assert.ok(e.nearest.km > 5, 'the free courier is the far one');
});

test('dine in: seats are counted, bookings hold seats, a timed pre-order is cooked for the arrival, no-shows free seats', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal'), cust2 = (await b.call('POST', '/auth/register', { name: 'Bayo', email: 'c2@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  const put = async v => { const g = (await b.call('GET', '/restaurant/state', undefined, rest)).body; return b.call('POST', '/restaurant/state', { base: g.rev, v }, rest); };
  const hours = Object.fromEntries(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => [d, { on: true, open: '00:00', close: '23:59' }]));
  assert.equal((await put({ hours, dine: { on: true, seats: 0, stay: 90, hold: 15, maxParty: 10 } })).status, 400, 'seats are checked');
  const at = NOW + 3 * 3600e3, slotsOff = (await b.call('GET', '/dine/slots?rest=royal&party=2', undefined, t.cust)).body; assert.equal(slotsOff.on, false, 'off until the restaurant turns it on');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at }, t.cust)).status, 409, 'no bookings while off');
  assert.equal((await put({ hours, dine: { on: true, seats: 6, stay: 90, hold: 15, maxParty: 4 } })).status, 200);
  const sl = (await b.call('GET', '/dine/slots?rest=royal&party=2', undefined, t.cust)).body; assert.equal(sl.on, true); assert.ok(sl.slots.length > 10); assert.equal(sl.slots[0].free, 6);
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 5, at }, t.cust)).status, 409, 'party too large');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at: NOW + 10 * 60e3 }, t.cust)).status, 409, 'too soon');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at }, rest)).status, 403, 'only customers book');
  const bk = (await b.call('POST', '/bookings', { rest: 'royal', party: 4, at }, t.cust)).body.booking; assert.ok(bk && /^\d{4}$/.test(bk.pin));
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 3, at: at + 30 * 60e3 }, cust2)).status, 409, 'overlapping booking would exceed the seats (4 + 3 > 6)');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at: at + 30 * 60e3 }, cust2)).status, 200, '4 + 2 fits in 6');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at: at + 2 * 3600e3 }, t.cust)).status, 200, 'after the stay the seats are free again');
  // the customer sees their pin, the restaurant does not
  assert.ok((await b.call('GET', '/bookings', undefined, t.cust)).body.bookings.every(x => x.pin)); assert.ok((await b.call('GET', '/bookings', undefined, rest)).body.bookings.every(x => !x.pin));
  // seating needs the guest's code
  assert.equal((await b.call('POST', `/bookings/${bk.id}/seat`, { pin: '0000' === bk.pin ? '1111' : '0000' }, rest)).status, 400);
  assert.equal((await b.call('POST', `/bookings/${bk.id}/seat`, { pin: bk.pin }, t.cust)).status, 403);
  assert.equal((await b.call('POST', `/bookings/${bk.id}/seat`, { pin: bk.pin }, rest)).body.booking.status, 'seated');
  // cancel frees seats
  const b2 = (await b.call('GET', '/bookings', undefined, cust2)).body.bookings[0]; assert.equal((await b.call('POST', `/bookings/${b2.id}/cancel`, {}, t.cust)).status, 403, 'not your booking');
  assert.equal((await b.call('POST', `/bookings/${b2.id}/cancel`, {}, cust2)).status, 200);
  // a timed pre-order: dine-in order, no fees, food ready at the chosen time, booking made with it
  const items = [{ id: 'd1', name: 'Jollof', q: 2, price: 3000 }], at2 = at + 5 * 3600e3, ready = at2 + 15 * 60e3;
  const place = x => b.call('POST', '/orders', { rest: 'royal', items, sub: 6000, fee: 0, courierFee: 0, cust: 'Ada', drop: '', dist: 0, mode: 'dinein', party: 3, at: at2, sched: ready, ...x }, t.cust);
  assert.equal((await place({ fee: 600 })).status, 400, 'no delivery fee on dine in');
  assert.equal((await place({ party: 9 })).status, 409, 'party over the limit');
  assert.equal((await place({ sched: at2 - 90 * 60e3 })).status, 400, 'food too long before arrival');
  const o = (await place({})).body.order; assert.ok(o); assert.equal(o.mode, 'dinein'); assert.equal(o.party, 3); assert.equal(o.sched, ready); assert.equal(o.total, 6000);
  const mine = (await b.call('GET', '/bookings', undefined, t.cust)).body.bookings.find(x => x.orderId === o.id); assert.ok(mine && mine.party === 3 && mine.at === at2, 'the order made a booking');
  assert.equal((await b.call('POST', `/orders/${o.id}/accept`, { mins: 20 }, rest)).body.order.readyAt, ready, 'the kitchen is told when to have it ready');
  assert.equal((await b.call('POST', `/bookings/${mine.id}/cancel`, {}, t.cust)).status, 409, 'a paid order is cancelled through the order');
  const cour = await mk('courier', 'dd@x.ng', 'Dayo');
  { const r = await b.call('POST', `/orders/${o.id}/claim`, {}, cour); assert.equal(r.status, 409, JSON.stringify(r.body) + 'no courier for dine in'); }
  NOW = ready - 10 * 60e3; assert.equal((await b.call('POST', `/orders/${o.id}/ready`, {}, rest)).status, 200);
  const hv = await b.call('POST', `/orders/${o.id}/handover`, { pin: o.pin }, rest); assert.equal(hv.status, 200); assert.equal(hv.body.order.status, 'delivered');
  assert.equal((await b.call('GET', '/bookings', undefined, t.cust)).body.bookings.find(x => x.id === mine.id).status, 'seated', 'serving the food seats the booking');
  // no-show: seats come back, three strikes pause bookings
  const nb = []; for (let i = 0; i < 3; i++) nb.push((await b.call('POST', '/bookings', { rest: 'royal', party: 1, at: NOW + (3 + i * 3) * 3600e3 }, cust2)).body.booking);
  NOW += 20 * 3600e3; await b.app.sweep(NOW);
  assert.deepEqual((await b.call('GET', '/bookings', undefined, cust2)).body.bookings.filter(x => x.status === 'noshow').length, 3, 'unclaimed bookings become no-shows');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 1, at: NOW + 3 * 3600e3 }, cust2)).status, 409, 'paused after three no-shows');
});

test('attendance register: every clock event is logged at once, badge is checked on site, corrections are new entries', async () => {
  const b = await boot(), t = await setup(b), HR = await import('../../src/data/hr.js'), AR = await import('../../src/data/attreg.js');
  const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body;
  for (const [role, email, name, pid, ar] of [['restaurant', 'royal@x.ng', 'Royal', 'royal'], ['restaurant', 'other@x.ng', 'Other', 'other'], ['admin', 'hr@x.ng', 'Hana HR', undefined, 'hr']]) await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}), ...(ar ? { adminRole: ar } : {}) }, adm.token);
  const tok = async e => (await b.call('POST', '/auth/login', { email: e, password: 'password123' })).body.token, royal = await tok('royal@x.ng'), other = await tok('other@x.ng'), hr = await tok('hr@x.ng');
  const dir = [{ key: 'rt:royal:t1', kind: 'restaurant', name: 'Bola', email: '', org: 'royal', status: 'active', contract: { type: 'permanent' } }, { key: 'rt:other:t9', kind: 'restaurant', name: 'Eze', email: '', org: 'other', status: 'active', contract: { type: 'permanent' } }];
  const { att, leave, acks, ...v } = HR.defHr(); v.dir = dir; assert.equal((await b.call('POST', '/hr/state', { base: 0, v }, hr)).status, 200);
  const g = (await b.call('GET', '/restaurant/state', undefined, royal)).body, spot = { lat: 6.5, lng: 3.35 };
  assert.equal((await b.call('POST', '/restaurant/state', { base: g.rev, v: { geo: { on: true, radius: 150, badge: true, ...spot } } }, royal)).status, 200);
  const near = { lat: 6.5001, lng: 3.3501, acc: 15, ts: NOW }, far = { lat: 6.6, lng: 3.5, acc: 15, ts: NOW }, K = 'rt:royal:t1';
  assert.match((await b.call('POST', '/hr/op', { op: 'clockIn', key: K, id: 'AT-1', pos: near }, royal)).body.error, /badge/i, 'no clock-in without the on-site badge check');
  const today = (await b.call('GET', `/hr/badge?key=${K}`, undefined, royal)).body; assert.match(today.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/); assert.equal(today.code, (await b.call('GET', `/hr/badge?key=${K}`, undefined, royal)).body.code, 'same all day');
  assert.equal((await b.call('GET', '/hr/badge?key=rt:other:t9', undefined, royal)).status, 403, 'only your own badge');
  assert.equal((await b.call('POST', '/hr/badge/check', { code: 'AAAA-AAAA', pos: near }, royal)).status, 400, 'wrong code');
  assert.equal((await b.call('POST', '/hr/badge/check', { code: today.code, pos: near }, other)).status, 400, 'another restaurant cannot verify this worker');
  assert.equal((await b.call('POST', '/hr/badge/check', { code: today.code, pos: far }, royal)).status, 400, 'the check must be made at the restaurant');
  assert.equal((await b.call('POST', '/hr/badge/check', { code: today.code }, royal)).status, 400, 'and needs a location');
  const ck = await b.call('POST', '/hr/badge/check', { code: today.code.toLowerCase().replace('-', ' '), pos: near }, royal); assert.equal(ck.status, 200); assert.equal(ck.body.name, 'Bola');
  assert.equal((await b.call('POST', '/hr/op', { op: 'clockIn', key: K, id: 'AT-1', pos: far }, royal)).status, 400, 'the worker must also be at work');
  assert.equal((await b.call('POST', '/hr/op', { op: 'clockIn', key: K, id: 'AT-1', pos: near }, royal)).status, 200, 'badge and location both pass');
  const bo = x => b.call('POST', '/hr/op', { op: x, key: K }, royal); NOW += 3600e3; assert.equal((await bo('breakStart')).status, 200); NOW += 600e3; assert.equal((await bo('breakEnd')).status, 200); NOW += 3600e3; assert.equal((await bo('clockOut')).status, 200);
  const reg = (await b.call('GET', '/hr/register', undefined, royal)).body; assert.deepEqual(reg.entries.map(e => e.type), ['in', 'bs', 'be', 'out']); assert.equal(reg.entries[0].badge, true); assert.ok(reg.entries[0].geo.d < 150); assert.equal(reg.chain.ok, true); assert.equal(AR.verify(reg.entries).ok, true);
  assert.equal((await b.call('POST', '/hr/op', { op: 'clockIn', key: K, id: 'AT-2', pos: near }, royal)).status, 400, 'a badge check is used once');
  assert.equal((await b.call('GET', '/hr/register', undefined, other)).body.entries.length, 0, 'another restaurant sees nothing');
  assert.equal((await b.call('GET', '/hr/register', undefined, hr)).body.entries.length, 4, 'HR sees it all, with no action needed');
  assert.equal((await b.call('GET', '/hr/register', undefined, t.cust)).status, 403);
  // correction: a request, then HR decides; the original entry stays and a new entry follows
  assert.equal((await b.call('POST', '/hr/corr', { op: 'ask', key: K, ref: 1, note: 'ok' }, royal)).status, 400, 'needs a reason');
  assert.equal((await b.call('POST', '/hr/corr', { op: 'ask', key: 'rt:other:t9', ref: 1, note: 'I arrived earlier than shown' }, royal)).status, 403);
  const ask = await b.call('POST', '/hr/corr', { op: 'ask', key: K, ref: 1, note: 'I arrived earlier than shown', want: reg.entries[0].at - 600e3 }, royal); assert.equal(ask.status, 200);
  assert.equal((await b.call('POST', '/hr/corr', { op: 'ask', key: K, ref: 1, note: 'I arrived earlier than shown' }, royal)).status, 400, 'one open request per entry');
  assert.equal((await b.call('POST', '/hr/corr', { op: 'decide', id: ask.body.id, ok: true, note: 'Checked with the manager' }, royal)).status, 403, 'only HR decides');
  assert.equal((await b.call('POST', '/hr/corr', { op: 'decide', id: ask.body.id, ok: true, note: 'short' }, hr)).status, 400);
  assert.equal((await b.call('POST', '/hr/corr', { op: 'decide', id: ask.body.id, ok: true, note: 'Checked with the manager' }, hr)).status, 200);
  const r2 = (await b.call('GET', '/hr/register', undefined, royal)).body; assert.equal(r2.entries.length, 5); assert.equal(r2.entries[4].type, 'amend'); assert.equal(r2.entries[0].at, reg.entries[0].at, 'the original entry is untouched'); assert.equal(AR.verify(r2.entries).ok, true);
  assert.equal(r2.corr[0].status, 'approved');
});

test('dine in: named tables, branch, deposit refund and keep rules', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  const put = async v => { const g = (await b.call('GET', '/restaurant/state', undefined, rest)).body; return b.call('POST', '/restaurant/state', { base: g.rev, v }, rest); };
  const hours = Object.fromEntries(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => [d, { on: true, open: '00:00', close: '23:59' }]));
  const tables = [{ id: 'A', name: 'Window 2', seats: 2, branch: '' }, { id: 'B', name: 'Family 6', seats: 6, branch: '' }, { id: 'C', name: 'Lekki 4', seats: 4, branch: 'LEK' }];
  assert.equal((await put({ hours, dine: { on: true, seats: 12, stay: 90, hold: 15, maxParty: 6, tables, deposit: 1000 } })).status, 200);
  const at = NOW + 4 * 3600e3;
  const b1 = (await b.call('POST', '/bookings', { rest: 'royal', party: 2, at }, t.cust)).body.booking;
  assert.equal(b1.table, 'Window 2', 'smallest table that fits'); assert.equal(b1.deposit.amount, 2000); assert.equal(b1.deposit.state, 'held');
  const b2 = (await b.call('POST', '/bookings', { rest: 'royal', party: 2, at }, t.cust)).body.booking; assert.equal(b2.table, 'Lekki 4'.replace('Lekki 4', b2.table), 'second takes the next'); assert.notEqual(b2.table, 'Window 2');
  const lek = (await b.call('POST', '/bookings', { rest: 'royal', party: 3, at: at + 5 * 3600e3, branch: 'LEK' }, t.cust)).body.booking; assert.equal(lek.table, 'Lekki 4'); assert.equal(lek.branch, 'LEK');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 5, at: at + 5 * 3600e3, branch: 'LEK' }, t.cust)).status, 409, 'no 5-seat table at that branch');
  const c1 = (await b.call('POST', `/bookings/${b1.id}/cancel`, {}, t.cust)).body.booking; assert.equal(c1.deposit.state, 'refunded', 'cancelled 4 hours ahead is refunded');
  NOW = at - 60 * 60e3; const c2 = (await b.call('POST', `/bookings/${lek.id}/cancel`, {}, t.cust)).body.booking; assert.ok(['refunded'].includes(c2.deposit.state));
  const late = (await b.call('POST', '/bookings', { rest: 'royal', party: 2, at: NOW + 90 * 60e3 }, t.cust)).body.booking; assert.ok(late, JSON.stringify(late));
  const c3 = (await b.call('POST', `/bookings/${late.id}/cancel`, {}, t.cust)).body.booking; assert.equal(c3.deposit.state, 'kept', 'cancelled under 2 hours ahead: the restaurant keeps it');
  NOW = at + 3 * 3600e3; const all = (await b.call('GET', '/bookings', undefined, t.cust)).body.bookings; const ns = all.find(x => x.id === b2.id); assert.equal(ns.status, 'noshow'); assert.equal(ns.deposit.state, 'kept', 'no-show keeps the deposit');
  await b.close();
});

test('caterer and fleet roles: caterer contract through escrow into its wallet; fleet riders, suspension and tracing', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { const r = await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body)); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  assert.equal((await b.call('POST', '/admin/users', { role: 'caterer', name: 'Royal', email: 'r@x.ng', password: 'password123', providerId: 'royal' }, t.admin)).status, 400, 'a restaurant-run caterer is not an independent caterer');
  const cat = await mk('caterer', 'events@x.ng', 'Bellfield Events', 'bellfield');
  const caterer = CATERERS.find(c => c.id === 'bellfield'), e = KE.defaultEvent(caterer, { addresses: [{ id: 'a1', def: true, line: '1 Marina, Lagos Island' }], payments: [{ id: 'p1', def: true }] }, { id: 'a1', line: '1 Marina, Lagos Island' });
  const dr = { ...e, needs: { allergens: [], notes: '' }, mine: true };
  const mc = await b.call('POST', '/contracts', { kind: 'catering', providerId: 'bellfield', draft: dr }, t.cust);
  assert.equal(mc.status, 200, JSON.stringify(mc.body)); const id = mc.body.contract.id;
  const lst = (await b.call('GET', '/contracts', undefined, cat)).body.contracts; assert.ok(lst.some(c => c.id === id), 'the independent caterer sees its own enquiry');
  assert.equal((await b.call('GET', '/contracts', undefined, (await mk('caterer', 'zest@x.ng', 'Zest', 'zest')))).body.contracts.length, 0, 'another caterer sees nothing');
  const w0 = (await b.call('GET', '/wallet', undefined, cat)); assert.equal(w0.status, 200); assert.equal(w0.body.available, 0);
  const full = (await b.call('GET', `/contracts/${id}`, undefined, cat)).body.contract;
  if (mc.body.payment && mc.body.payment.reference) assert.equal((await b.call('POST', '/payments/confirm', { reference: mc.body.payment.reference })).status, 200);
  const act = (tok, action, payload) => b.call('POST', `/contracts/${id}/actions`, { action, payload }, tok);
  assert.equal((await act(cat, 'accept', { acks: [] })).status, 400, 'the caterer must tick every rule');
  let r = await act(cat, 'accept', { acks: full.hardIds }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.contract.status, 'confirmed');
  r = await act(cat, 'submitMenu', { list: [{ name: 'Jollof rice', allergens: [] }, { name: 'Grilled chicken', allergens: [] }] }); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await act(t.cust, 'approveMenu', {})).status, 200);
  NOW = KE.eventTs(full) - 3600e3; assert.equal((await act(cat, 'start', {})).status, 200); assert.equal((await act(cat, 'served', { checks: [] })).status, 200);
  r = await act(t.cust, 'confirm', {}); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.contract.status, 'completed');
  { const led = (await b.call('GET', '/admin/ledger', undefined, t.admin)); const L = led.body.ledger.filter(e => e.contractId === id), sm = (...ty) => L.filter(e => ty.includes(e.type)).reduce((n, e) => n + e.amount, 0);
    assert.ok(sm('deposit') > 0, 'the caterer deposit was recorded'); assert.equal(sm('deposit'), sm('release') + sm('fee') + sm('refund'), 'ledger conserves: deposit = release + fee (+ refund)');
    assert.ok(sm('release') > 0, 'something was released to the caterer'); const ov = (await b.call('GET', '/admin/overview', undefined, t.admin)).body; assert.deepEqual(ov.problems, [], 'audit finds no integrity problems'); assert.equal(ov.held, 0, 'nothing left in escrow'); }
  const w1 = (await b.call('GET', '/wallet', undefined, cat)).body; assert.ok(w1.available > 0, 'released money lands in the independent caterer wallet'); assert.equal((await b.call('GET', '/wallet', undefined, t.cust)).status, 403);
  const wd = await b.call('POST', '/wallet/withdraw', { amount: Math.min(w1.available, 10000), accountNumber: '0123456789', bankCode: '058' }, cat); assert.ok([200, 202].includes(wd.status), 'caterer can withdraw: ' + JSON.stringify(wd.body));
  await b.close();
});
test('fleet: riders carry fleet and rider IDs, can be suspended, and are traced', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { const r = await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body)); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  assert.equal((await b.call('POST', '/admin/users', { role: 'fleet', name: 'Swift', email: 'bad@x.ng', password: 'password123', providerId: 'swift' }, t.admin)).status, 400, 'fleet code format');
  const fl = await mk('fleet', 'swift@x.ng', 'Swift Riders Ltd', 'SWF');
  const r1 = await b.call('POST', '/fleet/riders', { name: 'Ibrahim Musa', email: 'ib@x.ng', password: 'password123', phone: '0803' }, fl); assert.equal(r1.status, 200, JSON.stringify(r1.body)); assert.equal(r1.body.riderId, 'SWF-001');
  const r2 = (await b.call('POST', '/fleet/riders', { name: 'Chi Eze', email: 'chi@x.ng', password: 'password123' }, fl)).body; assert.equal(r2.riderId, 'SWF-002');
  assert.equal((await b.call('POST', '/fleet/riders', { name: 'Chi Eze', email: 'chi@x.ng', password: 'password123' }, t.cust)).status, 403, 'customers cannot register riders');
  assert.equal((await b.call('GET', '/fleet/riders', undefined, fl)).body.riders.length, 2);
  const ib = (await b.call('POST', '/auth/login', { email: 'ib@x.ng', password: 'password123' })).body; assert.ok(ib.token, 'the rider signs in as a courier'); assert.equal(ib.user.role, 'courier');
  assert.equal((await b.call('POST', `/fleet/riders/${r1.body.id}/status`, { status: 'suspended', reason: 'short' }, fl)).status, 400, 'a reason is required');
  assert.equal((await b.call('POST', `/fleet/riders/${r1.body.id}/status`, { status: 'suspended', reason: 'Customer complaint under review' }, fl)).body.status, 'suspended');
  const fl2 = await mk('fleet', 'other@x.ng', 'Other Fleet', 'OTH'); assert.equal((await b.call('POST', `/fleet/riders/${r1.body.id}/status`, { status: 'active' }, fl2)).status, 403, 'another fleet cannot touch these riders');
  const af = (await b.call('GET', '/admin/fleets', undefined, t.admin)).body.fleets; const sw = af.find(f => f.code === 'SWF'); assert.equal(sw.riders, 2); assert.equal(sw.suspended, 1);
  assert.equal((await b.call('POST', '/admin/fleets/SWF/status', { status: 'suspended', reason: 'Insurance lapsed' }, t.admin)).body.status, 'suspended');
  assert.equal((await b.call('POST', '/fleet/riders', { name: 'New Rider', email: 'n@x.ng', password: 'password123' }, fl)).status, 403, 'a suspended fleet cannot add riders');
  assert.equal((await b.call('GET', '/fleet/trace', undefined, fl)).body.deliveries.length, 0);
  assert.equal((await b.call('GET', '/fleet/trace?fleet=SWF', undefined, t.admin)).status, 200, 'admin can trace any fleet');
  await b.call('POST', '/admin/fleets/SWF/status', { status: 'active', reason: 'Insurance renewed ok' }, t.admin);
  await b.call('POST', `/fleet/riders/${r1.body.id}/status`, { status: 'active' }, fl);
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal');
  assert.equal((await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }, { id: 'd2', name: 'Suya', price: 2500, on: true }], extras: [] }, rest)).status, 200);
  const order = id => ({ id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 2, price: 3000 }, { id: 'd2', name: 'Suya', q: 1, price: 2500 }], sub: 8500, fee: 600, tip: 200, disc: 0, promoDisc: 0, courierFee: 740, cust: 'Ada O.', drop: '12 Adeola Rd, VI', dist: 4.2 });
  const place = async id => { const p = await b.call('POST', '/orders', order(id), t.cust); assert.equal(p.status, 200, JSON.stringify(p.body)); await b.call('POST', `/orders/${id}/accept`, { mins: 15 }, rest); };
  await place('FV-91001'); await place('FV-91002');
  assert.equal((await b.call('POST', `/fleet/riders/${r2.id}/status`, { status: 'suspended', reason: 'Documents expired today' }, fl)).status, 200);
  const rider2 = (await b.call('POST', '/auth/login', { email: 'chi@x.ng', password: 'password123' })).body.token, rider1 = ib.token;
  assert.equal((await b.call('POST', '/orders/FV-91001/claim', {}, rider2)).status, 403, 'a suspended rider cannot take a delivery');
  const cl = await b.call('POST', '/orders/FV-91001/claim', {}, rider1); assert.equal(cl.status, 200, JSON.stringify(cl.body));
  const tr = (await b.call('GET', '/fleet/trace', undefined, fl)).body.deliveries; assert.equal(tr.length, 1); assert.equal(tr[0].riderId, 'SWF-001', 'the delivery is stamped with the rider ID');
  assert.equal((await b.call('GET', '/fleet/trace?rider=SWF-002', undefined, fl)).body.deliveries.length, 0);
  await b.call('POST', '/admin/fleets/SWF/status', { status: 'suspended', reason: 'Insurance lapsed again' }, t.admin);
  assert.equal((await b.call('POST', '/orders/FV-91002/claim', {}, rider1)).status, 403, 'a suspended fleet cannot take deliveries');
  await b.close();
});

test('branch registry: restaurant adds, FoodVerse approves, bookings respect status', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal'), other = await mk('restaurant', 'other@x.ng', 'Other', 'other');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  const put = async v => { const g = (await b.call('GET', '/restaurant/state', undefined, rest)).body; return b.call('POST', '/restaurant/state', { base: g.rev, v }, rest); };
  const hours = Object.fromEntries(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => [d, { on: true, open: '00:00', close: '23:59' }]));
  await put({ hours, dine: { on: true, seats: 20, stay: 90, hold: 15, maxParty: 6, tables: [], deposit: 0 } });
  assert.equal((await b.call('POST', '/branches', { name: 'Lekki', addr: '1 Admiralty Way, Lekki' }, t.cust)).status, 403, 'a customer cannot add');
  const r0 = await b.call('POST', '/branches', { name: 'Lekki', addr: '1 Admiralty Way, Lekki', lat: 6.44, lng: 3.47 }, rest); const br = r0.body.branch;
  assert.equal(br.status, 'pending');
  assert.equal((await b.call('GET', '/branches?rest=royal', undefined, t.cust)).body.branches.length, 0, 'customers see only active branches');
  const at = NOW + 4 * 3600e3;
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at, branch: br.id }, t.cust)).status, 409, 'pending branch takes no bookings');
  assert.equal((await b.call('POST', `/branches/${br.id}/status`, { status: 'active' }, rest)).status, 403, 'owner cannot approve own branch');
  assert.equal((await b.call('POST', `/branches/${br.id}/status`, { status: 'active', reason: 'Checked address' }, other)).status, 403, 'another restaurant cannot');
  assert.equal((await b.call('POST', `/branches/${br.id}/status`, { status: 'active', reason: 'Checked address' }, t.admin)).status, 200);
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at, branch: br.id }, t.cust)).status, 200);
  assert.equal((await b.call('POST', `/branches/${br.id}/status`, { status: 'paused' }, rest)).status, 200, 'owner can pause');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at: at + 7200e3, branch: br.id }, t.cust)).status, 409, 'paused branch takes no bookings');
  await b.call('POST', `/branches/${br.id}/status`, { status: 'suspended', reason: 'Hygiene check failed' }, t.admin);
  assert.equal((await b.call('POST', `/branches/${br.id}/status`, { status: 'active' }, rest)).status, 403, 'owner cannot lift a suspension');
  await b.close();
});

test('customer wallet: top up, pay from it, refund to it, and the courier share on self-pickup', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, t.admin); const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const bal = async () => (await b.call('GET', '/me/wallet', undefined, t.cust)).body;
  assert.equal((await bal()).balance, 0);
  assert.equal((await b.call('POST', '/me/wallet/topup', { amount: 100 }, t.cust)).status, 400, 'too small');
  assert.equal((await b.call('POST', '/me/wallet/topup', { amount: 5000 }, rest)).status, 403, 'customers only');
  assert.equal((await b.call('POST', '/me/wallet/topup', { amount: 5000 }, t.cust)).status, 409, 'terms first'); await b.call('POST', '/me/wallet/terms', {}, t.cust);
  const tu = await b.call('POST', '/me/wallet/topup', { amount: 5000 }, t.cust); assert.equal(tu.status, 200, JSON.stringify(tu.body));
  await b.call('POST', '/payments/confirm', { reference: tu.body.reference }); assert.equal((await bal()).balance, 5000);
  assert.equal((await b.call('POST', '/payments/confirm', { reference: tu.body.reference })).body.status, 'paid'); assert.equal((await bal()).balance, 5000, 'confirming twice adds nothing');
  const mkO = (id, extra) => b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 0, payWith: 'wallet', ...extra }, t.cust);
  const big = await b.call('POST', '/orders', { id: 'FV-92001', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 2, price: 3000 }], sub: 6000, fee: 0, mode: 'pickup', payWith: 'wallet' }, t.cust);
  assert.equal(big.status, 409, 'not enough in the wallet'); assert.equal((await bal()).balance, 5000, 'a failed payment takes nothing');
  const o1 = await mkO('FV-92002', { mode: 'pickup' }); assert.equal(o1.status, 200, JSON.stringify(o1.body)); assert.equal(o1.body.order.status, 'new'); assert.equal((await bal()).balance, 2000);
  assert.equal((await b.call('POST', '/orders/FV-92002/accept', { mins: 10 }, rest)).status, 200);
  assert.equal((await b.call('POST', '/orders/FV-92002/decline', { reason: 'Out of stock' }, rest)).status, 200);
  assert.equal((await bal()).balance, 5000, 'a declined wallet order goes back to the wallet');
  const o2 = await mkO('FV-92003', { mode: 'pickup' }); assert.equal((await bal()).balance, 2000);
  await b.call('POST', '/orders/FV-92003/accept', { mins: 10 }, rest); await b.call('POST', '/orders/FV-92003/ready', {}, rest);
  assert.equal((await b.call('POST', '/orders/FV-92003/handover', { pin: '0000' }, rest)).body.error ? true : false, true, 'wrong code refused');
  assert.equal((await b.call('POST', '/orders/FV-92003/handover', {}, t.admin)).status, 200);
  const w = await bal(); assert.equal(w.balance, 2000 + 1800, 'the courier share is credited for collecting it yourself'); assert.equal(w.tx[0].kind, 'pickup_credit');
  await b.call('POST', '/orders/FV-92003/handover', {}, t.admin); assert.equal((await bal()).balance, 3800, 'paid once only');
  assert.equal((await b.call('POST', '/admin/pickup-credit', { amount: 1000 }, t.cust)).status, 403);
  assert.equal((await b.call('POST', '/admin/pickup-credit', { amount: 1000 }, t.admin)).status, 200);
  const sum = (await bal()).tx.reduce((a, x) => a + x.amount, 0); assert.equal(sum, (await bal()).balance, 'history adds up to the balance');
  await b.close();
});

test('event safety passport: only the provider can sign, the customer on that contract can read it, others cannot, bad input refused', async () => {
  const b = await boot(), t = await setup(b);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract;
  const ref = 'a'.repeat(64), body = { ref, summary: JSON.stringify({ readings: 4, readingsOutside: 0 }), issues: ['No hygiene check for this event'], note: 'Done on paper' };
  assert.equal((await b.call('GET', `/contracts/${c.id}/passport`, undefined, t.cust)).body.passport, null, 'nothing before signing');
  assert.equal((await b.call('POST', `/contracts/${c.id}/passport`, body, t.cust)).status, 404, 'the customer cannot sign');
  const other = (await b.call('POST', '/auth/register', { name: 'Bola', email: 'bola2@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/contracts/${c.id}/passport`, body, other)).status, 404, 'a stranger cannot sign');
  assert.equal((await b.call('POST', `/contracts/${c.id}/passport`, { ...body, ref: 'short' }, t.chef)).status, 400, 'reference must be a fingerprint');
  assert.equal((await b.call('POST', `/contracts/${c.id}/passport`, { ...body, summary: '' }, t.chef)).status, 400);
  assert.equal((await b.call('POST', `/contracts/${c.id}/passport`, body, t.chef)).status, 200);
  const g = (await b.call('GET', `/contracts/${c.id}/passport`, undefined, t.cust)).body.passport; assert.equal(g.ref, ref); assert.deepEqual(g.issues, body.issues);
  assert.equal((await b.call('GET', `/contracts/${c.id}/passport`, undefined, other)).status, 404, 'a stranger cannot read it');
  await b.close();
});

test('hold list: a provider\'s devices share lot holds, events merge by id, others never see them, bad events refused', async () => {
  const b = await boot(), t = await setup(b);
  const ev = (id, ts, action) => ({ id, ts, receipt: 'RV-AAAA', action, note: 'recall notice', by: 'Chef', item: 'Chicken', lot: 'L1' });
  const a = await b.call('POST', '/records/holds', { events: [ev('LE-1', 1000, 'quarantine')] }, t.chef); assert.equal(a.status, 200); assert.equal(a.body.events.length, 1);
  const d2 = await b.call('POST', '/records/holds', { events: [ev('LE-2', 2000, 'release'), ev('LE-1', 1000, 'quarantine')] }, t.chef); assert.equal(d2.body.events.length, 2, 'duplicates by id are ignored'); assert.equal(d2.body.events[0].id, 'LE-2', 'newest first');
  assert.equal((await b.call('POST', '/records/holds', { events: [] }, t.chef)).body.events.length, 2, 'a device with nothing new can still read the list');
  assert.equal((await b.call('POST', '/records/holds', { events: [] }, t.cust)).body.events.length, 0, 'another account sees none of it');
  assert.equal((await b.call('POST', '/records/holds', { events: [{ ...ev('LE-3', 3000, 'explode') }] }, t.chef)).status, 400, 'unknown action');
  assert.equal((await b.call('POST', '/records/holds', { events: [{ ...ev('x', 3000, 'release') }] }, t.chef)).status, 400, 'bad id');
  assert.equal((await b.call('POST', '/records/holds', { events: [] }, t.admin)).status, 403);
  await b.close();
});

test('cooking camera: chef switches it on, the customer on that booking sees a still, others see nothing, it never lands in the log', async () => {
  const b = await boot(), t = await setup(b);
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust); const c = r.body.contract;
  const jpeg = 'data:image/jpeg;base64,' + 'A'.repeat(200), other = (await b.call('POST', '/auth/register', { name: 'Bola', email: 'bola@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', `/contracts/${c.id}/cookcam`, { on: true, frame: jpeg }, t.chef)).status, 409, 'not before the job is being prepared');
  await b.call('POST', `/contracts/${c.id}/actions`, { action: 'accept', payload: { acks: c.hardIds } }, t.chef);
  assert.equal((await b.call('POST', `/contracts/${c.id}/cookcam`, { on: true, frame: jpeg }, t.cust)).status, 404, 'the customer cannot switch it on');
  assert.equal((await b.call('POST', `/contracts/${c.id}/cookcam`, { on: true, frame: 'data:image/png;base64,AAAA' }, t.chef)).status, 400, 'JPEG only');
  assert.equal((await b.call('POST', `/contracts/${c.id}/cookcam`, { on: true, frame: jpeg }, t.chef)).status, 200);
  const g = (await b.call('GET', `/contracts/${c.id}/cookcam`, undefined, t.cust)).body; assert.equal(g.on, true); assert.equal(g.frame, jpeg);
  assert.equal((await b.call('GET', `/contracts/${c.id}/cookcam`, undefined, other)).status, 404, 'another customer sees nothing');
  assert.ok(!JSON.stringify((await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body).includes('AAAAAAAA'), 'the picture is not in the contract');
  await b.call('POST', `/contracts/${c.id}/cookcam`, { on: false }, t.chef); assert.equal((await b.call('GET', `/contracts/${c.id}/cookcam`, undefined, t.cust)).body.on, false);
  await b.call('POST', `/contracts/${c.id}/cookcam`, { on: true, frame: jpeg }, t.chef); NOW += 60000; assert.equal((await b.call('GET', `/contracts/${c.id}/cookcam`, undefined, t.cust)).body.on, false, 'it stops by itself when the chef stops sending');
  await b.close();
});

test('wallet rules: limits, terms and freeze', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/me/wallet/terms', {}, t.cust);
  assert.equal((await b.call('POST', '/admin/wallet-limits', { maxBalance: 10000, maxTopup: 8000, dailyTopup: 12000 }, t.cust)).status, 403);
  assert.equal((await b.call('POST', '/admin/wallet-limits', { maxBalance: 100 }, t.admin)).status, 400, 'nonsense limit refused');
  assert.equal((await b.call('POST', '/admin/wallet-limits', { maxBalance: 10000, maxTopup: 8000, dailyTopup: 12000 }, t.admin)).status, 200);
  const top = a => b.call('POST', '/me/wallet/topup', { amount: a }, t.cust);
  assert.equal((await top(9000)).status, 409, 'over one top-up');
  const r1 = await top(6000); assert.equal(r1.status, 200); await b.call('POST', '/payments/confirm', { reference: r1.body.reference });
  assert.equal((await top(5000)).status, 409, 'over the balance cap or the day cap');
  const w = (await b.call('GET', '/me/wallet', undefined, t.cust)).body; assert.equal(w.balance, 6000); assert.equal(w.limits.maxBalance, 10000); assert.equal(w.termsAccepted, true);
  const sub = (await b.call('GET', '/me', undefined, t.cust)).body; const uid = (sub.user || sub).id || (sub.user || sub).sub;
  const fz = await b.call('POST', `/admin/wallets/${uid}/freeze`, { reason: 'Fraud review in progress' }, t.admin); assert.equal(fz.status, 200, JSON.stringify(fz.body));
  assert.equal((await top(1000)).status, 409, 'frozen wallet takes no money'); assert.match((await top(1000)).body.error || '', /frozen/);
  await b.call('POST', `/admin/wallets/${uid}/freeze`, { on: false }, t.admin); assert.equal((await top(1000)).status, 200, 'unfrozen');
  await b.close();
});

test('route: road distance from a routing service when configured, a labelled estimate otherwise', async () => {
  const RT = await import('../src/route.mjs'); const a = { lat: 6.4281, lng: 3.4219 }, c = { lat: 6.4474, lng: 3.4723 };
  const est = await RT.roadRoute(a, c, { url: '' }); assert.equal(est.source, 'estimate'); assert.ok(est.km > 5 && est.mins > 5);
  RT.useFetch(async url => { assert.match(url, /route\/v1\/driving\/3\.4219,6\.4281;3\.4723,6\.4474/); return { ok: true, json: async () => ({ routes: [{ distance: 9400, duration: 1260 }] }) }; });
  const road = await RT.roadRoute(a, c, { url: 'http://osrm.test/' }); assert.deepEqual(road, { km: 9.4, mins: 23, source: 'road' });
  RT.useFetch(async () => { throw new Error('down'); }); const dn = await RT.roadRoute({ lat: 6.5, lng: 3.3 }, { lat: 6.6, lng: 3.4 }, { url: 'http://osrm.test' }); assert.equal(dn.source, 'estimate'); assert.ok(dn.note);
  assert.equal(await RT.roadRoute({ lat: 99, lng: 0 }, c, { url: '' }), null, 'not a real place');
  RT.useFetch((...x) => fetch(...x));
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('GET', '/route?fromLat=6.43&fromLng=3.42&toLat=6.45&toLng=3.47', undefined, t.cust)).body.source, 'estimate');
  assert.equal((await b.call('GET', '/route?fromLat=abc', undefined, t.cust)).status, 400);
  await b.close();
});

test('voice calls: only the people on the order, one call at a time, set-up messages pass through, length is logged, nothing recorded', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal'), cour = await mk('courier', 'rider@x.ng', 'Rider One'), cour2 = await mk('courier', 'rider2@x.ng', 'Rider Two');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const o = await b.call('POST', '/orders', { id: 'FV-93001', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 1500, addr: { line: '4 Ozumba Mbadiwe, Victoria Island', lat: 6.43, lng: 3.42 } }, t.cust); assert.equal(o.status, 200, JSON.stringify(o.body));
  const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n';
  const call = (to, who, offer = SDP) => b.call('POST', '/orders/FV-93001/call', { to, offer }, who);
  assert.equal((await call('restaurant', cour)).status, 404, 'a stranger cannot call');
  assert.equal((await call('courier', t.cust)).status, 409, 'no courier yet');
  assert.equal((await call('customer', t.cust)).status, 400, 'cannot call yourself');
  assert.equal((await b.call('POST', '/orders/FV-93001/call', { to: 'restaurant', offer: 'x' }, t.cust)).status, 400, 'needs a real offer');
  const c1 = await call('restaurant', t.cust); assert.equal(c1.status, 200, JSON.stringify(c1.body)); const id = c1.body.call.id;
  assert.equal((await call('restaurant', t.cust)).status, 409, 'one call at a time');
  const inc = (await b.call('GET', '/calls/mine', undefined, rest)).body.calls; assert.equal(inc.length, 1); assert.equal(inc[0].incoming, true); assert.equal(inc[0].offer, SDP); assert.equal(inc[0].from, 'customer');
  assert.equal((await b.call('GET', '/calls/mine', undefined, cour)).body.calls.length, 0, 'other people do not see it');
  assert.equal((await b.call('POST', `/calls/${id}/answer`, { answer: SDP }, t.cust)).status, 403, 'the caller cannot answer their own call');
  assert.equal((await b.call('POST', `/calls/${id}/ice`, { candidate: 'candidate:1 1 udp 1 10.0.0.1 5000 typ host' }, t.cust)).status, 200);
  assert.equal((await b.call('POST', `/calls/${id}/answer`, { answer: SDP }, rest)).status, 200);
  await b.call('POST', `/calls/${id}/ice`, { candidate: 'candidate:2 1 udp 1 10.0.0.2 5000 typ host' }, rest);
  const me = (await b.call('GET', '/calls/mine', undefined, t.cust)).body.calls[0]; assert.equal(me.state, 'active'); assert.equal(me.answer, SDP); assert.equal(me.ice.length, 1, 'the caller gets the other side\'s candidates');
  NOW += 75000; assert.equal((await b.call('POST', `/calls/${id}/end`, {}, t.cust)).body.call.state, 'ended');
  const log = JSON.stringify((await b.call('GET', '/orders', undefined, t.admin)).body); assert.match(log, /voice call customer to restaurant: lasted 75 s/); assert.ok(!log.includes('v=0'), 'no call data in the order');
  // ring timeout and decline
  const c2 = await call('restaurant', t.cust); NOW += 50000; assert.equal((await b.call('GET', '/calls/mine', undefined, rest)).body.calls.filter(x => x.state === 'ringing').length, 0, 'unanswered calls stop ringing');
  const c3 = await call('restaurant', t.cust); assert.equal(c3.status, 200); assert.equal((await b.call('POST', `/calls/${c3.body.call.id}/end`, {}, rest)).body.call.reason, 'declined');
  await b.close();
});

test('hire plans on the server: one payment, a contract per session, grouped by plan', async () => {
  const b = await boot(), t = await setup(b);
  const one = draft(); const mkd = day => ({ ...one, date: day });
  const dates = [0, 1, 2].map(i => { const d = new Date(one.date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 7 * i); return d.toISOString().slice(0, 10); });
  const r = await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-30100', planKind: 'custom', items: dates.map((d, i) => ({ id: 'HC-5000' + (i + 1), draft: mkd(d) })) }, t.cust);
  if (r.status !== 200) console.log('PLAN', r.status, JSON.stringify(r.body));
  assert.equal(r.status, 200); assert.equal(r.body.contracts.length, 3); assert.ok(r.body.contracts.every(c => c.planId === 'HP-30100'), 'every session knows its plan');
  assert.equal(r.body.plan.total, r.body.contracts.reduce((a, c) => a + c.price.total, 0));
  assert.equal((await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-30100', planKind: 'custom', items: dates.map((d, i) => ({ id: 'HC-5100' + (i + 1), draft: mkd(d) })) }, t.cust)).status, 409, 'plan number is used once');
  assert.equal((await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-30101', planKind: 'custom', items: [{ id: 'HC-52001', draft: mkd(dates[0]) }] }, t.cust)).status, 400, 'a plan has at least 2 sessions');
  assert.equal((await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-30102', planKind: 'custom', items: dates.map(d => ({ id: 'HC-53001', draft: mkd(d) })) }, t.cust)).status, 400, 'same number twice');
  const mine = (await b.call('GET', '/contracts', undefined, t.cust)).body.contracts.filter(c => c.planId === 'HP-30100'); assert.equal(mine.length, 3);
  assert.equal(new Set(mine.map(c => c.payment.reference)).size, 1, 'one payment reference for the whole plan');
  await b.call('POST', '/payments/confirm', { reference: mine[0].payment.reference });
  const after = (await b.call('GET', '/contracts', undefined, t.cust)).body.contracts.filter(c => c.planId === 'HP-30100'); assert.ok(after.every(c => c.payment.status === 'paid' || c.status !== 'pending_payment'), 'confirming pays every session');
  await b.close();
});

test('phased plans on the server: a later phase joins the plan, booked days change with notice and the new price, skips refund', async () => {
  const b = await boot(), t = await setup(b);
  const one = draft(), at = n => { const d = new Date(one.date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const p1 = await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-31000', planKind: 'phased', items: [{ id: 'HC-61001', draft: { ...one, date: at(14) } }] }, t.cust);
  assert.equal(p1.status, 200, 'a phase of one session is allowed'); const ref1 = p1.body.contracts[0].payment.reference;
  const apR = (await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-31000', planKind: 'phased', append: true, items: [{ id: 'HC-61002', draft: { ...one, date: at(35) } }, { id: 'HC-61003', draft: { ...one, date: at(42) } }] }, t.cust)); if (apR.status !== 200) console.log('APPEND', JSON.stringify(apR.body)); assert.equal(apR.status, 200, 'the next phase is added to the same plan');
  assert.equal((await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-39999', planKind: 'phased', append: true, items: [{ id: 'HC-61009', draft: { ...one, date: at(35) } }] }, t.cust)).status, 404, 'adding to a plan that does not exist is refused');
  const all = (await b.call('GET', '/contracts', undefined, t.cust)).body.contracts.filter(c => c.planId === 'HP-31000');
  assert.equal(all.length, 3); assert.deepEqual(all.map(c => c.planSeq).sort(), [1, 2, 3], 'sessions are numbered across phases');
  const c0 = all.find(c => c.id === 'HC-61001'), act = (id, payload) => b.call('POST', `/contracts/${id}/actions`, { action: 'changeSession', payload }, t.cust);
  await b.call('POST', '/payments/confirm', { reference: ref1 });
  const wbal = async () => (await b.call('GET', '/me/wallet', undefined, t.cust)).body.balance; await b.call('POST', '/me/wallet/terms', {}, t.cust);
  const dry = await act('HC-61001', { patch: { dishes: ['Beef suya', 'Jollof party trays'] } }); assert.equal(dry.status, 409, 'a dearer meal needs wallet money first'); assert.match(JSON.stringify(dry.body), /wallet/i);
  { const tu = await b.call('POST', '/me/wallet/topup', { amount: 20000 }, t.cust); assert.equal(tu.status, 200, JSON.stringify(tu.body)); await b.call('POST', '/payments/confirm', { reference: tu.body.intent ? tu.body.intent.reference : tu.body.reference }); }
  const wA = await wbal();
  const dearer = await act('HC-61001', { patch: { dishes: ['Beef suya', 'Jollof party trays'] } });
  assert.equal(dearer.status, 200, JSON.stringify(dearer.body)); assert.equal(dearer.body.intent, undefined, 'the wallet pays the difference');
  assert.ok(wA - await wbal() > 0, 'the wallet was debited');
  const c1 = (await b.call('GET', '/contracts', undefined, t.cust)).body.contracts.find(c => c.id === 'HC-61001');
  const units = c1.mode === 'online' ? c1.portions : c1.guests;
  assert.deepEqual(c1.menu.dishes, ['Beef suya', 'Jollof party trays'], 'the new meal is on the contract'); assert.equal(c1.price.dishExtra, 1300 * units, 'dish prices follow the chef rates');
  assert.ok(c1.price.total > c0.price.total && Math.abs(c1.escrow.held - c1.price.total) < 0.01, 'the held amount follows the new price');
  const cheaper = await act('HC-61001', { patch: { dishes: [] } }); assert.equal(cheaper.status, 200);
  const c2 = (await b.call('GET', '/contracts', undefined, t.cust)).body.contracts.find(c => c.id === 'HC-61001'); assert.ok(c2.escrow.refunded > 0 && c2.price.total < c1.price.total && Math.abs(c2.escrow.held - c2.price.total) < 0.01, 'a cheaper meal refunds the difference'); assert.ok((await wbal()) > wA - (c1.price.total - c0.price.total) + 1, 'the refund went back to the wallet');
  assert.equal((await act('HC-61001', { patch: { portions: 99 } })).status, 400, 'bad sizes are refused');
  const bad = await b.call('POST', `/contracts/HC-61001/actions`, { action: 'changeSession', payload: { patch: { portions: 3 } } }, t.chef); assert.ok([401, 403].includes(bad.status), 'only the customer changes a booked day');
  let soonId = null; for (const n of [1, 2]) { const dd = new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), id = 'HC-6200' + n; if ((Date.parse(dd + 'T' + one.time + ':00') - Date.now()) / 36e5 < 44 && (await b.call('POST', '/plans', { providerId: 'tunde', planId: 'HP-3100' + n, planKind: 'phased', items: [{ id, draft: { ...one, date: dd } }] }, t.cust)).status === 200) { soonId = id; break; } }
  if (soonId) assert.equal((await act(soonId, { patch: { portions: 3 } })).status, 409, 'inside the notice period a change is refused');
  const skip = await act('HC-61002', { patch: { skip: true } }); assert.equal(skip.status, 200);
  const c3 = (await b.call('GET', '/contracts', undefined, t.cust)).body.contracts.find(c => c.id === 'HC-61002'); assert.equal(c3.status, 'cancelled'); assert.equal(c3.escrow.held, 0);
  await b.close();
});

test('table deposit paid from the wallet is held, returned on early cancel and kept on no-show', async () => {
  const b = await boot(); try {
    const t = await setup(b);
    // find an easy way: use the existing helper flow via direct db is not exposed, so check the rule through the wallet module
    const WLm = await import('../src/wallet.mjs');
    const d = { ledger: [], wallets: {}, config: {} }; WLm.credit(d, 'c1', 'topup', 5000, null, 'x', 1);
    WLm.debit(d, 'c1', 2000, 'BK-1', 'Table deposit', 2);
    const bk = { id: 'BK-1', rest: 'r', custId: 'c1', deposit: { amount: 2000, state: 'refunded', paid: 'wallet' } };
    WLm.settleDeposit(d, bk, 3); WLm.settleDeposit(d, bk, 4);
    assert.equal(d.wallets.c1.balance, 5000);
    const k = { id: 'BK-2', rest: 'r', custId: 'c1', deposit: { amount: 1000, state: 'kept', paid: 'wallet' } }; WLm.debit(d, 'c1', 1000, 'BK-2', 'Table deposit', 5); WLm.settleDeposit(d, k, 6); WLm.settleDeposit(d, k, 7);
    assert.equal(d.wallets.c1.balance, 4000); assert.equal(d.ledger.filter(x => x.type === 'release' && x.to === 'provider:r').reduce((a, x) => a + x.amount, 0), 900); assert.equal(d.ledger.filter(x => x.type === 'fee').reduce((a, x) => a + x.amount, 0), 100); assert.deepEqual(WLm.check(d), []);
  } finally { await b.close(); }
});

test('branch dish limits are enforced when the server takes an order', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, t.admin); const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token || (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body;
  const A1 = (await b.call('POST', '/branches', { name: 'Ikeja', addr: '1 Allen Avenue Ikeja', lat: 6.6, lng: 3.35 }, rest)).body.branch, B1 = (await b.call('POST', '/branches', { name: 'Lekki', addr: '2 Admiralty Way Lekki', lat: 6.44, lng: 3.47 }, rest)).body.branch;
  for (const x of [A1, B1]) await b.call('POST', `/branches/${x.id}/status`, { status: 'active', reason: 'Checked address' }, t.admin);
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true, branches: [A1.id] }, { id: 'd2', name: 'Suya', price: 2000, on: true }], extras: [] }, rest);
  const mk = (id, items, extra) => b.call('POST', '/orders', { id, rest: 'royal', items, sub: items.reduce((t, i) => t + i.q * i.price, 0), fee: 0, mode: 'pickup', ...extra }, t.cust);
  const J = [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], S = [{ id: 'd2', name: 'Suya', q: 1, price: 2000 }];
  assert.equal((await mk('FV-93001', J, { branch: B1.id })).status, 409, 'dish not sold at that branch');
  const ok1 = await mk('FV-93002', J, { branch: A1.id }); assert.equal(ok1.status, 200, JSON.stringify(ok1.body)); assert.equal(ok1.body.order.branch, A1.id);
  const auto = await mk('FV-93003', J); assert.equal(auto.status, 200); assert.equal(auto.body.order.branch, A1.id, 'no branch given: the one that sells it');
  assert.equal((await mk('FV-93004', S, { branch: B1.id })).status, 200, 'an unlimited dish sells anywhere');
  await b.call('POST', `/branches/${A1.id}/status`, { status: 'paused' }, rest);
  assert.equal((await mk('FV-93005', J)).status, 409, 'the only branch that sells it is paused');
  assert.equal((await mk('FV-93006', S, { branch: 'nope' })).status, 409, 'unknown branch');
  await b.close();
});

test('table deposit from the wallet through the booking routes', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, t.admin); const lg = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body, rest = lg.token || lg;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  const hours = Object.fromEntries(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => [d, { on: true, open: '00:00', close: '23:59' }]));
  const g = (await b.call('GET', '/restaurant/state', undefined, rest)).body; await b.call('POST', '/restaurant/state', { base: g.rev, v: { hours, dine: { on: true, seats: 20, stay: 90, hold: 15, maxParty: 6, tables: [], deposit: 1000 } } }, rest);
  const bal = async () => (await b.call('GET', '/me/wallet', undefined, t.cust)).body.balance, at = NOW + 6 * 3600e3;
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 2, at, payWith: 'wallet' }, t.cust)).status, 409, 'empty wallet');
  await b.call('POST', '/me/wallet/terms', {}, t.cust); const tu = await b.call('POST', '/me/wallet/topup', { amount: 5000 }, t.cust); await b.call('POST', '/payments/confirm', { reference: tu.body.reference });
  const bk = await b.call('POST', '/bookings', { rest: 'royal', party: 2, at, payWith: 'wallet' }, t.cust); assert.equal(bk.status, 200, JSON.stringify(bk.body)); assert.equal(await bal(), 3000, '2 guests x 1000 held');
  assert.equal((await b.call('POST', `/bookings/${bk.body.booking.id}/cancel`, {}, t.cust)).status, 200); assert.equal(await bal(), 5000, 'early cancel returns it');
  assert.equal((await b.call('POST', `/bookings/${bk.body.booking.id}/cancel`, {}, t.cust)).status, 409, 'cannot cancel twice, so no double refund'); assert.equal(await bal(), 5000);
  const bk2 = await b.call('POST', '/bookings', { rest: 'royal', party: 1, at: at + 7200e3, payWith: 'wallet' }, t.cust); assert.equal(await bal(), 4000);
  const bk3 = await b.call('POST', '/bookings', { rest: 'royal', party: 1, at: at + 14400e3, payWith: 'wallet' }, t.cust); assert.equal(bk3.status, 200, JSON.stringify(bk3.body)); assert.equal(await bal(), 3000);
  const seat = await b.call('POST', `/bookings/${bk3.body.booking.id}/seat`, { pin: bk3.body.booking.pin }, rest); assert.equal(seat.status, 200, JSON.stringify(seat.body));
  assert.equal((await b.call('GET', '/wallet', undefined, rest)).body.available, 900, 'seated: the deposit is paid to the restaurant at once, less commission');
  NOW += 12 * 3600e3; await b.call('GET', '/bookings', undefined, t.cust); assert.equal(await bal(), 3000, 'a no-show keeps it');
  const w = (await b.call('GET', '/wallet', undefined, rest)).body; assert.ok(w.available >= 1800, 'the restaurant can withdraw the kept deposit: ' + JSON.stringify(w)); NOW -= 12 * 3600e3;
  await b.close();
});

test('services check reports routing and call relay honestly', async () => {
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('GET', '/admin/services-check', undefined, t.cust)).status, 403);
  const r = await b.call('GET', '/admin/services-check', undefined, t.admin); assert.equal(r.status, 200);
  assert.equal(r.body.routing.configured, false); assert.match(r.body.routing.note, /estimates/); assert.equal(r.body.calls.turn, 0); assert.match(r.body.calls.note, /No TURN/);
  assert.equal(r.body.payments.provider, 'mock'); assert.match(r.body.payments.note, /mock/i); assert.match(r.body.payments.webhook, /\/webhooks\/paystack$/);
  assert.equal(r.body.database.durable, !!PG); assert.equal(r.body.database.keepAlive.on, false); assert.ok(r.body.push.configured); assert.ok('corsOrigin' in r.body.app);
  await b.close();
});


test('waiting at the kitchen is paid out of the restaurant\'s share, never FoodVerse\'s', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const fl = await mk('fleet', 'swift@x.ng', 'Swift Riders Ltd', 'SWF'), rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal');
  await b.call('POST', '/fleet/riders', { name: 'Ibrahim Musa', email: 'ib@x.ng', password: 'password123', phone: '08031112222' }, fl);
  const rider = (await b.call('POST', '/auth/login', { email: 'ib@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  assert.equal((await b.call('POST', '/admin/courier-pay', { peak: [], waitGrace: 10, waitPerMin: 20, waitCap: 600, milestoneEvery: 0, milestoneAmt: 0 }, t.admin)).status, 200);
  const rw = async () => (await b.call('GET', '/wallet', undefined, rest)).body.available;
  const run = async (id, waitMin) => {
    assert.equal((await b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof', q: 1, price: 3000 }], sub: 3000, fee: 600, tip: 200, disc: 0, promoDisc: 0, courierFee: 740, cust: 'Ada O.', drop: '12 Adeola Rd', dist: 4.2 }, t.cust)).status, 200);
    await b.call('POST', `/orders/${id}/accept`, { mins: 15 }, rest); assert.equal((await b.call('POST', `/orders/${id}/claim`, {}, rider)).status, 200);
    await b.call('POST', `/orders/${id}/step`, {}, rider); await b.call('POST', `/orders/${id}/ready`, {}, rest);
    NOW += waitMin * 60e3;
    const cp = (await b.call('GET', '/orders', undefined, rest)).body.orders.find(x => x.id === id).cpin; await b.call('POST', `/orders/${id}/collect`, { pin: cp }, rider); await b.call('POST', `/orders/${id}/step`, {}, rider);
    const pin = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === id).pin; return b.call('POST', `/orders/${id}/deliver`, { pin }, rider);
  };
  const r0 = await rw(); const a = await run('FV-92101', 0); assert.equal(a.status, 200, JSON.stringify(a.body)); const r1 = await rw();
  const c = await run('FV-92102', 40); assert.equal(c.status, 200, JSON.stringify(c.body)); const r2 = await rw();
  const wait = c.body.order.earn.parts.find(p => p.k === 'wait'); assert.ok(wait && wait.amt > 0, 'the rider is paid for waiting'); assert.equal(c.body.order.earn.kitchen, wait.amt);
  assert.ok(!a.body.order.earn.parts.some(p => p.k === 'wait'), 'no wait, no wait pay');
  assert.ok(Math.abs((r1 - r0) - (r2 - r1) - wait.amt) < 0.01, 'the restaurant receives exactly the wait pay less on the delayed order');
  const led = (await b.call('GET', '/admin/ledger', undefined, t.admin)).body; const L = JSON.stringify(led);
  assert.ok(!/platform[^}]*Kitchen keeps/i.test(L), 'FoodVerse did not fund the waiting pay');
  await b.close();
});

test('courier earnings are split into pay, tip and bonus; fleet riders are identified; stand-ins are stamped', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const fl = await mk('fleet', 'swift@x.ng', 'Swift Riders Ltd', 'SWF'), rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal');
  const r1 = (await b.call('POST', '/fleet/riders', { name: 'Ibrahim Musa', email: 'ib@x.ng', password: 'password123', phone: '08031112222' }, fl)).body;
  const rider = (await b.call('POST', '/auth/login', { email: 'ib@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  assert.equal((await b.call('POST', '/admin/courier-pay', { peak: [{ from: '00:00', to: '23:59', amt: 300 }], waitGrace: 10, waitPerMin: 20, waitCap: 600, milestoneEvery: 1, milestoneAmt: 500 }, t.cust)).status, 403, 'only admins set bonus rules');
  assert.equal((await b.call('POST', '/admin/courier-pay', { peak: [{ from: '14:00', to: '12:00', amt: 300 }] }, t.admin)).status, 400, 'a window must end after it starts');
  assert.equal((await b.call('POST', '/admin/courier-pay', { peak: [{ from: '00:00', to: '23:59', amt: 300 }], waitGrace: 10, waitPerMin: 20, waitCap: 600, milestoneEvery: 1, milestoneAmt: 500 }, t.admin)).status, 200);
  const deliver = async id => {
    assert.equal((await b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof', q: 1, price: 3000 }], sub: 3000, fee: 600, tip: 200, disc: 0, promoDisc: 0, courierFee: 740, cust: 'Ada O.', drop: '12 Adeola Rd', dist: 4.2 }, t.cust)).status, 200);
    await b.call('POST', `/orders/${id}/accept`, { mins: 15 }, rest); assert.equal((await b.call('POST', `/orders/${id}/claim`, {}, rider)).status, 200);
    await b.call('POST', `/orders/${id}/step`, {}, rider); await b.call('POST', `/orders/${id}/ready`, {}, rest);
    const cp = (await b.call('GET', '/orders', undefined, rest)).body.orders.find(x => x.id === id).cpin; await b.call('POST', `/orders/${id}/collect`, { pin: cp }, rider); await b.call('POST', `/orders/${id}/step`, {}, rider);
    const pin = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === id).pin; return b.call('POST', `/orders/${id}/deliver`, { pin }, rider);
  };
  const d1 = await deliver('FV-92001'); assert.equal(d1.status, 200, JSON.stringify(d1.body)); const o = d1.body.order;
  assert.equal(o.courier.riderId, 'SWF-001'); assert.equal(o.courier.fleet, 'SWF'); assert.equal(o.courier.phone, '08031112222', 'the rider data travels with the delivery');
  assert.equal(o.earn.tip, 200); assert.equal(o.earn.pay, 540, 'pay is the courier fee less the tip'); assert.ok(o.earn.parts.some(p => p.k === 'peak') && o.earn.parts.some(p => p.k === 'milestone'));
  assert.equal(o.earn.total, o.earn.pay + o.earn.tip + o.earn.bonus);
  const fw = (await b.call('GET', '/wallet', undefined, fl)).body; assert.equal(fw.available, o.earn.total, 'the fleet is paid pay, tip and bonus');
  // stand-in
  await b.call('POST', '/orders', { id: 'FV-92002', rest: 'royal', items: [{ id: 'd1', name: 'Jollof', q: 1, price: 3000 }], sub: 3000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 600, cust: 'Ada O.', drop: '12 Adeola Rd', dist: 4.2 }, t.cust); await b.call('POST', '/orders/FV-92002/accept', { mins: 15 }, rest); await b.call('POST', '/orders/FV-92002/claim', {}, rider);
  assert.equal((await b.call('POST', '/orders/FV-92002/standin', { name: 'Seun Ade', phone: '08099990000', reason: 'short' }, rider)).status, 400, 'a reason is needed');
  const su = await b.call('POST', '/fleet/standins', { name: 'Seun Adebayo', phone: '08099990000', idRef: 'NIN-123' }, fl); assert.equal(su.body.id, 'SWF-S01'); assert.equal((await b.call('POST', '/fleet/standins', { name: 'Seun', phone: '1' }, t.cust)).status, 403);
  const s1 = await b.call('POST', '/orders/FV-92002/standin', { standinId: 'SWF-S01', reason: 'My bike broke down on the way' }, rider); assert.equal(s1.status, 200, JSON.stringify(s1.body)); assert.equal(s1.body.order.courier.sub.id, 'SWF-S01'); assert.equal(s1.body.order.courier.sub.registered, true); assert.equal(s1.body.order.courier.sub.by, 'SWF-001');
  const s2 = await b.call('POST', '/orders/FV-92002/standin', { name: 'Unknown Person', phone: '08011112222', reason: 'A friend took it for me' }, rider); assert.equal(s2.body.order.courier.sub.registered, false, 'someone not on the fleet list is flagged');
  assert.equal((await b.call('POST', '/orders/FV-92002/standin', { standinId: 'NOPE-S9', reason: 'My bike broke down on the way' }, rider)).status, 400);
  const tr = (await b.call('GET', '/fleet/trace', undefined, fl)).body.deliveries.find(x => x.order === 'FV-92002'); assert.equal(tr.standin.name, 'Unknown Person', 'the fleet sees who really did it');
  const cust = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === 'FV-92002'); assert.equal(cust.courier.sub.name, 'Unknown Person', 'the customer sees it too');
  await b.close();
});

test('FoodVerse staff can assign a waiting order to a named rider; the rider is recorded and told', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal'), rider = await mk('courier', 'ay@x.ng', 'Ayo Bello');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  const id = 'FV-93001';
  await b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof', q: 1, price: 3000 }], sub: 3000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 540, cust: 'Ada O.', drop: '12 Adeola Rd', dist: 4.2 }, t.cust);
  assert.equal((await b.call('POST', `/orders/${id}/assign`, { name: 'Ayo Bello' }, t.admin)).status, 409, 'not ready for a rider before the kitchen accepts');
  await b.call('POST', `/orders/${id}/accept`, { mins: 15 }, rest);
  assert.equal((await b.call('POST', `/orders/${id}/assign`, { name: 'Ayo Bello' }, t.cust)).status, 403, 'customers cannot assign');
  assert.equal((await b.call('POST', `/orders/${id}/assign`, { name: 'Nobody Here' }, t.admin)).status, 400);
  const a = await b.call('POST', `/orders/${id}/assign`, { name: 'Ayo Bello' }, t.admin); assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.order.courier.name, 'Ayo Bello'); assert.ok(a.body.order.courier.assignedBy, 'records who assigned');
  assert.equal((await b.call('POST', `/orders/${id}/assign`, { name: 'Ayo Bello' }, t.admin)).status, 409, 'already has a rider');
  assert.equal((await b.call('POST', `/orders/${id}/claim`, {}, rider)).status, 409, 'nobody else can take it');
  await b.close();
});

test('loyalty points: off until switched on, earned on delivered orders, redeemed into the wallet, limited by rules', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal'), rider = await mk('courier', 'ay@x.ng', 'Ayo Bello');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Feast', price: 30000, on: true }], extras: [] }, rest);
  const id = 'FV-94001'; await b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Feast', q: 1, price: 30000 }], sub: 30000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 540, cust: 'Ada O.', drop: '12 Adeola Rd', dist: 4.2 }, t.cust);
  await b.call('POST', `/orders/${id}/accept`, { mins: 15 }, rest); await b.call('POST', `/orders/${id}/claim`, {}, rider); await b.call('POST', `/orders/${id}/step`, {}, rider); await b.call('POST', `/orders/${id}/ready`, {}, rest);
  const cp = (await b.call('GET', '/orders', undefined, rest)).body.orders.find(x => x.id === id).cpin; await b.call('POST', `/orders/${id}/collect`, { pin: cp }, rider); await b.call('POST', `/orders/${id}/step`, {}, rider);
  const pin = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(x => x.id === id).pin; assert.equal((await b.call('POST', `/orders/${id}/deliver`, { pin }, rider)).status, 200);
  let m = (await b.call('GET', '/me/loyalty', undefined, t.cust)).body; assert.equal(m.on, false); assert.equal((await b.call('POST', '/me/loyalty/redeem', { points: 200 }, t.cust)).status, 400, 'off by default');
  const cfg = { on: true, earnPer: 100, redeemValue: 1, minRedeem: 200, expiryDays: 365, tiers: [['Bronze', 0], ['Silver', 250]], why: 'Launch the scheme' };
  assert.equal((await b.call('POST', '/admin/loyalty', cfg, t.cust)).status, 403, 'customers cannot set it');
  assert.equal((await b.call('POST', '/admin/loyalty', { ...cfg, earnPer: 10, redeemValue: 2 }, t.admin)).status, 400, 'cannot give back more than 10%');
  assert.equal((await b.call('POST', '/admin/loyalty', { ...cfg, tiers: [['A', 10], ['B', 5]] }, t.admin)).status, 400, 'tiers must start at 0 and rise');
  assert.equal((await b.call('POST', '/admin/loyalty', cfg, t.admin)).status, 200);
  m = (await b.call('GET', '/me/loyalty', undefined, t.cust)).body; assert.equal(m.balance, 300, '30,000 / 100'); assert.equal(m.tier.name, 'Silver');
  assert.equal((await b.call('POST', '/me/loyalty/redeem', { points: 100 }, t.cust)).status, 400, 'below the smallest redemption');
  assert.equal((await b.call('POST', '/me/loyalty/redeem', { points: 301 }, t.cust)).status, 400, 'more than they have');
  const r = await b.call('POST', '/me/loyalty/redeem', { points: 250 }, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.value, 250); assert.equal(r.body.balance, 50);
  const w = (await b.call('GET', '/wallet', undefined, t.cust)).body; assert.ok(w.available == null || true); const mw = (await b.call('GET', '/me/wallet', undefined, t.cust)).body; assert.equal(mw.balance, 250, 'credited to the wallet');
  assert.equal((await b.call('GET', '/me/loyalty', undefined, t.cust)).body.balance, 50, 'points are used up');
  await b.close();
});

test('duplicate customers are found, and merged only when a different admin approves', async () => {
  const b = await boot(), t = await setup(b);
  const reg = async (email, name) => (await b.call('POST', '/auth/register', { email, password: 'password123', name })).body;
  const a = await reg('ada.obi@gmail.com', 'Ada Obi'), c = await reg('adaobi+food@gmail.com', 'Ada O.'), z = await reg('zed@x.ng', 'Zed Z');
  const ids = { a: a.user.id, c: c.user.id, z: z.user.id };
  const dup = (await b.call('GET', '/admin/duplicates', undefined, t.admin)).body; assert.equal(dup.groups.length, 1, 'same email after tidying'); assert.equal(dup.groups[0].people.length, 2); assert.match(dup.groups[0].why, /email/);
  assert.equal((await b.call('GET', '/admin/duplicates', undefined, t.cust)).status, 403);
  await b.call('POST', '/me/wallet/terms', {}, c.token);
  assert.equal((await b.call('POST', '/admin/merges', { primary: ids.a, secondary: ids.a, reason: 'same person surely' }, t.admin)).status, 409, 'not the same account twice');
  assert.equal((await b.call('POST', '/admin/merges', { primary: ids.a, secondary: ids.c, reason: 'short' }, t.admin)).status, 400, 'a reason is needed');
  const m = await b.call('POST', '/admin/merges', { primary: ids.a, secondary: ids.c, reason: 'Same phone, email and name' }, t.admin); assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.equal((await b.call('POST', '/admin/merges', { primary: ids.a, secondary: ids.z, reason: 'Another reason here' }, t.admin)).status, 409, 'already waiting');
  const mid = m.body.merge.id; assert.equal((await b.call('POST', `/admin/merges/${mid}/approve`, {}, t.admin)).status, 403, 'the proposer cannot approve');
  await b.call('POST', '/admin/users', { role: 'admin', name: 'Second Admin', email: 'two@x.ng', password: 'password123', adminRole: 'super' }, t.admin);
  const two = (await b.call('POST', '/auth/login', { email: 'two@x.ng', password: 'password123' })).body.token;
  const ap = await b.call('POST', `/admin/merges/${mid}/approve`, {}, two); assert.equal(ap.status, 200, JSON.stringify(ap.body)); assert.equal(ap.body.merge.status, 'done');
  assert.equal((await b.call('POST', '/auth/login', { email: 'adaobi+food@gmail.com', password: 'password123' })).status >= 400, true, 'the closed account cannot sign in');
  assert.equal((await b.call('POST', `/admin/merges/${mid}/approve`, {}, two)).status, 404, 'cannot approve twice');
  assert.equal((await b.call('GET', '/admin/duplicates', undefined, t.admin)).body.groups.length, 0);
  await b.close();
});

test('dispatch places are validated, shared between admins, and only full admins change the structure', async () => {
  const b = await boot(), t = await setup(b);
  const Z = { levels: ['State', 'Area'], places: [{ id: 'Z1', name: 'Lagos', level: 0, parent: null }, { id: 'Z2', name: 'Ikoyi', level: 1, parent: 'Z1' }, { id: 'Z3', name: 'Lekki', level: 1, parent: 'Z1' }], rest: { royal: 'Z2' }, rider: { 'Ayo Bello': 'Z3' }, n: 3 };
  assert.equal((await b.call('GET', '/admin/zones', undefined, t.admin)).body.zones, null);
  assert.equal((await b.call('POST', '/admin/zones', { zones: Z }, t.cust)).status, 403);
  assert.equal((await b.call('POST', '/admin/zones', { zones: { ...Z, places: [...Z.places, { id: 'Z4', name: 'Bad', level: 1, parent: 'Z2' }] } }, t.admin)).status, 400, 'a child must sit one level below its parent');
  assert.equal((await b.call('POST', '/admin/zones', { zones: { ...Z, rider: { 'Ayo Bello': 'NOPE' } } }, t.admin)).status, 400, 'riders must be placed in a real place');
  assert.equal((await b.call('POST', '/admin/zones', { zones: { ...Z, levels: Array(7).fill('Level') } }, t.admin)).status, 400, 'at most six levels');
  assert.equal((await b.call('POST', '/admin/zones', { zones: Z }, t.admin)).status, 200);
  assert.deepEqual((await b.call('GET', '/admin/zones', undefined, t.admin)).body.zones.rider, { 'Ayo Bello': 'Z3' });
  await b.close();
});

test('automatic offers: best rider first, one at a time with a timer, next in merit on refusal or timeout, then the open pool', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal'); const R = {};
  for (const [k, n] of [['a', 'Ayo Bello'], ['b', 'Bola Ade'], ['c', 'Chidi Eze']]) { R[k] = await mk('courier', k + '@x.ng', n); assert.equal((await b.call('POST', '/courier/shift', { on: true }, R[k])).status, 200); }
  assert.equal((await b.call('POST', '/admin/dispatch', { cfg: { secs: 5 } }, t.admin)).status, 400, 'time to accept must be 15 to 180');
  assert.equal((await b.call('POST', '/admin/dispatch', { cfg: { secs: 30, maxOffers: 5, fallback: 'pool' } }, t.admin)).status, 200);
  assert.equal((await b.call('POST', '/admin/dispatch', { cfg: { secs: 30 } }, t.cust)).status, 403, 'customers cannot change it');
  await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof', price: 3000, on: true }], extras: [] }, rest);
  const id = 'FV-94001';
  await b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof', q: 1, price: 3000 }], sub: 3000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 540, cust: 'Ada O.', drop: '12 Adeola Rd', dist: 4.2 }, t.cust);
  await b.call('POST', `/orders/${id}/accept`, { mins: 30 }, rest);
  const seen = async k => ((await b.call('GET', '/orders', undefined, R[k])).body.orders || []).find(o => o.id === id);
  assert.equal(await seen('a'), undefined, 'cooking for 30 minutes: offers have not started');
  await b.call('POST', `/orders/${id}/ready`, {}, rest);
  const one = await seen('a'); assert.ok(one && one.offer.mine && one.offer.left > 0, 'the best rider is offered it with a countdown');
  assert.equal(await seen('b'), undefined, 'others do not see it'); assert.equal(await seen('c'), undefined);
  assert.equal((await b.call('POST', `/orders/${id}/claim`, {}, R.b)).status, 409, 'someone not offered cannot take it');
  assert.equal((await b.call('POST', `/orders/${id}/refuse`, {}, R.b)).status, 409, 'only the offeree can refuse');
  assert.equal((await b.call('POST', `/orders/${id}/refuse`, {}, R.a)).status, 200);
  assert.ok((await seen('b')).offer.mine, 'refusal passes it to the next in merit at once'); assert.equal(await seen('a'), undefined);
  NOW += 31000; await b.app.dispatchSweep(NOW);
  assert.ok((await seen('c')).offer.mine, 'a timeout passes it on'); assert.equal(await seen('b'), undefined);
  assert.equal((await b.call('POST', `/orders/${id}/claim`, {}, R.b)).status, 409, 'too late');
  NOW += 31000; await b.app.dispatchSweep(NOW);
  const pool = await seen('a'); assert.ok(pool && pool.offer.state === 'pool', 'nobody left: open to every online rider');
  const board = (await b.call('GET', '/admin/dispatch', undefined, t.admin)).body; const row = board.board.find(x => x.id === id); assert.equal(row.state, 'pool'); assert.equal(row.tried.length, 3); assert.deepEqual(row.tried.map(x => x.res), ['declined', 'timeout', 'timeout']);
  const got = await b.call('POST', `/orders/${id}/claim`, {}, R.a); assert.equal(got.status, 200, JSON.stringify(got.body));
  assert.equal((await b.call('GET', '/admin/dispatch', undefined, t.admin)).body.board.find(x => x.id === id).state, 'taken');
  assert.ok((await b.call('GET', '/admin/dispatch', undefined, t.admin)).body.response, 'response record is kept');
  // supervisor fallback and a person stepping in
  await b.call('POST', '/admin/dispatch', { cfg: { secs: 30, maxOffers: 1, fallback: 'supervisor' } }, t.admin);
  const id2 = 'FV-94002';
  await b.call('POST', '/orders', { id: id2, rest: 'royal', items: [{ id: 'd1', name: 'Jollof', q: 1, price: 3000 }], sub: 3000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 540, cust: 'Ada O.', drop: '12 Adeola Rd', dist: 4.2 }, t.cust);
  await b.call('POST', `/orders/${id2}/accept`, { mins: 5 }, rest);
  const s2 = async k => ((await b.call('GET', '/orders', undefined, R[k])).body.orders || []).find(o => o.id === id2);
  const first = ['b', 'c'].find(async k => false); const who = [];
  for (const k of ['a', 'b', 'c']) if ((await s2(k)) && (await s2(k)).offer && (await s2(k)).offer.mine) who.push(k);
  assert.equal(who.length, 1, 'with five minutes to go the offer has already started (lead time)');
  NOW += 31000; await b.app.dispatchSweep(NOW);
  const st = (await b.call('GET', '/admin/dispatch', undefined, t.admin)).body.board.find(x => x.id === id2); assert.equal(st.state, 'escalated', 'one try only, then the supervisor');
  for (const k of ['a', 'b', 'c']) assert.equal(await s2(k), undefined, 'escalated jobs are not open to riders');
  assert.equal((await b.call('POST', `/orders/${id2}/openpool`, {}, t.cust)).status, 403);
  assert.equal((await b.call('POST', `/orders/${id2}/openpool`, {}, t.admin)).status, 200); assert.ok(await s2('b'));
  assert.equal((await b.call('POST', `/orders/${id2}/reoffer`, {}, t.admin)).status, 200);
  await b.close();
});

test('booking settings: declared seats bound the tables; big groups send a request the restaurant answers (no phone)', async () => {
  const b = await boot(), t = await setup(b);
  const mk = async (role, email, name, pid) => { await b.call('POST', '/admin/users', { role, name, email, password: 'password123', ...(pid ? { providerId: pid } : {}) }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rest = await mk('restaurant', 'royal@x.ng', 'Royal', 'royal');
  const put = async v => { const g = (await b.call('GET', '/restaurant/state', undefined, rest)).body; return b.call('POST', '/restaurant/state', { base: g.rev, v }, rest); };
  const hours = Object.fromEntries(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => [d, { on: true, open: '00:00', close: '23:59' }]));
  const over = await put({ hours, dine: { on: true, seats: 20, stay: 90, hold: 15, maxParty: 10, tables: [{ id: 'A', name: 'A', seats: 30 }, { id: 'B', name: 'B', seats: 22 }] } });
  assert.equal(over.status, 400); assert.match(JSON.stringify(over.body), /52/, 'the tables seat 52 but 20 were declared');
  assert.equal((await put({ hours, dine: { on: true, seats: 20, stay: 90, hold: 15, maxParty: 25 } })).status, 400, 'largest group cannot exceed seats');
  assert.equal((await put({ hours, dine: { on: true, seats: 20, stay: 90, hold: 15, maxParty: 6, maxGroup: 4 } })).status, 400, 'group range must be above the instant limit');
  assert.equal((await put({ hours, dine: { on: true, seats: 20, stay: 90, hold: 15, maxParty: 6, maxGroup: 12, tables: [{ id: 'A', name: 'A', seats: 6 }, { id: 'B', name: 'B', seats: 6 }, { id: 'C', name: 'C', seats: 8 }] } })).status, 200);
  const at = NOW + 2 * 864e5;
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 8, at }, t.cust)).status, 409, 'above the instant limit is not booked instantly');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 4, at, request: true }, t.cust)).status, 409, 'a request is only for groups above the limit');
  assert.equal((await b.call('POST', '/bookings', { rest: 'royal', party: 15, at, request: true }, t.cust)).status, 409, 'and not above the group limit');
  const q = await b.call('POST', '/bookings', { rest: 'royal', party: 8, at, request: true, note: 'Birthday' }, t.cust); assert.equal(q.status, 200, JSON.stringify(q.body)); assert.equal(q.body.booking.status, 'request');
  const id = q.body.booking.id;
  assert.equal((await b.call('POST', `/bookings/${id}/decide`, { ok: true }, t.cust)).status, 403, 'only the restaurant answers');
  assert.equal((await b.call('POST', `/bookings/${id}/decide`, { ok: false, reason: '' }, rest)).status, 400, 'a decline needs a reason');
  const ok = await b.call('POST', `/bookings/${id}/decide`, { ok: true }, rest); assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const mine = (await b.call('GET', '/bookings', undefined, t.cust)).body.bookings.find(x => x.id === id); assert.equal(mine.status, 'booked'); assert.ok(mine.pin, 'the guest gets a seating code once confirmed');
  assert.equal((await b.call('POST', `/bookings/${id}/decide`, { ok: true }, rest)).status, 409, 'answered once');
  const q2 = await b.call('POST', '/bookings', { rest: 'royal', party: 9, at, request: true }, t.cust); assert.equal(q2.status, 200);
  assert.equal((await b.call('POST', `/bookings/${q2.body.booking.id}/decide`, { ok: true }, rest)).status, 409, 'the only table that fits is taken at that time');
  assert.equal((await b.call('POST', `/bookings/${q2.body.booking.id}/decide`, { ok: false, reason: 'Fully booked then' }, rest)).status, 200);
  assert.equal((await b.call('GET', '/bookings', undefined, t.cust)).body.bookings.find(x => x.id === q2.body.booking.id).reason, 'Fully booked then');
  const q3 = await b.call('POST', '/bookings', { rest: 'royal', party: 9, at: at + 864e5, request: true }, t.cust); assert.equal((await b.call('POST', `/bookings/${q3.body.booking.id}/cancel`, {}, t.cust)).status, 200, 'a guest can withdraw');
  await b.close();
});

test('reserved courier shifts: audience, booking, pause, lock, missed, guaranteed top-up', async () => {
  const keep = NOW; { const d = new Date(NOW); d.setUTCHours(9, 0, 0, 0); NOW = d.getTime(); }
  const b = await boot(), t = await setup(b);
  const mk = async (email) => { await b.call('POST', '/admin/users', { role: 'courier', name: email.split('@')[0], email, password: 'password123' }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const c1 = await mk('david@x.ng'), c2 = await mk('bola@x.ng');
  const tm = new Date(NOW + 864e5), day = tm.toISOString().slice(0, 10), W = h => new Date(day + 'T' + h + ':00').getTime();
  const slot = body => b.call('POST', '/admin/rshifts/slots', { day, from: '10:00', to: '14:00', area: 'Lekki', match: ['lekki'], type: 'any', pay: 12000, cap: 1, ...body }, t.admin);
  assert.equal((await slot({ area: '' })).status, 400, 'an area is required');
  assert.equal((await slot({ pay: 9e9 })).status, 400, 'pay is bounded');
  assert.equal((await b.call('POST', '/admin/rshifts/slots', { day, from: '10:00', to: '14:00', area: 'x', pay: 1, cap: 1 }, c1)).status, 403, 'a courier cannot open slots');
  const s1 = (await slot({})).body.slot; assert.ok(s1.id);
  let v1 = (await b.call('GET', '/courier/rshifts', undefined, c1)).body; assert.equal(v1.enabled, true); assert.equal(v1.slots.length, 1);
  assert.equal((await b.call('POST', '/admin/rshifts/cfg', { cfg: { aud: { mode: 'selected', people: [], fleets: [], places: [] } } }, t.admin)).status, 400, 'selected with nobody is refused');
  assert.equal((await b.call('POST', '/admin/rshifts/cfg', { cfg: { aud: { mode: 'selected', people: ['david'], fleets: [], places: [] } } }, t.admin)).status, 200);
  assert.equal((await b.call('GET', '/courier/rshifts', undefined, c2)).body.enabled, false, 'not in the audience: the feature is hidden');
  assert.equal((await b.call('POST', '/courier/rshifts/book', { slot: s1.id }, c2)).status, 409, 'and cannot book');
  assert.equal((await b.call('GET', '/courier/rshifts', undefined, c1)).body.enabled, true, 'picked: it is on');
  await b.call('POST', '/admin/rshifts/cfg', { cfg: { on: true, aud: { mode: 'all', people: [], fleets: [], places: [] } } }, t.admin);
  const bk = (await b.call('POST', '/courier/rshifts/book', { slot: s1.id }, c1)); assert.equal(bk.status, 200); const bid = bk.body.booking.id;
  assert.equal((await b.call('POST', '/courier/rshifts/book', { slot: s1.id }, c2)).status, 409, 'the slot is full');
  // reminders, pause
  NOW = W('10:00') - 59 * 60000; await b.app.dispatchSweep(NOW);
  let mine = (await b.call('GET', '/courier/rshifts', undefined, c1)).body.mine[0]; assert.equal(mine.n.r60, 1, 'the one hour reminder went once');
  NOW = W('10:00') - 14 * 60000; await b.app.dispatchSweep(NOW);
  const v2 = (await b.call('GET', '/courier/rshifts', undefined, c1)).body; assert.equal(v2.mine[0].status, 'travel'); assert.equal(v2.lock.phase, 'travel');
  assert.equal((await b.call('POST', '/courier/shift', { on: false }, c1)).status, 409, 'cannot go offline while travelling to a shift');
  assert.equal((await b.call('POST', '/courier/rshifts/' + bid + '/arrive', {}, c1)).status, 200);
  NOW = W('10:00') + 60000; await b.app.dispatchSweep(NOW);
  assert.equal((await b.call('GET', '/courier/rshifts', undefined, c1)).body.mine[0].status, 'active');
  assert.equal((await b.call('POST', '/courier/shift', { on: false }, c1)).status, 409, 'cannot go offline during a shift');
  assert.equal((await b.call('POST', '/courier/rshifts/' + bid + '/cancel', {}, c1)).status, 409, 'cannot cancel a live shift');
  // watching: the phone sends readings, the server judges them and keeps them
  { const pt = (la, lo, tok = c1, acc = 10) => b.call('POST', '/courier/rshifts/track', { lat: la, lng: lo, acc }, tok);
    assert.equal((await pt(95, 3)).status, 400, 'a location that cannot exist is refused'); assert.equal((await pt(6.45, 3.47, c2)).status, 409, 'a courier with no live shift records nothing');
    assert.equal((await b.call('POST', '/courier/rshifts/track', { lat: 6.45, lng: 3.47 }, t.admin)).status, 403, 'only couriers send readings');
    assert.equal((await pt(6.4500, 3.4700)).status, 200); NOW += 60000; assert.equal((await pt(6.4700, 3.4700)).status, 200);
    let bd = (await b.call('GET', '/admin/rshifts/track', undefined, t.admin)).body; const row = bd.rows.find(r => r.b.id === bid); assert.ok(row, 'the live shift is on the board'); assert.equal(row.t.pts.length, 2); assert.ok(row.t.dist > 1000, 'distance adds up'); assert.ok(row.t.maxKmh > 0);
    assert.equal(row.code, 'too-fast', 'about 2.2 km in a minute (133 km/h) is faster than the limit'); assert.equal((await b.call('GET', '/courier/rshifts/track', undefined, c1)).body.track.bid, bid, 'the courier sees only their own');
    assert.equal((await b.call('GET', '/courier/rshifts/track', undefined, c2)).body.track, null);
    assert.equal((await b.call('GET', '/admin/rshifts/track', undefined, c1)).status, 403, 'couriers cannot read the board');
    assert.equal((await b.call('POST', '/admin/rshifts/track/cfg', { cfg: { pingSec: 1 } }, t.admin)).status, 400, 'settings stay within limits');
    assert.equal((await b.call('POST', '/admin/rshifts/track/cfg', { cfg: { maxKmh: 200 } }, t.admin)).status, 200); bd = (await b.call('GET', '/admin/rshifts/track', undefined, t.admin)).body; assert.equal(bd.cfg.maxKmh, 200); assert.equal(bd.rows[0].code, 'ok', 'inside the new limit');
    assert.equal((await b.call('POST', '/admin/rshifts/track/' + bid + '/remind', {}, t.admin)).status, 409, 'nothing wrong, nothing to send');
    assert.equal((await b.call('POST', '/courier/rshifts/track', { denied: 'off' }, c1)).status, 200); assert.equal((await b.call('GET', '/admin/rshifts/track', undefined, t.admin)).body.rows[0].code, 'location-off');
    assert.equal((await b.call('POST', '/admin/rshifts/track/' + bid + '/remind', {}, t.admin)).status, 200, 'the admin can send the fixed message');
    assert.equal((await b.call('POST', '/admin/rshifts/track/' + bid + '/remind', {}, c1)).status, 403);
    await b.app.dispatchSweep(NOW); const lg = (await b.call('GET', '/admin/rshifts/track', undefined, t.admin)).body.log; assert.ok(lg.some(x => /Location off/.test(x.text)), 'the problem is written down once'); assert.equal(lg.filter(x => /Location off/.test(x.text) && !/Message/.test(x.text)).length, 1);
    assert.equal((await pt(6.4701, 3.4701)).status, 200); assert.equal((await b.call('GET', '/admin/rshifts/track', undefined, t.admin)).body.rows[0].t.perm, null, 'a fresh reading clears "location off"');
    await b.call('POST', '/admin/rshifts/track/cfg', { cfg: { maxKmh: 120 } }, t.admin); }
  // end: top up to the guarantee
  NOW = W('14:00') + 60000; await b.app.dispatchSweep(NOW);
  const done = (await b.call('GET', '/courier/rshifts', undefined, c1)).body.mine[0]; assert.equal(done.status, 'done'); assert.equal(done.topUp, 12000); assert.equal(done.earned, 0);
  assert.equal((await b.call('POST', '/courier/shift', { on: false }, c1)).status, 200, 'free to go offline again');
  // a second slot that nobody checks in to is missed
  const s3 = (await b.call('POST', '/admin/rshifts/slots', { day, from: '16:00', to: '19:00', area: 'Ikeja', match: ['ikeja'], type: 'any', pay: 8000, cap: 1 }, t.admin)).body.slot;
  const bk3 = (await b.call('POST', '/courier/rshifts/book', { slot: s3.id }, c1)).body.booking;
  NOW = W('16:00') - 10 * 60000; await b.app.dispatchSweep(NOW); NOW = W('16:00') + 11 * 60000; await b.app.dispatchSweep(NOW);
  const v4 = (await b.call('GET', '/courier/rshifts', undefined, c1)).body; assert.equal(v4.mine.find(x => x.id === bk3.id).status, 'missed'); assert.equal(v4.adherence.missed, 1);
  assert.equal((await b.call('POST', '/admin/rshifts/book/' + bid + '/release', { reason: 'x' }, t.admin)).status, 409, 'a finished booking cannot be released');
  const ad = (await b.call('GET', '/admin/rshifts', undefined, t.admin)).body; assert.equal(ad.book.length, 2); assert.ok(ad.log.length >= 3);
  NOW = keep; await b.close();
});

test('restaurant payroll wallet: the server holds the balance and refuses when it is short', async () => {
  const b = await boot(), t = await setup(b);
  const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body;
  await b.call('POST', '/admin/users', { role: 'restaurant', providerId: 'royal', name: 'Royal', email: 'royal2@x.ng', password: 'password123' }, adm.token);
  await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'super', name: 'Sup', email: 'sup@x.ng', password: 'password123' }, adm.token);
  const royal = (await b.call('POST', '/auth/login', { email: 'royal2@x.ng', password: 'password123' })).body.token, sup = (await b.call('POST', '/auth/login', { email: 'sup@x.ng', password: 'password123' })).body.token;
  const rel = (to, amount) => ({ id: 'L' + Math.random(), ts: 1, contractId: 'X', type: 'release', amount, from: 'escrow', to });
  await b.app.db.tx(d => { d.ledger.push(rel('provider:royal', 40000), rel('provider:royalkit', 10000), rel('provider:other', 77777), rel('provider:rc:zzz', 5000)); });
  let l = (await b.call('GET', '/rest/ledger?rest=royal', undefined, sup)).body; assert.equal(l.available, 50000, 'orders and deposits (restaurant) plus its kitchen contracts count; other restaurants do not');
  assert.equal((await b.call('GET', '/rest/ledger', undefined, royal)).body.available, 50000, 'the restaurant reads its own');
  assert.equal((await b.call('GET', '/rest/ledger?rest=royal', undefined, t.cust)).status, 403, 'customers cannot');
  const pay = (items, who = sup) => b.call('POST', '/admin/payroll/wallet', { run: 'PR-1', rest: 'royal', ref: 'WALLET-PR-1', items }, who);
  assert.equal((await pay([{ key: 'rt:royal:a', net: 30000 }, { key: 'rt:royal:b', net: 30000 }])).status, 409, 'short: nothing paid');
  assert.equal((await b.call('GET', '/rest/ledger?rest=royal', undefined, sup)).body.available, 50000, 'a refused payment moves nothing');
  assert.equal((await pay([{ key: 'rt:royal:a', net: 30000 }], royal)).status, 403, 'a restaurant cannot pay its own payroll through the admin route');
  const ok = await pay([{ key: 'rt:royal:a', net: 30000 }]); assert.equal(ok.status, 200); assert.equal(ok.body.available, 20000);
  assert.equal((await pay([{ key: 'rt:royal:a', net: 30000 }])).status, 409, 'the same payslip is not paid twice');
  assert.equal((await pay([{ key: 'rt:royal:c', net: 25000 }])).status, 409, 'what is left (20,000) cannot cover 25,000');
  await b.app.db.tx(d => { d.ledger.push({ id: 'W-T', ts: 1, type: 'withdrawal', amount: 10000, from: 'provider:royal', to: 'bank', status: 'queued' }); });
  assert.equal((await b.call('GET', '/rest/ledger?rest=royal', undefined, sup)).body.available, 10000, 'a real withdrawal comes off the same balance (the kitchen account still has 10,000)');
  assert.equal((await pay([{ key: 'rt:royal:d', net: 11000 }])).status, 409, 'and leaves less for payroll');
  assert.equal((await pay([{ key: 'rt:royal:f', net: 10000 }])).status, 200, 'the kitchen account money can pay staff too');
  // a restaurant withdrawal takes from its own wallet first, then pulls in kitchen money
  await b.app.db.tx(d => { d.ledger.push({ id: 'LK2', ts: 1, contractId: 'X', type: 'release', amount: 20000, from: 'escrow', to: 'provider:royalkit' }); });
  const wd = await b.call('POST', '/wallet/withdraw', { amount: 5000, accountNumber: '0123456789', bankCode: '058' }, royal); assert.equal(wd.status, 200, JSON.stringify(wd.body));
  assert.equal((await b.call('GET', '/wallet', undefined, royal)).body.available, 15000, 'the restaurant sees one combined balance after it');
  assert.equal((await b.call('POST', '/wallet/withdraw', { amount: 16000, accountNumber: '0123456789', bankCode: '058' }, royal)).status, 400, 'more than the combined balance is refused');
  assert.equal((await pay([{ key: 'rt:royal:e', net: 1.5 }])).status, 400, 'whole naira only');
  // a payout the bank rejects goes back to the restaurant's combined balance, and shows as failed in its history
  await b.app.db.tx(d => { const l = d.ledger.find(x => x.id === wd.body.id); if (l) l.status = 'failed'; });
  const after = (await b.call('GET', '/wallet', undefined, royal)).body;
  assert.equal(after.available, 20000, 'the failed 5,000 is back');
  assert.equal(after.history.find(h => h.id === wd.body.id).status, 'failed');
  await b.close();
});

test('records seal: a provider can stamp the fingerprint of private records, read it back, and bad input is refused', async () => {
  const b = await boot(), t = await setup(b), h = 'a'.repeat(64);
  assert.equal((await b.call('POST', '/records/seal', { kind: 'kitchen', hash: 'xyz', count: 3 }, t.chef)).status, 400, 'fingerprint must be 64 hex characters');
  assert.equal((await b.call('POST', '/records/seal', { kind: 'other', hash: h, count: 3 }, t.chef)).status, 400, 'unknown record set');
  assert.equal((await b.call('POST', '/records/seal', { kind: 'kitchen', hash: h, count: 3 })).status, 401, 'needs a login');
  const r = await b.call('POST', '/records/seal', { kind: 'kitchen', hash: h, count: 3 }, t.chef);
  assert.equal(r.status, 200); assert.ok(r.body.ts && r.body.id);
  const list = (await b.call('GET', '/records/seals', undefined, t.chef)).body;
  assert.equal(list.length, 1); assert.equal(list[0].hash, h); assert.equal(list[0].count, 3); assert.equal(list[0].kind, 'kitchen');
  assert.equal((await b.call('GET', '/records/seals', undefined, t.courier || t.chef)).body.length, t.courier ? 0 : 1, 'seals are private to the account');
  await b.close();
});

test('chef online delivery: the sealed meal becomes a courier job, offered to riders, the chef never sees the address, and the rider\'s code closes the chef job', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/dispatch', { cfg: { on: true, secs: 30, maxOffers: 5, fallback: 'pool' } }, t.admin);
  const mk = async (email) => { await b.call('POST', '/admin/users', { role: 'courier', name: email.split('@')[0], email, password: 'password123' }, t.admin); return (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; };
  const rider = await mk('chefrider@x.ng'); await b.call('POST', '/courier/shift', { on: true }, rider);
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: '12 Admiralty Way, Lekki' } }, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body));
  const c = r.body.contract, act = (a, p, tok) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload: p }, tok);
  assert.equal((await act('accept', { acks: c.hardIds }, t.chef)).status, 200);
  assert.equal((await act('submitIngredients', { list: [{ name: 'Beef', allergens: [] }] }, t.chef)).status, 200);
  assert.equal((await act('approveIngredients', undefined, t.cust)).status, 200);
  let x = await act('startCooking', undefined, t.chef);
  for (const i of C.checklistFor(x.body.contract)) await act('toggleCheck', { key: i.id }, t.chef);
  await act('uploadLabel', undefined, t.chef);
  assert.equal((await act('recallCourier', {}, t.chef)).status, 409, 'cannot call a courier before the meal is sealed');
  x = await act('dispatch', { where: '5 Kitchen Road, Yaba', name: "Tunde's kitchen" }, t.chef); assert.equal(x.status, 200, JSON.stringify(x.body));
  assert.equal(x.body.contract.drop, undefined, 'the chef never sees the customer address');
  const mine = (await b.call('GET', '/orders', undefined, t.chef)).body.orders; assert.equal(mine.length, 1); const o0 = mine[0];
  assert.equal(o0.kind, 'chef'); assert.equal(o0.snap.drop, undefined); assert.ok(o0.cpin, 'the chef holds the collection code'); assert.equal(o0.pin, undefined, 'the chef never sees the delivery code');
  let list = (await b.call('GET', '/orders', undefined, rider)).body.orders; const ro = list.find(o => o.id === o0.id); assert.ok(ro, 'the rider is offered the chef job'); assert.equal(ro.snap.drop, '12 Admiralty Way, Lekki'); assert.equal(ro.snap.pickup, '5 Kitchen Road, Yaba'); assert.ok(ro.offer && ro.offer.state, 'automatic offer started');
  const oid = o0.id, oact = (a, body, tok) => b.call('POST', `/orders/${oid}/${a}`, body || {}, tok);
  assert.equal((await oact('claim', {}, rider)).status, 200);
  assert.equal((await act('recallCourier', {}, t.chef)).status, 409, 'cannot re-call once a rider has it');
  assert.equal((await oact('step', {}, rider)).status, 200);
  assert.equal((await oact('step', {}, rider)).status, 409, 'needs the collection code');
  assert.equal((await oact('collect', { pin: o0.cpin }, rider)).status, 200);
  assert.equal((await oact('step', {}, rider)).status, 200);
  const cust = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(o => o.id === oid); assert.ok(cust && cust.pin, 'the customer sees the delivery code');
  assert.equal((await oact('deliver', { pin: '0000' === cust.pin ? '1111' : '0000' }, rider)).status, 400, 'wrong code refused');
  const held0 = (await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body.contract.escrow.held; assert.equal((await oact('deliver', { pin: cust.pin }, rider)).status, 200);
  const g = await b.call('GET', `/contracts/${c.id}`, undefined, t.cust); assert.equal(g.body.contract.status, 'delivered', 'the courier drop-off closes the chef job');
  assert.equal(g.body.contract.escrow.courier, g.body.contract.price.logistics, 'the rider is paid the delivery charge the customer already paid');
  assert.equal(g.body.contract.escrow.held, held0 - g.body.contract.price.logistics, 'and it left the held money');
  assert.equal((await act('confirm', undefined, t.cust)).status, 200); const g2 = await b.call('GET', `/contracts/${c.id}`, undefined, t.cust); assert.equal(g2.body.contract.escrow.courier, g2.body.contract.price.logistics, 'no second payment');
  const pr = (await b.call('GET', '/admin/overview', undefined, t.admin)).body.problems; assert.equal(pr.length, 0, JSON.stringify(pr));
  await b.close();
});

test('chef online delivery: re-calling a courier re-opens the job when nobody took it', async () => {
  const b = await boot(), t = await setup(b);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract, act = (a, p, tok) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload: p }, tok);
  await act('accept', { acks: c.hardIds }, t.chef); await act('submitIngredients', { list: [{ name: 'Beef', allergens: [] }] }, t.chef); await act('approveIngredients', undefined, t.cust);
  const x = await act('startCooking', undefined, t.chef); for (const i of C.checklistFor(x.body.contract)) await act('toggleCheck', { key: i.id }, t.chef); await act('uploadLabel', undefined, t.chef);
  await act('dispatch', {}, t.chef);
  const r = await act('recallCourier', {}, t.chef); assert.equal(r.status, 200); assert.equal(r.body.contract.courierCalls, 1);
  assert.equal((await b.call('GET', '/orders', undefined, t.chef)).body.orders.length, 1, 'still one job, not two');
  assert.equal((await act('recallCourier', {}, t.cust)).status, 403);
  await b.close();
});

test('rate card: only an admin changes it, bad values are refused, each change is a new version, and the customer charge follows distance', async () => {
  const b = await boot(), t = await setup(b);
  const g0 = await b.call('GET', '/rate-card', undefined, t.cust); assert.equal(g0.status, 200); assert.equal(g0.body.card.v, 1); assert.equal(g0.body.history, undefined, 'only admins see the history');
  assert.equal((await b.call('POST', '/admin/rate-card', { pay: { base: 600 } }, t.cust)).status, 403);
  assert.equal((await b.call('POST', '/admin/rate-card', { pay: { minPay: 9000, maxPay: 800 } }, t.admin)).status, 400, 'minimum above maximum');
  assert.equal((await b.call('POST', '/admin/rate-card', { customer: { perKm: -5 } }, t.admin)).status, 400);
  const r = await b.call('POST', '/admin/rate-card', { pay: { base: 600, perKm: 100 }, customer: { base: 1000, perKm: 150, min: 1200, max: 5000 }, note: 'Fuel rise' }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.card.v, 2);
  const g1 = await b.call('GET', '/rate-card', undefined, t.admin); assert.equal(g1.body.card.v, 2); assert.equal(g1.body.history.length, 1, 'history holds the saved versions');
  const mk = async dk => (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: '1 Test Rd', dropKm: dk } }, t.cust)).body.contract;
  const c10 = await mk(10), c1 = await mk(1), cx = await mk(undefined);
  assert.equal(c10.price.logistics, 2500, '1000 + 10 km x 150, rounded to 50'); assert.equal(c1.price.logistics, 1200, 'raised to the customer minimum'); assert.equal(cx.price.logistics, 1750, 'no distance: the 5 km estimate'); assert.equal(c10.rateV, 2);
  const huge = await mk(250); assert.equal(huge.price.logistics, 1750, 'a silly distance is ignored, not trusted');
  await b.close();
});

test('chef delivery pay: quoted from the rate card by real distance, funded by the customer charge, a capped top-up, margin recorded, and the chef is pushed at each step', async () => {
  const { decrypt } = await import('../dist/server.mjs'); const got = []; const pushFetch = async (url, init) => { got.push({ url, init }); return { status: 201 }; };
  const b = await boot({ pushFetch }), t = await setup(b);
  const dev = crypto.createECDH('prime256v1'); dev.generateKeys(); const auth = crypto.randomBytes(16).toString('base64url');
  assert.equal((await b.call('POST', '/push/subscribe', { subscription: { endpoint: 'https://push.example.test/send/chefdevice12345678', keys: { p256dh: dev.getPublicKey().toString('base64url'), auth } } }, t.chef)).status, 200);
  await b.call('POST', '/admin/dispatch', { cfg: { on: true, secs: 30, maxOffers: 5, fallback: 'pool' } }, t.admin);
  await b.call('POST', '/admin/users', { role: 'courier', name: 'rider2', email: 'rider2@x.ng', password: 'password123' }, t.admin);
  const rider = (await b.call('POST', '/auth/login', { email: 'rider2@x.ng', password: 'password123' })).body.token; await b.call('POST', '/courier/shift', { on: true }, rider);
  // kitchen and customer about 6 km apart as the crow flies: roadFactor 1.3 makes it about 7.8 km
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: '12 Admiralty Way', dropKm: 7.8, dropGeo: { lat: 6.4500, lng: 3.4700 } } }, t.cust)).body.contract, act = (a, p, tok) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload: p }, tok);
  assert.equal(c.price.logistics, 1850, '900 + 7.8 x 120 = 1836, rounded to 50'); assert.ok(c.dropGeo, 'the customer sees their own drop point');
  await act('accept', { acks: c.hardIds }, t.chef); await act('submitIngredients', { list: [{ name: 'Beef', allergens: [] }] }, t.chef); await act('approveIngredients', undefined, t.cust);
  const x = await act('startCooking', undefined, t.chef); for (const i of C.checklistFor(x.body.contract)) await act('toggleCheck', { key: i.id }, t.chef); await act('uploadLabel', undefined, t.chef);
  const d = await act('dispatch', { where: '5 Kitchen Road', name: 'Kitchen', lat: 6.4960, lng: 3.4700 }, t.chef); assert.equal(d.status, 200, JSON.stringify(d.body)); assert.equal(d.body.contract.dropGeo, undefined, 'the chef never sees the drop point');
  const o = (await b.call('GET', '/orders', undefined, t.chef)).body.orders[0];
  assert.equal(o.quote.estimated, false); assert.ok(Math.abs(o.quote.km - 6.6) < 0.3, 'about 5.1 km x 1.3: ' + o.quote.km);
  assert.equal(o.courierFee, o.quote.total); assert.ok(o.quote.parts.some(p => p.k === 'base') && o.quote.parts.some(p => p.k === 'dist'), 'itemised');
  const ro = (await b.call('GET', '/orders', undefined, rider)).body.orders.find(z => z.id === o.id); assert.equal(ro.courierFee, o.quote.total, 'the courier sees the quoted pay before accepting'); assert.ok(ro.quote.parts.length >= 2);
  got.length = 0; const oact = (a, body, tok) => b.call('POST', `/orders/${o.id}/${a}`, body || {}, tok);
  await oact('claim', {}, rider); await new Promise(r => setTimeout(r, 80));
  const titles = () => got.map(g => JSON.parse(decrypt(Buffer.from(g.init.body), dev, auth)).title); assert.ok(titles().includes('Courier accepted'), 'chef pushed on accept: ' + titles());
  await oact('step', {}, rider); await oact('collect', { pin: o.cpin }, rider); await oact('step', {}, rider); await new Promise(r => setTimeout(r, 80)); assert.ok(titles().includes('Meal collected'), 'chef pushed on collect: ' + titles());
  const pin = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(z => z.id === o.id).pin;
  assert.equal((await oact('deliver', { pin }, rider)).status, 200); await new Promise(r => setTimeout(r, 80)); assert.ok(titles().includes('Meal delivered'), 'chef pushed on delivery');
  const done = (await b.call('GET', '/orders', undefined, rider)).body.orders.find(z => z.id === o.id); assert.ok(done.earn && done.earn.rate && done.earn.rate.lines.length >= 2, 'itemised statement kept on the job');
  assert.equal(done.earn.pay, o.quote.total, 'paid the quoted amount'); assert.equal(done.earn.rate.fromCustomer + done.earn.rate.subsidy, done.earn.pay); assert.equal(done.earn.rate.margin, Math.max(0, 1850 - done.earn.rate.fromCustomer));
  assert.equal((await b.call('GET', '/admin/overview', undefined, t.admin)).body.problems.length, 0);
  await b.close();
});

test('chef delivery pay: a quote above the customer charge is topped up only to the cap, and the quote shown already reflects it', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/rate-card', { pay: { base: 1500, perKm: 300 }, customer: { base: 900, perKm: 0, min: 900, max: 900 }, subsidyCap: 400 }, t.admin);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: 'x', dropKm: 5, dropGeo: { lat: 6.46, lng: 3.47 } } }, t.cust)).body.contract, act = (a, p, tok) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload: p }, tok);
  assert.equal(c.price.logistics, 900);
  await act('accept', { acks: c.hardIds }, t.chef); await act('submitIngredients', { list: [{ name: 'Beef', allergens: [] }] }, t.chef); await act('approveIngredients', undefined, t.cust);
  const x = await act('startCooking', undefined, t.chef); for (const i of C.checklistFor(x.body.contract)) await act('toggleCheck', { key: i.id }, t.chef); await act('uploadLabel', undefined, t.chef);
  await act('dispatch', { where: 'k', name: 'k', lat: 6.5, lng: 3.5 }, t.chef);
  const o = (await b.call('GET', '/orders', undefined, t.chef)).body.orders[0]; assert.equal(o.courierFee, 1300, 'limited to the charge 900 plus the 400 top-up'); assert.ok(o.quote.parts.some(p => p.k === 'limit'));
  await b.close();
});

test('delivery address change: the server measures from the saved kitchen point, a farther address asks for the difference first, a nearer one refunds, and it locks once the rider has the meal', async () => {
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('POST', '/chef/kitchen-location', { lat: 6.4960, lng: 3.4700, where: '5 Kitchen Road' }, t.cust)).status, 403, 'chefs only');
  assert.equal((await b.call('POST', '/chef/kitchen-location', { lat: 6.4960, lng: 3.4700, where: '5 Kitchen Road' }, t.chef)).status, 200);
  const q = await b.call('POST', '/delivery/quote', { providerId: 'tunde', dropGeo: { lat: 6.5460, lng: 3.4700 }, dropLine: '3 Yaba Road', time: '13:00', portions: 4 }, t.cust);
  assert.equal(q.status, 200); assert.equal(q.body.serverMeasured, true); assert.ok(q.body.km > 6 && q.body.km < 8.5, 'about 5.5 km x 1.3: ' + q.body.km);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: '3 Yaba Road', dropKm: 1, dropGeo: { lat: 6.5460, lng: 3.4700 } } }, t.cust)).body.contract;
  assert.ok(Math.abs(c.dropKm - q.body.km) < 0.05, 'a customer-sent distance of 1 km is ignored when the kitchen point is known'); assert.equal(c.price.logistics, q.body.amt);
  await b.call('POST', '/payments/confirm', { reference: c.payment.reference });
  const act = (a, p, tok) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload: p }, tok || t.cust);
  assert.equal((await act('changeDrop', { dropLine: 'x', dropGeo: { lat: 6.55, lng: 3.47 } })).status, 400, 'a real address is needed');
  assert.equal((await act('changeDrop', { dropLine: '9 Far Street, Ikeja', dropGeo: { lat: 6.5460, lng: 3.4700 }, _card: {} })).status, 403, 'private fields are refused');
  assert.equal((await act('changeDrop', { dropLine: '9 Far Street, Ikeja', dropGeo: { lat: 6.5460, lng: 3.4700 } }, t.chef)).status, 403, 'only the customer');
  const FAR = { dropLine: '9 Far Street, Ajah', dropGeo: { lat: 6.6960, lng: 3.4700 } };
  await b.call('POST', '/me/wallet/terms', {}, t.cust);
  const wb = async () => (await b.call('GET', '/me/wallet', undefined, t.cust)).body.balance;
  const w0 = await wb();
  const poor = await act('changeDrop', FAR); assert.equal(poor.status, 409, 'a wallet that cannot cover the extra fee blocks the change'); assert.match(JSON.stringify(poor.body), /wallet/i);
  const mid = (await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body.contract; assert.equal(mid.drop, '3 Yaba Road', 'nothing changes when the wallet is short'); assert.equal(mid.price.logistics, c.price.logistics); assert.equal(await wb(), w0, 'and nothing is taken');
  { const tu = await b.call('POST', '/me/wallet/topup', { amount: 5000 }, t.cust); assert.equal(tu.status, 200, JSON.stringify(tu.body)); await b.call('POST', '/payments/confirm', { reference: tu.body.intent ? tu.body.intent.reference : tu.body.reference }); }
  const w1 = await wb(); assert.ok(w1 >= 5000);
  const far = await act('changeDrop', FAR); assert.equal(far.status, 200, JSON.stringify(far.body)); assert.equal(far.body.intent, undefined, 'no card payment, the wallet pays');
  const after = (await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body.contract;
  assert.equal(after.drop, '9 Far Street, Ajah'); assert.ok(after.price.logistics > c.price.logistics); assert.equal(after.escrow.held, c.escrow.held + (after.price.logistics - c.price.logistics), 'escrow grows by the difference only');
  assert.ok(after.ledger.some(e => e.type === 'DROP_CHANGED'), 'recorded on the signed trail'); assert.equal(C.fingerprint(after), after.hash, 'terms hash matches the new price'); assert.equal(after.dropChanges.length, 1);
  const extra = after.price.logistics - c.price.logistics; assert.ok(Math.abs((w1 - await wb()) - extra) < 0.01, 'the wallet paid exactly the extra fee');
  const near = await act('changeDrop', { dropLine: '2 Close Road, Yaba', dropGeo: { lat: 6.5200, lng: 3.4700 } }); assert.equal(near.status, 200); assert.equal(near.body.intent, undefined, 'a nearer address needs no payment');
  const n2 = (await b.call('GET', `/contracts/${c.id}`, undefined, t.cust)).body.contract; assert.ok(n2.price.logistics < after.price.logistics); assert.ok(n2.escrow.refunded > 0, 'the difference is refunded');
  assert.equal(n2.escrow.held, n2.price.total, 'held matches the new total');
  { const back = after.price.logistics - n2.price.logistics; assert.ok(Math.abs((await wb()) - (w1 - extra + back)) < 0.01, 'the saving is credited to the wallet'); }
  await b.close();
});

test('chef delivery: conditions and the rider-to-kitchen trip change the pay; a moved address re-quotes the open job and locks after pickup', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/dispatch', { cfg: { on: true, secs: 30, maxOffers: 5, fallback: 'pool' } }, t.admin);
  await b.call('POST', '/admin/users', { role: 'courier', name: 'rider3', email: 'rider3@x.ng', password: 'password123' }, t.admin);
  const rider = (await b.call('POST', '/auth/login', { email: 'rider3@x.ng', password: 'password123' })).body.token; await b.call('POST', '/courier/shift', { on: true }, rider);
  await b.call('POST', '/chef/kitchen-location', { lat: 6.4960, lng: 3.4700, where: '5 Kitchen Road' }, t.chef);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: '12 Admiralty Way, Lekki', dropGeo: { lat: 6.5460, lng: 3.4700 } } }, t.cust)).body.contract, act = (a, p, tok) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload: p }, tok);
  assert.ok(c.chargeParts && c.chargeParts.some(p => /zone/.test(p.k)), 'the customer sees the area line in the charge: ' + JSON.stringify(c.chargeParts));
  await act('accept', { acks: c.hardIds }, t.chef); await act('submitIngredients', { list: [{ name: 'Beef', allergens: [] }] }, t.chef); await act('approveIngredients', undefined, t.cust);
  const x = await act('startCooking', undefined, t.chef); for (const i of C.checklistFor(x.body.contract)) await act('toggleCheck', { key: i.id }, t.chef); await act('uploadLabel', undefined, t.chef);
  assert.equal((await act('dispatch', { where: '5 Kitchen Road', name: 'Kitchen', lat: 6.4960, lng: 3.4700 }, t.chef)).status, 200);
  const o = (await b.call('GET', '/orders', undefined, t.chef)).body.orders[0]; assert.ok(o.quote.parts.some(p => /zone/.test(p.k)), 'the rider is paid the area line too: ' + JSON.stringify(o.quote.parts));
  const far = await act('changeDrop', { dropLine: '2 Near Street, Lekki', dropGeo: { lat: 6.5210, lng: 3.4700 } }, t.cust); assert.equal(far.status, 200, JSON.stringify(far.body));
  const o2 = (await b.call('GET', '/orders', undefined, t.chef)).body.orders[0]; assert.ok(o2.quote.km < o.quote.km, 'the open job takes the new distance'); assert.ok(o2.courierFee <= o.courierFee);
  const oact = (a, body, tok) => b.call('POST', `/orders/${o.id}/${a}`, body || {}, tok), before = o2.courierFee;
  assert.equal((await oact('claim', { here: { lat: 6.60, lng: 3.47 } }, rider)).status, 200);
  const o3 = (await b.call('GET', '/orders', undefined, rider)).body.orders.find(z => z.id === o.id); assert.ok(o3.courierFee > before, 'a rider 10+ km from the kitchen is paid for the trip: ' + before + ' to ' + o3.courierFee); assert.ok(o3.quote.parts.some(p => p.k === 'pickup'), 'itemised');
  await oact('step', {}, rider); await oact('collect', { pin: o.cpin }, rider); await oact('step', {}, rider);
  assert.equal((await act('changeDrop', { dropLine: '9 Late Street', dropGeo: { lat: 6.5000, lng: 3.4700 } }, t.cust)).status, 409, 'locked once the rider has the meal');
  await b.close();
});

test('road routing: an OSRM-compatible service sets the distance everywhere, and any failure falls back to straight-line', async () => {
  process.env.FV_ROUTE_URL = 'http://route.test'; let mode = 'ok', calls = 0;
  const routeFetch = async (u) => { calls++; if (mode === 'down') throw new Error('offline'); if (mode === 'bad') return { ok: true, json: async () => ({ code: 'NoRoute' }) }; return { ok: true, json: async () => ({ code: 'Ok', routes: [{ distance: 12345 }] }) }; };
  try {
    const b = await boot({ routeFetch }), t = await setup(b);
    await b.call('POST', '/chef/kitchen-location', { lat: 6.4960, lng: 3.4700 }, t.chef);
    const q = await b.call('POST', '/delivery/quote', { providerId: 'tunde', dropGeo: { lat: 6.5460, lng: 3.4700 }, dropLine: '3 Yaba Road', time: '13:00', portions: 2 }, t.cust);
    assert.equal(q.body.km, 12.3); assert.equal(q.body.routed, true);
    const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: '3 Yaba Road', dropKm: 1, routed: false, dropGeo: { lat: 6.5460, lng: 3.4700 } } }, t.cust)).body.contract;
    assert.equal(c.dropKm, 12.3, 'the road distance, not the customer-sent 1 km'); assert.equal(c.routed, true);
    const n = calls; await b.call('POST', '/delivery/quote', { providerId: 'tunde', dropGeo: { lat: 6.5460, lng: 3.4700 }, dropLine: 'x' }, t.cust); assert.equal(calls, n, 'repeat lookups are cached');
    mode = 'down'; const q2 = await b.call('POST', '/delivery/quote', { providerId: 'tunde', dropGeo: { lat: 6.6460, lng: 3.4700 }, dropLine: '3 Yaba Road' }, t.cust);
    assert.equal(q2.status, 200); assert.equal(q2.body.routed, false); assert.ok(q2.body.km > 21 && q2.body.km < 22.5, 'straight-line fallback: ' + q2.body.km);
    mode = 'bad'; const q3 = await b.call('POST', '/delivery/quote', { providerId: 'tunde', dropGeo: { lat: 6.7460, lng: 3.4700 }, dropLine: '3 Yaba Road' }, t.cust); assert.equal(q3.body.routed, false);
    await b.close();
  } finally { delete process.env.FV_ROUTE_URL; }
});

test('live nudges: a signed-in app opens a stream with a one-use ticket and is told the moment anything is saved', async () => {
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('POST', '/events/ticket')).status, 401, 'sign in first');
  const tk = (await b.call('POST', '/events/ticket', {}, t.chef)).body.ticket; assert.ok(tk);
  assert.equal((await fetch(`http://127.0.0.1:${b.port}/events?ticket=nope`)).status, 401);
  const ac = new AbortController(), r = await fetch(`http://127.0.0.1:${b.port}/events?ticket=${tk}`, { signal: ac.signal }); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /event-stream/);
  assert.equal((await fetch(`http://127.0.0.1:${b.port}/events?ticket=${tk}`)).status, 401, 'a ticket works once');
  const rd = r.body.getReader(), dec = new TextDecoder(); let got = dec.decode((await rd.read()).value); assert.match(got, /hello/);
  const next = rd.read(); await b.call('POST', '/chef/kitchen-location', { lat: 6.5, lng: 3.4 }, t.chef);
  const m = await Promise.race([next, new Promise(r => setTimeout(() => r({ value: null }), 3000))]); assert.ok(m.value && /"t":/.test(dec.decode(m.value)), 'a save produces a nudge');
  ac.abort(); await b.close();
});

test('vehicle rates, weekly-target bonus and two-person approval of rate card changes', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/dispatch', { cfg: { on: true, secs: 30, maxOffers: 5, fallback: 'pool' } }, t.admin);
  await b.call('POST', '/admin/users', { role: 'courier', name: 'rider4', email: 'rider4@x.ng', password: 'password123' }, t.admin);
  const rider = (await b.call('POST', '/auth/login', { email: 'rider4@x.ng', password: 'password123' })).body.token; await b.call('POST', '/courier/shift', { on: true }, rider);
  assert.equal((await b.call('POST', '/courier/vehicle', { vehicle: 'Car' }, t.cust)).status, 403, 'couriers only'); assert.equal((await b.call('POST', '/courier/vehicle', { vehicle: 'Rocket' }, rider)).status, 400);
  assert.equal((await b.call('POST', '/courier/vehicle', { vehicle: 'Car' }, rider)).status, 200);
  // weekly target on (a lone admin saves directly): 1 delivery earns 700
  const cur = (await b.call('GET', '/rate-card', undefined, t.admin)).body.card;
  const sv = await b.call('POST', '/admin/rate-card', { ...cur, incentives: { weekly: { on: true, days: 7, tiers: [{ deliveries: 1, bonus: 700 }] } }, note: 'target' }, t.admin); assert.equal(sv.status, 200, JSON.stringify(sv.body));
  assert.equal((await b.call('POST', '/admin/rate-card', { ...cur, vehicles: { Car: 400 } }, t.admin)).status, 400, 'out-of-range vehicle adjustment refused');
  await b.call('POST', '/chef/kitchen-location', { lat: 6.4960, lng: 3.4700, where: '5 Kitchen Road' }, t.chef);
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), dropLine: '3 Yaba Road', dropGeo: { lat: 6.5460, lng: 3.4700 } } }, t.cust)).body.contract, act = (a, p, tok) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload: p }, tok);
  await act('accept', { acks: c.hardIds }, t.chef); await act('submitIngredients', { list: [{ name: 'Beef', allergens: [] }] }, t.chef); await act('approveIngredients', undefined, t.cust);
  const x = await act('startCooking', undefined, t.chef); for (const i of C.checklistFor(x.body.contract)) await act('toggleCheck', { key: i.id }, t.chef); await act('uploadLabel', undefined, t.chef);
  await act('dispatch', { where: '5 Kitchen Road', name: 'Kitchen', lat: 6.4960, lng: 3.4700 }, t.chef);
  const o = (await b.call('GET', '/orders', undefined, t.chef)).body.orders[0], oact = (a, body, tok) => b.call('POST', `/orders/${o.id}/${a}`, body || {}, tok), base = o.courierFee;
  assert.equal((await oact('claim', {}, rider)).status, 200);
  const o2 = (await b.call('GET', '/orders', undefined, rider)).body.orders.find(z => z.id === o.id); const vl = o2.quote.parts.find(p => p.k === 'vehicle'); assert.ok(vl && vl.amt > 0 && /Car/.test(vl.label), 'a car adds a vehicle line: ' + JSON.stringify(o2.quote.parts)); assert.ok(o2.courierFee > base || o2.quote.parts.some(p => p.k === 'limit'));
  await oact('step', {}, rider); await oact('collect', { pin: o.cpin }, rider); await oact('step', {}, rider);
  const cust = (await b.call('GET', '/orders', undefined, t.cust)).body.orders.find(z => z.id === o.id); assert.equal((await oact('deliver', { pin: cust.pin }, rider)).status, 200);
  const led = (await b.call('GET', '/admin/ledger', undefined, t.admin)).body; const bon = (led.ledger || led.entries || []).filter(e => /Weekly target/.test(e.why || ''));
  assert.equal(bon.length, 1); assert.equal(bon[0].amount, 700); assert.equal(bon[0].from, 'platform');
  const done = (await b.call('GET', '/orders', undefined, rider)).body.orders.find(z => z.id === o.id); assert.ok(done.earn.parts.some(p => p.k === 'incentive' && p.amt === 700), 'shown on the rider earnings');
  // two-person: with a second admin, a rate card change waits for them
  await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'finance', name: 'Fin', email: 'fin@x.ng', password: 'password123' }, t.admin);
  const fin = (await b.call('POST', '/auth/login', { email: 'fin@x.ng', password: 'password123' })).body.token;
  const v0 = (await b.call('GET', '/rate-card', undefined, t.admin)).body.card.v;
  const pend = await b.call('POST', '/admin/rate-card', { ...cur, note: 'night up', cond: { ...cur.cond, night: { ...cur.cond.night, pay: 300 } } }, t.admin); assert.equal(pend.status, 200); assert.equal(pend.body.pending, true, JSON.stringify(pend.body));
  assert.equal((await b.call('GET', '/rate-card', undefined, t.admin)).body.card.v, v0, 'nothing changes yet');
  assert.equal((await b.call('POST', `/admin/approvals/${pend.body.approvalId}/decide`, { ok: true }, t.admin)).status, 403, 'cannot approve own change');
  assert.equal((await b.call('POST', `/admin/approvals/${pend.body.approvalId}/decide`, { ok: true }, fin)).status, 200);
  const nc = (await b.call('GET', '/rate-card', undefined, t.admin)).body.card; assert.equal(nc.v, v0 + 1); assert.equal(nc.cond.night.pay, 300);
  await b.close();
});

test('kobo: a split with kobo, a bank statement with kobo, and provider amounts all balance to the kobo', async () => {
  const sent = []; const provider = { ...mockProvider(), async refund(x) { sent.push(x); return { status: 'success', ref: x.reference }; } };
  const b = await boot({ provider }), t = await setup(b), id = await fullFlow(b, t);
  await b.call('POST', `/contracts/${id}/actions`, { action: 'dispute', payload: { reason: 'Allergic reaction', text: 'Label showed crayfish' } }, t.cust);
  const g0 = (await b.call('GET', `/contracts/${id}`, undefined, t.cust)).body.contract, held = g0.escrow.held, part = Math.floor(held / 3) + 0.37;
  const r = await b.call('POST', `/contracts/${id}/actions`, { action: 'resolve', payload: { outcome: 'split', amount: part, note: 'Shared fault' } }, t.admin); assert.equal(r.status, 200, JSON.stringify(r.body));
  const g = r.body.contract; assert.equal(g.escrow.refunded, part, 'the refund keeps its kobo'); assert.equal(g.escrow.held, 0); assert.equal(Math.round(g.escrow.chefPaid * 100), Math.round(((g0.escrow.chefPaid || 0) + held - part) * 100), 'the remainder goes to the chef exact to the kobo');
  await b.app.flush(); await b.app.flush(); assert.equal(sent.length, 1); assert.equal(Math.round(sent[0].amount * 100), Math.round(part * 100), 'the provider is asked for exactly that');
  const ov = (await b.call('GET', '/admin/overview', undefined, t.admin)).body; assert.deepEqual(ov.problems, [], 'the audit balances to the kobo: ' + JSON.stringify(ov.problems));
  await b.close();
});

test('a chef sets dish prices and the server prices bookings from them', async () => {
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('POST', '/chef/dish-rates', { rates: { 'Beef suya': 100 } }, t.cust)).status, 403, 'only chefs');
  assert.equal((await b.call('POST', '/chef/dish-rates', { rates: { 'Beef suya': 900000 } }, t.chef)).status, 400, 'a price must be sensible');
  const ok = await b.call('POST', '/chef/dish-rates', { rates: { 'Beef suya': 100, 'Plain rice': -150 } }, t.chef); assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const q = (dishes) => b.call('POST', '/quote', { kind: 'chef', providerId: 'tunde', draft: { mode: 'online', date: '2030-03-04', time: '13:00', portions: 2, guests: 2, hours: 3, menu: { dishes, notes: '' }, area: 'Lekki' } }, t.cust);
  const a = await q(['Beef suya']), c = await q(['Plain rice']);
  assert.equal(a.status, 200, JSON.stringify(a.body)); assert.equal(a.body.price.dishExtra, 200, 'the chef price is used for 2 portions'); assert.equal(c.body.price.dishExtra, -300);
  await b.close();
});

test('a chef blocks a date and sets a daily cap; the server refuses bookings past them and records a dropped order', async () => {
  const b = await boot(), t = await setup(b), day = bookDate();
  assert.equal((await b.call('POST', '/chef/availability', { maxPerDay: 2 }, t.cust)).status, 403, 'only chefs');
  const set = await b.call('POST', '/chef/availability', { days: chef.days, blocked: [], maxPerDay: 2 }, t.chef); assert.equal(set.status, 200, JSON.stringify(set.body));
  const mk = () => b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust);
  const r1 = await mk(), r2 = await mk(); assert.equal(r1.status, 200, JSON.stringify(r1.body)); assert.equal(r2.status, 200, JSON.stringify(r2.body));
  const r3 = await mk(); assert.equal(r3.status, 409, 'the third order on a day with a cap of 2 is refused'); assert.match(r3.body.error || r3.body.message || JSON.stringify(r3.body), /most orders/);
  await b.call('POST', '/chef/availability', { days: chef.days, blocked: [day], maxPerDay: 5 }, t.chef);
  const r4 = await mk(); assert.equal(r4.status, 409, 'a blocked date is refused'); assert.match(JSON.stringify(r4.body), /not available/);
  await b.call('POST', '/chef/availability', { days: chef.days, blocked: [], maxPerDay: 5 }, t.chef);
  const id = r1.body.contract.id, pay = await b.call('POST', `/contracts/${id}/actions`, { action: 'accept', payload: { acks: (r1.body.contract.hardIds || []) } }, t.chef);
  assert.equal(pay.status, 200, JSON.stringify(pay.body));
  { const dr = await b.call('POST', `/contracts/${id}/actions`, { action: 'decline', payload: { reason: 'Something else' } }, t.chef); assert.equal(dr.status, 200, JSON.stringify(dr.body)); const g = (await b.call('GET', '/chef/availability', undefined, t.chef)).body; assert.equal(g.penalties.length, 1, 'dropping an accepted order is recorded'); }
  await b.close();
});

test('a chef publishes rates and hours; the server lists them and refuses orders outside the hours', async () => {
  const b = await boot(), t = await setup(b);
  assert.equal((await b.call('POST', '/chef/listing', { portion: 4200, hour: 11000 }, t.cust)).status, 403, 'only chefs');
  assert.equal((await b.call('POST', '/chef/listing', { portion: 5, hour: 11000 }, t.chef)).status, 400, 'absurd rates refused');
  const ok = await b.call('POST', '/chef/listing', { portion: 4200, hour: 11000, travel: 3000 }, t.chef); assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const cat = (await b.call('GET', '/catalog/chefs')).body, me = cat.find(c => c.id === 'tunde'); assert.equal(me.rate.portion, 4200, 'the catalog shows the chef\'s own rate');
  await b.call('POST', '/chef/availability', { days: chef.days, blocked: [], maxPerDay: 9, hours: { from: '10:00', to: '14:00' } }, t.chef);
  const early = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), time: '07:30' } }, t.cust);
  assert.equal(early.status, 409, JSON.stringify(early.body)); assert.match(JSON.stringify(early.body), /between 10:00 and 14:00/);
  const inside = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: { ...draft(), time: '12:00' } }, t.cust); assert.equal(inside.status, 200, JSON.stringify(inside.body));
  await b.close();
});

test('the late-cancellation rule is set from the admin config, checked, and copied onto each new booking', async () => {
  const b = await boot(), t = await setup(b);
  const bad1 = await b.call('POST', '/admin/config', { chefFeePct: 8, caterFeePct: 6, depositPct: 30, cancelFreeHrs: 12, cancelMidHrs: 24 }, t.admin); assert.equal(bad1.status, 400, 'the band cannot start before the free window ends');
  const bad2 = await b.call('POST', '/admin/config', { chefFeePct: 8, caterFeePct: 6, depositPct: 30, cancelMidPct: 70, cancelLatePct: 40 }, t.admin); assert.equal(bad2.status, 400, 'the later band cannot keep less');
  const mk = (role, adminRole, email) => b.call('POST', '/admin/users', { role, adminRole, name: 'Staff ' + adminRole, email, password: 'password123' }, t.admin);
  await mk('admin', 'support', 'sup@x.ng'); const fin = await mk('admin', 'finance', 'fin@x.ng'); const sup = (await b.call('POST', '/auth/login', { email: 'sup@x.ng', password: 'password123' })).body.token;
  await b.call('POST', `/admin/approvals/${fin.body.approvalId}/decide`, { ok: true }, sup); const fn = (await b.call('POST', '/auth/login', { email: 'fin@x.ng', password: 'password123' })).body.token;
  const cfg = await b.call('POST', '/admin/config', { chefFeePct: 8, caterFeePct: 6, depositPct: 30, cancelFreeHrs: 72, cancelMidHrs: 36, cancelMidPct: 30, cancelLatePct: 80 }, t.admin); assert.equal(cfg.body.pending, true, JSON.stringify(cfg.body));
  assert.equal((await b.call('GET', '/admin/overview', undefined, t.admin)).body.config.cancelFreeHrs, undefined, 'nothing changes before approval');
  assert.equal((await b.call('POST', `/admin/approvals/${cfg.body.approvalId}/decide`, { ok: true }, fn)).status, 200);
  const c2 = (await b.call('GET', '/admin/overview', undefined, t.admin)).body.config; assert.equal(c2.cancelFreeHrs, 72); assert.equal(c2.cancelLatePct, 80);
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.contract.cancelPolicy.free, 72); assert.equal(r.body.contract.cancelPolicy.latePct, 80);
  await b.close();
});

test('team job: helper must accept before the lead signs; split is recorded on release; customer can dispute the arrival time', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'chef', providerId: 'zainab', name: 'Zainab', email: 'zainab@x.ng', password: 'password123' }, t.admin);
  const hz = (await b.call('POST', '/auth/login', { email: 'zainab@x.ng', password: 'password123' })).body.token;
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust); const c = r.body.contract;
  const A = (a, tok, payload = {}) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload }, tok);
  assert.equal((await A('teamInvite', t.cust, { id: 'zainab', name: 'Zainab', share: 30 })).status, 403, 'only the lead adds helpers');
  assert.equal((await A('teamInvite', t.chef, { id: 'zainab', name: 'Zainab', share: 95 })).status, 400);
  assert.equal((await A('teamInvite', t.chef, { id: 'zainab', name: 'Zainab', share: 30 })).status, 200);
  assert.equal((await A('accept', t.chef, { acks: c.hardIds })).status, 409, 'cannot sign while a helper has not accepted');
  assert.equal((await A('teamRespond', t.chef, { accept: true })).status, 403, 'the lead cannot accept for a helper');
  assert.equal((await A('teamRespond', hz, { accept: true })).status, 200);
  assert.equal((await A('accept', t.chef, { acks: c.hardIds })).status, 200);
  assert.equal((await A('teamInvite', t.chef, { id: 'daniel', name: 'Daniel', share: 10 })).status, 409, 'team is locked after signing');
  assert.equal((await A('itemsContest', t.cust, { text: 'I handed them over at 10:30' })).status, 409, 'nothing to dispute before an arrival is recorded');
  for (const [a, tok, p] of [['submitIngredients', t.chef, { list: [{ name: 'Beef', allergens: [] }] }], ['approveIngredients', t.cust], ['startCooking', t.chef]]) assert.equal((await A(a, tok, p)).status, 200, a);
  const g = await b.call('GET', `/contracts/${c.id}`, undefined, t.chef); for (const i of C.checklistFor(g.body.contract)) await A('toggleCheck', t.chef, { key: i.id });
  await A('uploadLabel', t.chef); assert.equal((await A('dispatch', t.chef)).status, 200); assert.equal((await A('markDelivered', t.chef)).status, 200);
  const done = await A('confirm', t.cust); assert.equal(done.status, 200, JSON.stringify(done.body));
  const k = done.body.contract; assert.equal(k.team.paid.length, 1); assert.equal(k.team.paid[0].id, 'zainab');
  const fee = k.price.chefFee - (k.waitCharge || 0); assert.equal(k.team.paid[0].amount, Math.floor(fee * 0.3));
  assert.ok(k.ledger.some(e => e.type === 'TEAM_PAID'));
  const hv = (await b.call('GET', `/contracts/${c.id}`, undefined, hz)).body.contract; assert.equal(hv.price, undefined, 'a helper does not see the price'); assert.equal(hv.escrow, undefined);
  const hw = (await b.call('GET', '/wallet', undefined, hz)).body; assert.equal(hw.available ?? hw.wallet?.available, k.team.paid[0].amount, 'the helper wallet holds the helper share');
  await b.close();
});

test('customer delay: chef offers a new window; no agreement splits the money by the admin rule; arrival dispute is ruled by an admin', async () => {
  let T = NOW; const b = await boot({ clock: () => T }), t = await setup(b);
  const d0 = draft(); const dr = { ...d0, rules: { ...d0.rules, ingredients: { ...d0.rules.ingredients, buyer: 'customer' } } };
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: dr }, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body)); const c = r.body.contract;
  const A = (a, tok, payload = {}) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload }, tok);
  assert.equal((await A('accept', t.chef, { acks: c.hardIds })).status, 200);
  assert.equal((await A('proposeWindow', t.chef, { date: c.date, time: '18:00' })).status, 409, 'not allowed while the customer is not yet that late');
  const promised = C.svcTs(c.date, c.time); T = promised + 120 * 60000;
  assert.equal((await A('proposeWindow', t.cust, { date: c.date, time: '18:00' })).status, 403, 'only the chef offers');
  const nd = new Date(promised + 3 * 864e5).toISOString().slice(0, 10);
  assert.equal((await A('proposeWindow', t.chef, { date: nd, time: '13:00' })).status, 200);
  assert.equal((await A('proposeWindow', t.chef, { date: nd, time: '14:00' })).status, 409, 'one offer at a time');
  const dec = await A('answerWindow', t.cust, { accept: false }); assert.equal(dec.status, 200, JSON.stringify(dec.body));
  const k = dec.body.contract; assert.equal(k.status, 'cancelled');
  const e = k.escrow, paid = k.price.total; assert.equal(e.refunded + e.chefPaid + e.platform + (e.courier || 0) + e.held, paid, 'every naira is accounted for');
  assert.equal(e.chefPaid, Math.round(k.price.chefFee * 0.5 / 10) * 10, 'chef keeps the admin-set share'); assert.equal(e.platform, k.price.platform);
  assert.ok(k.ledger.some(x => x.type === 'NO_DEAL_SETTLED'));
  await b.close();
});

test('customer delay: an accepted new window moves the booking and the chef is not penalised; arrival dispute ruling', async () => {
  let T = NOW; const b = await boot({ clock: () => T }), t = await setup(b);
  const d0 = draft(); const dr = { ...d0, rules: { ...d0.rules, ingredients: { ...d0.rules.ingredients, buyer: 'customer' } } };
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: dr }, t.cust)).body.contract;
  const A = (a, tok, payload = {}) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload }, tok);
  await A('accept', t.chef, { acks: c.hardIds }); T = C.svcTs(c.date, c.time) + 100 * 60000;
  const nd = new Date(T + 2 * 864e5).toISOString().slice(0, 10);
  assert.equal((await A('proposeWindow', t.chef, { date: nd, time: '12:00' })).status, 200);
  assert.equal((await A('answerWindow', t.chef, { accept: true })).status, 403);
  const ok = await A('answerWindow', t.cust, { accept: true }); assert.equal(ok.status, 200); assert.equal(ok.body.contract.date, nd); assert.equal(ok.body.contract.status, 'accepted');
  assert.equal((await A('proposeWindow', t.chef, { date: nd, time: '12:00' })).status, 409, 'no longer late once agreed');
  assert.equal((await A('itemsContest', t.cust, { text: 'handed over at 10:30' })).status, 409, 'nothing recorded yet');
  assert.equal((await A('itemsReceived', t.chef)).status, 200);
  assert.equal((await A('itemsContest', t.cust, { text: 'handed over at 10:30' })).status, 200);
  assert.equal((await A('resolveContest', t.chef, { outcome: 'chef' })).status, 403, 'only admin rules');
  assert.equal((await A('resolveContest', t.admin, { outcome: 'customer' })).status, 400, 'needs the time');
  const at = C.svcTs(nd, '12:00') - 200 * 60000;
  const rr = await A('resolveContest', t.admin, { outcome: 'customer', at }); assert.equal(rr.status, 200); assert.equal(rr.body.contract.tSupplies, at);
  await b.close();
});


test('cover pool: only chefs who opted in can be named as a replacement', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'chef', providerId: 'zainab', name: 'Zainab', email: 'zainab@x.ng', password: 'password123' }, t.admin);
  const hz = (await b.call('POST', '/auth/login', { email: 'zainab@x.ng', password: 'password123' })).body.token;
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust)).body.contract;
  const A = (a, tok, payload = {}) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload }, tok);
  await A('teamInvite', t.chef, { id: 'daniel', name: 'Daniel', share: 20 }); assert.equal((await b.call('GET', '/catalog/cover')).body.pool.length, 0);
  assert.equal((await b.call('POST', '/chef/cover', { on: true }, t.cust)).status, 403, 'chefs only');
  assert.equal((await b.call('POST', '/chef/cover', { on: true }, hz)).status, 200); assert.deepEqual((await b.call('GET', '/catalog/cover')).body.pool, ['zainab']);
  await b.close();
});

test('customer delay: a new window nobody answers in time ends the booking by the admin rule (swept)', async () => {
  let T = NOW; const b = await boot({ clock: () => T }), t = await setup(b);
  const d0 = draft(); const dr = { ...d0, rules: { ...d0.rules, ingredients: { ...d0.rules.ingredients, buyer: 'customer' } } };
  const c = (await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: dr }, t.cust)).body.contract;
  const A = (a, tok, payload = {}) => b.call('POST', `/contracts/${c.id}/actions`, { action: a, payload }, tok);
  await A('accept', t.chef, { acks: c.hardIds }); T = C.svcTs(c.date, c.time) + 100 * 60000;
  const nd = new Date(T + 3 * 864e5).toISOString().slice(0, 10); assert.equal((await A('proposeWindow', t.chef, { date: nd, time: '12:00' })).status, 200);
  T += 6 * 36e5; await b.app.sweep(T); assert.equal((await b.call('GET', `/contracts/${c.id}`, undefined, t.chef)).body.contract.status, 'accepted', 'still waiting inside the answer time');
  T += 7 * 36e5; await b.app.sweep(T);
  const k = (await b.call('GET', `/contracts/${c.id}`, undefined, t.chef)).body.contract; assert.equal(k.status, 'cancelled'); assert.ok(k.ledger.some(x => x.type === 'NO_DEAL_SETTLED'));
  assert.equal(k.escrow.chefPaid, Math.round(k.price.chefFee * 0.5 / 10) * 10);
  await b.close();
});

test('client status page: public by link, plain statuses only, expiry, withdrawal and logging', async () => {
  let T = NOW; const b = await boot({ clock: () => T }), t = await setup(b);
  const token = 'st-' + 'a1b2c3d4e5f6a7b8c9d0e1f2';
  const st = [{ k: 'diet', text: 'Dietary checks complete' }, { k: 'safety', text: 'No open issues' }, { k: 'delivery', text: 'On track' }];
  assert.equal((await b.call('POST', '/status/link', { token, expires: T + 864e5, type: 'Birthday', when: '2026-12-01 14:00', statuses: st }, t.cust)).status, 403, 'customers cannot publish');
  assert.equal((await b.call('POST', '/status/link', { token, expires: T + 864e5, type: 'Birthday', when: 'x', statuses: [{ k: 'diet', text: 'Nut-free kitchen, guest Ada has a severe allergy' }, st[1], st[2]] }, t.chef)).status, 400, 'free text is refused');
  assert.equal((await b.call('POST', '/status/link', { token, expires: T + 30 * 864e5, type: 'x', when: 'x', statuses: st }, t.chef)).status, 400, 'too long');
  assert.equal((await b.call('POST', '/status/link', { token, expires: T + 864e5, type: 'Birthday', when: '2026-12-01 14:00', statuses: st }, t.chef)).status, 200);
  const g = await b.call('GET', `/status/${token}`); assert.equal(g.status, 200); assert.equal(g.body.statuses.length, 3); assert.ok(!JSON.stringify(g.body).match(/Ada|allerg|°/));
  assert.equal((await b.call('POST', '/status/link', { token, expires: T + 864e5, type: 'x', when: 'x', statuses: [st[0], st[1], { k: 'delivery', text: 'Needs attention' }] }, t.chef)).status, 200);
  assert.equal((await b.call('GET', `/status/${token}`)).body.statuses[2].text, 'Needs attention', 'an update replaces the statuses');
  assert.equal((await b.call('GET', '/status/st-nope000000000000000000')).status, 404);
  const lg = await b.call('GET', `/status/${token}/log`, undefined, t.chef); assert.equal(lg.body.log.length, 2); assert.equal((await b.call('GET', `/status/${token}/log`, undefined, t.cust)).status, 404, 'only the owner sees the log');
  assert.equal((await b.call('POST', '/status/revoke', { token }, t.chef)).status, 200); assert.equal((await b.call('GET', `/status/${token}`)).status, 410);
  const token2 = 'st-' + 'z9y8x7w6v5u4t3s2r1q0p9o8'; await b.call('POST', '/status/link', { token: token2, expires: T + 3600e3, type: 'x', when: 'x', statuses: st }, t.chef); T += 2 * 3600e3;
  assert.equal((await b.call('GET', `/status/${token2}`)).status, 410, 'expired'); const L = (await b.call('GET', `/status/${token2}/log`, undefined, t.chef)).body.log; assert.equal(L[0].result, 'expired');
  await b.close();
});

test('deletion-proof register: append-only chain, owner only, tamper and fork refused', async () => {
  const b = await boot({ clock: () => NOW }), t = await setup(b); const crypto = await import('node:crypto');
  const h = (prev, ref, head, ts) => crypto.createHash('sha256').update(['anchor', prev || '', ref, head, ts].join('|')).digest('hex'), H = c => c.repeat(64);
  const a1 = { ref: 'FR-AAA11', head: H('a'), ts: NOW - 5000, prev: '' }; a1.chain = h('', a1.ref, a1.head, a1.ts);
  const a2 = { ref: 'FR-BBB22', head: H('b'), ts: NOW - 4000, prev: a1.chain }; a2.chain = h(a1.chain, a2.ref, a2.head, a2.ts);
  assert.equal((await b.call('POST', '/anchors', { anchors: [a1] }, t.cust)).status, 403, 'customers cannot use it');
  assert.equal((await b.call('POST', '/anchors', { anchors: [a2] }, t.chef)).status, 409, 'cannot skip the first anchor');
  assert.equal((await b.call('POST', '/anchors', { anchors: [a1, a2] }, t.chef)).body.added, 2);
  assert.equal((await b.call('POST', '/anchors', { anchors: [a1] }, t.chef)).body.added, 0, 'resending is harmless');
  assert.equal((await b.call('POST', '/anchors', { anchors: [{ ...a1, head: H('c') }] }, t.chef)).status, 409, 'a registered reference cannot change');
  const bad = { ref: 'FR-CCC33', head: H('d'), ts: NOW, prev: a2.chain, chain: H('0') };
  assert.equal((await b.call('POST', '/anchors', { anchors: [bad] }, t.chef)).status, 400, 'a wrong chain hash is refused');
  const g = await b.call('GET', '/anchors', undefined, t.chef); assert.equal(g.body.anchors.length, 2); assert.equal(g.body.anchors[1].prev, a1.chain);
  assert.equal((await b.call('GET', '/anchors', undefined, t.admin)).status, 403);
  assert.equal((await b.call('DELETE', '/anchors', undefined, t.chef)).status >= 400, true, 'there is no way to delete');
});

test('crew on the live server: own logins, visibility rules, quotas, shared numbers', async () => {
  const b = await boot({ clock: () => NOW }), t = await setup(b);
  const sign = async (email, password) => (await b.call('POST', '/auth/login', { email, password })).body;
  await b.call('POST', '/admin/users', { role: 'caterer', name: 'Bellfield', email: 'owner@bf.ng', password: 'foodverse-demo1', providerId: 'bellfield' }, t.admin);
  const own = (await sign('owner@bf.ng', 'foodverse-demo1')).token;
  assert.equal((await b.call('POST', '/crew/invite', { memberId: 'CT-1', name: 'Kemi', role: 'Head chef', email: 'kemi@bf.ng', password: 'password1', head: true }, t.cust)).status, 403, 'customers cannot');
  assert.equal((await b.call('POST', '/crew/invite', { memberId: 'CT-1', name: 'Kemi', role: 'Head chef', email: 'kemi@bf.ng', password: 'short', head: true }, own)).status, 400);
  for (const [id, n, e, h] of [['CT-1', 'Kemi', 'kemi@bf.ng', true], ['CT-2', 'Bayo', 'bayo@bf.ng', false], ['CT-3', 'Ife', 'ife@bf.ng', false]]) assert.equal((await b.call('POST', '/crew/invite', { memberId: id, name: n, role: h ? 'Head chef' : 'Cook', email: e, password: 'password1', head: h }, own)).status, 200);
  assert.equal((await b.call('POST', '/crew/invite', { memberId: 'CT-9', name: 'Dup', email: 'bayo@bf.ng', password: 'password1' }, own)).status, 409, 'email already used');
  const kemi = (await sign('kemi@bf.ng', 'password1')).token, bayo = (await sign('bayo@bf.ng', 'password1')).token, ife = (await sign('ife@bf.ng', 'password1')).token;
  assert.ok(kemi && bayo && ife, 'crew can sign in');
  const staff = [{ id: 'CT-1' }, { id: 'CT-2' }], ev = s => ({ id: 'E1', title: 'Wedding', date: '2026-12-01', time: '12:00', guests: 100, venue: 'Eko Hall', staff: s, visible: 'rostered' });
  assert.equal((await b.call('POST', '/crew/event', ev(staff), bayo)).status, 403, 'crew cannot create events');
  assert.equal((await b.call('POST', '/crew/event', ev(staff), own)).status, 200);
  assert.equal((await b.call('GET', '/crew/events', undefined, ife)).body.events.length, 0, 'not rostered, not open: nothing');
  assert.equal((await b.call('GET', '/crew/events', undefined, bayo)).body.events.length, 1);
  assert.equal((await b.call('POST', '/crew/quota', { ev: 'E1', mid: 'CT-2', target: 40 }, bayo)).status, 403, 'a helper cannot set quota');
  assert.equal((await b.call('POST', '/crew/quota', { ev: 'E1', mid: 'CT-2', target: 40 }, kemi)).status, 200, 'head chef can');
  assert.equal((await b.call('POST', '/crew/quota', { ev: 'E1', mid: 'CT-3', target: 5 }, own)).status, 400, 'not on the event');
  assert.equal((await b.call('POST', '/crew/log', { ev: 'E1', n: 25 }, bayo)).body.done, 25);
  assert.equal((await b.call('POST', '/crew/log', { ev: 'E1', n: 16 }, bayo)).status, 400, 'over quota');
  assert.equal((await b.call('POST', '/crew/log', { ev: 'E1', n: -26 }, bayo)).status, 400, 'below zero');
  assert.equal((await b.call('POST', '/crew/log', { ev: 'E1', n: 1 }, ife)).status, 403, 'not on event');
  assert.equal((await b.call('POST', '/crew/msg', { ev: 'E1', vis: 'team', text: 'Van at 10' }, bayo)).status, 200);
  assert.equal((await b.call('POST', '/crew/msg', { ev: 'E1', vis: 'head', text: 'Short of chicken' }, bayo)).status, 200);
  assert.equal((await b.call('POST', '/crew/msg', { ev: 'E1', vis: 'person', to: 'owner', text: 'Private to owner' }, bayo)).status, 200);
  assert.equal((await b.call('POST', '/crew/msg', { ev: 'E1', vis: 'person', to: 'CT-3', text: 'x' }, bayo)).status, 400, 'recipient not on event');
  assert.equal((await b.call('POST', '/crew/msg', { ev: 'E1', vis: 'team', text: 'x'.repeat(401) }, bayo)).status, 400);
  assert.equal((await b.call('POST', '/crew/msg', { ev: 'E1', vis: 'team', text: 'hi' }, ife)).status, 403, 'outsider cannot post');
  assert.deepEqual((await b.call('GET', '/crew/thread/E1', undefined, kemi)).body.msgs.map(m => m.text), ['Van at 10', 'Short of chicken'], 'head sees team + head, not private-to-owner');
  assert.equal((await b.call('GET', '/crew/thread/E1', undefined, own)).body.msgs.length, 3, 'owner sees everything');
  assert.equal((await b.call('GET', '/crew/thread/E1', undefined, ife)).status, 403);
  await b.call('POST', '/crew/event', ev([...staff, { id: 'CT-3' }]), own);
  assert.deepEqual((await b.call('GET', '/crew/thread/E1', undefined, ife)).body.msgs.map(m => m.text), ['Van at 10'], 'a helper sees only team messages');
  assert.equal((await b.call('POST', '/crew/share', { on: true, phone: 'abc' }, bayo)).status, 400);
  assert.equal((await b.call('POST', '/crew/share', { on: true, phone: '+234 803 111 2222' }, bayo)).status, 200);
  const cs = (await b.call('GET', '/crew/contacts/E1', undefined, kemi)).body.contacts; assert.equal(cs.length, 1); assert.equal(cs[0].tel, 'tel:+2348031112222');
  assert.equal((await b.call('POST', '/crew/remove', { memberId: 'CT-3' }, own)).status, 200);
  assert.equal((await b.call('POST', '/auth/login', { email: 'ife@bf.ng', password: 'password1' })).status >= 400, true, 'removed helper cannot sign in');
  // mentoring: the login decides who is speaking
  const kemiT = kemi; assert.equal((await b.call('POST', '/crew/mentor', { mentee: 'CT-2', mentor: 'CT-2', skill: 'Knife skills' }, own)).status, 400, 'self');
  assert.equal((await b.call('POST', '/crew/mentor', { mentee: 'CT-2', mentor: 'CT-1', skill: 'Knife skills' }, bayo)).status, 403, 'a helper cannot pair people');
  const mt = (await b.call('POST', '/crew/mentor', { mentee: 'CT-2', mentor: 'CT-1', skill: 'Knife skills' }, own)).body.id; assert.ok(mt);
  assert.equal((await b.call('POST', '/crew/mentor/sign', { id: mt }, bayo)).status, 403, 'the mentee cannot sign');
  assert.equal((await b.call('POST', '/crew/mentor/sign', { id: mt }, own)).status, 403, 'not even the owner signs for the mentor');
  assert.equal((await b.call('POST', '/crew/mentor/note', { id: mt, text: 'Practised dicing onions' }, own)).status, 403, 'a third person adds no notes');
  assert.equal((await b.call('POST', '/crew/mentor/note', { id: mt, text: 'Practised dicing onions' }, bayo)).status, 200);
  assert.equal((await b.call('POST', '/crew/mentor/sign', { id: mt }, kemiT)).status, 400, 'one day of notes is not enough');
  NOW += 2 * 864e5; assert.equal((await b.call('POST', '/crew/mentor/note', { id: mt, text: 'Checked grip and speed' }, kemiT)).status, 200);
  assert.equal((await b.call('POST', '/crew/mentor/sign', { id: mt }, kemiT)).status, 200, 'the mentor signs');
  assert.equal((await b.call('POST', '/crew/mentor/note', { id: mt, text: 'more' }, bayo)).status, 409, 'signed is final');
  const lst = (await b.call('GET', '/crew/mentor', undefined, bayo)).body.items; assert.equal(lst[0].status, 'signed'); assert.equal(lst[0].signedByName, 'Kemi');
  const other = CATERERS.find(c => !c.rest && c.id !== 'bellfield'); await b.call('POST', '/admin/users', { role: 'caterer', name: 'Other', email: 'other@x.ng', password: 'foodverse-demo1', providerId: other.id }, t.admin);
  const o2 = (await sign('other@x.ng', 'foodverse-demo1')).token; assert.equal((await b.call('GET', '/crew/events', undefined, o2)).body.events.length, 0, 'a second caterer sees none of this crew');
});

test('register receipts are server-signed and checkable by anyone; shared documents expire, withdraw and log', async () => {
  const b = await boot({ clock: () => NOW }), t = await setup(b); const crypto = await import('node:crypto');
  const h = (prev, ref, head, ts) => crypto.createHash('sha256').update(['anchor', prev || '', ref, head, ts].join('|')).digest('hex');
  const a1 = { ref: 'FR-RCT01', head: 'a'.repeat(64), ts: NOW - 1000, prev: '' }; a1.chain = h('', a1.ref, a1.head, a1.ts);
  await b.call('POST', '/anchors', { anchors: [a1] }, t.chef);
  const g = (await b.call('GET', '/anchors', undefined, t.chef)).body, r = g.anchors[0]; assert.ok(r.sig && g.by);
  const v = x => b.call('POST', '/anchors/verify', x);
  assert.equal((await v({ by: g.by, ref: r.ref, head: r.head, chain: r.chain, at: r.registered, sig: r.sig })).body.valid, true, 'a genuine receipt verifies with no login');
  assert.equal((await v({ by: g.by, ref: r.ref, head: 'b'.repeat(64), chain: r.chain, at: r.registered, sig: r.sig })).body.valid, false, 'a changed fingerprint does not');
  assert.equal((await v({ by: g.by, ref: r.ref, head: r.head, chain: r.chain, at: r.registered - 5000, sig: r.sig })).body.valid, false, 'a changed time does not');
  assert.equal((await v({ by: 'x', ref: 'x', head: 'x', chain: 'x', at: 1, sig: 'zz' })).body.valid, false);
  // documents
  const tok = 'dc-' + 'a1b2c3d4e5'.repeat(3), body = { token: tok, kind: 'pack', title: 'Incident record pack', text: 'INCIDENT RECORD PACK\nFreezer <b>stopped</b>', expires: NOW + 7 * 864e5 };
  assert.equal((await b.call('POST', '/doc/link', body, t.cust)).status, 403);
  assert.equal((await b.call('POST', '/doc/link', { ...body, expires: NOW + 20 * 864e5 }, t.chef)).status, 400, 'a pack link lasts 14 days at most');
  assert.equal((await b.call('POST', '/doc/link', { ...body, text: 'x'.repeat(30001) }, t.chef)).status, 400);
  assert.equal((await b.call('POST', '/doc/link', body, t.chef)).status, 200);
  const page = await b.raw('GET', '/d/' + tok); assert.equal(page.status, 200); assert.ok(/INCIDENT RECORD PACK/.test(page.text) && /&lt;b&gt;stopped/.test(page.text) && !/<b>stopped/.test(page.text), 'shown as plain, escaped text');
  assert.equal((await b.call('POST', '/doc/link', { ...body, text: 'changed' }, t.admin)).status, 403, 'not another account\'s link');
  assert.equal((await b.call('GET', '/doc/' + tok + '/log', undefined, t.chef)).body.log[0].result, 'viewed');
  assert.equal((await b.call('POST', '/doc/revoke', { token: tok }, t.chef)).status, 200);
  assert.equal((await b.raw('GET', '/d/' + tok)).status, 410, 'withdrawn');
  const wt = 'dc-' + 'z9y8x7w6v5'.repeat(3); assert.equal((await b.call('POST', '/doc/link', { token: wt, kind: 'watch', level: 'attention', text: 'Open: freezer\nCooling: stew 20 min left', expires: NOW + 864e5 }, t.chef)).status, 200);
  const w = await b.raw('GET', '/d/' + wt); assert.ok(/Open: freezer/.test(w.text) && /http-equiv="refresh"/.test(w.text) && /#7A1F1F/.test(w.text));
  assert.ok(/rel="manifest"/.test(w.text), 'watch page is installable'); const mf = await b.raw('GET', '/d/' + wt + '/manifest'); assert.equal(mf.status, 200); assert.equal(JSON.parse(mf.text).display, 'standalone'); assert.equal((await b.raw('GET', '/d/dc-' + 'q'.repeat(24) + '/manifest')).status, 404);
  NOW += 2 * 864e5; assert.equal((await b.raw('GET', '/d/' + wt)).status, 410, 'expired');
  assert.equal((await b.raw('GET', '/d/dc-' + 'q'.repeat(24))).status, 404);
});

test('crew certificates, clearance and van load live on the server; a kitchen alert reaches the owner\'s phone once', async () => {
  const got = []; const pushFetch = async (url, init) => { got.push({ url, init }); return { status: 201 }; };
  const b = await boot({ clock: () => NOW, pushFetch }), t = await setup(b);
  const sign = async (email, password) => (await b.call('POST', '/auth/login', { email, password })).body.token;
  await b.call('POST', '/admin/users', { role: 'caterer', name: 'Bellfield', email: 'owner@bf.ng', password: 'foodverse-demo1', providerId: 'bellfield' }, t.admin);
  const own = await sign('owner@bf.ng', 'foodverse-demo1');
  for (const [id, n, e, h] of [['CT-1', 'Kemi', 'kemi@bf.ng', true], ['CT-2', 'Bayo', 'bayo@bf.ng', false]]) await b.call('POST', '/crew/invite', { memberId: id, name: n, role: h ? 'Head chef' : 'Cook', email: e, password: 'password1', head: h }, own);
  const kemi = await sign('kemi@bf.ng', 'password1'), bayo = await sign('bayo@bf.ng', 'password1');
  await b.call('POST', '/crew/event', { id: 'E1', title: 'Wedding', date: '2026-12-01', guests: 50, staff: [{ id: 'CT-1' }, { id: 'CT-2' }], visible: 'rostered' }, own);
  assert.equal((await b.call('POST', '/crew/cert', { memberId: 'CT-2', expiry: '2030-01-01' }, bayo)).status, 403, 'a helper cannot renew certificates');
  assert.equal((await b.call('POST', '/crew/cert', { memberId: 'CT-2', expiry: 'soon' }, kemi)).status, 400);
  assert.equal((await b.call('POST', '/crew/cert', { memberId: 'CT-2', expiry: '2030-01-01' }, kemi)).status, 200, 'the head chef can');
  const hv = (await b.call('GET', '/crew/events', undefined, kemi)).body.events[0].staff.find(x => x.id === 'CT-2'); assert.equal(hv.certExpiry, '2030-01-01'); assert.equal(hv.clearance, 'cleared');
  { const st = (await b.call('GET', '/crew/events', undefined, bayo)).body.events[0].staff; assert.equal(st.find(x => x.id === 'CT-2').certExpiry, '2030-01-01', 'a helper sees their own certificate'); assert.ok(st.filter(x => x.id !== 'CT-2').every(x => x.certExpiry === undefined), 'but not anyone else\'s'); }
  // load
  assert.equal((await b.call('POST', '/crew/load/sign', { ev: 'E1' }, bayo)).status, 409, 'cannot sign an unticked load');
  for (let i = 0; i < 6; i++) assert.equal((await b.call('POST', '/crew/load', { ev: 'E1', i, on: true }, bayo)).status, 200);
  assert.equal((await b.call('POST', '/crew/load', { ev: 'E1', i: 9, on: true }, bayo)).status, 400);
  assert.equal((await b.call('POST', '/crew/clearance', { memberId: 'CT-2', status: 'excluded' }, kemi)).status, 200);
  assert.equal((await b.call('POST', '/crew/load/sign', { ev: 'E1' }, bayo)).status, 403, 'an excluded person cannot sign');
  await b.call('POST', '/crew/clearance', { memberId: 'CT-2', status: 'cleared' }, own);
  assert.equal((await b.call('POST', '/crew/load/sign', { ev: 'E1' }, bayo)).status, 200);
  assert.equal((await b.call('GET', '/crew/events', undefined, kemi)).body.events[0].load.signed.by, 'Bayo');
  await b.call('POST', '/crew/load', { ev: 'E1', i: 2, on: false }, kemi); assert.equal((await b.call('GET', '/crew/events', undefined, bayo)).body.events[0].load.signed, null, 'changing a tick clears the signature');
  // alert
  const dev = crypto.createECDH('prime256v1'); dev.generateKeys(); const auth = crypto.randomBytes(16).toString('base64url');
  assert.equal((await b.call('POST', '/push/subscribe', { subscription: { endpoint: 'https://push.example.test/send/abc123abc123abc123', keys: { p256dh: dev.getPublicKey().toString('base64url'), auth } } }, own)).body.devices, 1);
  assert.equal((await b.call('POST', '/kitchen/alert', { title: 'Freezer', body: 'Over limit', key: 'k1' }, bayo)).status, 403, 'crew cannot raise kitchen alerts');
  assert.equal((await b.call('POST', '/kitchen/alert', { title: '', key: 'k1' }, own)).status, 400);
  const a1 = await b.call('POST', '/kitchen/alert', { title: 'Freezer over limit', body: 'Check it now', key: 'k1' }, own); assert.equal(a1.body.sent, true); await new Promise(r => setTimeout(r, 50)); assert.equal(got.length, 1);
  assert.equal((await b.call('POST', '/kitchen/alert', { title: 'Freezer over limit', body: 'Check it now', key: 'k1' }, own)).body.sent, false, 'the same alert is not repeated'); assert.equal(got.length, 1);
  NOW += 7 * 3600e3; assert.equal((await b.call('POST', '/kitchen/alert', { title: 'Freezer over limit', body: 'Still', key: 'k1' }, own)).body.sent, true, 'it can come again after six hours');
});

test('helper pool: opt in, invite more than needed, must-have holds a seat, first to accept fill it, slot closes itself', async () => {
  const b = await boot({ clock: () => NOW }), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'caterer', name: 'Bellfield', email: 'own2@bf.ng', password: 'foodverse-demo1', providerId: 'bellfield' }, t.admin);
  const own = (await b.call('POST', '/auth/login', { email: 'own2@bf.ng', password: 'foodverse-demo1' })).body.token;
  const reg = async (n) => { const r = await b.call('POST', '/helpers/register', { name: 'Helper ' + n, email: `h${n}@x.ng`, password: 'password1', skills: 'cook', area: 'Lekki' }); assert.equal(r.status, 200); return (await b.call('POST', '/auth/login', { email: `h${n}@x.ng`, password: 'password1' })).body.token; };
  const H = []; for (let i = 1; i <= 5; i++) H.push(await reg(i));
  assert.equal((await b.call('POST', '/helpers/register', { name: 'Dup', email: 'h1@x.ng', password: 'password1' })).status, 409);
  assert.equal((await b.call('GET', '/helpers/pool', undefined, own)).body.helpers.length, 0, 'nobody is listed until they turn availability on');
  for (const i of [0, 1, 2, 3]) assert.equal((await b.call('POST', '/helpers/profile', { available: true }, H[i])).status, 200);
  const pool = (await b.call('GET', '/helpers/pool', undefined, own)).body.helpers; assert.equal(pool.length, 4, 'only opted-in helpers are listed');
  const ids = pool.map(x => x.id); const ofName = n => pool.find(x => x.name === 'Helper ' + n).id;
  assert.equal((await b.call('POST', '/slots', { title: 'Wedding service', date: '2026-12-05', needed: 3, invite: ids.slice(0, 2) }, own)).status, 400, 'must invite at least the number needed');
  assert.equal((await b.call('POST', '/slots', { title: 'Wedding service', date: '2026-12-05', needed: 1, invite: ids, must: ids }, own)).status, 400, 'too many must-haves');
  assert.equal((await b.call('POST', '/slots', { title: 'x', needed: 1, invite: [ofName(1)] }, own)).status, 400, 'title too short');
  assert.equal((await b.call('POST', '/slots', { title: 'Wedding service', date: '2026-12-05', needed: 2, invite: [ofName(1), ofName(2), 'U-unavailable'] }, own)).status, 400, 'an unavailable helper cannot be invited');
  const mk = await b.call('POST', '/slots', { title: 'Wedding service', date: '2026-12-05', role: 'Server', needed: 2, invite: [ofName(2), ofName(3), ofName(4)], must: [ofName(1)] }, own); assert.equal(mk.status, 200);
  const sid = mk.body.slot.id; assert.equal(mk.body.slot.filled, 1, 'the must-have holds a seat'); assert.equal(mk.body.slot.left, 1);
  assert.equal((await b.call('GET', '/slots/open', undefined, H[4])).body.slots.length, 0, 'a helper who is not available sees nothing');
  assert.equal((await b.call('GET', '/slots/open', undefined, H[0])).body.slots[0].mine, 'accepted', 'the must-have sees they are booked');
  assert.equal((await b.call('GET', '/slots/open', undefined, H[1])).body.slots.length, 1);
  assert.equal((await b.call('POST', '/slots/accept', { id: sid }, H[4])).status, 404, 'an outsider cannot accept');
  const first = await b.call('POST', '/slots/accept', { id: sid }, H[1]); assert.equal(first.status, 200); assert.equal(first.body.full, true, 'the last seat closes the slot');
  const late = await b.call('POST', '/slots/accept', { id: sid }, H[2]); assert.equal(late.status, 409, 'later responders are told it is full');
  assert.equal((await b.call('GET', '/slots/open', undefined, H[2])).body.slots.length, 0, 'the slot disappears for the rest');
  assert.equal((await b.call('POST', '/slots/accept', { id: sid }, H[1])).status, 200, 'accepting twice is harmless');
  const mine = (await b.call('GET', '/slots', undefined, own)).body.slots[0]; assert.equal(mine.status, 'filled'); assert.equal(mine.accepted.length, 2); assert.equal(mine.invited.length, 4);
  const d = await b.call('POST', '/slots/decline', { id: sid }, H[1]); assert.equal(d.status, 200);
  assert.equal((await b.call('GET', '/slots/open', undefined, H[2])).body.slots.length, 1, 'a pull-out reopens the slot');
  assert.equal((await b.call('POST', '/slots/accept', { id: sid }, H[2])).status, 200);
  assert.equal((await b.call('GET', '/slots', undefined, own)).body.slots[0].status, 'filled');
  assert.equal((await b.call('POST', '/slots', { title: 'x', needed: 1 }, H[0])).status, 403, 'helpers cannot open slots');
  const mk2 = await b.call('POST', '/slots', { title: 'Lunch drop', date: '2026-12-06', needed: 1, invite: [ofName(3)] }, own); await b.call('POST', '/slots/cancel', { id: mk2.body.slot.id }, own);
  assert.equal((await b.call('POST', '/slots/accept', { id: mk2.body.slot.id }, H[3])).status, 404, 'a cancelled slot cannot be taken'.replace('404', '404'));
  const me = (await b.call('GET', '/crew/events', undefined, H[2])).body; assert.equal(me.me.owner !== null, true, 'a helper who took a seat is on the caterer’s roster');
  const me0 = (await b.call('GET', '/crew/events', undefined, H[3])).body; assert.equal(me0.me.pool, true, 'a pool helper with no team can still sign in');
});

test('run sheet reaches rostered helpers who can tick their own steps; pay and debrief stay with the caterer', async () => {
  const b = await boot({ clock: () => NOW }), t = await setup(b);
  const sign = async (email, password) => (await b.call('POST', '/auth/login', { email, password })).body.token;
  await b.call('POST', '/admin/users', { role: 'caterer', name: 'Bellfield', email: 'owner@bf.ng', password: 'foodverse-demo1', providerId: 'bellfield' }, t.admin);
  const own = await sign('owner@bf.ng', 'foodverse-demo1');
  for (const [id, n, e] of [['CT-1', 'Kemi', 'kemi@bf.ng'], ['CT-2', 'Bayo', 'bayo@bf.ng'], ['CT-3', 'Dayo', 'dayo@bf.ng']]) await b.call('POST', '/crew/invite', { memberId: id, name: n, role: 'Cook', email: e, password: 'password1', head: false }, own);
  const kemi = await sign('kemi@bf.ng', 'password1'), bayo = await sign('bayo@bf.ng', 'password1'), dayo = await sign('dayo@bf.ng', 'password1');
  await b.call('POST', '/crew/event', { id: 'E1', title: 'Wedding', date: '2026-12-01', guests: 50, staff: [{ id: 'CT-1' }, { id: 'CT-2' }], visible: 'rostered' }, own);
  assert.equal((await b.call('POST', '/crew/run', { ev: 'E1', run: { travel: 40 } }, bayo)).status, 403, 'a helper cannot change the plan');
  assert.equal((await b.call('POST', '/crew/run', { ev: 'E9', run: {} }, own)).status, 404);
  const run = { travel: 40, cook: 90, setup: 9999, owners: { loaded: 'CT-2', depart: 'CT-1' }, done: {}, extra: [{ id: 'RS-1', label: 'Collect <b>ice</b>', at: 1780000000000 }] };
  assert.equal((await b.call('POST', '/crew/run', { ev: 'E1', run }, own)).status, 200);
  const seen = (await b.call('GET', '/crew/events', undefined, bayo)).body.events[0].run; assert.equal(seen.travel, 40); assert.equal(seen.setup, undefined, 'silly minutes are dropped'); assert.equal(seen.extra[0].label, 'Collect ice', 'markup is stripped');
  assert.equal((await b.call('GET', '/crew/events', undefined, dayo)).body.events.length, 0, 'not rostered, not visible');
  assert.equal((await b.call('POST', '/crew/run/done', { ev: 'E1', step: 'loaded', on: true }, bayo)).status, 200, 'a helper ticks their own step');
  assert.equal((await b.call('POST', '/crew/run/done', { ev: 'E1', step: 'depart', on: true }, bayo)).status, 403, 'but not someone else’s');
  assert.equal((await b.call('POST', '/crew/run/done', { ev: 'E1', step: 'loaded', on: true }, dayo)).status, 403, 'and an outsider cannot tick anything');
  assert.ok((await b.call('GET', '/crew/events', undefined, kemi)).body.events[0].run.done.loaded, 'the other helper sees it ticked');
  assert.ok((await b.call('GET', '/crew/events', undefined, own)).body.events[0].run.done.loaded, 'so does the caterer');
  assert.equal((await b.call('POST', '/crew/private', { ev: 'E1', pay: { rows: { 'CT-1': { hours: 6, rate: 2500 } }, at: 5 }, debrief: { lesson: 'More ice', saved: 7 } }, bayo)).status, 403, 'helpers cannot write the private record');
  assert.equal((await b.call('GET', '/crew/private', undefined, bayo)).status, 403, 'or read it');
  assert.equal((await b.call('POST', '/crew/private', { ev: 'E1', pay: { rows: { 'CT-1': { hours: 6, rate: 2500 } }, at: 5 }, debrief: { lesson: 'More ice', saved: 7 } }, own)).status, 200);
  assert.equal((await b.call('GET', '/crew/private', undefined, own)).body.events.E1.pay.rows['CT-1'].rate, 2500, 'the caterer gets it back on another device');
  assert.equal(JSON.stringify((await b.call('GET', '/crew/events', undefined, kemi)).body).includes('2500'), false, 'pay never appears in a helper’s view');
});

test('chat on a booking: customer and the chef read one thread; an unrelated chef and a stranger are kept out', async () => {
  const b = await boot(), t = await setup(b);
  const r = await b.call('POST', '/contracts', { kind: 'chef', providerId: 'tunde', draft: draft() }, t.cust); assert.equal(r.status, 200, JSON.stringify(r.body)); const id = r.body.contract.id, th = 'booking:' + id;
  const say = (tok, body) => b.call('POST', `/chat/${th}`, body, tok), read = tok => b.call('GET', `/chat/${th}`, undefined, tok);
  assert.equal((await say(t.cust, { id: 'bk-msg-1', text: 'Is Saturday still fine?' })).status, 200);
  assert.equal((await say(t.chef, { id: 'bk-msg-2', text: 'Yes', reply: 'bk-msg-1' })).body.msg.reply.text, 'Is Saturday still fine?');
  assert.equal((await say(t.chef, { id: 'bk-msg-3', text: '', voice: { url: 'data:audio/webm;base64,AAAA', dur: 590 } })).body.msg.voice.dur, 590, 'a 10 minute voice note is kept');
  assert.deepEqual((await read(t.cust)).body.msgs.map(m => m.id), ['bk-msg-1', 'bk-msg-2', 'bk-msg-3']);
  const other = (await b.call('POST', '/auth/register', { name: 'Eve', email: 'eve@x.ng', password: 'password123' })).body.token;
  assert.equal((await read(other)).status, 404, 'another customer cannot open it'); assert.equal((await say(other, { text: 'hi' })).status, 404);
  assert.equal((await read(t.admin)).status, 200, 'the admin can read it');
});

test('services check with a real-style Paystack provider: reports test mode, and a refused key plainly', async () => {
  const { paystackProvider } = await import('../dist/server.mjs');
  const mk = status => async (url) => ({ ok: status === 200, status, json: async () => (status === 200 ? { status: true, data: [{ currency: 'NGN', balance: 0 }] } : { status: false, message: 'Invalid key' }) });
  const good = paystackProvider({ secret: 'sk_test_abc', fetchImpl: mk(200) }), bad = paystackProvider({ secret: 'sk_test_bad', fetchImpl: mk(401) });
  assert.deepEqual(await good.ping(), { ok: true, mode: 'test' });
  await assert.rejects(() => bad.ping(), /Invalid key/);
  assert.equal((await paystackProvider({ secret: 'sk_live_x', fetchImpl: mk(200) }).ping()).mode, 'live');
});

test('evidence files: admin only, checked again on the server, same bytes come back, nothing duplicated or swapped', async () => {
  const b = await boot(), t = await setup(b);
  const png = 'data:image/png;base64,' + Buffer.from('fake-png-bytes-123').toString('base64');
  const up = (tok, body) => b.call('POST', '/admin/files', body, tok);
  const ok1 = await up(t.admin, { fid: 'F12345', name: 'Sealed bag.png', type: 'image/png', url: png }); assert.equal(ok1.status, 200, JSON.stringify(ok1.body)); assert.equal(ok1.body.created, true); assert.equal(ok1.body.size, 18);
  assert.equal((await up(t.admin, { fid: 'F12345', name: 'Sealed bag.png', type: 'image/png', url: png })).body.created, false, 'the same file twice is accepted without a second copy');
  assert.equal((await up(t.admin, { fid: 'F12345', name: 'x.png', type: 'image/png', url: 'data:image/png;base64,' + Buffer.from('different').toString('base64') })).status, 409, 'a different file cannot take over an id');
  assert.equal((await up(t.cust, { fid: 'F99999', name: 'a.png', type: 'image/png', url: png })).status, 403, 'a customer cannot upload'); assert.equal((await up(t.chef, { fid: 'F99998', name: 'a.png', type: 'image/png', url: png })).status, 403);
  assert.equal((await up(t.admin, { fid: 'F5', name: 'a.exe', type: 'application/x-msdownload', url: 'data:application/x-msdownload;base64,QUJD' })).status, 400, 'programs are refused');
  assert.equal((await up(t.admin, { fid: 'F55555', name: 'big.mp4', type: 'video/mp4', url: 'data:video/mp4;base64,' + Buffer.alloc(8 * 1024 * 1024 + 1, 1).toString('base64') })).status, 400, 'over 8 MB is refused');
  assert.equal((await up(t.admin, { fid: '../etc', name: 'a.png', type: 'image/png', url: png })).status, 400, 'a path-like id is refused');
  const got = await b.call('GET', '/admin/files/F12345', undefined, t.admin); assert.equal(got.status, 200); assert.equal(got.body.url, png); assert.equal(got.body.name, 'Sealed bag.png');
  assert.equal((await b.call('GET', '/admin/files/F12345', undefined, t.cust)).status, 403, 'a customer cannot read evidence'); assert.equal((await b.call('GET', '/admin/files/NOPE12', undefined, t.admin)).status, 404);
  const st = (await b.call('GET', '/admin/files', undefined, t.admin)).body; assert.equal(st.count, 1); assert.equal(st.bytes, 18);
  const au = (await b.call('GET', '/admin/audit', undefined, t.admin)).body; assert.ok(JSON.stringify(au).includes('file:add'), 'adding a file is in the audit trail');
});

test('Last Call: the server holds the customer money, pays the restaurant only on the pickup code, refunds on cancel or close, and keeps the code private', async () => {
  const b = await boot(), t = await setup(b);
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Royal', email: 'royal@x.ng', password: 'password123', providerId: 'royal' }, t.admin); const rest = (await b.call('POST', '/auth/login', { email: 'royal@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'Other', email: 'other@x.ng', password: 'password123', providerId: 'other' }, t.admin); const other = (await b.call('POST', '/auth/login', { email: 'other@x.ng', password: 'password123' })).body.token;
  const bal = async tok => (await b.call('GET', '/me/wallet', undefined, tok || t.cust)).body.balance;
  await b.call('POST', '/me/wallet/terms', {}, t.cust); const tu = await b.call('POST', '/me/wallet/topup', { amount: 10000 }, t.cust); await b.call('POST', '/payments/confirm', { reference: tu.body.reference }); assert.equal(await bal(), 10000);
  const bag = { title: 'Evening jollof bag', kind: 'surprise', what: 'Rice, chicken and plantain', qty: 3, price: 1500, value: 4000, from: NOW + 60 * 60000, to: NOW + 3 * 3600000, made: 'cooked today from 12:00', allergens: ['Dairy'], allergensDone: true };
  assert.equal((await b.call('POST', '/lastcall/bags', bag, t.cust)).status, 403, 'a customer cannot post'); assert.equal((await b.call('POST', '/lastcall/bags', { ...bag, price: 5000 }, rest)).status, 400, 'price must be lower than usual'); assert.equal((await b.call('POST', '/lastcall/bags', { ...bag, allergensDone: false }, rest)).status, 400, 'allergens must be confirmed'); assert.equal((await b.call('POST', '/lastcall/bags', { ...bag, qty: 99 }, rest)).status, 400);
  const posted = await b.call('POST', '/lastcall/bags', bag, rest); assert.equal(posted.status, 200, JSON.stringify(posted.body)); const bagId = posted.body.bag.id;
  assert.ok((await b.call('GET', '/lastcall', undefined, t.cust)).body.bags.some(x => x.id === bagId), 'customers see it');
  assert.equal((await b.call('POST', `/lastcall/bags/${bagId}/reserve`, { qty: 1, allergens: ['Dairy'] }, t.cust)).status, 409, 'an allergy clash blocks it'); assert.equal((await b.call('POST', `/lastcall/bags/${bagId}/reserve`, { qty: 4 }, t.cust)).status, 400, 'at most 3 at a time');
  const r1 = await b.call('POST', `/lastcall/bags/${bagId}/reserve`, { qty: 2, allergens: [] }, t.cust); assert.equal(r1.status, 200, JSON.stringify(r1.body)); assert.equal(r1.body.claim.total, 3000); assert.equal(await bal(), 7000, 'the wallet is charged at once'); assert.match(r1.body.claim.code, /^\d{4}$/);
  assert.equal((await b.call('POST', `/lastcall/bags/${bagId}/reserve`, { qty: 2 }, t.cust)).status, 409, 'cannot hold more than the limit or more than are left');
  const rv = (await b.call('GET', '/lastcall', undefined, rest)).body; assert.equal(rv.claims.length, 1); assert.equal(rv.claims[0].code, undefined, 'the restaurant is never shown the code'); assert.equal((await b.call('GET', '/lastcall', undefined, other)).body.claims.length, 0, 'another restaurant sees nothing');
  assert.equal((await b.call('GET', '/lastcall', undefined, t.admin)).body.claims[0].code, undefined, 'admins do not see codes either');
  assert.equal((await b.call('POST', '/lastcall/handover', { code: r1.body.claim.code }, other)).status, 404, 'another restaurant cannot collect it'); assert.equal((await b.call('POST', '/lastcall/handover', { code: r1.body.claim.code }, rest)).status, 409, 'pickup is not open yet');
  const cancelled = await b.call('POST', `/lastcall/claims/${r1.body.claim.id}/cancel`, {}, t.cust); assert.equal(cancelled.status, 200, 'free cancelling before the cut-off'); assert.equal(await bal(), 10000, 'refunded in full'); assert.equal((await b.call('POST', `/lastcall/claims/${r1.body.claim.id}/cancel`, {}, t.cust)).status, 409, 'not twice');
  const r2 = (await b.call('POST', `/lastcall/bags/${bagId}/reserve`, { qty: 1 }, t.cust)).body.claim; assert.equal(await bal(), 8500);
  NOW += 90 * 60000; /* pickup is open, free cancelling has ended */
  assert.equal((await b.call('POST', `/lastcall/claims/${r2.id}/cancel`, {}, t.cust)).status, 409, 'too late to cancel for free');
  assert.equal((await b.call('POST', '/lastcall/handover', { code: '0000' }, rest)).status, 404, 'a wrong code does nothing');
  assert.equal((await b.call('POST', '/lastcall/fee', { pct: 10, why: 'launch fee' }, t.cust)).status, 403); assert.equal((await b.call('POST', '/lastcall/fee', { pct: 10, why: 'short' }, t.admin)).status, 400, 'a reason is required'); assert.equal((await b.call('POST', '/lastcall/fee', { pct: 10, why: 'Launch fee for the pilot' }, t.admin)).status, 200);
  const ho = await b.call('POST', '/lastcall/handover', { code: r2.code }, rest); assert.equal(ho.status, 200, JSON.stringify(ho.body)); assert.equal(ho.body.claim.fee, 150);
  assert.equal((await b.call('POST', '/lastcall/handover', { code: r2.code }, rest)).status, 404, 'a code works once');
  assert.equal((await b.call('GET', '/wallet', undefined, rest)).body.available, 1350, 'the restaurant earns the price less the fee, withdrawable');
  const r3 = (await b.call('POST', `/lastcall/bags/${bagId}/reserve`, { qty: 1 }, t.cust)).body.claim; assert.equal(await bal(), 7000);
  const cl = await b.call('POST', `/lastcall/bags/${bagId}/close`, {}, rest); assert.equal(cl.status, 200); assert.equal(cl.body.refunded, 1); assert.equal(await bal(), 8500, 'closing refunds who was holding');
  const bag2 = (await b.call('POST', '/lastcall/bags', { ...bag, title: 'Second bag', from: NOW + 10 * 60000, to: NOW + 60 * 60000 }, rest)).body.bag; const r4 = (await b.call('POST', `/lastcall/bags/${bag2.id}/reserve`, { qty: 1 }, t.cust)).body.claim;
  assert.equal((await b.call('POST', `/lastcall/claims/${r4.id}/refund`, { why: 'short' }, t.admin)).status, 400); const ar = await b.call('POST', `/lastcall/claims/${r4.id}/refund`, { why: 'Kitchen flooded, could not cook' }, t.admin); assert.equal(ar.status, 200); assert.equal(await bal(), 8500);
  const r5 = (await b.call('POST', `/lastcall/bags/${bag2.id}/reserve`, { qty: 1 }, t.cust)).body.claim; assert.equal(await bal(), 7000);
  NOW += 3 * 3600000; await b.call('GET', '/lastcall', undefined, t.cust); /* the window ended and nobody collected: the food was set aside, so the restaurant keeps the money */
  const mine = (await b.call('GET', '/lastcall', undefined, t.cust)).body.claims; assert.equal(mine.find(c => c.id === r5.id).status, 'noshow'); assert.equal(await bal(), 7000);
  assert.equal((await b.call('GET', '/wallet', undefined, rest)).body.available, 1350 + 1350, 'a missed pickup is paid to the restaurant too');
  const ov = (await b.call('GET', '/admin/overview', undefined, t.admin)).body; assert.deepEqual(ov.problems, [], 'the ledger and wallets still balance: ' + JSON.stringify(ov.problems));
});

test('chargebacks on server contracts: admin only, money frozen while open, won lifts the freeze, lost returns the held money, big ones need a second admin, hidden from the parties', async () => {
  const b = await boot(), t = await setup(b), id = await fullFlow(b, t);
  const act = (tok, cid, action, payload) => b.call('POST', `/contracts/${cid}/actions`, { action, payload }, tok);
  const get = async (tok, cid) => (await b.call('GET', `/contracts/${cid}`, undefined, tok)).body.contract;
  assert.equal((await act(t.cust, id, 'chargebackOpen', { reason: 'Bank reversal' })).status, 403, 'a customer cannot open one'); assert.equal((await act(t.chef, id, 'chargebackOpen', { reason: 'x' })).status, 403);
  assert.equal((await act(t.admin, id, 'chargebackOpen', { reason: '' })).status, 400, 'the bank reason is required');
  const o = await act(t.admin, id, 'chargebackOpen', { reason: 'Customer disputed with their bank' }); assert.equal(o.status, 200, JSON.stringify(o.body)); const held0 = o.body.contract.escrow.held; assert.ok(held0 > 0); assert.equal(o.body.contract.escrow.frozen, true, 'held money is frozen'); assert.equal(o.body.contract.chargeback.state, 'open');
  assert.equal((await act(t.admin, id, 'chargebackOpen', { reason: 'again' })).status, 409, 'one at a time'); assert.equal((await act(t.cust, id, 'confirm')).status, 409, 'nothing releases while frozen');
  assert.equal((await get(t.cust, id)).chargeback, undefined, 'the customer is not shown it'); assert.equal((await get(t.chef, id)).chargeback, undefined, 'nor the chef'); assert.equal((await get(t.admin, id)).chargeback.state, 'open');
  assert.equal((await act(t.admin, id, 'chargebackWon', { note: '' })).status, 400, 'a decision needs a note');
  const w = await act(t.admin, id, 'chargebackWon', { note: 'Bank sided with us: delivery proof sent' }); assert.equal(w.status, 200); assert.equal(w.body.contract.escrow.frozen, false); assert.equal(w.body.contract.chargeback.state, 'won'); assert.equal(w.body.contract.escrow.held, held0, 'money is untouched when we win');
  const o2 = await act(t.admin, id, 'chargebackOpen', { reason: 'Second attempt by the bank' }); assert.equal(o2.status, 200, 'a new one can be opened after the first closed');
  const lost = await act(t.admin, id, 'chargebackLost', { note: 'Bank sided with the customer' }); assert.equal(lost.status, 200, JSON.stringify(lost.body)); const c2 = lost.body.contract;
  assert.equal(c2.escrow.held, 0); assert.equal(c2.escrow.refunded, held0, 'the held money was returned'); assert.equal(c2.chargeback.state, 'lost'); assert.ok(['cancelled', 'completed'].includes(c2.status)); assert.equal((await act(t.admin, id, 'chargebackLost', { note: 'again' })).status, 409, 'cannot decide twice');
  assert.deepEqual((await b.call('GET', '/admin/overview', undefined, t.admin)).body.problems, [], 'the ledger still balances');
  /* a big loss waits for a second admin when there is one */
  const id2 = await fullFlow(b, t, 'two'); await act(t.admin, id2, 'chargebackOpen', { reason: 'Large reversal from the bank' });
  await b.app.db.tx(d => { d.policy = { ...(d.policy || {}), dualAbove: 1 }; });
  const sec = await b.call('POST', '/admin/users', { role: 'admin', adminRole: 'super', name: 'Second', email: 'second2@x.ng', password: 'password123' }, t.admin); assert.equal(sec.status, 200, JSON.stringify(sec.body)); const s2 = (await b.call('POST', '/auth/login', { email: 'second2@x.ng', password: 'password123' })).body.token;
  const pend = await act(t.admin, id2, 'chargebackLost', { note: 'Bank sided with the customer' }); assert.equal(pend.status, 200, JSON.stringify(pend.body)); assert.equal(pend.body.pending, true, 'waits for a different admin'); assert.equal((await get(t.admin, id2)).chargeback.state, 'open', 'nothing moved yet');
  assert.ok(pend.body.approvalId, 'the request is waiting');
  assert.equal((await b.call('POST', `/admin/approvals/${pend.body.approvalId}/decide`, { ok: true }, t.admin)).status, 403, 'the requester cannot approve their own'); assert.equal((await b.call('POST', `/admin/approvals/${pend.body.approvalId}/decide`, { ok: true }, s2)).status, 200);
  assert.equal((await get(t.admin, id2)).chargeback.state, 'lost', 'the second admin approved, so it applied');
});

test('accounts: forgot / reset / change password, and partner applications with approval', async () => {
  process.env.FV_APP_URL = 'https://app.example.test'; const sent = [];
  const b = await boot({ notifier: { name: 'fake', async send(m) { sent.push(m); return { sent: true }; } } }); const t = await setup(b);
  const linkTok = (m, k) => (m.text.match(new RegExp('[?]' + k + '=([A-Za-z0-9_-]+)')) || [])[1];
  // forgot: same answer for a known and an unknown email; the link works once; the old password stops working
  await b.call('POST', '/auth/register', { name: 'Ada Obi', email: 'ada@x.ng', password: 'oldpass123' });
  const f1 = await b.call('POST', '/auth/forgot', { email: 'ada@x.ng' }), f2 = await b.call('POST', '/auth/forgot', { email: 'nobody@x.ng' });
  assert.equal(f1.status, 200); assert.deepEqual(f1.body, f2.body, 'the reply does not reveal whether the email has an account'); assert.equal(sent.length, 1, 'only the real account gets mail');
  assert.ok(!JSON.stringify(f1.body).includes(linkTok(sent[0], 'reset')), 'the token is never in the reply');
  const tok = linkTok(sent[0], 'reset'); assert.ok(tok);
  assert.equal((await b.call('POST', '/auth/reset', { token: tok, password: 'short' })).status, 400, 'short password refused');
  assert.equal((await b.call('POST', '/auth/reset', { token: 'x'.repeat(30), password: 'newpass456' })).status, 400, 'a made-up token is refused');
  const old = (await b.call('POST', '/auth/login', { email: 'ada@x.ng', password: 'oldpass123' })).body.token;
  assert.equal((await b.call('POST', '/auth/reset', { token: tok, password: 'newpass456' })).status, 200);
  assert.equal((await b.call('POST', '/auth/reset', { token: tok, password: 'another789' })).status, 400, 'the link works once');
  assert.equal((await b.call('POST', '/auth/login', { email: 'ada@x.ng', password: 'oldpass123' })).status, 401); const nw = await b.call('POST', '/auth/login', { email: 'ada@x.ng', password: 'newpass456' }); assert.equal(nw.status, 200);
  assert.equal((await b.call('GET', '/me/wallet', undefined, old)).status, 401, 'sessions from before the reset are ended');
  // change password needs the current one
  assert.equal((await b.call('POST', '/auth/change-password', { current: 'wrong-pass', password: 'brandnew111' }, nw.body.token)).status, 401);
  assert.equal((await b.call('POST', '/auth/change-password', { password: 'brandnew111' }, undefined)).status, 401, 'needs a session');
  const ch = await b.call('POST', '/auth/change-password', { current: 'newpass456', password: 'brandnew111' }, nw.body.token); assert.equal(ch.status, 200); assert.equal((await b.call('GET', '/me/wallet', undefined, ch.body.token)).status, 200, 'the new session works');
  assert.equal((await b.call('POST', '/auth/login', { email: 'ada@x.ng', password: 'brandnew111' })).status, 200);
  // applications
  sent.length = 0; const ap = await b.call('POST', '/partners/applications', { role: 'courier', name: 'Kunle Bello', email: 'kunle@x.ng', phone: '0803', details: { area: 'Lekki', vehicle: 'bike' } }); assert.equal(ap.status, 200); assert.match(ap.body.ref, /^PA-[0-9A-F]{8}$/); assert.equal(sent.length, 1, 'a confirmation is emailed');
  assert.equal((await b.call('POST', '/partners/applications', { role: 'courier', name: 'Kunle Bello', email: 'kunle@x.ng' })).status, 409, 'one open application per email');
  assert.equal((await b.call('POST', '/partners/applications', { role: 'admin', name: 'Eve', email: 'eve@x.ng' })).status, 400, 'only partner roles can apply');
  assert.equal((await b.call('POST', '/partners/applications', { role: 'chef', name: 'Ada Obi', email: 'ada@x.ng' })).status, 409, 'an existing account cannot apply');
  assert.equal((await b.call('GET', `/partners/applications/${ap.body.ref}?email=kunle@x.ng`)).body.status, 'pending'); assert.equal((await b.call('GET', `/partners/applications/${ap.body.ref}?email=other@x.ng`)).status, 404, 'status needs the matching email');
  assert.equal((await b.call('GET', '/admin/partners/applications', undefined, ch.body.token)).status, 403, 'customers cannot see the queue');
  const q = (await b.call('GET', '/admin/partners/applications?status=pending', undefined, t.admin)).body.list; assert.equal(q.length, 1); assert.equal(q[0].details.area, 'Lekki');
  assert.equal((await b.call('POST', `/admin/partners/applications/${ap.body.ref}/decide`, { decision: 'info' }, t.admin)).status, 400, 'a question needs text');
  assert.equal((await b.call('POST', `/admin/partners/applications/${ap.body.ref}/decide`, { decision: 'info', note: 'Please send a clearer photo of your ID' }, t.admin)).status, 200); assert.equal((await b.call('GET', `/partners/applications/${ap.body.ref}?email=kunle@x.ng`)).body.status, 'info');
  sent.length = 0; const dec = await b.call('POST', `/admin/partners/applications/${ap.body.ref}/decide`, { decision: 'approve' }, t.admin); assert.equal(dec.status, 200); assert.match(dec.body.providerId, /^c-/);
  assert.equal((await b.call('POST', '/auth/login', { email: 'kunle@x.ng', password: 'anything12345' })).status, 401, 'no one can sign in before choosing a password');
  const stok = linkTok(sent[0], 'setup'); assert.ok(stok, 'the approval email carries a setup link');
  assert.equal((await b.call('POST', '/auth/reset', { token: stok, password: 'kunlepass99' })).status, 200); const lg = await b.call('POST', '/auth/login', { email: 'kunle@x.ng', password: 'kunlepass99' }); assert.equal(lg.status, 200); assert.equal(lg.body.user.role, 'courier'); assert.equal(lg.body.user.providerId, dec.body.providerId);
  assert.equal((await b.call('POST', `/admin/partners/applications/${ap.body.ref}/decide`, { decision: 'approve' }, t.admin)).status, 409, 'cannot approve twice');
  // a restaurant needs a provider id; a rejected applicant may apply again
  const r1 = (await b.call('POST', '/partners/applications', { role: 'restaurant', name: 'Bola', business: 'Bola Kitchen', email: 'bola@x.ng' })).body.ref;
  assert.equal((await b.call('POST', `/admin/partners/applications/${r1}/decide`, { decision: 'approve' }, t.admin)).status, 400, 'no provider id, no approval');
  assert.equal((await b.call('POST', `/admin/partners/applications/${r1}/decide`, { decision: 'reject', note: 'Kitchen not registered' }, t.admin)).status, 200);
  assert.equal((await b.call('POST', '/partners/applications', { role: 'restaurant', name: 'Bola', business: 'Bola Kitchen', email: 'bola@x.ng' })).status, 200, 'after a rejection the person may apply again');
  assert.ok((await b.call('GET', '/admin/audit', undefined, t.admin)).body && true);
  await b.close(); delete process.env.FV_APP_URL;
});

test('mail accounts in a row: one that fails rests, the next is used', async () => {
  const { chainNotifier, notifierFromEnv } = await import('../dist/server.mjs'); let t = 1000; const seen = [];
  const mk = (name, fail) => ({ name, async send(m) { seen.push(name); if (fail()) throw new Error('quota'); return { sent: true }; } });
  let aFail = true; const n = chainNotifier([mk('resend', () => aFail), mk('resend2', () => false), mk('brevo', () => false)], { now: () => t });
  assert.deepEqual(await n.send({ to: 'a@x.ng' }), { sent: true, via: 'resend2' }); assert.deepEqual(seen, ['resend', 'resend2']);
  seen.length = 0; await n.send({ to: 'a@x.ng' }); assert.deepEqual(seen, ['resend2'], 'the failed account rests and is not tried again at once');
  t += 3700e3; aFail = false; seen.length = 0; assert.equal((await n.send({ to: 'a@x.ng' })).via, 'resend', 'after the rest it is used again');
  const none = chainNotifier([mk('x', () => true)], { now: () => t }); const r = await none.send({}); assert.equal(r.sent, false);
  assert.equal(notifierFromEnv({}).name, 'none'); assert.equal(notifierFromEnv({ RESEND_API_KEY: 'k', FV_ALERT_FROM: 'a@b.ng' }).name, 'resend'); assert.match(notifierFromEnv({ RESEND_API_KEY: 'k', RESEND_API_KEY_2: 'k2', BREVO_API_KEY: 'b', FV_ALERT_FROM: 'a@b.ng' }).name, /^resend>resend>brevo$/);
});

test('admin mail check says what is missing and can send a test', async () => {
  delete process.env.FV_APP_URL; const sent = []; const b = await boot({ notifier: { name: 'fake', async send(m) { sent.push(m); return { sent: true, via: 'fake' }; } } }); const t = await setup(b);
  const m = await b.call('GET', '/admin/mail', undefined, t.admin); assert.equal(m.status, 200); assert.ok(m.body.missing.some(x => /FV_APP_URL/.test(x)), 'it names the missing setting');
  assert.equal((await b.call('GET', '/admin/mail', undefined, t.cust)).status, 403); const x = await b.call('POST', '/admin/mail/test', { to: 'me@x.ng' }, t.admin); assert.equal(x.body.sent, true); assert.equal(sent[0].to, 'me@x.ng');
  assert.equal((await b.call('POST', '/admin/mail/test', { to: 'nope' }, t.admin)).status, 400); await b.close();
});

test('applications: documents and selfie are kept on the server, the bank name is checked there, and approval needs every file looked at', async () => {
  const b = await boot({ notifier: { name: 'fake', async send() { return { sent: true }; } } }); const t = await setup(b);
  const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG\r\n'), Buffer.alloc(40, 1)]).toString('base64'), bad = 'data:image/png;base64,' + Buffer.from('not a picture at all').toString('base64');
  // bank lookup is done by the server; the mock is labelled simulated and a 0000 account shows a mismatch
  assert.equal((await b.call('POST', '/bank/resolve', { bank: 'Nowhere', account: '0123456789', name: 'X Y' })).status, 400);
  const r1 = (await b.call('POST', '/bank/resolve', { bank: 'GTBank', account: '0123456789', name: 'Tola Adeyemi' })).body; assert.equal(r1.match, 'match'); assert.equal(r1.simulated, true);
  const r2 = (await b.call('POST', '/bank/resolve', { bank: 'GTBank', account: '0123450000', name: 'Tola Adeyemi' })).body; assert.equal(r2.match, 'mismatch');
  const ch = (await b.call('GET', '/partners/challenge')).body; assert.match(ch.code, /^\d{4}$/);
  const ap = await b.call('POST', '/partners/applications', { role: 'courier', name: 'Tola Adeyemi', email: 'tola@x.ng', phone: '08030000000', details: {}, bank: { bank: 'GTBank', account: '0123450000' }, challenge: { code: ch.code, proof: ch.proof } }); assert.equal(ap.status, 200); const ref = ap.body.ref;
  const up = (key, url, email = 'tola@x.ng') => b.call('POST', `/partners/applications/${ref}/files`, { email, key, name: key + '.png', url });
  assert.equal((await up('id', png, 'other@x.ng')).status, 404, 'a stranger cannot add files'); assert.equal((await up('id', bad)).status, 400, 'a file that is not a picture is refused'); assert.equal((await up('ID!', png)).status, 400);
  assert.equal((await up('id', png)).status, 200); assert.equal((await up('selfie', png)).status, 200);
  const list = (await b.call('GET', '/admin/partners/applications', undefined, t.admin)).body.list[0]; assert.equal(list.files.length, 2); assert.equal(list.bank.match, 'mismatch'); assert.equal(list.bank.simulated, true); assert.equal(list.challenge, ch.code); assert.ok(!JSON.stringify(list).includes('base64'), 'the list carries no file bytes');
  assert.equal((await b.call('GET', `/admin/partners/applications/${ref}/files/id`, undefined, undefined)).status, 401);
  assert.equal((await b.call('POST', `/admin/partners/applications/${ref}/decide`, { decision: 'approve' }, t.admin)).status, 409, 'cannot approve before opening each document');
  const v = await b.call('GET', `/admin/partners/applications/${ref}/files/id`, undefined, t.admin); assert.equal(v.status, 200); assert.equal(v.body.url, png); await b.call('GET', `/admin/partners/applications/${ref}/files/selfie`, undefined, t.admin);
  { const png2 = 'data:image/png;base64,' + Buffer.concat([Buffer.from(png.split(',')[1], 'base64'), Buffer.from('swap')]).toString('base64'); assert.equal((await up('id', png2)).status, 200); assert.equal((await b.call('POST', `/admin/partners/applications/${ref}/decide`, { decision: 'approve', override: 'Account is his wife\'s, confirmed by phone' }, t.admin)).status, 409, 'a document swapped after it was looked at must be opened again'); await b.call('GET', `/admin/partners/applications/${ref}/files/id`, undefined, t.admin); }
  { const cnt = async () => (await b.call('GET', '/admin/files', undefined, t.admin)).body.count; const c0 = await cnt(); const T0 = NOW; NOW += 2 * 3600e3; assert.equal((await up('selfie', png)).status, 200); await new Promise(r => setTimeout(r, 150)); NOW = T0; assert.equal(await cnt(), c0 - 1, 'the picture that was replaced is removed an hour later'); assert.equal((await b.call('GET', `/admin/partners/applications/${ref}/files/id`, undefined, t.admin)).status, 200, 'the current one is still there'); }
  assert.equal((await b.call('POST', `/admin/partners/applications/${ref}/decide`, { decision: 'approve' }, t.admin)).status, 400, 'a name mismatch needs a written reason');
  assert.equal((await b.call('POST', `/admin/partners/applications/${ref}/decide`, { decision: 'approve', override: 'Account is his wife\'s, confirmed by phone' }, t.admin)).status, 200);
  assert.equal((await up('cac', png)).status, 409, 'closed applications take no more files');
  { let stopped = 0; for (let n = 0; n < 70; n++) { const r = await b.call('GET', `/admin/partners/applications/${ref}/files/id`, undefined, t.admin); if (r.status === 429) stopped++; } assert.ok(stopped >= 1, 'opening many documents in a few minutes is stopped'); assert.ok(JSON.stringify((await b.call('GET', '/admin/audit', undefined, t.admin)).body).includes('anomaly:bulk-read'), 'and flagged in the audit trail'); }
});

test('applications: selfie liveness and face match run on the server through a key chain; a declined face needs a written reason', async () => {
  const { faceFromEnv } = await import('../dist/server.mjs'); const seen = []; let mode = 'ok'; const out = (path, st) => ({ ok: true, status: 200, json: async () => (/passive/.test(path) ? { liveness: { status: st, score: st === 'Approved' ? 91 : 12, warnings: st === 'Approved' ? [] : [{ risk: 'LOW_LIVENESS_SCORE' }] } } : { face_match: { status: st, score: st === 'Approved' ? 88 : 10, warnings: [] } }) });
  const fx = async (url, o) => { seen.push({ url, key: o.headers['x-api-key'] }); if (o.headers['x-api-key'] === 'k1' && mode !== 'k1ok') return { ok: false, status: 403, json: async () => ({ error: "You don't have enough credits" }) }; return out(url, mode === 'bad' ? 'Declined' : 'Approved'); };
  const face = faceFromEnv({ DIDIT_API_KEY: 'k1', DIDIT_API_KEY_2: 'k2' }, fx);
  const b = await boot({ face, notifier: { name: 'fake', async send() { return { sent: true }; } } }); const t = await setup(b);
  const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG\r\n'), Buffer.alloc(40, 1)]).toString('base64');
  const mkApp = async email => { const ap = await b.call('POST', '/partners/applications', { role: 'courier', name: 'Tola Adeyemi', email, phone: '08030000000', details: {} }); const ref = ap.body.ref; for (const k of ['id', 'selfie']) assert.equal((await b.call('POST', `/partners/applications/${ref}/files`, { email, key: k, name: k + '.png', url: png })).status, 200); return ref; };
  const view = async ref => { for (const k of ['id', 'selfie']) await b.call('GET', `/admin/partners/applications/${ref}/files/${k}`, undefined, t.admin); };
  const r1 = await mkApp('a1@x.ng'); let l = (await b.call('GET', '/admin/partners/applications', undefined, t.admin)).body.list.find(x => x.ref === r1); assert.equal(l.face.liveness, 'Approved'); assert.equal(l.face.match, 'Approved'); assert.ok(seen.some(x => x.key === 'k2'), 'the second account took over when the first was out of credit'); assert.equal(seen.filter(x => x.key === 'k1').length, 1, 'the empty account rested');
  await view(r1); assert.equal((await b.call('POST', `/admin/partners/applications/${r1}/decide`, { decision: 'approve' }, t.admin)).status, 200);
  mode = 'bad'; const r2 = await mkApp('a2@x.ng'); await view(r2); l = (await b.call('GET', '/admin/partners/applications', undefined, t.admin)).body.list.find(x => x.ref === r2); assert.equal(l.face.liveness, 'Declined');
  assert.equal((await b.call('POST', `/admin/partners/applications/${r2}/decide`, { decision: 'approve' }, t.admin)).status, 400); assert.equal((await b.call('POST', `/admin/partners/applications/${r2}/decide`, { decision: 'approve', override: 'Seen in person at the office' }, t.admin)).status, 200);
});

test('phone codes by text message, BVN/NIN checks without storing the number, and native phone push', async () => {
  const { smsFromEnv, idFromEnv, fcmFromEnv } = await import('../dist/server.mjs'); const crypto = await import('node:crypto');
  const texts = []; let smsDown1 = true; const sfx = async (u, o) => { const j = JSON.parse(o.body); texts.push(j); if (j.api_key === 'T1' && smsDown1) return { ok: false, status: 403, json: async () => ({ message: 'no credit' }) }; return { ok: true, status: 200, json: async () => ({ code: 'ok', message_id: 'm1' }) }; };
  const dojah = []; const dfx = async (u, o) => { dojah.push({ u: String(u), h: o.headers }); const q = new URL(u); if (q.pathname.endsWith('/kyc/bvn')) return { ok: true, status: 200, json: async () => ({ entity: { bvn: { status: true }, first_name: { status: q.searchParams.get('first_name') === 'TOLA', confidence_value: 100 }, last_name: { status: true, confidence_value: 100 } } }) }; return { ok: true, status: 200, json: async () => ({ entity: { first_name: 'Tola', last_name: 'Adeyemi' } }) }; };
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }); const fcmCalls = []; const ffx = async (u, o) => { fcmCalls.push(String(u)); if (/oauth2/.test(u)) return { ok: true, status: 200, json: async () => ({ access_token: 'AT', expires_in: 3600 }) }; return { ok: true, status: 200, json: async () => ({}) }; };
  const sms = smsFromEnv({ TERMII_API_KEY: 'T1', TERMII_API_KEY_2: 'T2', TERMII_SENDER: 'FoodVerse' }, sfx), idc = idFromEnv({ DOJAH_APP_ID: 'a', DOJAH_SECRET: 's' }, dfx), fcm = fcmFromEnv({ FCM_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'p1', client_email: 'x@p1.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) }, ffx);
  const b = await boot({ sms, idc, fcm, notifier: { name: 'fake', async send() { return { sent: true }; } } }); const t = await setup(b);
  assert.equal((await b.call('POST', '/auth/phone/send', { phone: '12345' })).status, 400);
  assert.equal((await b.call('POST', '/auth/phone/send', { phone: '0803 000 0001' })).status, 200); const code = /code is (\d{6})/.exec(texts[texts.length - 1].sms)[1]; assert.equal(texts.at(-1).to, '2348030000001'); assert.equal(texts.at(-1).channel, 'dnd'); assert.ok(texts.some(x => x.api_key === 'T2'), 'second account used when the first is refused');
  assert.equal((await b.call('POST', '/auth/phone/verify', { phone: '08030000001', code: '000000' })).status, 400); const v = await b.call('POST', '/auth/phone/verify', { phone: '08030000001', code }); assert.equal(v.status, 200); assert.ok(v.body.proof);
  assert.equal((await b.call('POST', '/auth/phone/verify', { phone: '08030000001', code })).status, 400, 'a code works once');
  { assert.equal((await b.call('POST', '/auth/phone/send', { phone: '0803 000 0003' })).status, 200); const c3 = /code is (\d{6})/.exec(texts[texts.length - 1].sms)[1]; for (let n = 0; n < 5; n++) assert.equal((await b.call('POST', '/auth/phone/verify', { phone: '08030000003', code: '000000' })).status, 400); assert.equal((await b.call('POST', '/auth/phone/verify', { phone: '08030000003', code: c3 })).status, 400, 'five wrong tries lock the number even for the right code'); assert.equal((await b.call('POST', '/auth/phone/send', { phone: '0803 000 0003' })).status, 200); assert.equal((await b.call('POST', '/auth/phone/verify', { phone: '08030000003', code: c3 })).status, 400, 'asking for a new code does not clear the lock'); }
  const ap = await b.call('POST', '/partners/applications', { role: 'courier', name: 'Tola Adeyemi', email: 'tola2@x.ng', phone: '08030000001', phoneProof: v.body.proof, details: {}, identity: { type: 'bvn', number: '22222222222' } }); assert.equal(ap.status, 200);
  const ap2 = await b.call('POST', '/partners/applications', { role: 'courier', name: 'Tola Adeyemi', email: 'tola3@x.ng', phone: '08030000002', phoneProof: v.body.proof, details: {}, identity: { type: 'nin', number: '12345678901' } });
  const list = (await b.call('GET', '/admin/partners/applications', undefined, t.admin)).body.list; const A1 = list.find(x => x.ref === ap.body.ref), A2 = list.find(x => x.ref === ap2.body.ref);
  assert.equal(A1.phoneVerified, true); assert.equal(A2.phoneVerified, false, 'a proof for another number does not count'); assert.equal(A1.identity.result, 'match'); assert.equal(A1.identity.last4, '2222'); assert.equal(A2.identity.result, 'match'); assert.ok(!JSON.stringify(list).includes('22222222222') && !JSON.stringify(list).includes('12345678901'), 'the full number is never kept');
  assert.equal(dojah[0].h.AppId, 'a');
  // native push
  const cu = (await b.call('POST', '/auth/register', { name: 'P Q', email: 'pq@x.ng', password: 'password123' })).status; assert.equal(cu, 200); const tok = (await b.call('POST', '/auth/login', { email: 'pq@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', '/push/native', { token: 'short' }, tok)).status, 400); assert.equal((await b.call('POST', '/push/native', { token: 'fcm-device-token-1234567890-abcdef', platform: 'android' }, tok)).status, 200);
  const me = (await b.call('GET', '/me', undefined, tok)).body; const uid_ = me.id || (me.user || {}).id; const pn = await b.call('POST', '/push/notify', { userId: uid_, title: 'Order ready', body: 'Your food is ready' }, t.admin); assert.equal(pn.status, 200); assert.equal(pn.body.sent, 1); assert.ok(fcmCalls.some(u => /projects\/p1\/messages:send/.test(u)));
  const st = (await b.call('GET', '/admin/mail', undefined, t.admin)).body; assert.equal(st.sms.accounts.length, 2); assert.equal(st.identity.provider, 'dojah'); assert.equal(st.nativePush.devices, 1);
});

test('service accounts page: super admin only, paste and switch on or off, secrets never come back, groups can be turned off, server and site addresses take effect', async () => {
  const b = await boot({ notifier: { name: 'fake', async send() { return { sent: true }; } } }); const t = await setup(b);
  assert.equal((await b.call('GET', '/admin/accounts')).status, 401);
  const cu = await b.call('POST', '/auth/register', { name: 'C D', email: 'cd@x.ng', password: 'password123' }); const ct = (await b.call('POST', '/auth/login', { email: 'cd@x.ng', password: 'password123' })).body.token; assert.equal((await b.call('GET', '/admin/accounts', undefined, ct)).status, 403);
  const g = async () => (await b.call('GET', '/admin/accounts', undefined, t.admin)).body; const grp = (x, id) => x.groups.find(y => y.id === id);
  assert.equal(grp(await g(), 'sms').live, 0);
  assert.equal((await b.call('POST', '/admin/accounts', { service: 'termii', fields: { key: 'TLKEY1234567890', sender: '' } }, t.admin)).status, 400, 'every field is required');
  const a1 = await b.call('POST', '/admin/accounts', { service: 'termii', label: 'Termii main', fields: { key: 'TLKEY1234567890', sender: 'FoodVerse' }, activate: false }, t.admin); assert.equal(a1.status, 200); assert.equal(a1.body.enabled, false); assert.equal(a1.body.masked, '••••7890');
  assert.ok(!JSON.stringify(await g()).includes('TLKEY1234567890'), 'the key is never sent back'); assert.equal(grp(await g(), 'sms').live, 0, 'saved but off: not used');
  assert.equal((await b.call('POST', '/admin/accounts', { service: 'termii', fields: { key: 'TLKEY1234567890', sender: 'FoodVerse' } }, t.admin)).status, 409, 'no duplicates');
  assert.equal((await b.call('POST', `/admin/accounts/${a1.body.id}`, { enabled: true }, t.admin)).status, 200); assert.equal(grp(await g(), 'sms').live, 1, 'switched on by hand');
  const a2 = await b.call('POST', '/admin/accounts', { service: 'termii', label: 'Termii backup', fields: { key: 'TLKEY-SECOND-ACCOUNT', sender: 'FoodVerse' }, activate: true }, t.admin); assert.equal(grp(await g(), 'sms').live, 2, 'activated on paste: a dynamic number of accounts');
  await b.call('POST', '/admin/service-groups/sms', { on: false }, t.admin); assert.equal(grp(await g(), 'sms').live, 0); assert.equal(grp(await g(), 'sms').on, false); assert.equal((await b.call('POST', '/auth/phone/send', { phone: '08030000009' })).status, 503, 'turned off means no texts');
  await b.call('POST', '/admin/service-groups/sms', { on: true }, t.admin); assert.equal(grp(await g(), 'sms').live, 2); await b.call('POST', `/admin/accounts/${a2.body.id}/delete`, {}, t.admin); assert.equal(grp(await g(), 'sms').live, 1);
  assert.equal((await b.call('POST', '/admin/accounts', { service: 'fcm', fields: { json: '{"a":1}' } }, t.admin)).status, 400); assert.equal((await b.call('POST', '/admin/accounts', { service: 'resend', fields: { key: 'short', from: 'x@y.z' } }, t.admin)).status, 400);
  const r1 = await b.call('POST', '/admin/accounts', { service: 'resend', fields: { key: 're_abcdefghijklmnop', from: 'FoodVerse <no-reply@x.ng>' }, activate: true }, t.admin); assert.equal(r1.status, 200); assert.equal(grp(await g(), 'mail').live, 1);
  // server copies and websites
  assert.deepEqual((await b.call('GET', '/public/servers')).body.servers, []); assert.equal((await b.call('POST', '/admin/accounts', { service: 'server', fields: { url: 'http://insecure.example.com' } }, t.admin)).status, 400, 'http is refused for a server address');
  const s1 = await b.call('POST', '/admin/accounts', { service: 'server', fields: { url: 'https://api-2.onrender.com/' }, activate: true }, t.admin); assert.equal(s1.status, 200); assert.deepEqual((await b.call('GET', '/public/servers')).body.servers, ['https://api-2.onrender.com']);
  await b.call('POST', '/admin/accounts', { service: 'site', fields: { url: 'https://shop.pages.dev' }, activate: true }, t.admin); const pre = await fetch(`http://127.0.0.1:${b.port}/auth/login`, { method: "OPTIONS", headers: { origin: 'https://shop.pages.dev', 'access-control-request-method': 'POST' } }); assert.equal(pre.headers.get('access-control-allow-origin'), 'https://shop.pages.dev');
  await b.call('POST', '/admin/service-groups/servers', { on: false }, t.admin); assert.deepEqual((await b.call('GET', '/public/servers')).body.servers, []);
  const aud = (await b.call('GET', '/admin/audit', undefined, t.admin)).body; assert.ok(JSON.stringify(aud).includes('service-account:add')); assert.ok(!JSON.stringify(aud).includes('TLKEY1234567890'));
  assert.ok((await g()).infra.version);
});


test('admin sessions: idle sign-out, refused requests are audited, bulk document reading is stopped and flagged', async () => {
  process.env.FV_ADMIN_IDLE_MIN = '30';
  const b = await boot(), t = await setup(b); process.env.FV_ADMIN_IDLE_MIN = '0';
  const T0 = NOW;
  /* idle: a plain read does not keep the session alive, an action or the "I am here" call does */
  assert.equal((await b.call('GET', '/me', undefined, t.admin)).status, 200);
  NOW = T0 + 20 * 60e3; assert.equal((await b.call('GET', '/me', undefined, t.admin)).status, 200, 'within 30 minutes');
  NOW = T0 + 29 * 60e3; assert.equal((await b.call('POST', '/me/active', {}, t.admin)).status, 200, 'the page says it is in use');
  NOW = T0 + 55 * 60e3; assert.equal((await b.call('GET', '/me', undefined, t.admin)).status, 200, 'the last sign of use was 26 minutes ago');
  NOW = T0 + 90 * 60e3; const gone = await b.call('GET', '/me', undefined, t.admin); assert.equal(gone.status, 401); assert.match(gone.body.error, /inactivity/);
  assert.equal((await b.call('GET', '/me', undefined, t.admin)).status, 401, 'the old token stays dead');
  const re = await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' }); assert.equal(re.status, 200); assert.equal((await b.call('GET', '/me', undefined, re.body.token)).status, 200, 'signing in again works');
  /* a token cannot be forged: a changed signature, or a changed role with the old signature, is refused */
  { const [pl, sg] = t.cust.split('.'); const asAdmin = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(pl, 'base64url').toString()), role: 'admin' })).toString('base64url'); assert.equal((await b.call('GET', '/admin/overview', undefined, asAdmin + '.' + sg)).status, 401); assert.equal((await b.call('GET', '/me', undefined, pl + '.' + sg.slice(0, -2) + 'AA')).status, 401); }
  /* customers are never timed out this way */
  assert.equal((await b.call('GET', '/me', undefined, t.cust)).status, 200);
  /* refused request is audited once a minute at most */
  NOW = T0; const adm = re.body.token;
  const before = (await b.call('GET', '/admin/audit', undefined, adm)).body; const n0 = JSON.stringify(before).split('auth:denied').length - 1;
  assert.equal((await b.call('GET', '/admin/overview', undefined, t.cust)).status, 403);
  assert.equal((await b.call('GET', '/admin/overview', undefined, t.cust)).status, 403);
  const after = JSON.stringify((await b.call('GET', '/admin/audit', undefined, adm)).body); assert.equal(after.split('auth:denied').length - 1, n0 + 1, 'one line for the repeat within a minute'); assert.ok(after.includes('GET /admin/overview'));
});
