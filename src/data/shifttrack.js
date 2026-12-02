/* Watching a courier during a reserved shift: where they are, how they move, how fast, and why they are not counted as active.
   Pure rules. Every number is a starting value an admin changes. The messages the courier gets are fixed text, one per reason. */
export const LIMT = { pingSec: [10, 300], noSignalMin: [1, 60], idleMin: [3, 180], maxKmh: [40, 250], msgGapMin: [2, 120] };
export const defTrack = () => ({ on: true, pingSec: 30, noSignalMin: 5, idleMin: 15, maxKmh: 120, msgGapMin: 10 });
export const cfgOf = x => ({ ...defTrack(), ...(x || {}) });
export function checkCfg(c) {
  const o = cfgOf(c), names = { pingSec: 'Location check every (seconds)', noSignalMin: 'No signal after (minutes)', idleMin: 'Not moving after (minutes)', maxKmh: 'Impossible speed above (km/h)', msgGapMin: 'Gap between reminders (minutes)' };
  for (const k of Object.keys(LIMT)) { const v = Number(o[k]); if (!Number.isFinite(v) || v < LIMT[k][0] || v > LIMT[k][1]) return { error: names[k] + ' must be between ' + LIMT[k][0] + ' and ' + LIMT[k][1] + '.' }; o[k] = Math.round(v); }
  o.on = !!o.on; return { cfg: o };
}
export const validPt = p => !!p && Number.isFinite(+p.lat) && Number.isFinite(+p.lng) && Math.abs(+p.lat) <= 90 && Math.abs(+p.lng) <= 180;
export function metres(a, b) { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng), h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
export const emptyTrack = () => ({ pts: [], dist: 0, maxKmh: 0, moveAt: null, last: null, alerts: [], sent: {}, perm: null });
const KEEP = 240;
/* Adds one reading. Movement under the phone's own error (or 15 m) is treated as standing still, so a drifting signal never looks like riding. */
export function addPoint(t, p, now = Date.now()) {
  const tr = { ...emptyTrack(), ...(t || {}) }, pt = { lat: +p.lat, lng: +p.lng, acc: p.acc != null ? Math.round(+p.acc) : null, ts: p.ts || now }, prev = tr.last;
  let kmh = 0, moved = 0;
  if (prev) { const d = metres(prev, pt), dt = (pt.ts - prev.ts) / 1000; if (dt > 0 && d > Math.max(15, (prev.acc || 0) / 2 + (pt.acc || 0) / 2)) { moved = d; kmh = Math.round(d / dt * 3.6 * 10) / 10; } }
  const rec = { ...pt, kmh, m: Math.round(moved) };
  return { ...tr, pts: [...tr.pts, rec].slice(-KEEP), dist: tr.dist + moved, maxKmh: Math.max(tr.maxKmh || 0, kmh), moveAt: moved > 0 || !tr.moveAt ? pt.ts : tr.moveAt, last: rec, perm: null };
}
export const avgKmh = t => { const m = (t.pts || []).filter(p => p.kmh > 0); return m.length ? Math.round(m.reduce((a, p) => a + p.kmh, 0) / m.length * 10) / 10 : 0; };
export const REASONS = {
  ok: { label: 'On track', tone: 'green' },
  'not-in-area': { label: 'Not checked in', tone: 'amber' },
  'no-signal': { label: 'No signal', tone: 'red' },
  'location-off': { label: 'Location off', tone: 'red' },
  stationary: { label: 'Not moving', tone: 'amber' },
  'too-fast': { label: 'Speed not believable', tone: 'red' },
};
/* The fixed messages. They say why the shift is not counted as active and what to do. No guessing, no blame. */
export const MESSAGES = {
  'not-in-area': { title: 'Your shift is not active yet', body: 'You have not tapped "I am in the area". Until you do, FoodVerse does not count you as on shift. Tap it when you arrive.' },
  'no-signal': { title: 'We cannot see your location', body: 'Your shift is not counted as active because no location has reached FoodVerse for a while. Keep the app open and location on. If your signal is poor, move to an open place.' },
  'location-off': { title: 'Location is off', body: 'Your shift is not counted as active because location is off or blocked. Turn it on for this app in your phone settings. It is only watched during your shift.' },
  stationary: { title: 'You have not moved for a while', body: 'Your shift is not counted as active because you have been in one spot. If you are waiting for a job, that is fine, stay in your area. If something is wrong, tap Help.' },
  'too-fast': { title: 'Your location jumped', body: 'Your location moved faster than a bike or car can. FoodVerse is not counting those readings. Check that no location-changing app is on.' },
};
/* The state of one shift right now. `ph` is the shift phase ('travel' or 'on'). `busy` is true while the courier is carrying an order (standing still is then expected at a stop). */
export function assess(t, b, ph, c, now = Date.now(), busy = false) {
  const cf = cfgOf(c), tr = t || emptyTrack();
  if (ph === 'on' && !b.arrivedAt) return 'not-in-area';
  if (tr.perm) return 'location-off';
  const lastAt = tr.last ? tr.last.ts : null;
  if (lastAt == null) return now - (b.startedAt || now) >= cf.noSignalMin * 60000 || ph === 'on' ? 'no-signal' : 'ok';
  if (now - lastAt > cf.noSignalMin * 60000) return 'no-signal';
  if ((tr.last.kmh || 0) > cf.maxKmh) return 'too-fast';
  if (!busy && ph === 'on' && tr.moveAt && now - tr.moveAt > cf.idleMin * 60000) return 'stationary';
  return 'ok';
}
export const mins = ms => Math.max(0, Math.round(ms / 60000));
