/* Reserved courier shifts on the server. The rules are the same pure ones the demo app uses (src/data/shifts.js); this file keeps the data,
   enforces the lock when a courier claims a job or goes offline, runs reminders and the pause before the start, and pays the guaranteed top-up. */
import * as SH from '../../src/data/shifts.js';
import * as TK from '../../src/data/shifttrack.js';
import * as DZ from '../../src/data/dispatchzones.js';
import * as WL from './wallet.mjs';
import { uid, bad, forbid, conflict, notFound } from './util.mjs';

export const st = d => (d.rshifts = d.rshifts || { cfg: SH.defCfg(), slots: [], book: [], log: [] });
const lg = (h, t, now) => { h.log.unshift({ ts: now, text: t }); h.log.length = Math.min(h.log.length, 200); };
const zones = d => (d.config && d.config.zones) || DZ.defZones();
const whoOf = (d, u) => ({ name: u.name || 'Courier', fleet: u.fleet ? (((d.fleets || {})[u.fleet] || {}).name || u.fleet) : null, place: DZ.riderPlace(zones(d), u.name) });
const userOf = (d, id) => (d.users || []).find(x => x.id === id) || {};
const asJob = o => ({ drop: (o.snap && (o.snap.dropArea || o.snap.drop)) || '', bulky: !!o.bulky, kind: o.kind });
export const enabledFor = (d, u) => SH.enabledFor({ shifts: st(d) }, whoOf(d, u), zones(d));
export const lockOf = (d, id, now) => SH.lockFor(st(d), id, now);
export const jobOk = (d, id, o, now) => SH.jobOk({ shifts: st(d) }, asJob(o), id, now);
export const paused = (d, id, now) => { const l = lockOf(d, id, now); return !!l && l.phase === 'travel'; };
export const offlineBlock = (d, id, now) => SH.offlineBlock(st(d), id, now);

/* admin */
export function setCfg(d, c, by, now) { const r = SH.checkCfg(c); if (r.error) throw bad(r.error); const h = st(d); h.cfg = r.cfg; lg(h, by + ' changed the rules (' + (r.cfg.on ? 'on' : 'off') + ')', now); return h.cfg; }
export function addSlot(d, body, by, now) { const r = SH.checkSlot(body, now); if (r.error) throw bad(r.error); const h = st(d), s = { id: uid('SL-', 4), ...r.slot, open: body.open !== false, by, at: now }; h.slots.unshift(s); h.slots.length = Math.min(h.slots.length, 400); lg(h, by + ' opened ' + s.area + ' ' + s.day + ' ' + s.from, now); return s; }
export function setOpen(d, id, open) { const s = st(d).slots.find(x => x.id === id); if (!s) throw notFound('Slot not found.'); s.open = !!open; return s; }
export function removeSlot(d, id) { const h = st(d), s = h.slots.find(x => x.id === id); if (!s) throw notFound('Slot not found.'); if (h.book.some(b => b.slot === id && ['booked', 'travel', 'active'].includes(b.status))) throw conflict('Couriers are booked on this slot. Release them first, with a reason.'); h.slots = h.slots.filter(x => x.id !== id); }
export function release(d, bid, why, by, now) { const h = st(d), b = h.book.find(x => x.id === bid); if (!b || !['booked', 'travel', 'active'].includes(b.status)) throw conflict('That booking is not live.'); if (String(why || '').trim().length < 3) throw bad('Say why you are releasing the courier.'); b.status = 'released'; b.note = String(why).trim(); lg(h, by + ' released ' + b.name + ': ' + b.note, now); return { user: b.rider, title: 'Shift released', body: 'FoodVerse released you from your reserved shift. It will not count against you.' }; }
export const adminView = (d, now) => { const h = st(d); return { cfg: SH.cfgOf(h.cfg), slots: h.slots, book: h.book, log: h.log.slice(0, 40), now }; };

