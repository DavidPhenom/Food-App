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
  return {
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
