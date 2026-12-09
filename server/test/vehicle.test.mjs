import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createApp } from '../dist/server.mjs';
import * as VH from '../../src/data/vehicle.js';
import * as AD from '../../src/data/autodispatch.js';

let NOW = (() => { const d = new Date(); d.setUTCHours(14, 0, 0, 0); return d.getTime(); })();
async function boot() {
  process.env.FV_ADMIN_EMAIL = 'admin@x.ng'; process.env.FV_ADMIN_PASSWORD = 'adminpass1';
  const app = createApp({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'fv-veh-')), secret: 'test-secret-1234567890', clock: () => NOW, quiet: true });
  const port = await app.listen(0, '127.0.0.1'); await new Promise(r => setTimeout(r, 30));
  const call = async (method, p, body, token) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch { /* empty */ } return { status: r.status, body: j }; };
  return { app, call };
}

test('vehicle rule: smallest vehicle that can carry, bigger vehicles qualify, unset counts as a motorbike', () => {
  assert.equal(VH.suggestNeed(2), 'Any'); assert.equal(VH.suggestNeed(8), 'Motorbike'); assert.equal(VH.suggestNeed(20), 'Tricycle'); assert.equal(VH.suggestNeed(60), 'Car');
  assert.equal(VH.canCarry('Bicycle', 'Any'), true); assert.equal(VH.canCarry('Bicycle', 'Motorbike'), false); assert.equal(VH.canCarry('Motorbike', 'Tricycle'), false);
  assert.equal(VH.canCarry('Car', 'Tricycle'), true); assert.equal(VH.canCarry('Tricycle', 'Car'), false); assert.equal(VH.canCarry('', 'Motorbike'), true); assert.equal(VH.canCarry('', 'Tricycle'), false);
  assert.equal(VH.needOf({}), 'Any'); assert.equal(VH.needOf({ vehicleNeed: 'Truck' }), 'Any', 'an unknown value is not trusted');
});

test('vehicle: the automatic ranking never picks a rider who cannot carry the order', () => {
  const riders = [{ id: 'a', name: 'Ann', online: true, vehicle: 'Bicycle' }, { id: 'b', name: 'Ben', online: true, vehicle: 'Car' }, { id: 'c', name: 'Cy', online: true, vehicle: 'Motorbike' }];
  assert.deepEqual(AD.rankAuto({ vehicleNeed: 'Car' }, riders, {}).map(r => r.id), ['b']); assert.deepEqual(AD.rankAuto({ vehicleNeed: 'Motorbike' }, riders, {}).map(r => r.id).sort(), ['b', 'c']); assert.equal(AD.rankAuto({}, riders, {}).length, 3, 'an order with no need goes to everyone');
});

