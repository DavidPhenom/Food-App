/* Two PostgreSQL databases (for example two free Neon accounts) behaving as one.
   The server keeps all records in memory and saves them to the PRIMARY database. A copy is pushed to the MIRROR in the background, only when something changed
   (so the mirror can sleep between pushes). If the primary stops answering (outage, or the free monthly compute is used up), the server writes everything it
   holds in memory to the mirror, makes it the new primary, and carries on. Nothing is lost while the server process is alive.
   Which database is primary is written in both (`generation` + `primary`), so a second server copy that wakes up later picks the same one and never the stale one. */
import { openPgDb } from './pgdb.mjs';
import crypto from 'node:crypto';

const label = url => 'db-' + crypto.createHash('sha1').update(String(url)).digest('hex').slice(0, 8);
export const isOutage = e => /closed|did not answer|ECONN|EPIPE|ENOTFOUND|EHOSTUNREACH|reset|timeout|timed out|quota|compute time|exceeded|suspend|disabled|could not connect|too many connections|the database system is|accepting connections|SSL|endpoint/i.test(String((e && e.message) || e));
const settle = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

export async function openPgPair(urls, base, { mirrorSec = +process.env.FV_MIRROR_SEC || 600, log = () => {}, openImpl = openPgDb, openMs = 15000 } = {}) {
  if (urls.length < 2) return openImpl(urls[0], base);
  const L = urls.map(label); let H = [null, null], gen = [0, 0], prim = [null, null];
  /* open both if we can; read what each says about who is primary */
  await Promise.all(urls.map(async (u, i) => { try { H[i] = await settle(openImpl(u, base), openMs); gen[i] = +(await H[i].meta.get('generation') || 0); prim[i] = await H[i].meta.get('primary'); } catch (e) { H[i] = null; log('pair', `database ${i + 1} is not reachable: ${e.message}`); } }));
  if (!H[0] && !H[1]) throw new Error('Neither database could be reached.');
  const pick = () => { const ok = [0, 1].filter(i => H[i]); if (ok.length === 1) return ok[0]; if (gen[0] !== gen[1]) return gen[0] > gen[1] ? 0 : 1; const named = prim[0] || prim[1]; const ni = named ? L.indexOf(named) : -1; return ni >= 0 && H[ni] ? ni : 0; };
  let cur = pick(), generation = Math.max(gen[0], gen[1]);
  if (H[cur] && (gen[cur] === 0)) { generation = Math.max(1, generation); await H[cur].meta.set('generation', String(generation)).catch(() => {}); await H[cur].meta.set('primary', L[cur]).catch(() => {}); }
  const st = { lastSync: 0, lastOk: null, error: '', switched: 0, lastSwitch: null, dirty: true, syncing: false };
  const primary = () => H[cur], mirrorIdx = () => 1 - cur;
  const mirror = () => H[mirrorIdx()];

  async function reopenMirror() { const i = mirrorIdx(); if (H[i]) return H[i]; try { H[i] = await settle(openImpl(urls[i], base), openMs); return H[i]; } catch (e) { st.error = 'mirror unreachable: ' + e.message; return null; } }
  async function pushMeta(h, i) { await h.meta.set('generation', String(generation)); await h.meta.set('primary', L[cur]); gen[i] = generation; prim[i] = L[cur]; }

  /* copy what changed (records, then files) to the mirror */
  let paused = false;
  async function syncMirror() {
    if (paused) return;
    if (st.syncing) return; st.syncing = true;
    try {
      const m = await reopenMirror(); if (!m) return; const i = mirrorIdx(), P = primary();
      const run = async () => { await m.replace(P.read()); const have = new Set(await m.blobs.ids()); let n = 0; for (const id of await P.blobs.ids()) { if (have.has(id)) continue; const f = await P.blobs.get(id); if (f) { try { await m.blobs.put(id, f.meta, f.buf); } catch (e) { if (!e.exists) throw e; } if (++n >= 25) break; } } await pushMeta(m, i); };
      try { await run(); } catch (e) { if (isOutage(e)) throw e; await m.reload(); await run(); }   // a newer save by another copy: take it in, then push again
      st.lastSync = Date.now(); st.lastOk = Date.now(); st.error = ''; st.dirty = false;
    } catch (e) { st.error = 'mirror: ' + e.message; if (isOutage(e)) { try { H[mirrorIdx()] && H[mirrorIdx()].close(); } catch { /* */ } H[mirrorIdx()] = null; } }
    finally { st.syncing = false; }
  }
  /* the primary stopped answering: make the mirror the primary, with everything held in memory */
  let switching = null;
  async function failover(why) {
    if (switching) return switching;
    switching = (async () => {
      const old = H[cur], from = cur, to = 1 - cur; const m = await reopenMirror(); if (!m) throw new Error('The database is down and its mirror is not reachable either. ' + why);
      await m.replace(old.read());                                  // everything the server holds
      for (const id of (await old.blobs.ids().catch(() => []))) { /* files stay on the old one until it returns; copied by the next sync */ void id; }
      generation += 1; cur = to; await pushMeta(m, to);
      st.switched += 1; st.lastSwitch = { at: Date.now(), from: from + 1, to: to + 1, why: String(why).slice(0, 160) }; st.dirty = true; log('pair', `switched to database ${to + 1}: ${why}`);
      try { old.close(); } catch { /* */ } H[from] = null;          // reopened by the next sync if it comes back
    })().finally(() => { switching = null; });
    return switching;
  }
  const guard = async fn => { try { return await fn(primary()); } catch (e) { if (!isOutage(e) || paused) throw e; await failover(e.message); return fn(primary()); } };
  /* before a standby copy asks for the lease: use whichever database the active copy is using */
  async function reselect() {
    const before = cur; for (const i of [0, 1]) { try { if (!H[i]) H[i] = await settle(openImpl(urls[i], base), 5000); gen[i] = +(await H[i].meta.get('generation') || 0); prim[i] = await H[i].meta.get('primary'); } catch (e) { try { H[i] && H[i].close(); } catch { /* */ } H[i] = null; } }
    const n = pick(); if (H[n] && n !== cur) { cur = n; generation = Math.max(gen[0], gen[1]); log('pair', `now using database ${n + 1}`); } return cur !== before;
  }

  const timer = setInterval(() => { if (st.dirty) syncMirror(); }, Math.max(1, mirrorSec) * 1000); timer.unref();
  let first = true; if (H[mirrorIdx()]) setTimeout(() => { syncMirror(); }, 2000).unref();
  const wrapTx = fn => guard(h => h.tx(fn)).then(r => { st.dirty = true; return r; });
  const blobs = { put: (...a) => guard(h => h.blobs.put(...a)).then(r => { st.dirty = true; return r; }), get: (...a) => guard(h => h.blobs.get(...a)), stat: () => guard(h => h.blobs.stat()), ids: () => guard(h => h.blobs.ids()) };
  return {
    kind: 'postgres', pair: true, blobs,
    get keepAlive() { return primary().keepAlive; },
    read: () => primary().read(),
    tx: wrapTx, replace: next => guard(h => h.replace(next)).then(r => { st.dirty = true; return r; }),
    reload: () => guard(h => h.reload()),
    lease: { acquire: (...a) => guard(h => h.lease.acquire(...a)), release: (...a) => guard(h => h.lease.release(...a)), who: () => guard(h => h.lease.who()) },
    backups: { take: (...a) => guard(h => h.backups.take(...a)), list: () => guard(h => h.backups.list()), read: n => guard(h => h.backups.read(n)) },
    status: async () => { const r = await guard(h => h.status()); return r; },
    meta: { get: k => guard(h => h.meta.get(k)), set: (k, v) => guard(h => h.meta.set(k, v)) },
    reselect, syncMirror, failover, setPaused: v => { paused = !!v; },
    pairStatus: () => ({ paused, primary: cur + 1, generation, mirrorOk: !!H[mirrorIdx()] && !st.error, lastSyncAgoSec: st.lastOk ? Math.round((Date.now() - st.lastOk) / 1000) : null, pendingChanges: st.dirty, error: st.error || null, switched: st.switched, lastSwitch: st.lastSwitch }),
    close: async () => { clearInterval(timer); try { if (st.dirty) await syncMirror(); } catch { /* */ } for (const h of H) { try { h && h.close(); } catch { /* */ } } },
  };
}
