import fs from 'node:fs';
import path from 'node:path';
/* A small JSON-file store with a write queue and atomic writes. Good for a pilot and for tests.
   For production swap this module for Postgres: the rest of the server only uses load(), tx() and read(). */
export const emptyData = () => ({ users: [], contracts: [], ledger: [], outbox: [], audit: [], processed: {}, config: { chefFeePct: 8, caterFeePct: 6, depositPct: 30 }, offers: [], promos: [], approvals: [], policy: { dualAbove: 100000 }, seq: 1 });
export function openDb(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'db.json');
  let data = emptyData();
  if (fs.existsSync(file)) { try { data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { throw new Error('db.json is corrupt: ' + e.message); } }
  let chain = Promise.resolve();
  const flush = () => { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file); };
  /* Evidence files live beside the data, one file per item, so they never sit in memory with the records. */
  const bdir = path.join(dir, 'blobs'); fs.mkdirSync(bdir, { recursive: true });
  const okId = id => /^[A-Za-z0-9_-]{4,40}$/.test(String(id));
  const blobs = {
    async put(id, meta, buf) { if (!okId(id)) throw new Error('bad file id'); const m = path.join(bdir, id + '.json'); if (fs.existsSync(m)) { const old = JSON.parse(fs.readFileSync(m, 'utf8')); return old.sha === meta.sha ? false : (() => { throw Object.assign(new Error('exists'), { exists: true }); })(); }
      const t = path.join(bdir, id + '.bin.tmp'); fs.writeFileSync(t, buf); fs.renameSync(t, path.join(bdir, id + '.bin')); fs.writeFileSync(m, JSON.stringify(meta)); return true; },
    async get(id) { if (!okId(id)) return null; const m = path.join(bdir, id + '.json'); if (!fs.existsSync(m)) return null; return { meta: JSON.parse(fs.readFileSync(m, 'utf8')), buf: fs.readFileSync(path.join(bdir, id + '.bin')) }; },
    async stat() { let count = 0, bytes = 0; for (const f of fs.readdirSync(bdir)) if (f.endsWith('.json')) { count++; try { bytes += fs.statSync(path.join(bdir, f.replace(/\.json$/, '.bin'))).size; } catch { /* */ } } return { count, bytes }; },
    async ids() { return fs.readdirSync(bdir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')); },
    /* only applicant documents (pa-…) can be removed, and only by the sweep for pictures nobody points to any more; evidence files never */
    async del(id) { if (!okId(id) || !/^pa-/.test(id)) return false; let n = false; for (const e of ['.json', '.bin']) { try { fs.unlinkSync(path.join(bdir, id + e)); n = true; } catch (x) { /* already gone */ } } return n; },
  };
  return {
    blobs,
    read: () => data,
    /* Replaces everything with a restored copy, in turn with other writes. */
    replace(next) { const run = chain.then(() => { data = { ...data, ...next }; flush(); }); chain = run.catch(() => {}); return run; },
    /* Runs fn(data) exclusively. If fn throws, nothing is saved and the in-memory copy is rolled back. */
    tx(fn) {
      const run = chain.then(async () => {
        const snapshot = JSON.stringify(data);
        try { const out = await fn(data); flush(); return out; } catch (e) { data = JSON.parse(snapshot); throw e; }
      });
      chain = run.catch(() => {});
      return run;
    },
  };
}
