/* Move all FoodVerse data between storage places, so changing database provider never needs a rebuild:
     node dist/server.mjs copy-db <from> <to> [--force]
   <from> and <to> are either a Postgres address (postgresql://user:pass@host/db?sslmode=require) or  file:<folder>  (the JSON file store).
   The copy is checked: every collection is read back from the target and compared with the source, and the command fails if anything differs.
   It never changes the source. It refuses a target that already holds data unless --force is given. Stop the server first (or put it in maintenance) so nothing is saved mid-copy. */
import crypto from 'node:crypto';
import { openDb, emptyData } from './db.mjs';
import { openPgDb } from './pgdb.mjs';

const open = async spec => /^file:/i.test(spec) ? { db: openDb(spec.replace(/^file:/i, '') || './data'), kind: 'file' } : { db: await openPgDb(spec, emptyData()), kind: 'postgres' };
const sig = v => crypto.createHash('sha256').update(JSON.stringify(v === undefined ? null : v)).digest('hex');
const hasData = d => ['users', 'contracts', 'orders', 'ledger', 'audit'].some(k => Array.isArray(d[k]) && d[k].length);

export async function copyDb(from, to, { force = false, log = () => {} } = {}) {
  if (!from || !to) throw new Error('Give a source and a target.');
  if (from === to) throw new Error('The source and the target are the same.');
  const a = await open(from);
  try { return await writeChecked(a.db.read(), a.kind, to, { force, log, blobSrc: a.db.blobs ? { ids: () => a.db.blobs.ids(), get: id => a.db.blobs.get(id) } : null }); } finally { if (a.db.close) a.db.close(); }
}

/* Writes a whole data set into the target and checks it by reading it back. Used by copy-db and by restoring an encrypted backup file. */
export async function writeChecked(src, fromKind, to, { force = false, log = () => {}, blobSrc = null } = {}) {
  const a = { kind: fromKind }, filesCopied = [];
  const b = await open(to);
  try {
    if (hasData(b.db.read()) && !force) throw new Error('The target already holds data. Use an empty database, or --force to overwrite it.');
    log(`source: ${a.kind}, ${Object.keys(src).length} collections`);
    await b.db.replace(JSON.parse(JSON.stringify(src)));
    if (blobSrc && b.db.blobs) for (const id of await blobSrc.ids()) { const f = await blobSrc.get(id); if (!f) continue; try { await b.db.blobs.put(id, f.meta, f.buf); } catch (e) { throw new Error('File ' + id + ' could not be copied: ' + e.message); } filesCopied.push([id, f.meta.sha]); }
  } finally { if (b.db.close) b.db.close(); }
  const c = await open(to), back = c.db.read(), report = { from: a.kind, to: c.kind, collections: 0, rows: 0, differences: [] };
  for (const k of new Set([...Object.keys(src), ...Object.keys(back)])) {
    report.collections++; if (Array.isArray(src[k])) report.rows += src[k].length;
    if (sig(src[k]) !== sig(back[k])) report.differences.push(k);
  }
  report.files = filesCopied.length;
  for (const [id, sha] of filesCopied) { const g = c.db.blobs && await c.db.blobs.get(id); if (!g || g.meta.sha !== sha || crypto.createHash('sha256').update(g.buf).digest('hex') !== sha) report.differences.push('file ' + id); }
  if (c.db.close) c.db.close();
  report.ok = report.differences.length === 0;
  if (!report.ok) throw new Error('Copy check failed for: ' + report.differences.join(', '));
  return report;
}
