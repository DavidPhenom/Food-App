/* Reserved courier shifts for busy hours. FoodVerse opens slots (a time window, an area, a kind of delivery, a guaranteed pay). A courier books one and
   the time is theirs: they cannot go offline, and during it they take only the area and kind FoodVerse set. Shortly before it starts, new jobs pause so
   the courier can travel to the area. Pure rules, shared by the demo store and (later) the server. Every number here is a starting value an admin changes. */
import * as DZ from './dispatchzones.js';
export const TYPES = { any: 'Any delivery', food: 'Food only', bulky: 'Large or heavy orders' };
export const LIM = { pauseMin: [5, 90], graceMin: [0, 30], cancelHrs: [0, 72], maxPerDay: [1, 4], remind: [5, 240] };
/* Who may see and book: everyone, or only the people, fleets and places an admin picks. A rider matches if ANY pick matches; a place also covers everything inside it. */
export const defAud = () => ({ mode: 'all', people: [], fleets: [], places: [] });
export const audOf = a => ({ ...defAud(), ...(a || {}), people: [...((a && a.people) || [])], fleets: [...((a && a.fleets) || [])], places: [...((a && a.places) || [])] });
export function eligible(aud, r, Z) {
  const a = audOf(aud); if (a.mode !== 'selected') return true; if (!r) return false;
  if (a.people.includes(r.name)) return true; if (r.fleet && a.fleets.includes(r.fleet)) return true;
  if (r.place && Z && a.places.length) { const p = DZ.path(Z, r.place); if (a.places.some(x => p.includes(x))) return true; } return false;
}
export const audText = (aud, Z) => { const a = audOf(aud); if (a.mode !== 'selected') return 'All couriers'; const b = []; if (a.people.length) b.push(a.people.length + ' courier' + (a.people.length > 1 ? 's' : '')); if (a.fleets.length) b.push(a.fleets.join(', ')); if (a.places.length) b.push(a.places.map(i => DZ.nameOf(Z, i)).filter(Boolean).join(', ')); return b.join(' · ') || 'Nobody picked yet'; };
export const defCfg = () => ({ on: true, pauseMin: 20, graceMin: 10, cancelHrs: 12, maxPerDay: 2, remind: [60, 15], aud: defAud() });
export const cfgOf = x => { const d = defCfg(), c = x || {}; return { ...d, ...c, remind: c.remind != null ? c.remind : d.remind }; };
const n = v => (v === '' || v == null ? NaN : Number(v));
export function checkCfg(c) {
  const x = cfgOf(c);
  for (const k of ['pauseMin', 'graceMin', 'cancelHrs', 'maxPerDay']) { const v = n(x[k]); if (!(v >= LIM[k][0] && v <= LIM[k][1])) return { error: 'Use a number from ' + LIM[k][0] + ' to ' + LIM[k][1] + ' for ' + ({ pauseMin: 'minutes to pause new jobs before a shift', graceMin: 'minutes of grace to arrive', cancelHrs: 'hours before a shift a courier may cancel free', maxPerDay: 'shifts a courier may hold in a day' })[k] + '.' }; x[k] = Math.round(v); }
  const r = (Array.isArray(x.remind) ? x.remind : String(x.remind).split(',')).map(Number).filter(v => v > 0); if (r.some(v => v < LIM.remind[0] || v > LIM.remind[1])) return { error: 'Reminders are minutes before the shift, from ' + LIM.remind[0] + ' to ' + LIM.remind[1] + '.' };
  x.remind = [...new Set(r.map(Math.round))].sort((a, b) => b - a).slice(0, 4); x.on = !!x.on; x.aud = cleanAud(x.aud); if (x.aud.mode === 'selected' && !x.aud.people.length && !x.aud.fleets.length && !x.aud.places.length) return { error: 'You chose selected couriers but picked nobody. Pick at least one courier, fleet or place, or choose all couriers.' }; return { ok: true, cfg: x };
}
const cleanAud = a => { const x = audOf(a); return { mode: x.mode === 'selected' ? 'selected' : 'all', people: [...new Set(x.people.map(String))].slice(0, 300), fleets: [...new Set(x.fleets.map(String))].slice(0, 100), places: [...new Set(x.places.map(String))].slice(0, 100) }; };
const at = (day, hm) => new Date(day + 'T' + hm + ':00').getTime();
export const win = sl => ({ start: at(sl.day, sl.from), end: at(sl.day, sl.to) });
export function checkSlot(d, now = Date.now()) {
  const day = String((d && d.day) || ''), from = String((d && d.from) || ''), to = String((d && d.to) || ''), area = String((d && d.area) || '').trim(), type = (d && d.type) || 'any', pay = Math.round(n(d && d.pay)), cap = Math.round(n(d && d.cap));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(from) || !/^\d{2}:\d{2}$/.test(to)) return { error: 'Pick the day and the start and end times.' };
  const w = { start: at(day, from), end: at(day, to) }; if (!(w.end > w.start)) return { error: 'The end must be after the start.' }; if (w.end - w.start > 12 * 36e5 || w.end - w.start < 36e5) return { error: 'A shift is 1 to 12 hours.' }; if (w.start < now) return { error: 'That time has passed.' };
  if (!area) return { error: 'Choose the area the courier works in.' }; if (!TYPES[type]) return { error: 'Choose the kind of delivery.' };
  if (!(pay >= 0 && pay <= 500000)) return { error: 'Guaranteed pay is ₦0 to ₦500,000.' }; if (!(cap >= 1 && cap <= 50)) return { error: 'Couriers needed is 1 to 50.' };
  return { ok: true, slot: { aud: cleanAud(d.aud), day, from, to, area, match: (Array.isArray(d.match) && d.match.length ? d.match : [area]).map(x => String(x).toLowerCase().trim()).filter(Boolean).slice(0, 30), type, pay, cap, note: String((d && d.note) || '').trim().slice(0, 120) } };
}
const LIVE = ['booked', 'travel', 'active', 'done'];
export const seatsLeft = (sl, book) => sl._left != null ? sl._left : Math.max(0, sl.cap - book.filter(b => b.slot === sl.id && LIVE.includes(b.status)).length);
export const mineLive = (book, rid) => book.filter(b => b.rider === rid && ['booked', 'travel', 'active'].includes(b.status));
export function canBook(sl, slots, book, rid, now, cfg, who, Z) {
  const c = cfgOf(cfg), w = win(sl); if (!c.on) return 'Reserved shifts are switched off.'; if (who && !(eligible(c.aud, who, Z) && eligible(sl.aud, who, Z))) return 'This slot is not open to you.'; if (!sl.open) return 'This slot is closed.'; if (now >= w.start - c.pauseMin * 60000) return 'Too late to book. It starts too soon.';
  if (book.some(b => b.slot === sl.id && b.rider === rid && LIVE.includes(b.status))) return 'You already hold this slot.'; if (!seatsLeft(sl, book)) return 'This slot is full.';
  const mine = mineLive(book, rid).concat(book.filter(b => b.rider === rid && b.status === 'done' && false)).map(b => slots.find(x => x.id === b.slot)).filter(Boolean);
  if (mine.some(m => { const o = win(m); return o.start < w.end && w.start < o.end; })) return 'This overlaps a shift you already hold.';
  if (mine.filter(m => m.day === sl.day).length >= c.maxPerDay) return 'You can hold ' + c.maxPerDay + ' shift' + (c.maxPerDay === 1 ? '' : 's') + ' in one day.';
  return null;
}
/* upcoming → travel (new jobs paused, head to the area) → on (shift) → over */
export const phase = (sl, now, cfg) => { const c = cfgOf(cfg), w = win(sl); return now >= w.end ? 'over' : now >= w.start ? 'on' : now >= w.start - c.pauseMin * 60000 ? 'travel' : 'upcoming'; };
export function lockFor(sh, rid, now = Date.now()) {
  if (!sh) return null; const c = cfgOf(sh.cfg); if (!c.on) return null;
  for (const b of sh.book || []) { if (b.rider !== rid || !['booked', 'travel', 'active'].includes(b.status)) continue; const sl = (sh.slots || []).find(x => x.id === b.slot); if (!sl) continue; const ph = phase(sl, now, c); if (ph === 'travel' || ph === 'on') return { b, sl, phase: ph }; }
  return null;
}
export const offlineBlock = (sh, rid, now) => { const l = lockFor(sh, rid, now); return l ? (l.phase === 'travel' ? 'Your reserved shift in ' + l.sl.area + ' starts at ' + l.sl.from + '. Stay online and head there.' : 'You are on a reserved shift until ' + l.sl.to + '. You cannot go offline. Ask FoodVerse if there is a real problem.') : null; };
/* A job fits when there is no shift, or it is in the shift's area and kind. Before the shift starts new jobs are paused so the courier can travel. */
export function jobOk(s, o, rid = 'me', now = Date.now()) {
  const l = lockFor(s.shifts, rid, now); if (!l) return true; if (l.phase === 'travel') return false;
  if (l.sl.area !== 'any') { const t = String(o.drop || o.dropArea || '').toLowerCase(); if (!(l.sl.match && l.sl.match.length ? l.sl.match : [String(l.sl.area).toLowerCase()]).some(a => t.includes(a))) return false; }
  if (l.sl.type === 'bulky' && !o.bulky) return false; if (l.sl.type === 'food' && o.kind === 'chef') return false; return true;
}
export const paused = (s, rid = 'me', now = Date.now()) => { const l = lockFor(s.shifts, rid, now); return !!l && l.phase === 'travel'; };
/* Of the shifts a courier held and that came due: kept on time, versus missed or cancelled too late. Fewer than 3 shows nothing rather than a guess. */
export function adherence(book, rid) {
  const mine = (book || []).filter(b => rid == null || b.rider === rid), kept = mine.filter(b => b.status === 'done' && !b.late).length, late = mine.filter(b => b.status === 'done' && b.late).length, missed = mine.filter(b => b.status === 'missed').length, lateCancel = mine.filter(b => b.status === 'late-cancel').length, due = kept + late + missed + lateCancel;
  return { kept, late, missed, lateCancel, due, pct: due >= 3 ? Math.round((kept + late * 0.5) / due * 100) : null, topUps: mine.reduce((t, b) => t + (b.topUp || 0), 0) };
}
export const earnedIn = (orders, name, w) => orders.filter(o => o.courier && o.courier.name === name && o.status === 'delivered' && (o.tDone || 0) >= w.start && (o.tDone || 0) <= w.end).reduce((t, o) => t + (o.earn ? o.earn.total : (o.courierFee || 0)), 0);

/* Does this courier get the feature at all (switched on, and in the audience)? */
export const enabledFor = (s, who, Z) => { const c = cfgOf(s.shifts && s.shifts.cfg); return !!c.on && eligible(c.aud, who, Z); };