/* courier */
export function courierView(d, u, now) {
  const h = st(d), on = enabledFor(d, u), who = whoOf(d, u), Z = zones(d);
  return { enabled: on, cfg: SH.cfgOf(h.cfg), slots: on ? h.slots.filter(x => x.open && SH.win(x).start > now && SH.eligible(x.aud, who, Z)) : [], mine: h.book.filter(b => b.rider === u.id).map(b => ({ ...b, slotRec: h.slots.find(x => x.id === b.slot) })).filter(b => b.slotRec), adherence: SH.adherence(h.book, u.id), lock: (() => { const l = lockOf(d, u.id, now); return l ? { phase: l.phase, area: l.sl.area, to: l.sl.to, from: l.sl.from, type: l.sl.type } : null; })(), left: Object.fromEntries(h.slots.map(x => [x.id, SH.seatsLeft(x, h.book)])), now };
}
export function book(d, u, slotId, now) {
  const h = st(d), sl = h.slots.find(x => x.id === slotId); if (!sl) throw notFound('Slot not found.'); const msg = SH.canBook(sl, h.slots, h.book, u.id, now, h.cfg, whoOf(d, u), zones(d)); if (msg) throw conflict(msg);
  const b = { id: uid('BK-', 4), slot: slotId, rider: u.id, name: u.name || 'Courier', status: 'booked', at: now, n: {} }; h.book.unshift(b); h.book.length = Math.min(h.book.length, 2000); lg(h, b.name + ' booked ' + sl.area + ' ' + sl.day + ' ' + sl.from, now); return b;
}
export function cancel(d, u, bid, now) {
  const h = st(d), b = h.book.find(x => x.id === bid && x.rider === u.id); if (!b || b.status !== 'booked') throw conflict('You can only cancel a shift that has not started.'); const sl = h.slots.find(x => x.id === b.slot), c = SH.cfgOf(h.cfg);
  if (SH.phase(sl, now, c) !== 'upcoming') throw conflict('It is too close to cancel. Contact FoodVerse.'); const late = now > SH.win(sl).start - c.cancelHrs * 36e5; b.status = late ? 'late-cancel' : 'cancelled'; lg(h, b.name + ' cancelled ' + sl.area + (late ? ' (late)' : ''), now); return { late };
}
export function arrive(d, u, bid, now) {
  const h = st(d), b = h.book.find(x => x.id === bid && x.rider === u.id); if (!b || !['booked', 'travel'].includes(b.status)) throw conflict('No shift to check in to.'); const sl = h.slots.find(x => x.id === b.slot);
  if (SH.phase(sl, now, h.cfg) === 'upcoming') throw conflict('Check-in opens ' + SH.cfgOf(h.cfg).pauseMin + ' minutes before the start.'); b.arrivedAt = now; return b;
}

