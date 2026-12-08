/* Hire plans: one chef, several dated sessions, every session its own FoodVerse contract with its own escrow.
   one      a single date (the original way)
   range    every chosen weekday between a start and an end date
   custom   the exact dates the customer picks
   ongoing  a permanent role: four weeks are booked and paid at a time, renewed each month, ended with notice
   phased   a long plan (weeks, months, a year) set out in phases; each phase is a duration or custom dates with its own meals,
            and is booked and paid when the customer chooses, one phase at a time */
import { isoDay, addDays, serviceTs } from '../core/format';
import { priceFor, cleanMenu, qtyTotal } from './contract';
export const KINDS = { one: 'One time', range: 'Duration', custom: 'Custom dates', ongoing: 'Permanent role', phased: 'In phases' };
export const KIND_HELP = {
  one: 'One date. Paid to FoodVerse now, released to the chef when you confirm.',
  range: 'Pick a start and end date and the weekdays. Every session is booked and paid to FoodVerse now; each is released to the chef when you confirm that day.',
  custom: 'Pick the exact dates you want, up to 20. Each is its own protected payment.',
  phased: 'Plan weeks, months or a whole year in phases. Each phase has its own dates and meals. The first phase is booked and paid now; you book the next one when you are ready.',
  ongoing: 'A standing arrangement on chosen weekdays. FoodVerse holds four weeks at a time, releases each day after you confirm it, and you renew monthly. Either side can end it with notice.',
};
export const MAX = { range: 31, custom: 20, ongoing: 24, phase: 31 };
export const MAX_PHASES = 12, MAX_TOTAL = 366;
/* A booked session can be changed (meal, time, size) or skipped until this many hours before it starts. */
export const CHANGE_NOTICE_H = 48;
export const NOTICE_DAYS = 14;
const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
/* The dates of one set of date rules: a plan on its own, or one phase of a phased plan. */
export function specDates(p, from = new Date()) {
  if (!p) return [];
  if (p.kind === 'custom') return [...new Set((p.dates || []).filter(Boolean))].sort();
  const start = p.start ? pd(p.start) : from, days = p.days && p.days.length ? p.days : [1, 2, 3, 4, 5], out = [];
  const end = p.kind === 'range' ? (p.end ? pd(p.end) : start) : addDays(27, start);
  for (let d = new Date(start); d <= end && out.length < 400; d = addDays(1, d)) if (days.includes(d.getDay()) && !AVOID.includes(isoDay(d))) out.push(isoDay(d));
  return out;
}
/* Days the chef cannot take: a weekday they do not work, or a date they blocked. Dates in AVOID are skipped when a range is expanded. */
let AVOID = [];
export const setAvoid = l => { AVOID = Array.isArray(l) ? l : []; };
export const unavail = (chef, date) => !!chef && (!chef.days.includes(pd(date).getDay()) || (chef.blocked || []).includes(date) || (chef.full || []).includes(date));
export const nextOpen = (chef, date, max = 62) => { for (let i = 0; i < max; i++) { const d = isoDay(addDays(i, pd(date))); if (!unavail(chef, d)) return d; } return date; };
export const phasesOf = p => (p && p.kind === 'phased' ? p.phases || [] : []);
export function datesFor(p, from = new Date()) {
  if (!p || p.kind === 'one') return [];
  if (p.kind === 'phased') return [...new Set(phasesOf(p).flatMap(ph => specDates(ph, from)))].sort();
  return specDates(p, from);
}
/* What is booked and paid when the customer signs: everything, or only the first phase of a phased plan. */
export const bookNow = (p, from = new Date()) => (p && p.kind === 'phased' ? specDates(phasesOf(p)[0], from) : datesFor(p, from));
export const phaseIndexOf = (p, date) => phasesOf(p).findIndex(ph => specDates(ph).includes(date));
export const newPhase = (p, label) => { const l = phasesOf(p), last = l.length ? [specDates(l[l.length - 1]).slice(-1)[0], l[l.length - 1].end].filter(Boolean).sort().slice(-1)[0] || null : null, start = last ? isoDay(addDays(1, pd(last))) : isoDay(addDays(2)); return { id: 'ph' + Date.now().toString(36) + l.length, label: label || 'Phase ' + (l.length + 1), kind: 'range', start, end: isoDay(addDays(27, pd(start))), days: [1, 2, 3, 4, 5], dates: [] }; };
/* Each chosen day may differ from the main booking: its own time, guests or portions, hours and menu. Anything not set follows the main booking. */
export const dayOf = (p, date) => ({ ...((p && p.week && p.week[pd(date).getDay()]) || {}), ...((p && p.per && p.per[date]) || {}) });
/* the settings a single date holds itself, not the weekday pattern it inherits */
export const dayOwn = (p, date) => (p && p.per && p.per[date]) || {};
export const dayDraft = (h, p, date) => {
  const o = dayOf(p, date), on = h.mode === 'online', d = { ...h, date, ...(o.time ? { time: o.time } : {}), ...(o.portions ? { portions: o.portions } : {}), ...(o.guests ? { guests: o.guests } : {}), ...(o.hours ? { hours: o.hours } : {}), ...(o.addressId ? { addressId: o.addressId } : {}) };
  if (o.dishes || o.qty) d.menu = cleanMenu({ ...h.menu, dishes: o.dishes || h.menu.dishes, qty: o.qty !== undefined ? o.qty : o.dishes ? null : h.menu.qty });
  const qt = qtyTotal(d.menu); if (qt) { if (on) d.portions = qt; else d.guests = qt; }
  /* a day with its own delivery address is charged for that address (the caller supplies the working-out) */
  if (on && o.addressId && p && typeof p.addrFix === 'function') { const f = p.addrFix(d); if (f != null && Number.isFinite(f)) { d.logisticsFixed = f; d.ownDrop = true; } }
  return d;
};
export const dayEdited = (p, date) => Object.keys(dayOf(p, date)).length > 0;
export function check(p, chef, now = Date.now()) {
  if (!p || p.kind === 'one') return [];
  const ds = datesFor(p), bad = [];
  if (!ds.length) bad.push('No dates match. Pick at least one date or weekday.');
  if (p.kind === 'phased') {
    const l = phasesOf(p);
    if (l.length > MAX_PHASES) bad.push(`A plan can have at most ${MAX_PHASES} phases.`);
    l.forEach((ph, i) => { const n = specDates(ph).length, nm = ph.label || 'Phase ' + (i + 1); if (!n) bad.push(`${nm} has no dates.`); else if (n > MAX.phase) bad.push(`${nm} has ${n} sessions. A phase can have at most ${MAX.phase}.`); });
    if (ds.length > MAX_TOTAL) bad.push(`That is ${ds.length} sessions. The most for one plan is ${MAX_TOTAL}.`);
    const all = l.flatMap(ph => specDates(ph)); if (new Set(all).size !== all.length) bad.push('Two phases use the same date. Each date can only be in one phase.');
  } else if (ds.length > MAX[p.kind]) bad.push(`That is ${ds.length} sessions. The most for this kind is ${MAX[p.kind]}.`);
  const off = ds.filter(d => !chef.days.includes(pd(d).getDay())), blk = ds.filter(d => (chef.blocked || []).includes(d));
  if (off.length) bad.push(`${chef.name.replace('Chef ', '')} does not work on ${[...new Set(off.map(d => ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][pd(d).getDay()]))].join(', ')}. Remove those days.`);
  const fl = ds.filter(d => (chef.full || []).includes(d)); if (fl.length) bad.push(`${chef.name.replace('Chef ', '')} has no room left on ${fl.slice(0, 3).join(', ')}${fl.length > 3 ? ' and more' : ''}.`);
  if (blk.length) bad.push(`${chef.name.replace('Chef ', '')} is not available on ${blk.slice(0, 3).join(', ')}${blk.length > 3 ? ' and more' : ''}.`);
  if (ds.length && serviceTs(ds[0], dayOf(p, ds[0]).time || p.time || '13:00') - now < 3 * 36e5) bad.push('The first session must be at least 3 hours ahead.');
  return bad;
}
export const planOf = (s, id) => (s.plans || []).find(p => p.id === id);
export const sessionsOf = (s, p) => p.bookingIds.map(i => s.bookings.find(b => b.id === i)).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
export function summary(s, p) {
  const l = sessionsOf(s, p), done = l.filter(b => b.status === 'completed'), live = l.filter(b => !['declined', 'cancelled', 'expired', 'completed'].includes(b.status));
  const held = l.reduce((t, b) => t + (b.escrow ? b.escrow.held : 0), 0), paid = l.reduce((t, b) => t + (b.escrow ? b.escrow.chefPaid : 0), 0), total = l.reduce((t, b) => t + b.price.total, 0);
  return { n: l.length, done: done.length, live: live.length, held, paid, total, last: l.length ? l[l.length - 1].date : null, next: live.sort((a, b) => a.date.localeCompare(b.date))[0] };
}

