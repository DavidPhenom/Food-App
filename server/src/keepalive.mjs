/* Keeps a sleepy hosted database (Neon scales to zero after 5 idle minutes) awake while people are actually using the app, without ever touching real data.
   - Uses its OWN connection and its OWN tiny table (fv_keepalive). It never reads or writes the real tables, so it cannot slow, block or change real data or tests.
   - Each beat adds one demo row and deletes demo rows older than 15 minutes, so the table never holds more than a few rows (the demo data cleans itself).
   - Only beats while real people used the app in the last `activeWindowMin` minutes (health-check pings do not count), and never more than `maxMinPerDay`
     warm minutes a day, because a free database has a monthly allowance of compute hours and keeping it awake 24 hours a day would use it up.
   - Never started by the tests; only by the real server start-up. A failed beat is logged and ignored. */
export function startKeepAlive({ db, activity, everyMin = 4, activeWindowMin = 60, maxMinPerDay = 600, always = false, now = () => Date.now(), log = () => {}, setTimer = setInterval }) {
  if (!db || db.kind !== 'postgres' || !db.keepAlive || !(everyMin > 0)) return { on: false, stop() {}, status: () => ({ on: false }) };
  const st = { on: true, day: '', warmMin: 0, beats: 0, skipped: 0, lastBeat: 0, lastError: '', busy: false };
  const beat = async () => {
    const t = now(), day = new Date(t).toISOString().slice(0, 10); if (st.day !== day) { st.day = day; st.warmMin = 0; st.beats = 0; }
    const recent = always || (activity() && t - activity() < activeWindowMin * 60e3);
    if (!recent || st.warmMin + everyMin > maxMinPerDay || st.busy) { st.skipped++; return false; }
    st.busy = true;
    try { await db.keepAlive.beat(); st.warmMin += everyMin; st.beats++; st.lastBeat = t; st.lastError = ''; return true; }
    catch (e) { st.lastError = String(e.message).slice(0, 160); log('keepalive', st.lastError); return false; }
    finally { st.busy = false; }
  };
  const timer = setTimer(() => { beat(); }, everyMin * 60e3); if (timer && timer.unref) timer.unref();
  return { on: true, beat, stop() { clearInterval(timer); if (db.keepAlive.close) db.keepAlive.close(); }, status: () => ({ on: true, everyMin, activeWindowMin, maxMinPerDay, always, warmMinToday: st.warmMin, beatsToday: st.beats, lastBeat: st.lastBeat, lastError: st.lastError }) };
}
