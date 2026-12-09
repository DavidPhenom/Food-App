/* PostgreSQL storage. Needs a database: FV_TEST_PG=postgresql://user:pass@host/db node --test test/pg.test.mjs (skipped without it). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, openPgDb, openPgPair, resetPg, rawPg, emptyData } from '../dist/server.mjs';

const PG = process.env.FV_TEST_PG || '';
const T = { skip: PG ? false : 'set FV_TEST_PG to run' };
const boot = async (db, extra = {}) => {
  process.env.FV_ADMIN_EMAIL = 'admin@x.ng'; process.env.FV_ADMIN_PASSWORD = 'adminpass1';
  const app = createApp({ db, secret: 'test-secret-1234567890', quiet: true, ...extra });
  const port = await app.listen(0, '127.0.0.1'); await new Promise(r => setTimeout(r, 30));
  const call = async (m, p, body, token) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: m, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  return { app, call };
};

test('data survives a server restart, and /health says postgres', T, async () => {
  await resetPg(PG);
  let b = await boot(await openPgDb(PG, emptyData()));
  assert.equal((await b.call('GET', '/health')).body.storage, 'postgres');
  const reg = await b.call('POST', '/auth/register', { name: 'Ada Ünïcode ₦ 😀', email: 'ada@x.ng', password: 'password123' }); assert.equal(reg.status, 200);
  await b.app.close();
  b = await boot(await openPgDb(PG, emptyData())); // a brand new process: nothing in memory
  const login = await b.call('POST', '/auth/login', { email: 'ada@x.ng', password: 'password123' }); assert.equal(login.status, 200);
  assert.equal((await b.call('GET', '/me', undefined, login.body.token)).body.name, 'Ada Ünïcode ₦ 😀');
  await b.app.close();
});

test('a failed change leaves nothing half-written in the database', T, async () => {
  await resetPg(PG); const a = await openPgDb(PG, emptyData());
  await a.tx(d => { d.marker = 'one'; });
  await assert.rejects(a.tx(d => { d.marker = 'two'; throw new Error('boom'); }), /boom/);
  assert.equal(a.read().marker, 'one'); a.close();
  const b = await openPgDb(PG, emptyData()); assert.equal(b.read().marker, 'one'); b.close();
});

test('a second server on the same database is refused instead of overwriting', T, async () => {
  await resetPg(PG); const a = await openPgDb(PG, emptyData()), b = await openPgDb(PG, emptyData());
  await a.tx(d => { d.who = 'a'; });
  await assert.rejects(b.tx(d => { d.who = 'b'; }), /Another copy of the server/);
  assert.equal(b.read().who, undefined, 'the refused change is rolled back in memory too');
  const c = await openPgDb(PG, emptyData()); assert.equal(c.read().who, 'a'); a.close(); b.close(); c.close();
});

test('a connection the host closed while idle is replaced and the write still lands', T, async () => {
  await resetPg(PG); const a = await openPgDb(PG, emptyData());
  await a.tx(d => { d.n = 1; });
  // end a's connection the way a sleeping serverless database does
  const killSql = "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'foodverse' AND pid <> pg_backend_pid()";
  const { default: cp } = await import('node:child_process'); const url = new URL(PG);
  cp.execFileSync(process.env.PSQL || 'psql', ['-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username), '-d', url.pathname.slice(1), '-c', killSql], { env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 200));
  await a.tx(d => { d.n = 2; }); // reconnects once, then writes
  const c = await openPgDb(PG, emptyData()); assert.equal(c.read().n, 2); a.close(); c.close();
});

test('a large store (4 MB) round-trips, and quotes, backslashes and emoji are safe', T, async () => {
  await resetPg(PG); const a = await openPgDb(PG, emptyData());
  const weird = `it's "quoted" \\ back\\slash $$ ' ; DROP TABLE fv_state; -- 😀 ₦`;
  await a.tx(d => { d.weird = weird; d.big = Array.from({ length: 40000 }, (_, i) => ({ id: 'row' + i, note: 'x'.repeat(60) + Math.random() })); });
  a.close(); const b = await openPgDb(PG, emptyData());
  assert.equal(b.read().weird, weird); assert.equal(b.read().big.length, 40000); b.close();
});

test('a wrong password gives a clear error, not a hang', T, async () => {
  const bad = new URL(PG); bad.password = 'definitely-wrong';
  await assert.rejects(openPgDb(bad.toString(), emptyData()), /password|authentication|28P01/i);
});

test('backups live in the database: take, list, read, test, restore', T, async () => {
  await resetPg(PG); const a = await openPgDb(PG, emptyData()); await a.tx(d => { d.keepme = 7; });
  const t1 = await a.backups.take(Date.UTC(2026, 11, 1, 10), 2); await a.tx(d => { d.keepme = 8; });
  await a.backups.take(Date.UTC(2026, 11, 1, 11), 2); await a.backups.take(Date.UTC(2026, 11, 1, 12), 2);
  const list = await a.backups.list(); assert.equal(list.length, 2, 'only the newest 2 are kept'); assert.ok(!list.find(x => x.name === t1.name));
  assert.equal((await a.backups.read(list[0].name)).keepme, 8); assert.equal(await a.backups.read('../etc/passwd'), null); a.close();
});

test('only changed collections are rewritten, removed ones are deleted', T, async () => {
  await resetPg(PG); const a = await openPgDb(PG, emptyData());
  await a.tx(d => { d.users.push({ id: 'u1' }); d.extra = { big: 'x'.repeat(5000) }; });
  const before = await a.status(); assert.ok(before.parts >= 5);
  await a.tx(d => { d.users.push({ id: 'u2' }); });
  await a.tx(d => { delete d.extra; });
  const b = await openPgDb(PG, emptyData());
  assert.equal(b.read().users.length, 2); assert.equal(b.read().extra, undefined);
  a.close(); b.close();
});

test('older single-document data is converted on first start', T, async () => {
  const zlib = await import('node:zlib');
  await resetPg(PG);
  const old = { ...emptyData(), users: [{ id: 'legacy', name: 'Old ₦' }] }, doc = zlib.gzipSync(JSON.stringify(old)).toString('base64');
  await rawPg(PG, `CREATE TABLE fv_state (id integer PRIMARY KEY, version bigint NOT NULL, doc text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()); INSERT INTO fv_state (id, version, doc) VALUES (1, 7, '${doc}')`);
  const a = await openPgDb(PG, emptyData());
  assert.equal(a.read().users[0].id, 'legacy'); assert.equal(a.read().users[0].name, 'Old ₦');
  await a.tx(d => { d.users.push({ id: 'new' }); }); a.close();
  const b = await openPgDb(PG, emptyData()); assert.equal(b.read().users.length, 2);
  assert.equal((await b.status()).version, 9); b.close();
});

test('copy-db moves everything between providers and file storage, checked, and refuses a non-empty target', T, async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { copyDb, openDb } = await import('../dist/server.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvcopy-')), dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fvcopy-'));
  const f = openDb(dir); await f.tx(d => { d.users.push({ id: 'u1', name: 'Ada ₦ 😀' }); d.ledger.push({ n: 1 }, { n: 2 }); d.custom = { a: [1, 2, { q: "it's" }] }; });
  await resetPg(PG);
  const r1 = await copyDb('file:' + dir, PG); assert.equal(r1.ok, true); assert.ok(r1.rows >= 3);
  await assert.rejects(() => copyDb('file:' + dir, PG), /already holds data/);
  const r2 = await copyDb(PG, 'file:' + dir2); assert.equal(r2.ok, true);
  assert.equal(openDb(dir2).read().users[0].name, 'Ada ₦ 😀'); assert.deepEqual(openDb(dir2).read().custom, { a: [1, 2, { q: "it's" }] });
  await assert.rejects(() => copyDb(PG, PG), /same/);
});

test('evidence files in Postgres: stored outside the records, same bytes back, and copy-db carries them with a checked read-back', T, async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { copyDb, openDb } = await import('../dist/server.mjs');
  await resetPg(PG); const a = await openPgDb(PG, emptyData()); const big = Buffer.alloc(300000, 7); big[5] = 9; const sha = (await import('node:crypto')).createHash('sha256').update(big).digest('hex');
  assert.equal(await a.blobs.put('F00001', { name: 'a.bin', type: 'application/pdf', size: big.length, sha }, big), true);
  assert.equal(await a.blobs.put('F00001', { name: 'a.bin', type: 'application/pdf', size: big.length, sha }, big), false, 'same id and hash is not a second copy');
  await assert.rejects(() => a.blobs.put('F00001', { name: 'b', type: 'x', size: 1, sha: 'bb' }, Buffer.from('z')), /exists/);
  const back = await a.blobs.get('F00001'); assert.ok(back.buf.equals(big)); assert.deepEqual(await a.blobs.stat(), { count: 1, bytes: 300000 });
  await a.tx(d => { d.users.push({ id: 'u1' }); });
  assert.ok(Number((await a.status()).bytes) < 5000, 'the file is not inside the record rows'); a.close();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvblob-')); const r = await copyDb(PG, 'file:' + dir); assert.equal(r.ok, true); assert.equal(r.files, 1);
  const f = openDb(dir); assert.ok((await f.blobs.get('F00001')).buf.equals(big), 'the file store holds the same bytes');
});

test('keep-warm pings: own tiny table, clean themselves up, and never touch or slow the real data', T, async () => {
  const { rawPg } = await import('../src/pgdb.mjs').catch(() => ({})); void rawPg;
  await resetPg(PG); const a = await openPgDb(PG, emptyData());
  await a.tx(d => { d.users.push({ id: 'real1' }); });
  const before = await a.status();
  for (let i = 0; i < 6; i++) await a.keepAlive.beat();
  const rows = (await (await import('../dist/server.mjs')).rawPg(PG, 'SELECT count(*) FROM fv_keepalive')).rows[0][0]; assert.equal(Number(rows), 6);
  await (await import('../dist/server.mjs')).rawPg(PG, "UPDATE fv_keepalive SET ts = now() - interval '20 minutes' WHERE id <= (SELECT min(id) + 2 FROM fv_keepalive)");
  await a.keepAlive.beat();
  const after = Number((await (await import('../dist/server.mjs')).rawPg(PG, 'SELECT count(*) FROM fv_keepalive')).rows[0][0]); assert.equal(after, 4, 'old demo rows were deleted by themselves (6 - 3 old + 1 new)');
  const s2 = await a.status(); assert.equal(s2.version, before.version, 'the real data version never moved'); assert.equal(s2.bytes, before.bytes);
  await a.tx(d => { d.users.push({ id: 'real2' }); await_ok(); });
  function await_ok() { /* real writes still work between pings */ }
  const b = await openPgDb(PG, emptyData()); assert.equal(b.read().users.length, 2); a.close(); b.close();
});

