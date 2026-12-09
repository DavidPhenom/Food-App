/* PostgreSQL storage with no packages: a small client (TLS, SCRAM-SHA-256, simple queries) plus a store that has the same
   read() / tx() / replace() shape as db.mjs, so the rest of the server does not change.
   How it keeps data safe:
   - The whole store lives in memory (fast reads) and every change is written to Postgres BEFORE the request is answered.
   - Each write is "compare and swap" on a version number. If a second copy of the server ever writes, the older one is refused
     instead of overwriting, so two instances cannot silently corrupt money records.
   - Each top-level collection (users, contracts, ledger, ...) is one gzip row in fv_part; a save writes only the collections that changed,
     in one atomic statement. The collections can later be split into fully relational tables one at a time, behind the same read/tx/replace shape.
   Works with Neon, Supabase, Render, or any Postgres: pass DATABASE_URL=postgresql://user:pass@host/db?sslmode=require */
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export function parseUrl(u) {
  const x = new URL(u); if (!/^postgres(ql)?:$/.test(x.protocol)) throw new Error('DATABASE_URL must start with postgresql://');
  const mode = (x.searchParams.get('sslmode') || (/^(localhost|127\.0\.0\.1)$/.test(x.hostname) ? 'disable' : 'require')).toLowerCase();
  return { host: x.hostname, port: +x.port || 5432, user: decodeURIComponent(x.username), password: decodeURIComponent(x.password), database: decodeURIComponent(x.pathname.slice(1)) || decodeURIComponent(x.username), ssl: mode !== 'disable' && mode !== 'allow', insecure: process.env.PGSSL_INSECURE === '1' };
}
const i32 = n => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const cstr = s => Buffer.concat([Buffer.from(s, 'utf8'), Buffer.from([0])]);
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const xor = (a, b) => Buffer.from(a.map((v, i) => v ^ b[i]));

