import test from 'node:test';
import assert from 'node:assert/strict';
import { startKeepAlive } from '../dist/server.mjs';

const fakeDb = () => { const d = { kind: 'postgres', n: 0, closed: false, keepAlive: { beat: async () => { d.n++; if (d.fail) throw new Error('sleeping'); }, close: () => { d.closed = true; } } }; return d; };
const mk = (db, over = {}) => { let t = Date.UTC(2026, 11, 3, 10, 0, 0), act = 0; const k = startKeepAlive({ db, activity: () => act, now: () => t, setTimer: () => 0, ...over }); return { k, tick: m => { t += m * 60e3; }, touch: () => { act = t; } }; };

test('keep-warm: only beats while people are using the app, and stops when they leave', async () => {
  const db = fakeDb(), x = mk(db);
  assert.equal(await x.k.beat(), false, 'nobody has used the app: no beat'); assert.equal(db.n, 0);
  x.touch(); assert.equal(await x.k.beat(), true); assert.equal(db.n, 1);
  x.tick(30); assert.equal(await x.k.beat(), true, 'still within the hour');
  x.tick(40); assert.equal(await x.k.beat(), false, 'quiet for over an hour: let the database sleep'); assert.equal(db.n, 2);
});

test('keep-warm: a daily cap protects the free monthly compute allowance, and resets the next day', async () => {
  const db = fakeDb(), x = mk(db, { maxMinPerDay: 20, always: true });
  const r = []; for (let i = 0; i < 8; i++) { r.push(await x.k.beat()); x.tick(4); } assert.deepEqual(r.slice(0, 5), [true, true, true, true, true]); assert.equal(r.slice(5).every(v => v === false), true, 'no more after 20 minutes');
  x.tick(24 * 60); assert.equal(await x.k.beat(), true, 'new day, new allowance'); assert.equal(x.k.status().beatsToday, 1);
});

test('keep-warm: a failed beat never throws, is reported, and the next one can recover; off by default for non-Postgres', async () => {
  const db = fakeDb(), x = mk(db, { always: true }); db.fail = true;
  assert.equal(await x.k.beat(), false); assert.match(x.k.status().lastError, /sleeping/); db.fail = false; assert.equal(await x.k.beat(), true); assert.equal(x.k.status().lastError, '');
  assert.equal(startKeepAlive({ db: { kind: 'file' }, activity: () => 0 }).on, false);
  assert.equal(startKeepAlive({ db, activity: () => 0, everyMin: 0 }).on, false, 'FV_DB_KEEPALIVE_MIN=0 turns it off');
  x.k.stop(); assert.equal(db.closed, true);
});
