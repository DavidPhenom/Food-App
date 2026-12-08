import { S, set } from './core';
import { srvOn, tokenOf, req, extraSync } from './server';
import { toast } from '../core/toast';
import { admLog, patchOrder, pushN } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { uid } from '../core/format';
import * as SH from '../data/shifts';
import * as DZ from '../data/dispatchzones';

/* Reserved courier shifts (busy hours). Rules live in data/shifts.js. Runs on the demo store; the courier is 'me'. */
const Zo = () => DZ.zonesOf(S); const who = () => ({ name: S.courier.name, fleet: S.courier.fleet && (S.courier.fleet.name || S.courier.fleet), place: DZ.riderPlace(Zo(), S.courier.name) });
const sh = () => S.shifts || { cfg: SH.defCfg(), slots: [], book: [], log: [] };
const put = (fn, action, target, detail) => set(s => { const n = { ...s, shifts: fn(s.shifts || { cfg: SH.defCfg(), slots: [], book: [], log: [] }) }; return action ? admLog(n, action, target, detail) : n; });
const boss = () => allow('*') || allow('orders');
const hm = t => new Date(t).toTimeString().slice(0, 5);
const log = (h, text) => ({ ...h, log: [{ ts: Date.now(), text }, ...(h.log || [])].slice(0, 200) });
const liveC = () => srvOn() && !!tokenOf('courier'), liveA = () => srvOn() && !!tokenOf('admin');
/* On a live server the server is the one that decides; this app mirrors what it says, sends changes, and shows its answer if it refuses. */
async function pull(role) {
  try {
    if (role === 'admin' && liveA()) { const r = await req('GET', '/admin/rshifts', undefined, 'admin'); if (r && r.cfg) set(s => ({ ...s, shifts: { cfg: r.cfg, slots: r.slots, book: r.book, log: r.log } })); }
    if (role === 'courier' && liveC()) { const r = await req('GET', '/courier/rshifts', undefined, 'courier'); if (r && r.cfg) { const seen = new Map(); r.slots.forEach(x => seen.set(x.id, { ...x, _left: r.left[x.id] })); r.mine.forEach(b => { if (!seen.has(b.slot)) seen.set(b.slot, { ...b.slotRec, _left: r.left[b.slot] }); }); set(s => ({ ...s, shifts: { cfg: r.cfg, slots: [...seen.values()], book: r.mine.map(({ slotRec, ...b }) => ({ ...b, rider: 'me' })), log: [] }, shiftsSrv: { enabled: r.enabled, adherence: r.adherence } })); } }
  } catch (e) { /* the next refresh tries again */ }
}
const fire = (role, m, p, b) => Promise.resolve(req(m, p, b, role)).then(() => pull(role)).catch(e => { toast((e && e.message) || 'The server did not accept that.', 'error'); pull(role); });
export function install_shifts() {
  A.shifts = {
    pull, state: () => sh(), cfg: () => SH.cfgOf(sh().cfg),
    setCfg: c => { if (!boss()) return DENY; const r = SH.checkCfg(c); if (r.error) return r; if (liveA()) { fire('admin', 'POST', '/admin/rshifts/cfg', { cfg: r.cfg }); return { ok: true }; } put(h => ({ ...h, cfg: r.cfg }), 'shifts.settings', 'reserved shifts', (r.cfg.on ? 'on' : 'off') + ', pause ' + r.cfg.pauseMin + ' min'); return { ok: true }; },
    addSlot: d => { if (!boss()) return DENY; const r = SH.checkSlot(d); if (r.error) return r; if (liveA()) { fire('admin', 'POST', '/admin/rshifts/slots', { ...d, open: d.open !== false }); return { ok: true, id: null }; } const id = uid('SL-', 4); put(h => ({ ...h, slots: [{ id, ...r.slot, open: d.open !== false, by: S.session.email, at: Date.now() }, ...h.slots] }), 'shifts.add', r.slot.area, r.slot.day + ' ' + r.slot.from + '-' + r.slot.to + ' · ' + r.slot.pay); return { ok: true, id }; },
    setOpen: (id, open) => { if (!boss()) return DENY; const sl = sh().slots.find(x => x.id === id); if (!sl) return { error: 'Slot not found.' }; if (liveA()) { fire('admin', 'POST', '/admin/rshifts/slots/' + id + '/open', { open: !!open }); return { ok: true }; } put(h => ({ ...h, slots: h.slots.map(x => (x.id === id ? { ...x, open: !!open } : x)) }), 'shifts.open', sl.area, open ? 'opened' : 'closed'); return { ok: true }; },
    removeSlot: id => { if (!boss()) return DENY; const sl = sh().slots.find(x => x.id === id); if (!sl) return { error: 'Slot not found.' }; if (sh().book.some(b => b.slot === id && ['booked', 'travel', 'active'].includes(b.status))) return { error: 'Couriers are booked on this slot. Release them first, with a reason.' }; if (liveA()) { fire('admin', 'POST', '/admin/rshifts/slots/' + id + '/remove', {}); return { ok: true }; } put(h => ({ ...h, slots: h.slots.filter(x => x.id !== id) }), 'shifts.remove', sl.area, sl.day); return { ok: true }; },
    /* FoodVerse frees a courier from a shift (a real problem on their side). Never counts against them. */
    release: (bid, why) => { if (!boss()) return DENY; const b = sh().book.find(x => x.id === bid); if (!b || !['booked', 'travel', 'active'].includes(b.status)) return { error: 'That booking is not live.' }; if (String(why || '').trim().length < 3) return { error: 'Say why you are releasing the courier.' };
      if (liveA()) { fire('admin', 'POST', '/admin/rshifts/book/' + bid + '/release', { reason: why }); return { ok: true }; }
      put(h => log({ ...h, book: h.book.map(x => (x.id === bid ? { ...x, status: 'released', note: String(why).trim() } : x)) }, 'Released ' + b.name + ': ' + why), 'shifts.release', b.name, why); set(s => pushN(s, 'courier', { title: 'Shift released', body: 'FoodVerse released you from your reserved shift. It will not count against you.', icon: 'bell' })); return { ok: true }; },
    book: slotId => { const h = sh(), sl = h.slots.find(x => x.id === slotId); if (!sl) return { error: 'Slot not found.' }; const bad = SH.canBook(sl, h.slots, h.book, 'me', Date.now(), h.cfg, who(), Zo()); if (bad) return { error: bad };
      if (liveC()) { fire('courier', 'POST', '/courier/rshifts/book', { slot: slotId }); return { ok: true }; }
      const id = uid('BK-', 4); put(h2 => log({ ...h2, book: [{ id, slot: slotId, rider: 'me', name: S.courier.name, status: 'booked', at: Date.now(), n: {} }, ...h2.book] }, S.courier.name + ' booked ' + sl.area + ' ' + sl.day + ' ' + sl.from)); set(s => pushN(s, 'courier', { title: 'Shift booked', body: sl.area + ', ' + sl.day + ' ' + sl.from + ' to ' + sl.to + '. Guaranteed ' + sl.pay.toLocaleString('en-NG') + ' naira. New jobs pause ' + SH.cfgOf(h.cfg).pauseMin + ' minutes before.', icon: 'clock' })); return { ok: true, id }; },
    cancel: bid => { const h = sh(), b = h.book.find(x => x.id === bid && x.rider === 'me'); if (!b || b.status !== 'booked') return { error: 'You can only cancel a shift that has not started.' }; const sl = h.slots.find(x => x.id === b.slot), c = SH.cfgOf(h.cfg), w = SH.win(sl); if (SH.phase(sl, Date.now(), c) !== 'upcoming') return { error: 'It is too close to cancel. Contact FoodVerse.' };
      const late = Date.now() > w.start - c.cancelHrs * 36e5; if (liveC()) { fire('courier', 'POST', '/courier/rshifts/' + bid + '/cancel', {}); return { ok: true, late }; } put(x => log({ ...x, book: x.book.map(y => (y.id === bid ? { ...y, status: late ? 'late-cancel' : 'cancelled' } : y)) }, b.name + ' cancelled ' + sl.area + (late ? ' (late)' : ''))); return { ok: true, late }; },
    /* "I am in the area": the courier says they have arrived. This is their word; the app does not prove where they are. */
    arrive: bid => { const h = sh(), b = h.book.find(x => x.id === bid && x.rider === 'me'); if (!b || !['booked', 'travel'].includes(b.status)) return { error: 'No shift to check in to.' }; const sl = h.slots.find(x => x.id === b.slot); if (SH.phase(sl, Date.now(), h.cfg) === 'upcoming') return { error: 'Check-in opens ' + SH.cfgOf(h.cfg).pauseMin + ' minutes before the start.' }; if (liveC()) { fire('courier', 'POST', '/courier/rshifts/' + bid + '/arrive', {}); return { ok: true }; } put(x => ({ ...x, book: x.book.map(y => (y.id === bid ? { ...y, arrivedAt: Date.now() } : y)) })); return { ok: true }; },
    enabled: () => (liveC() && S.shiftsSrv ? !!S.shiftsSrv.enabled : SH.enabledFor(S, who(), Zo())),
    who,
    roster: () => { const n = new Set([S.courier.name]); (S.orders || []).forEach(o => o.courier && o.courier.name && n.add(o.courier.name)); Object.keys(Zo().rider || {}).forEach(k => n.add(k)); return [...n].sort(); },
    mine: () => sh().book.filter(b => b.rider === 'me').map(b => ({ ...b, slot: sh().slots.find(x => x.id === b.slot) })).filter(b => b.slot).sort((a, b) => SH.win(a.slot).start - SH.win(b.slot).start),
    lock: () => SH.lockFor(sh(), 'me', Date.now()),
    adherence: rid => (liveC() && S.shiftsSrv && !rid ? S.shiftsSrv.adherence : SH.adherence(sh().book, rid || 'me')),
    /* Runs on the app's clock: reminders, pausing new jobs, starting, missed shifts, and guaranteed-pay top-ups at the end. */
    tick: (nowArg) => { if (liveC() || liveA()) return; const now = nowArg || Date.now(), h = sh(); if (!h.book.length) return; const c = SH.cfgOf(h.cfg), fns = [];
      for (const b of h.book) { if (!['booked', 'travel', 'active'].includes(b.status)) continue; const sl = h.slots.find(x => x.id === b.slot); if (!sl) continue; const w = SH.win(sl), ph = SH.phase(sl, now, c);
        for (const m of c.remind) if (now >= w.start - m * 60000 && now < w.start && !(b.n || {})['r' + m]) fns.push(s => { const n = pushN(s, 'courier', { title: 'Shift in ' + m + ' minutes', body: sl.area + ' at ' + sl.from + '. New jobs pause ' + c.pauseMin + ' minutes before, so you can get there.', icon: 'clock' }); return mark(n, b.id, 'r' + m); });
        if (b.status === 'booked' && ph === 'travel') fns.push(s => { let n = pushN(s, 'courier', { title: 'New jobs paused', body: 'Head to ' + sl.area + '. Your shift starts at ' + sl.from + '. Tap "I am in the area" when you arrive.', icon: 'pin' }); n = { ...n, courier: { ...n.courier, online: true } }; return setStatus(n, b.id, 'travel'); });
        if (['booked', 'travel'].includes(b.status) && ph === 'on') { if (b.arrivedAt) fns.push(s => { const n = pushN(s, 'courier', { title: 'Shift started', body: 'You are on a reserved shift until ' + sl.to + ' in ' + sl.area + '.', icon: 'bike' }); return setStatus(n, b.id, 'active', { late: b.arrivedAt > w.start + 60000 }); });
          else if (now > w.start + c.graceMin * 60000) fns.push(s => { const n = pushN(s, 'courier', { title: 'Shift missed', body: 'You did not check in at ' + sl.area + '. This counts in your reliability.', icon: 'alert' }); return log(setStatus(n, b.id, 'missed'), b.name + ' missed ' + sl.area + ' ' + sl.from); }); }
        if (b.status === 'active' && ph === 'over') fns.push(s => { const earned = SH.earnedIn(s.orders, b.name, w), top = Math.max(0, sl.pay - earned); let n = setStatus(s, b.id, 'done', { earned, topUp: top, doneAt: now }); if (top > 0) n = { ...n, courier: { ...n.courier, balance: (n.courier.balance || 0) + top } }; n = pushN(n, 'courier', { title: 'Shift finished', body: 'You earned ' + earned.toLocaleString('en-NG') + (top > 0 ? ' and FoodVerse added ' + top.toLocaleString('en-NG') + ' to reach your guaranteed ' + sl.pay.toLocaleString('en-NG') + '.' : ', which is above your guarantee.'), icon: 'check' }); return log(n, b.name + ' finished ' + sl.area + ': earned ' + earned + ', top-up ' + top); });
      }
      if (fns.length) set(s => fns.reduce((t, f) => f(t), s)); },
  };
  /* Locked time: no going offline, and only the shift's area and kind of job. */
  { const so = A.setOnline; A.setOnline = v => { if (!v) { const m = SH.offlineBlock(S.shifts, 'me', Date.now()); if (m) return { error: m }; } return so(v); }; }
  { const aj = A.acceptJob; A.acceptJob = id => { const o = S.orders.find(x => x.id === id); if (o && !SH.jobOk(S, o, 'me', Date.now())) return { error: SH.paused(S, 'me') ? 'New jobs are paused. Your shift starts soon: head to the area.' : 'During your reserved shift you take only ' + ((SH.lockFor(S.shifts, 'me') || {}).sl || {}).area + ' jobs.' }; return aj(id); }; }
}
const mark = (s, id, k) => ({ ...s, shifts: { ...s.shifts, book: s.shifts.book.map(b => (b.id === id ? { ...b, n: { ...(b.n || {}), [k]: 1 } } : b)) } });
const setStatus = (s, id, st, extra) => ({ ...s, shifts: { ...s.shifts, book: s.shifts.book.map(b => (b.id === id ? { ...b, status: st, ...(extra || {}) } : b)) } });
extraSync.push(role => pull(role));