class Conn {
  constructor(cfg) { this.cfg = cfg; this.sock = null; this.buf = Buffer.alloc(0); this.waiters = []; this.msgs = []; this.dead = null; this.chain = Promise.resolve(); }
  _onData(d) { this.buf = Buffer.concat([this.buf, d]); for (;;) { if (this.buf.length < 5) break; const len = this.buf.readInt32BE(1); if (this.buf.length < len + 1) break; this.msgs.push({ t: String.fromCharCode(this.buf[0]), p: this.buf.subarray(5, len + 1) }); this.buf = this.buf.subarray(len + 1); } this._wake(); }
  _wake() { while (this.waiters.length && (this.msgs.length || this.dead)) { const w = this.waiters.shift(); if (this.msgs.length) w.ok(this.msgs.shift()); else w.no(this.dead); } }
  _next(ms = 30000) { return new Promise((ok, no) => { const t = setTimeout(() => { this._fail(new Error('Database did not answer in time.')); }, ms); this.waiters.push({ ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(e); } }); this._wake(); }); }
  _fail(e) { if (this.dead) return; this.dead = e; try { this.sock && this.sock.destroy(); } catch (x) { /* */ } this._wake(); }
  _send(t, body) { const b = body || Buffer.alloc(0); this.sock.write(Buffer.concat([t ? Buffer.from(t) : Buffer.alloc(0), i32(b.length + 4), b])); }
  async connect() {
    const c = this.cfg;
    let raw = await new Promise((ok, no) => { const s = net.connect({ host: c.host, port: c.port }); s.setNoDelay(true); s.once('connect', () => ok(s)); s.once('error', no); s.setTimeout(10000, () => { s.destroy(); no(new Error('Could not reach the database (timeout).')); }); });
    raw.setTimeout(0);
    if (c.ssl) {
      raw.write(Buffer.concat([i32(8), i32(80877103)]));
      const ans = await new Promise((ok, no) => { raw.once('data', ok); raw.once('error', no); });
      if (ans[0] !== 0x53) throw new Error('The database does not accept encrypted connections. Use sslmode=disable only on your own machine.');
      raw = tls.connect({ socket: raw, servername: net.isIP(c.host) ? undefined : c.host, rejectUnauthorized: !c.insecure });
      await new Promise((ok, no) => { raw.once('secureConnect', ok); raw.once('error', no); });
    }
    this.sock = raw; raw.on('data', d => this._onData(d)); raw.on('error', e => this._fail(e)); raw.on('close', () => this._fail(new Error('Database connection closed.')));
    const params = Buffer.concat([cstr('user'), cstr(c.user), cstr('database'), cstr(c.database), cstr('client_encoding'), cstr('UTF8'), cstr('application_name'), cstr('foodverse'), Buffer.from([0])]);
    this.sock.write(Buffer.concat([i32(params.length + 8), i32(196608), params]));
    let nonce, first, salted, auth;
    for (;;) {
      const m = await this._next(15000);
      if (m.t === 'E') throw new Error(errText(m.p));
      if (m.t === 'R') {
        const code = m.p.readInt32BE(0);
        if (code === 0) continue;
        if (code === 3) { this._send('p', cstr(c.password)); continue; }
        if (code === 5) { const md5 = x => crypto.createHash('md5').update(x).digest('hex'); this._send('p', cstr('md5' + md5(md5(c.password + c.user) + m.p.subarray(4, 8).toString('latin1')))); continue; }
        if (code === 10) { nonce = crypto.randomBytes(18).toString('base64'); first = `n=*,r=${nonce}`; const init = Buffer.from('n,,' + first); this._send('p', Buffer.concat([cstr('SCRAM-SHA-256'), i32(init.length), init])); continue; }
        if (code === 11) {
          const sf = m.p.subarray(4).toString(); const at = Object.fromEntries(sf.split(',').map(s => [s[0], s.slice(2)]));
          if (!at.r.startsWith(nonce)) throw new Error('Database login check failed (nonce).');
          salted = crypto.pbkdf2Sync(c.password, Buffer.from(at.s, 'base64'), +at.i, 32, 'sha256');
          const noProof = `c=biws,r=${at.r}`; auth = `${first},${sf},${noProof}`;
          const ck = hmac(salted, 'Client Key'), proof = xor(ck, hmac(crypto.createHash('sha256').update(ck).digest(), auth));
          this._send('p', Buffer.from(`${noProof},p=${proof.toString('base64')}`)); continue;
        }
        if (code === 12) { const v = m.p.subarray(4).toString().slice(2); if (v !== hmac(hmac(salted, 'Server Key'), auth).toString('base64')) throw new Error('Database login check failed (server signature).'); continue; }
        throw new Error('Unsupported database login method (' + code + ').');
      }
      if (m.t === 'Z') break;
    }
    await this.query("SET standard_conforming_strings = on");
  }
  /* Runs one or more statements; returns the rows of the last statement that returned any (as arrays of text). */
  query(sql) {
    const run = this.chain.then(async () => {
      if (this.dead) throw this.dead;
      if (this.sock.writableEnded || this.sock.destroyed) throw new Error('Database connection closed.');
      this._send('Q', cstr(sql)); let rows = [], err = null, tag = '';
      for (;;) {
        const m = await this._next();
        if (m.t === 'D') { let o = 2, row = []; const n = m.p.readInt16BE(0); for (let i = 0; i < n; i++) { const l = m.p.readInt32BE(o); o += 4; if (l < 0) row.push(null); else { row.push(m.p.subarray(o, o + l).toString('utf8')); o += l; } } rows.push(row); }
        else if (m.t === 'C') tag = m.p.toString().replace(/\0$/, '');
        else if (m.t === 'E') err = new Error(errText(m.p));
        else if (m.t === 'Z') break;
      }
      if (err) throw err; return { rows, tag };
    });
    this.chain = run.catch(() => {}); return run;
  }
  close() { try { this._send('X'); this.sock.end(); } catch (e) { /* */ } }
}
function errText(p) { const f = {}; let i = 0; while (i < p.length && p[i]) { const k = String.fromCharCode(p[i]); const e = p.indexOf(0, i + 1); f[k] = p.subarray(i + 1, e).toString(); i = e + 1; } return (f.M || 'Database error') + (f.C ? ' [' + f.C + ']' : ''); }

const pack = data => zlib.gzipSync(JSON.stringify(data), { level: 6 }).toString('base64');
const unpack = s => JSON.parse(zlib.gunzipSync(Buffer.from(s, 'base64')).toString('utf8'));