test('vehicle: a big order is hidden from riders who cannot carry it, refused if they try, and the kitchen can change the need', async () => {
  const b = await boot(); const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token;
  await b.call('POST', '/admin/dispatch', { cfg: { on: false } }, adm);
  const cust = (await b.call('POST', '/auth/register', { name: 'Ada Okafor', email: 'ada@x.ng', password: 'password123' })).body.token;
  const mk = async (role, email, pid, veh) => { await b.call('POST', '/admin/users', { role, name: email.split('@')[0], email, password: 'password123', providerId: pid }, adm); const tk = (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; if (veh) assert.equal((await b.call('POST', '/courier/vehicle', { vehicle: veh }, tk)).status, 200); return tk; };
  const rest = await mk('restaurant', 'royal@x.ng', 'royal'), other = await mk('restaurant', 'other@x.ng', 'kfc'), bike = await mk('courier', 'bike@x.ng', undefined, 'Bicycle'), moto = await mk('courier', 'moto@x.ng', undefined, 'Motorbike'), car = await mk('courier', 'car@x.ng', undefined, 'Car');
  assert.equal((await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest)).status, 200);
  const order = { id: 'FV-91001', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 20, price: 3000 }], sub: 60000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 740, cust: 'Ada O.', drop: '12 Adeola Rd, VI', dist: 4.2 };
  const placed = await b.call('POST', '/orders', order, cust); assert.equal(placed.status, 200, JSON.stringify(placed.body)); const o = placed.body.order;
  assert.equal(o.vehicleNeed, 'Tricycle', 'the server works out the size from the quantity'); assert.equal(o.vehicleBy, 'auto');
  assert.equal((await b.call('POST', '/orders', { ...order, id: 'FV-91002', vehicleNeed: 'Any' }, cust)).body.order.vehicleNeed, 'Tricycle', 'the customer cannot choose it');
  const act = (a, tok, body = {}) => b.call('POST', `/orders/${o.id}/${a}`, body, tok);
  assert.equal((await act('accept', rest, { mins: 10 })).status, 200); await act('ready', rest);
  const sees = async tok => (await b.call('GET', '/orders', undefined, tok)).body.orders.some(x => x.id === o.id);
  assert.equal(await sees(bike), false, 'a bicycle rider never sees it'); assert.equal(await sees(moto), false, 'a motorbike rider does not see a tricycle-size job'); assert.equal(await sees(car), true, 'a car rider does');
  assert.equal((await act('claim', moto)).status, 409, 'and cannot take it by calling the server directly'); assert.match(JSON.stringify((await act('claim', bike)).body), /needs/i);
  assert.equal((await act('vehicle', cust, { need: 'Any' })).status, 403, 'the customer cannot change it'); assert.equal((await act('vehicle', other, { need: 'Any' })).status, 403, 'nor can another restaurant'); assert.equal((await act('vehicle', car, { need: 'Any' })).status, 403, 'nor a courier');
  assert.equal((await act('vehicle', rest, { need: 'Truck' })).status, 400, 'only the four sizes');
  const ch = await act('vehicle', rest, { need: 'Motorbike' }); assert.equal(ch.status, 200, JSON.stringify(ch.body)); assert.equal(ch.body.order.vehicleNeed, 'Motorbike'); assert.equal(ch.body.order.vehicleBy, 'kitchen');
  assert.equal(await sees(moto), true, 'after the kitchen lowers it, a motorbike rider sees it'); assert.equal(await sees(bike), false, 'a bicycle rider still does not');
  assert.equal((await act('vehicle', rest, { need: 'Car' })).status, 200); assert.equal(await sees(moto), false, 'raising it hides it again');
  assert.equal((await act('claim', car)).status, 200, 'the car rider takes it'); assert.equal((await act('vehicle', rest, { need: 'Any' })).status, 409, 'it cannot be changed once a courier has it');
  const log = (await b.call('GET', '/orders', undefined, rest)).body.orders.find(x => x.id === o.id).log.map(x => x.what).join(' | '); assert.match(log, /vehicle needed changed from Tricycle to Motorbike/);
  await b.app.close();
});

test('vehicle: automatic offers skip riders who cannot carry the order', async () => {
  const b = await boot(); const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token;
  await b.call('POST', '/admin/dispatch', { cfg: { on: true, secs: 30, maxOffers: 3 } }, adm);
  const cust = (await b.call('POST', '/auth/register', { name: 'Ada Okafor', email: 'ada@x.ng', password: 'password123' })).body.token;
  const mk = async (role, email, pid, veh) => { await b.call('POST', '/admin/users', { role, name: email.split('@')[0], email, password: 'password123', providerId: pid }, adm); const tk = (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; if (veh) await b.call('POST', '/courier/vehicle', { vehicle: veh }, tk); return tk; };
  const rest = await mk('restaurant', 'royal@x.ng', 'royal'), bike = await mk('courier', 'bike@x.ng', undefined, 'Bicycle');
  assert.equal((await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest)).status, 200);
  const order = { id: 'FV-91011', rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 40, price: 3000 }], sub: 120000, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 740, cust: 'Ada O.', drop: '12 Adeola Rd, VI', dist: 4.2 };
  const o = (await b.call('POST', '/orders', order, cust)).body.order; assert.equal(o.vehicleNeed, 'Car');
  await b.call('POST', `/orders/${o.id}/accept`, { mins: 10 }, rest); await b.app.dispatchSweep();
  const mine = (await b.call('GET', '/orders', undefined, bike)).body.orders; assert.equal(mine.some(x => x.id === o.id), false, 'the bicycle rider is never offered a car-size order');
  await b.app.close();
});