test('two copies share one database: only one answers, the other takes over cleanly, and nothing is lost or written twice', T, async () => {
  await resetPg(PG); const fo = { failover: true, leaseSec: 2 };
  const A = await boot(await openPgDb(PG, emptyData()), { ...fo, instance: 'copy-A' }), B = await boot(await openPgDb(PG, emptyData()), { ...fo, instance: 'copy-B' });
  assert.equal((await A.call('POST', '/auth/register', { name: 'Ada One', email: 'a1@x.ng', password: 'password123' })).status, 200, 'the first copy to be asked becomes active');
  const sb = await B.call('POST', '/auth/register', { name: 'Bee Two', email: 'b1@x.ng', password: 'password123' }); assert.equal(sb.status, 503); assert.equal(sb.body.standby, true, 'the other copy stands by and writes nothing');
  assert.equal((await B.call('GET', '/health')).body.active, false); assert.equal((await A.call('GET', '/health')).body.active, true, 'health answers on both, and says which is active');
  assert.equal((await A.call('POST', '/auth/register', { name: 'Ada Two', email: 'a2@x.ng', password: 'password123' })).status, 200);
  // the active copy is stopped properly: the lease is handed over at once, and the new one sees everything the old one saved
  await A.app.close(); await new Promise(r => setTimeout(r, 3100));
  assert.equal((await B.call('POST', '/auth/login', { email: 'a2@x.ng', password: 'password123' })).status, 200, 'the standby took over and loaded the saved data');
  assert.equal((await B.call('POST', '/auth/register', { name: 'Bee Two', email: 'b1@x.ng', password: 'password123' })).status, 200);
  // the old copy comes back: it must not take over while the new one is alive, even though it remembers old data
  const A2 = await boot(await openPgDb(PG, emptyData()), { ...fo, instance: 'copy-A' }); await B.call('GET', '/me', undefined, undefined);
  await new Promise(r => setTimeout(r, 1200)); await B.call('POST', '/auth/login', { email: 'b1@x.ng', password: 'password123' });
  assert.equal((await A2.call('POST', '/auth/login', { email: 'b1@x.ng', password: 'password123' })).status, 503, 'the returning copy stands by');
  // the active copy dies without saying goodbye: after the lease runs out the other takes over, and has the data
  B.app.server.closeAllConnections(); await new Promise(r => B.app.server.close(r)); await new Promise(r => setTimeout(r, 2600));
  assert.equal((await A2.call('POST', '/auth/login', { email: 'b1@x.ng', password: 'password123' })).status, 200, 'after the lease ran out the other copy took over with all the data');
  const who = await rawPg(PG, 'SELECT holder, epoch FROM fv_lease'); assert.equal(who.rows[0][0], 'copy-A'); assert.ok(Number(who.rows[0][1]) >= 3, 'each change of holder is counted');
  await A2.app.close();
});