export async function openPgDb(url, base) {
  const cfg = parseUrl(url); let c = new Conn(cfg), version = 0, data = { ...base };
  const connect = async () => { c = new Conn(cfg); await c.connect(); };
  /* Any call can hit a connection that the host closed while idle (Neon sleeps after 5 minutes). Reconnect once, then retry. */
  const q = async sql => { try { if (c.dead) await connect(); return await c.query(sql); } catch (e) { if (/closed|did not answer|ECONN|EPIPE|reset|timeout/i.test(String(e.message))) { c._fail(e); await connect(); return c.query(sql); } throw e; } };
  await connect();
  /* Layout: fv_state is a one-row fence (version number); fv_part holds one row per top-level collection (users, contracts, ledger, ...).
     A save writes only the collections that changed, in one atomic statement guarded by the version. Older single-document data is converted on first start. */
  await q('CREATE TABLE IF NOT EXISTS fv_state (id integer PRIMARY KEY, version bigint NOT NULL, doc text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
  await q('CREATE TABLE IF NOT EXISTS fv_part (key text PRIMARY KEY, doc text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
  const MARK = 'parts:1', esc = x => String(x).replace(/'/g, "''"), h = v => crypto.createHash('sha1').update(v).digest('hex');
  const packVal = v => zlib.gzipSync(JSON.stringify(v === undefined ? null : v), { level: 6 }).toString('base64'), unpackVal = x => JSON.parse(zlib.gunzipSync(Buffer.from(x, 'base64')).toString('utf8'));
  const last = {}; // key -> hash of the value as last saved
  const loadAll = async () => {
    const st = await q('SELECT version, doc FROM fv_state WHERE id = 1');
    if (!st.rows.length) { await q(`INSERT INTO fv_state (id, version, doc) VALUES (1, 0, '${MARK}') ON CONFLICT (id) DO NOTHING`); return loadAll(); }
    version = Number(st.rows[0][0]);
    if (st.rows[0][1] !== MARK) { // older single-document layout: convert once
      const old = { ...base, ...unpack(st.rows[0][1]) }, vals = Object.entries(old).map(([k, v]) => `('${esc(k)}', '${packVal(v)}')`).join(',');
      const r = await q(`WITH bump AS (UPDATE fv_state SET version = version + 1, doc = '${MARK}', updated_at = now() WHERE id = 1 AND version = ${version} AND doc <> '${MARK}' RETURNING version), ins AS (INSERT INTO fv_part (key, doc) SELECT k, d FROM (VALUES ${vals}) t(k, d) WHERE EXISTS (SELECT 1 FROM bump) ON CONFLICT (key) DO UPDATE SET doc = EXCLUDED.doc RETURNING 1) SELECT version FROM bump`);
      if (r.rows.length) { version = Number(r.rows[0][0]); }
      return loadAll();
    }
    const rows = (await q('SELECT key, doc FROM fv_part')).rows; data = { ...base };
    for (const [k, d] of rows) { const txt = zlib.gunzipSync(Buffer.from(d, 'base64')).toString('utf8'); data[k] = JSON.parse(txt); last[k] = h(txt); }
  };
  await loadAll();
  let chain = Promise.resolve();
  const persist = async () => {
    const changed = {}, gone = [];
    for (const [k, v] of Object.entries(data)) { const txt = JSON.stringify(v === undefined ? null : v), hh = h(txt); if (last[k] !== hh) changed[k] = { hh, doc: zlib.gzipSync(txt, { level: 6 }).toString('base64') }; }
    for (const k of Object.keys(last)) if (!(k in data)) gone.push(k);
    if (!Object.keys(changed).length && !gone.length) return;   // nothing changed: do not touch the database, so Neon can go idle
    const ks = Object.keys(changed), vals = ks.map(k => `('${esc(k)}', '${changed[k].doc}')`).join(',');
    const sql = v => `WITH bump AS (UPDATE fv_state SET version = ${v + 1}, updated_at = now() WHERE id = 1 AND version = ${v} RETURNING version)` +
      (ks.length ? `, ins AS (INSERT INTO fv_part (key, doc) SELECT k, d FROM (VALUES ${vals}) t(k, d) WHERE EXISTS (SELECT 1 FROM bump) ON CONFLICT (key) DO UPDATE SET doc = EXCLUDED.doc, updated_at = now() RETURNING 1)` : '') +
      (gone.length ? `, del AS (DELETE FROM fv_part WHERE key IN (${gone.map(k => `'${esc(k)}'`).join(',')}) AND EXISTS (SELECT 1 FROM bump) RETURNING 1)` : '') + ' SELECT version FROM bump';
    let r;
    try { r = await q(sql(version)); }
    catch (e) { // the connection may have dropped after Postgres already saved it: check before deciding
      await connect(); const chk = await c.query('SELECT version FROM fv_state WHERE id = 1');
      let same = chk.rows.length && Number(chk.rows[0][0]) === version + 1;
      if (same && ks.length) { const got = await c.query(`SELECT key, doc FROM fv_part WHERE key IN (${ks.map(k => `'${esc(k)}'`).join(',')})`); same = got.rows.length === ks.length && got.rows.every(([k, d]) => d === changed[k].doc); }
      if (same) { version += 1; for (const k of ks) last[k] = changed[k].hh; for (const k of gone) delete last[k]; return; } throw e;
    }
    if (!r.rows.length) throw new Error('Another copy of the server has saved newer data. Run only one FoodVerse server per database.');
    version += 1; for (const k of ks) last[k] = changed[k].hh; for (const k of gone) delete last[k];
  };
  /* Demo pings that stop the host putting the database to sleep. Own connection, own tiny table, never the real tables. */
  const KA = (() => { let k = null; const open = async () => { if (k && !k.dead) return k; k = new Conn(cfg); await k.connect(); await k.query("SET statement_timeout = 5000; SET lock_timeout = 1000"); await k.query('CREATE TABLE IF NOT EXISTS fv_keepalive (id bigserial PRIMARY KEY, ts timestamptz NOT NULL DEFAULT now(), note text NOT NULL)'); return k; };
return { async beat() { try { const c2 = await open(); await c2.query("INSERT INTO fv_keepalive (note) VALUES ('demo ping, deleted automatically')"); await c2.query("DELETE FROM fv_keepalive WHERE ts < now() - interval '15 minutes'"); await c2.query('SELECT count(*) FROM fv_keepalive'); } catch (e) { try { k && k.close(); } catch { /* */ } k = null; throw e; } }, close() { try { k && k.close(); } catch { /* */ } k = null; } }; })();
  /* Evidence files: one row per file in their own table, never loaded into memory with the records. */
  await q('CREATE TABLE IF NOT EXISTS fv_blob (id text PRIMARY KEY, meta text NOT NULL, size bigint NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now())');
  /* Who is allowed to run the server right now. Several copies may be running (for example one per free hosting account) but only the lease holder
     answers requests, so two copies never write at once. The database's own clock decides, so the copies' clocks do not matter. `epoch` goes up each time the holder changes. */
  await q('CREATE TABLE IF NOT EXISTS fv_lease (id integer PRIMARY KEY, holder text NOT NULL, until_ms bigint NOT NULL, epoch bigint NOT NULL DEFAULT 1)');
  const NOW_MS = "(extract(epoch from clock_timestamp()) * 1000)::bigint";
  const lease = {
    async acquire(holder, ttlMs) { const r = await q(`INSERT INTO fv_lease (id, holder, until_ms, epoch) VALUES (1, '${esc(holder)}', ${NOW_MS} + ${Math.floor(ttlMs)}, 1) ON CONFLICT (id) DO UPDATE SET holder = EXCLUDED.holder, until_ms = EXCLUDED.until_ms, epoch = CASE WHEN fv_lease.holder = EXCLUDED.holder THEN fv_lease.epoch ELSE fv_lease.epoch + 1 END WHERE fv_lease.holder = EXCLUDED.holder OR fv_lease.until_ms < ${NOW_MS} RETURNING epoch`); return r.rows.length ? Number(r.rows[0][0]) : 0; },
    async release(holder) { await q(`UPDATE fv_lease SET until_ms = 0 WHERE id = 1 AND holder = '${esc(holder)}'`); },
    async who() { const r = await q(`SELECT holder, until_ms - ${NOW_MS}, epoch FROM fv_lease WHERE id = 1`); return r.rows.length ? { holder: r.rows[0][0], leftMs: Number(r.rows[0][1]), epoch: Number(r.rows[0][2]) } : null; },
  };
  await q('CREATE TABLE IF NOT EXISTS fv_meta (k text PRIMARY KEY, v text NOT NULL)');
  const meta = {
    async get(k) { const r = await q(`SELECT v FROM fv_meta WHERE k = '${esc(k)}'`); return r.rows.length ? r.rows[0][0] : null; },
    async set(k, v) { await q(`INSERT INTO fv_meta (k, v) VALUES ('${esc(k)}', '${esc(v)}') ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`); },
  };
  const okId = id => /^[A-Za-z0-9_-]{4,40}$/.test(String(id));
  const blobs = {
    async put(id, meta, buf) { if (!okId(id)) throw new Error('bad file id'); const r = await q(`INSERT INTO fv_blob (id, meta, size, data) VALUES ('${id}', '${esc(JSON.stringify(meta))}', ${buf.length}, decode('${buf.toString('base64')}', 'base64')) ON CONFLICT (id) DO NOTHING RETURNING id`);
      if (r.rows.length) return true; const o = await q(`SELECT meta FROM fv_blob WHERE id = '${id}'`); if (o.rows.length && JSON.parse(o.rows[0][0]).sha === meta.sha) return false; throw Object.assign(new Error('exists'), { exists: true }); },
    async get(id) { if (!okId(id)) return null; const r = await q(`SELECT meta, encode(data, 'base64') FROM fv_blob WHERE id = '${id}'`); return r.rows.length ? { meta: JSON.parse(r.rows[0][0]), buf: Buffer.from(String(r.rows[0][1]).replace(/\s/g, ''), 'base64') } : null; },
    async stat() { const r = await q('SELECT count(*), COALESCE(sum(size), 0) FROM fv_blob'); return { count: Number(r.rows[0][0]), bytes: Number(r.rows[0][1]) }; },
    async ids() { return (await q('SELECT id FROM fv_blob ORDER BY id')).rows.map(x => x[0]); },
    async del(id) { if (!okId(id) || !/^pa-/.test(id)) return false; await q(`DELETE FROM fv_blob WHERE id = '${id}'`); return true; },
  };
  return {
    blobs,
    meta,
    lease,
    /* take on what another copy saved while this one was standing by */
    reload() { const run = chain.then(async () => { for (const k of Object.keys(last)) delete last[k]; await loadAll(); }); chain = run.catch(() => {}); return run; },
    kind: 'postgres',
    keepAlive: KA,
    read: () => data,
    replace(next) { const run = chain.then(async () => { const before = data; data = { ...data, ...next }; try { await persist(); } catch (e) { data = before; throw e; } }); chain = run.catch(() => {}); return run; },
    tx(fn) {
      const run = chain.then(async () => {
        const snapshot = JSON.stringify(data);
        try { const out = await fn(data); await persist(); return out; } catch (e) { data = JSON.parse(snapshot); throw e; }
      });
      chain = run.catch(() => {}); return run;
    },
    /* Backups live in the same database (the host's disk may be wiped when it sleeps). Same shape the server uses for files. */
    backups: {
      async take(now, keep = 14) {
        await q('CREATE TABLE IF NOT EXISTS fv_backup (name text PRIMARY KEY, ts bigint NOT NULL, doc text NOT NULL)');
        const name = 'db-' + new Date(now).toISOString().replace(/[:.]/g, '-') + '.json', doc = pack(data);
        await q(`INSERT INTO fv_backup (name, ts, doc) VALUES ('${name}', ${Math.floor(now)}, '${doc}') ON CONFLICT (name) DO UPDATE SET doc = EXCLUDED.doc`);
        await q(`DELETE FROM fv_backup WHERE name NOT IN (SELECT name FROM fv_backup ORDER BY name DESC LIMIT ${Math.max(1, Math.floor(keep))})`);
        return { name, bytes: doc.length, copied: false };
      },
      async list() { await q('CREATE TABLE IF NOT EXISTS fv_backup (name text PRIMARY KEY, ts bigint NOT NULL, doc text NOT NULL)'); const r = await q('SELECT name, length(doc) FROM fv_backup ORDER BY name DESC'); return r.rows.map(x => ({ name: x[0], bytes: Number(x[1]) })); },
      async read(name) { if (!/^db-[\w\-]+\.json$/.test(name)) return null; const r = await q(`SELECT doc FROM fv_backup WHERE name = '${name}'`); return r.rows.length ? unpack(r.rows[0][0]) : null; },
    },
    status: async () => { const r = await q("SELECT version, updated_at::text, (SELECT COALESCE(sum(length(doc)), 0) FROM fv_part), (SELECT count(*) FROM fv_part) FROM fv_state WHERE id = 1"); return { kind: 'postgres', version: Number(r.rows[0][0]), bytes: Number(r.rows[0][2]), parts: Number(r.rows[0][3]), updatedAt: r.rows[0][1] }; },
    close: () => { try { KA.close(); } catch { /* */ } c.close(); },
  };
}

/* For tests only: empties the state table so a run starts from nothing. */
export async function resetPg(url) { const c = new Conn(parseUrl(url)); await c.connect(); await c.query('DROP TABLE IF EXISTS fv_meta; DROP TABLE IF EXISTS fv_lease; DROP TABLE IF EXISTS fv_blob; DROP TABLE IF EXISTS fv_keepalive; DROP TABLE IF EXISTS fv_state; DROP TABLE IF EXISTS fv_part; DROP TABLE IF EXISTS fv_backup'); c.close(); }

/* For tests only: run raw SQL. */
export async function rawPg(url, sql) { const c = new Conn(parseUrl(url)); await c.connect(); try { return await c.query(sql); } finally { c.close(); } }