/* ---------- price of a plan, day by day, and the running total ---------- */
export const dayPrice = (chef, h, p, date, extra = {}) => { const dd = dayDraft(h, p, date); return priceFor(chef, { ...dd, ...extra, ...(dd.ownDrop ? { logisticsFixed: dd.logisticsFixed } : {}) }); };
/* rows in date order with what each day costs and what the plan has cost up to and including that day */
export function ledger(chef, h, p, dates, extra = {}) {
  let run = 0; return dates.map(d => { const pr = dayPrice(chef, h, p, d, extra), o = dayDraft(h, p, d); run += pr.total; return { date: d, price: pr, total: pr.total, run, draft: o, extras: pr.dishExtra || 0 }; });
}
export const sumOf = rows => rows.reduce((t, r) => t + r.total, 0);
/* keys of a calendar month ('2026-12') and totals for each month in the rows */
export const monthKey = d => String(d).slice(0, 7);
export function byMonth(rows) { const m = {}; rows.forEach(r => { const k = monthKey(r.date), x = m[k] || (m[k] = { key: k, n: 0, total: 0 }); x.n++; x.total += r.total; }); return Object.values(m).sort((a, b) => a.key.localeCompare(b.key)); }

/* ---------- changing a booked session ---------- */
const CHANGEABLE = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok'];
export const canChange = (b, now = Date.now()) => !!b && CHANGEABLE.includes(b.status) && serviceTs(b.date, b.time) - now >= CHANGE_NOTICE_H * 36e5;
export const changeLock = (b, now = Date.now()) => (!b ? 'Not found.' : !CHANGEABLE.includes(b.status) ? 'This session can no longer change.' : serviceTs(b.date, b.time) - now < CHANGE_NOTICE_H * 36e5 ? `Changes need ${CHANGE_NOTICE_H} hours notice.` : null);
export const PATCH_KEYS = ['time', 'portions', 'guests', 'hours', 'dishes', 'qty', 'addressId'];
/* the session after a change, with its new price and what the customer pays or is refunded */
export function applyPatch(chef, b, patch) {
  const y = { ...b }, on = b.mode === 'online';
  if (patch.time) y.time = patch.time;
  if (patch.portions) y.portions = patch.portions;
  if (patch.guests) y.guests = patch.guests;
  if (patch.hours) y.hours = patch.hours;
  if (Array.isArray(patch.dishes) || patch.qty !== undefined) {
    y.menu = cleanMenu({ ...b.menu, dishes: Array.isArray(patch.dishes) ? patch.dishes : b.menu.dishes, qty: patch.qty !== undefined ? patch.qty : Array.isArray(patch.dishes) ? null : b.menu.qty });
    const qt = qtyTotal(y.menu); if (qt) { if (on) y.portions = qt; else y.guests = qt; }
  }
  if (patch.addressId && Number.isFinite(patch.fixed)) { y.addressId = patch.addressId; y.logisticsFixed = patch.fixed; }
  y.price = priceFor(chef, y);
  return { y, delta: y.price.total - b.price.total };
}