/* the clock: reminders, pause, start, missed, and the guaranteed top-up at the end. Returns notices to send. */
export const due = (d, now) => (st(d).book || []).some(b => ['booked', 'travel', 'active'].includes(b.status));
export function tick(d, now) {
  const h = st(d), c = SH.cfgOf(h.cfg), tells = [];
  for (const b of h.book) {
    if (!['booked', 'travel', 'active'].includes(b.status)) continue; const sl = h.slots.find(x => x.id === b.slot); if (!sl) continue; const w = SH.win(sl), ph = SH.phase(sl, now, c); b.n = b.n || {};
    for (const m of c.remind) if (now >= w.start - m * 60000 && now < w.start && !b.n['r' + m]) { b.n['r' + m] = 1; tells.push({ user: b.rider, title: 'Shift in ' + m + ' minutes', body: sl.area + ' at ' + sl.from + '. New jobs pause ' + c.pauseMin + ' minutes before, so you can get there.' }); }
    if (b.status === 'booked' && ph === 'travel') { b.status = 'travel'; tells.push({ user: b.rider, title: 'New jobs paused', body: 'Head to ' + sl.area + '. Your shift starts at ' + sl.from + '. Open the app and tap "I am in the area" when you arrive.' }); }
    if (['booked', 'travel'].includes(b.status) && ph === 'on') {
      if (b.arrivedAt) { b.status = 'active'; b.late = b.arrivedAt > w.start + 60000; tells.push({ user: b.rider, title: 'Shift started', body: 'You are on a reserved shift until ' + sl.to + ' in ' + sl.area + '.' }); }
      else if (now > w.start + c.graceMin * 60000) { b.status = 'missed'; lg(h, b.name + ' missed ' + sl.area + ' ' + sl.from, now); tells.push({ user: b.rider, title: 'Shift missed', body: 'You did not check in at ' + sl.area + '. This counts in your reliability.' }); }
    }
    if (b.status === 'active' && ph === 'over') {
      const earned = (d.orders || []).filter(o => o.courier && o.courier.id === b.rider && o.status === 'delivered' && ((o.earn && o.earn.at) || o.tDone || 0) >= w.start && ((o.earn && o.earn.at) || o.tDone || 0) <= w.end).reduce((t, o) => t + (o.earn ? o.earn.total : (o.split ? o.split.courier : 0)), 0), top = Math.max(0, sl.pay - earned);
      b.status = 'done'; b.earned = earned; b.topUp = top; b.doneAt = now; if (top > 0) WL.credit(d, b.rider, 'shift_topup', top, b.id, 'Guaranteed pay top-up for your ' + sl.area + ' shift', now);
      lg(h, b.name + ' finished ' + sl.area + ': earned ' + earned + ', top-up ' + top, now); tells.push({ user: b.rider, title: 'Shift finished', body: 'You earned ' + earned + (top > 0 ? ' and FoodVerse added ' + top + ' to reach your guaranteed ' + sl.pay + '.' : ', which is above your guarantee.') });
    }
  }
  return tells;
}

/* ---- Watching a courier during a shift: readings, why they are not counted as active, and the fixed messages. The rules are the same pure ones the app uses (src/data/shifttrack.js). ---- */
const trk = d => { const h = st(d); return (h.trk = h.trk || { cfg: TK.defTrack(), by: {}, log: [] }); };
const tnote = (h, text, now) => { h.log = [{ ts: now, text }, ...(h.log || [])].slice(0, 300); };
const liveOf = (d, riderId, now) => { const h = st(d); for (const b of h.book) { if (b.rider !== riderId || !['booked', 'travel', 'active'].includes(b.status)) continue; const sl = h.slots.find(x => x.id === b.slot); if (!sl) continue; const ph = SH.phase(sl, now, h.cfg); if (['travel', 'on'].includes(ph)) return { b, sl, ph }; } return null; };
const busyRider = (d, id) => (d.orders || []).some(o => o.courier && o.courier.id === id && o.status === 'pickedup');
export const trackCfg = d => TK.cfgOf(trk(d).cfg);
export function setTrackCfg(d, c, by, now) { const r = TK.checkCfg(c); if (r.error) throw bad(r.error); const h = trk(d); h.cfg = r.cfg; tnote(h, 'Settings changed: check every ' + r.cfg.pingSec + ' s', now); return r.cfg; }
export function point(d, u, p, now) {
  const h = trk(d); if (!TK.cfgOf(h.cfg).on) throw conflict('Watching is switched off.'); if (!TK.validPt(p)) throw bad('That location does not look right.');
  const l = liveOf(d, u.id, now); if (!l) throw conflict('No shift is running, so nothing is recorded.');
  h.by[l.b.id] = TK.addPoint(h.by[l.b.id], { lat: +p.lat, lng: +p.lng, acc: p.acc, ts: now }, now); return { ok: true };
}
export function denied(d, u, why, now) {
  const l = liveOf(d, u.id, now); if (!l) throw conflict('No shift is running.'); const h = trk(d), w = ['off', 'blocked', 'unsupported', 'unavailable'].includes(why) ? why : 'off';
  h.by[l.b.id] = { ...TK.emptyTrack(), ...(h.by[l.b.id] || {}), perm: w }; return { ok: true };
}
export const trackOf = (d, bid) => trk(d).by[bid] || TK.emptyTrack();
export function trackBoard(d, now) { const h = st(d), t = trk(d), c = TK.cfgOf(t.cfg), rows = [];
  for (const b of h.book) { const sl = h.slots.find(x => x.id === b.slot); if (!sl || !['booked', 'travel', 'active'].includes(b.status)) continue; const ph = SH.phase(sl, now, h.cfg); if (!['travel', 'on'].includes(ph)) continue; const tr = t.by[b.id] || TK.emptyTrack(); rows.push({ b, sl, ph, t: tr, code: TK.assess(tr, b, ph, c, now, busyRider(d, b.rider)), avg: TK.avgKmh(tr) }); }
  return { cfg: c, rows, log: (t.log || []).slice(0, 12) }; }