test('two databases act as one: changes are mirrored, an outage switches over with nothing lost, and a stale database is never chosen', T, async () => {
  const PG2 = PG.replace('/fvdb?', '/fvdb2?'); await resetPg(PG); await resetPg(PG2); const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pair = await openPgPair([PG, PG2], emptyData(), { mirrorSec: 1 }); const b = await boot(pair);
  assert.equal((await b.call('POST', '/auth/register', { name: 'Ada One', email: 'a1@x.ng', password: 'password123' })).status, 200);
  await sleep(3500); assert.equal(pair.pairStatus().mirrorOk, true); const m1 = await rawPg(PG2, "SELECT count(*) FROM fv_part WHERE key = 'users'"); assert.equal(m1.rows[0][0], '1', 'the change reached the second database');
  assert.equal((await b.call('GET', '/health')).body.db.primary, 1);
  // the first database stops accepting connections (stand-in for "monthly compute used up")
  await rawPg(PG2, "ALTER DATABASE fvdb ALLOW_CONNECTIONS false"); await rawPg(PG2, "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'fvdb'").catch(() => {});
  const r2 = await b.call('POST', '/auth/register', { name: 'Bee Two', email: 'b1@x.ng', password: 'password123' }); assert.equal(r2.status, 200, 'the request that met the outage still succeeds');
  assert.equal(pair.pairStatus().primary, 2); assert.equal(pair.pairStatus().generation, 2); assert.equal(pair.pairStatus().switched, 1);
  const m2 = await rawPg(PG2, "SELECT count(*) FROM fv_part WHERE key = 'users'"); assert.equal(m2.rows[0][0], '1'); assert.equal((await b.call('POST', '/auth/login', { email: 'b1@x.ng', password: 'password123' })).status, 200, 'both users are there after the switch');
  assert.equal((await b.call('POST', '/auth/register', { name: 'Cee Three', email: 'c1@x.ng', password: 'password123' })).status, 200, 'and writing carries on');
  await rawPg(PG2, "ALTER DATABASE fvdb ALLOW_CONNECTIONS true");   // the first database comes back, now stale
  // a new copy of the server starts: it must use the second database, not the stale first one
  const pair2 = await openPgPair([PG, PG2], emptyData(), { mirrorSec: 1 }); const b2 = await boot(pair2);
  assert.equal(pair2.pairStatus().primary, 2, 'the newer database wins'); assert.equal((await b2.call('POST', '/auth/login', { email: 'c1@x.ng', password: 'password123' })).status, 200, 'the new copy sees the latest data');
  await sleep(4000); const m3 = await rawPg(PG, "SELECT v FROM fv_meta WHERE k = 'generation'"); assert.equal(m3.rows[0][0], '2', 'the first database was brought up to date and knows it is the mirror');
  await b2.app.close(); await b.app.close();
});
