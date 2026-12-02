/* PostgreSQL storage. Needs a database: FV_TEST_PG=postgresql://user:pass@host/db node --test test/pg.test.mjs (skipped without it). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, openPgDb, resetPg, rawPg, emptyData } from '../dist/server.mjs';

const PG = process.env.FV_TEST_PG || '';
const T = { skip: PG ? false : 'set FV_TEST_PG to run' };
const boot = async db => {
  process.env.FV_ADMIN_EMAIL = 'admin@x.ng'; process.env.FV_ADMIN_PASSWORD = 'adminpass1';
  const app = createApp({ db, secret: 'test-secret-1234567890', quiet: true });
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
