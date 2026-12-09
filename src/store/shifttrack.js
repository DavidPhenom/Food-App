import { S, set } from './core';
import { srvOn, tokenOf, req, extraSync } from './server';
import { toast } from '../core/toast';
import { admLog, pushN } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import * as SH from '../data/shifts';
import * as TK from '../data/shifttrack';

/* Watching a courier during a reserved shift (location, movement, speed, why not active). Runs on this device's store.
   The courier's phone sends readings while the app is open; the admin board reads the same record. */
const st = () => S.shiftTrack || { cfg: TK.defTrack(), by: {}, log: [] };
const put = (fn, action, target, detail) => set(s => { const n = { ...s, shiftTrack: fn(s.shiftTrack || { cfg: TK.defTrack(), by: {}, log: [] }) }; return action ? admLog(n, action, target, detail) : n; });
const boss = () => allow('*') || allow('orders');
const note = (h, text) => ({ ...h, log: [{ ts: Date.now(), text }, ...(h.log || [])].slice(0, 300) });
const cfg = () => TK.cfgOf(st().cfg);
const live = () => { const l = SH.lockFor(S.shifts, 'me', Date.now()); return l ? { ...l, c: SH.cfgOf(S.shifts && S.shifts.cfg) } : null; };
/* On a live server the server keeps the readings, judges them and sends the messages; this app sends readings and mirrors the answer. */
const liveC = () => srvOn() && !!tokenOf('courier'), liveA = () => srvOn() && !!tokenOf('admin');
async function trackPull(role) {
  try {
    if (role === 'admin' && liveA()) { const r = await req('GET', '/admin/rshifts/track', undefined, 'admin'); if (r && r.cfg) set(s => ({ ...s, shiftTrack: { cfg: r.cfg, by: Object.fromEntries(r.rows.map(x => [x.b.id, x.t])), log: r.log || [] } })); }
    if (role === 'courier' && liveC()) { const r = await req('GET', '/courier/rshifts/track', undefined, 'courier'); const t = r && r.track; set(s => ({ ...s, shiftTrack: t ? { cfg: t.cfg, by: { [t.bid]: t.t }, log: [] } : { cfg: (s.shiftTrack || {}).cfg || TK.defTrack(), by: {}, log: [] } })); }
  } catch (e) { /* the next refresh tries again */ }
}
const fireT = (role, path, body) => Promise.resolve(req('POST', path, body, role)).then(() => trackPull(role)).catch(e => { if (e && e.message && !/shift is running/.test(e.message)) toast(e.message, 'error'); trackPull(role); });
const busy = () => (S.orders || []).some(o => o.courier && o.courier.name === S.courier.name && o.status === 'pickedup');
export function install_shifttrack() {
  A.track = {
    pull: trackPull, cfg, state: () => st(),
    setCfg: c => { if (!boss()) return DENY; const r = TK.checkCfg(c); if (r.error) return r; if (liveA()) { fireT('admin', '/admin/rshifts/track/cfg', { cfg: r.cfg }); return { ok: true }; } put(h => note({ ...h, cfg: r.cfg }, 'Settings changed: check every ' + r.cfg.pingSec + ' s'), 'shifts.track', 'courier watching', (r.cfg.on ? 'on' : 'off') + ', no signal ' + r.cfg.noSignalMin + ' min, not moving ' + r.cfg.idleMin + ' min'); return { ok: true }; },
    of: bid => st().by[bid] || TK.emptyTrack(),
    /* one reading from the phone */
    point: p => {
      if (!cfg().on) return { error: 'Watching is switched off.' }; if (!TK.validPt(p)) return { error: 'That location does not look right.' };
      const l = live(); if (!l) return { error: 'No shift is running, so nothing is recorded.' };
      if (S.courier && S.courier.share === false) return A.track.denied('off');
      if (liveC()) { fireT('courier', '/courier/rshifts/track', { lat: +p.lat, lng: +p.lng, acc: p.acc }); return { ok: true }; }
      const now = Date.now(); put(h => ({ ...h, by: { ...h.by, [l.b.id]: TK.addPoint(h.by[l.b.id], { lat: p.lat, lng: p.lng, acc: p.acc, ts: now }, now) } })); return { ok: true };
    },
    /* the phone says location is off, blocked or missing */
    denied: why => { const l = live(); if (!l) return { error: 'No shift is running.' }; if (liveC()) { fireT('courier', '/courier/rshifts/track', { denied: why || 'off' }); return { ok: true }; } put(h => ({ ...h, by: { ...h.by, [l.b.id]: { ...TK.emptyTrack(), ...(h.by[l.b.id] || {}), perm: why || 'off' } } })); return { ok: true }; },
    status: bid => { const h = S.shifts, b = h && h.book.find(x => x.id === bid); if (!b) return null; const sl = h.slots.find(x => x.id === b.slot); if (!sl) return null; const ph = SH.phase(sl, Date.now(), h.cfg); if (!['travel', 'on'].includes(ph) || !['booked', 'travel', 'active'].includes(b.status)) return null; return TK.assess(st().by[bid], b, ph, cfg(), Date.now(), b.rider === 'me' && busy()); },
    /* every few seconds: look at each live shift; on a problem, send the fixed message once per gap and write it down */
    tick: (nowArg) => {
      if (liveC() || liveA()) return;   // the server does this on its own clock
      const now = nowArg || Date.now(); if (!cfg().on || !S.shifts) return; const c = cfg(), fns = [];
      for (const b of S.shifts.book) {
        const sl = S.shifts.slots.find(x => x.id === b.slot); if (!sl || !['booked', 'travel', 'active'].includes(b.status)) continue; const ph = SH.phase(sl, now, S.shifts.cfg); if (!['travel', 'on'].includes(ph)) continue;
        const t = st().by[b.id], code = TK.assess(t, b, ph, c, now, b.rider === 'me' && busy()); if (code === 'ok') { if (t && t.code && t.code !== 'ok') fns.push(() => put(h => ({ ...h, by: { ...h.by, [b.id]: { ...h.by[b.id], code: 'ok' } } }))); continue; }
        if (ph === 'travel' && code === 'not-in-area') continue;
        const last = ((t || {}).sent || {})[code] || 0, first = !t || t.code !== code;
        fns.push(() => {
          put(h => { const cur = h.by[b.id] || TK.emptyTrack(), mine = { ...cur, code, alerts: first ? [{ ts: now, code }, ...(cur.alerts || [])].slice(0, 60) : cur.alerts }; let n = { ...h, by: { ...h.by, [b.id]: mine } }; if (first) n = note(n, b.name + ': ' + TK.REASONS[code].label + ' (' + sl.area + ')'); return n; });
          if (now - last >= c.msgGapMin * 60000) { const m = TK.MESSAGES[code]; if (liveA()) { fireT('admin', '/admin/rshifts/track/' + bid + '/remind', {}); return { ok: true, title: m.title }; } if (b.rider === 'me') set(s => pushN(s, 'courier', { title: m.title, body: m.body, icon: 'pin' })); put(h => ({ ...h, by: { ...h.by, [b.id]: { ...h.by[b.id], sent: { ...(h.by[b.id].sent || {}), [code]: now } } } }), null); put(h => note(h, 'Message sent to ' + b.name + ': ' + m.title)); }
        });
      }
      fns.forEach(f => f());
    },
    /* admin: send the fixed message for the current reason now */
    remind: bid => { if (!boss()) return DENY; const b = S.shifts && S.shifts.book.find(x => x.id === bid); if (!b) return { error: 'Shift not found.' }; const code = A.track.status(bid); if (!code) return { error: 'That shift is not running now.' }; if (code === 'ok') return { error: 'Nothing is wrong with this shift.' }; const m = TK.MESSAGES[code]; if (b.rider === 'me') set(s => pushN(s, 'courier', { title: m.title, body: m.body, icon: 'pin' })); put(h => note(h, 'Message sent to ' + b.name + ': ' + m.title), 'shifts.track.remind', b.name, m.title); return { ok: true, title: m.title }; },
    /* admin board: every live shift with its state */
    board: () => { const h = S.shifts; if (!h) return []; const now = Date.now(), out = []; for (const b of h.book) { const sl = h.slots.find(x => x.id === b.slot); if (!sl || !['booked', 'travel', 'active'].includes(b.status)) continue; const ph = SH.phase(sl, now, h.cfg); if (!['travel', 'on'].includes(ph)) continue; const t = st().by[b.id] || TK.emptyTrack(); out.push({ b, sl, ph, t, code: TK.assess(t, b, ph, cfg(), now, b.rider === 'me' && busy()), avg: TK.avgKmh(t) }); } return out; },
  };
}

extraSync.push(role => trackPull(role));