test('vehicle pay: a bicycle rider is paid a little less, a car rider a little more, the customer is charged the same, and the ledger balances', async () => {
  const b = await boot(); const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token;
  await b.call('POST', '/admin/dispatch', { cfg: { on: false } }, adm);
  const mk = async (role, email, pid, veh) => { await b.call('POST', '/admin/users', { role, name: email.split('@')[0], email, password: 'password123', providerId: pid }, adm); const tk = (await b.call('POST', '/auth/login', { email, password: 'password123' })).body.token; if (veh) await b.call('POST', '/courier/vehicle', { vehicle: veh }, tk); return tk; };
  const rest = await mk('restaurant', 'royal@x.ng', 'royal'); await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest);
  const run = async (n, veh) => {
    const cust = (await b.call('POST', '/auth/register', { name: 'Ada Okafor', email: `ada${n}@x.ng`, password: 'password123' })).body.token, cour = await mk('courier', `c${n}@x.ng`, undefined, veh);
    const order = { id: 'FV-9200' + n, rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q: 1, price: 3000 }], sub: 3000, fee: 1200, tip: 0, disc: 0, promoDisc: 0, courierFee: 1200, cust: 'Ada O.', drop: '12 Adeola Rd, VI', dist: 10 };
    const o = (await b.call('POST', '/orders', order, cust)).body.order, act = (a, tok, body = {}) => b.call('POST', `/orders/${o.id}/${a}`, body, tok);
    await act('accept', rest, { mins: 5 }); assert.equal((await act('claim', cour)).status, 200); await act('ready', rest);
    await act('step', cour); const cp = (await b.call('GET', '/orders', undefined, rest)).body.orders.find(x => x.id === o.id).cpin; await act('collect', cour, { pin: cp }); await act('step', cour);
    const done = await act('deliver', cour, { pin: o.pin }); assert.equal(done.status, 200, JSON.stringify(done.body)); return { o: done.body.order, charged: o.total };
  };
  const base = await run(1, 'Motorbike'), bike = await run(2, 'Bicycle'), car = await run(3, 'Car');
  assert.equal(base.charged, bike.charged); assert.equal(bike.charged, car.charged, 'the customer pays the same whatever the rider drives');
  assert.ok(bike.o.earn.pay < base.o.earn.pay, 'bicycle pay is lower: ' + bike.o.earn.pay + ' vs ' + base.o.earn.pay); assert.ok(bike.o.earn.vehicleCut > 0);
  assert.ok(car.o.earn.total > base.o.earn.total, 'car total is higher'); assert.ok(car.o.earn.parts.some(p => p.k === 'vehicle' && p.amt > 0) && car.o.earn.parts.find(p => p.k === 'vehicle').amt <= 500, 'a car top-up stays within the limit');
  const led = (await b.call('GET', '/admin/ledger', undefined, adm)).body; assert.ok(led.ok !== false, 'the ledger chain verifies');
  const fee = id => (led.ledger.filter(e => e.contractId === id && e.type === 'fee').reduce((n, e) => n + e.amount, 0));
  assert.ok(fee(bike.o.id) > fee(base.o.id), 'FoodVerse keeps what the bicycle rider is not paid');
  await b.app.close();
});

test('vehicle limits: an admin sets how much each size carries; bad values and non-admins are refused; the server uses them', async () => {
  const b = await boot(); const adm = (await b.call('POST', '/auth/login', { email: 'admin@x.ng', password: 'adminpass1' })).body.token;
  const cust = (await b.call('POST', '/auth/register', { name: 'Ada Okafor', email: 'ada2@x.ng', password: 'password123' })).body.token;
  await b.call('POST', '/admin/users', { role: 'restaurant', name: 'royal', email: 'r2@x.ng', password: 'password123', providerId: 'royal' }, adm);
  const rest = (await b.call('POST', '/auth/login', { email: 'r2@x.ng', password: 'password123' })).body.token;
  assert.equal((await b.call('POST', '/menu', { dishes: [{ id: 'd1', name: 'Jollof rice', price: 3000, on: true }], extras: [] }, rest)).status, 200);
  const place = async (id, q) => (await b.call('POST', '/orders', { id, rest: 'royal', items: [{ id: 'd1', name: 'Jollof rice', q, price: 3000 }], sub: 3000 * q, fee: 600, tip: 0, disc: 0, promoDisc: 0, courierFee: 740, cust: 'Ada O.', drop: '12 Adeola Rd, VI', dist: 4.2 }, cust)).body.order.vehicleNeed;
  assert.equal(await place('FV-92001', 6), 'Motorbike', 'default limits: 6 items need a motorbike');
  assert.equal((await b.call('POST', '/admin/vehicle-limits', { limits: { Any: 8, Motorbike: 20, Tricycle: 40 } }, cust)).status, 403, 'a customer cannot');
  for (const bad of [{ Any: 0, Motorbike: 5, Tricycle: 9 }, { Any: 5, Motorbike: 5, Tricycle: 9 }, { Any: 5, Motorbike: 9, Tricycle: 900 }, { Any: 'x', Motorbike: 9, Tricycle: 20 }, null]) assert.equal((await b.call('POST', '/admin/vehicle-limits', { limits: bad }, adm)).status, 400, JSON.stringify(bad));
  assert.equal((await b.call('POST', '/admin/vehicle-limits', { limits: { Any: 8, Motorbike: 20, Tricycle: 40 } }, adm)).status, 200);
  assert.equal(await place('FV-92002', 6), 'Any', 'with the new limits 6 items can go by bicycle'); assert.equal(await place('FV-92003', 25), 'Tricycle');
  b.app.close && b.app.close();
});