/* the courier's own view: only their live shift */
export function trackMine(d, u, now) { const l = liveOf(d, u.id, now); if (!l) return null; const t = trk(d), c = TK.cfgOf(t.cfg), tr = t.by[l.b.id] || TK.emptyTrack(); return { cfg: c, bid: l.b.id, t: tr, code: TK.assess(tr, l.b, l.ph, c, now, busyRider(d, u.id)) }; }
export function remind(d, bid, by, now) {
  const h = st(d), b = h.book.find(x => x.id === bid); if (!b) throw notFound('Shift not found.'); const t = trk(d), c = TK.cfgOf(t.cfg), sl = h.slots.find(x => x.id === b.slot); const ph = sl ? SH.phase(sl, now, h.cfg) : 'over';
  if (!['travel', 'on'].includes(ph) || !['booked', 'travel', 'active'].includes(b.status)) throw conflict('That shift is not running now.');
  const code = TK.assess(t.by[bid], b, ph, c, now, busyRider(d, b.rider)); if (code === 'ok') throw conflict('Nothing is wrong with this shift.');
  const m = TK.MESSAGES[code]; tnote(t, 'Message sent to ' + b.name + ': ' + m.title, now); return { tell: { user: b.rider, title: m.title, body: m.body }, title: m.title };
}
/* every few seconds, from the server's own clock: look at each live shift; on a problem, send the fixed message once per gap and write it down */
export function trackTick(d, now) {
  const h = st(d), t = trk(d), c = TK.cfgOf(t.cfg), tells = []; if (!c.on) return tells;
  for (const b of h.book) {
    const sl = h.slots.find(x => x.id === b.slot); if (!sl || !['booked', 'travel', 'active'].includes(b.status)) continue; const ph = SH.phase(sl, now, h.cfg); if (!['travel', 'on'].includes(ph)) continue;
    const cur = t.by[b.id], code = TK.assess(cur, b, ph, c, now, busyRider(d, b.rider));
    if (code === 'ok') { if (cur && cur.code && cur.code !== 'ok') cur.code = 'ok'; continue; }
    if (ph === 'travel' && code === 'not-in-area') continue;
    const m0 = t.by[b.id] = t.by[b.id] || TK.emptyTrack(), first = m0.code !== code, last = (m0.sent || {})[code] || 0;
    m0.code = code; if (first) { m0.alerts = [{ ts: now, code }, ...(m0.alerts || [])].slice(0, 60); tnote(t, b.name + ': ' + TK.REASONS[code].label + ' (' + sl.area + ')', now); }
    if (now - last >= c.msgGapMin * 60000) { const m = TK.MESSAGES[code]; m0.sent = { ...(m0.sent || {}), [code]: now }; tells.push({ user: b.rider, title: m.title, body: m.body }); tnote(t, 'Message sent to ' + b.name + ': ' + m.title, now); }
  }
  return tells;
}
