/* The courier rate card. One pure module shared by the app and the server, so both always work out the same figures.
   It sets two separate things: what a courier is paid for a delivery, and what the customer is charged for it (chef online jobs).
   They are deliberately different numbers: pay follows distance and the minimum, the charge follows the customer's band, and the gap is tracked as delivery margin.
   Every figure is a starting value an admin can change. A change makes a new numbered version that applies to new jobs only; old jobs keep the version they were quoted with.
   Distances are straight-line GPS distance times a road factor. That is an estimate, not road routing. Where a GPS point is missing the card's estimate distance is used and the quote says so. */
import { km as gkm } from './geo.js';
export const defCard = () => ({
  v: 1, from: 0, note: 'Starting values',
  pay: { base: 500, perKm: 90, minPay: 700, maxPay: 8000, kmCap: 40 },
  customer: { base: 900, perKm: 120, min: 1000, max: 6000 },
  roadFactor: 1.3, estKm: 5, subsidyCap: 500, round: 10, pickupPerKm: 40, pickupFreeKm: 1.5,
  /* percent added to (or taken off) the distance pay for the rider's vehicle, known when the rider takes the job. FoodVerse funds it within the job's limit; the customer is not charged for it. */
  vehicles: { Bicycle: -10, Motorbike: 0, Tricycle: 15, Car: 30 },
  /* a rider who finishes enough deliveries in a window earns the tier's bonus once per tier per window. Off until the admin turns it on. */
  incentives: { weekly: { on: false, days: 7, tiers: [{ deliveries: 15, bonus: 1500 }, { deliveries: 30, bonus: 4000 }] } },
  /* conditions that change both the rider's pay and the customer's charge. Peak-hour, waiting and milestone bonuses stay in the courier bonus rules so they are never paid twice. */
  cond: {
    night: { on: true, from: '22:00', to: '05:00', pay: 200, charge: 250 },
    rain: { on: false, pay: 200, charge: 250 },
    heavy: { on: true, portions: 8, pay: 150, charge: 200 },
    zones: [{ name: 'Island and Lekki corridor', match: ['Victoria Island', 'Ikoyi', 'Lekki', 'Ajah', 'Banana Island', 'Oniru'], pay: 150, charge: 200 }],
  },
});
const num = (x, d) => (Number.isFinite(Number(x)) ? Number(x) : d);
const rnd = (x, step) => Math.round(x / (step || 10)) * (step || 10);
export const cardOf = (list, at = Date.now()) => { const L = (list || []).filter(c => c && c.v >= 1).sort((a, b) => a.v - b.v); let hit = null; for (const c of L) if ((c.from || 0) <= at) hit = c; const c0 = hit || L[0] || defCard(); return c0.vehicles && c0.incentives && c0.cond ? c0 : { ...c0, vehicles: c0.vehicles || { Bicycle: 0, Motorbike: 0, Tricycle: 0, Car: 0 }, incentives: c0.incentives || { weekly: { ...defCard().incentives.weekly } }, cond: c0.cond || defCard().cond, pickupPerKm: c0.pickupPerKm != null ? c0.pickupPerKm : defCard().pickupPerKm, pickupFreeKm: c0.pickupFreeKm != null ? c0.pickupFreeKm : defCard().pickupFreeKm }; };
export const roadKm = (card, a, b) => { const d = gkm(a, b); return d == null ? null : Math.round(d * num(card.roadFactor, 1.3) * 10) / 10; };
/* the distance a quote uses, and whether it was a real measurement */
export const distOf = (card, roadKilometres) => { const ok = Number.isFinite(roadKilometres) && roadKilometres >= 0, k = ok ? roadKilometres : num(card.estKm, 5); return { km: Math.min(Math.round(k * 10) / 10, num(card.pay.kmCap, 40)), estimated: !ok }; };
const hm = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : null; };
const inWindow = (t, a, b) => { const x = hm(t), f = hm(a), e = hm(b); if (x == null || f == null || e == null) return false; return f <= e ? x >= f && x < e : x >= f || x < e; };
/* which conditions apply to a job. ctx: time 'HH:MM' of the delivery, area text (the customer's address line), portions. Returns the lines for pay and for charge. */
export function conditions(card, ctx = {}) {
  const c = card.cond || {}, out = [], line = (k, label, pay, chg) => out.push({ k: 'cond:' + k, label, pay: Math.round(num(pay, 0)), charge: Math.round(num(chg, 0)) });
  if (c.night && c.night.on && inWindow(ctx.time, c.night.from, c.night.to)) line('night', `Night delivery (${c.night.from} to ${c.night.to})`, c.night.pay, c.night.charge);
  if (c.rain && c.rain.on) line('rain', 'Bad weather', c.rain.pay, c.rain.charge);
  if (c.heavy && num(c.heavy.portions, 0) > 0 && num(ctx.portions, 0) >= num(c.heavy.portions, 0)) line('heavy', `Large order (${c.heavy.portions}+ portions)`, c.heavy.pay, c.heavy.charge);
  const a = String(ctx.area || '').toLowerCase();
  for (const z of c.zones || []) if (a && (z.match || []).some(m => m && a.includes(String(m).toLowerCase()))) line('zone:' + z.name, z.name, z.pay, z.charge);
  return out;
}
/* what the courier earns before bonuses: base + distance, never under the minimum or over the cap */
export function quote(card, roadKilometres, ctx = null, pickKm = null) {
  const p = card.pay, d = distOf(card, roadKilometres), parts = [];
  const base = Math.round(num(p.base, 0)), dist = rnd(d.km * num(p.perKm, 0), card.round);
  parts.push({ k: 'base', label: 'Base pay', amt: base }, { k: 'dist', label: `Distance (${d.km} km at ₦${num(p.perKm, 0)} a km)`, amt: dist });
  let total = base + dist; if (total < num(p.minPay, 0)) { parts.push({ k: 'min', label: 'Raised to the minimum for any job', amt: num(p.minPay, 0) - total }); total = num(p.minPay, 0); }
  if (Number.isFinite(pickKm) && pickKm > num(card.pickupFreeKm, 0)) { const pk = rnd((Math.min(pickKm, 20) - num(card.pickupFreeKm, 0)) * num(card.pickupPerKm, 0), card.round); if (pk > 0) { parts.push({ k: 'pickup', label: `Getting to the kitchen (${Math.round(pickKm * 10) / 10} km, first ${num(card.pickupFreeKm, 0)} km free)`, amt: pk }); total += pk; } }
  if (ctx) for (const l of conditions(card, ctx)) if (l.pay > 0) { parts.push({ k: l.k, label: l.label, amt: l.pay }); total += l.pay; }
  if (total > num(p.maxPay, 1e9)) { parts.push({ k: 'cap', label: 'Capped at the most one job pays', amt: num(p.maxPay, 1e9) - total }); total = num(p.maxPay, 1e9); }
  return { v: card.v, km: d.km, estimated: d.estimated, parts, total: Math.round(total) };
}
export const VEHICLES = ['Bicycle', 'Motorbike', 'Tricycle', 'Car'];
/* the quote with the vehicle line added; the rider's vehicle is only known once they take the job */
export function withVehicle(card, q, vehicle) {
  const pct = num(((card && card.vehicles) || defCard().vehicles)[vehicle], 0), dist = q && q.parts.find(p => p.k === 'dist'); if (!pct || !dist || q.parts.some(p => p.k === 'vehicle')) return q;
  const amt = rnd(dist.amt * pct / 100, card.round); if (!amt) return q; return { ...q, parts: [...q.parts, { k: 'vehicle', label: `${vehicle} (${pct > 0 ? '+' : ''}${pct}% of distance pay)`, amt }], total: Math.max(0, Math.round(q.total + amt)) };
}
/* Food deliveries are paid the delivery fee the customer paid. The rider's vehicle then changes the pay by the card's percent of the distance pay:
   a plus (a car costs more to run) is a FoodVerse top-up, never more than the card's top-up limit; a minus (a bicycle) is kept by FoodVerse. The customer is not charged either way.
   Returns { vehicle, label, amt } or null when the vehicle changes nothing. km is the road distance of the delivery, or null for the card's estimate. */
export function vehicleLine(card, km, vehicle) {
  if (!VEHICLES.includes(vehicle)) return null; const q = quote(card, Number.isFinite(Number(km)) ? Number(km) : null), w = withVehicle(card, q, vehicle), ln = w.parts.find(p => p.k === 'vehicle'); if (!ln) return null;
  const amt = ln.amt > 0 ? Math.min(ln.amt, Math.max(0, num(card.subsidyCap, 0))) : ln.amt; return amt ? { vehicle, label: ln.label, amt } : null;
}
/* an earning record with the vehicle line applied. cut is what FoodVerse keeps back from the delivery pay (bicycle), to add to the platform's share. */
export function earnWithVehicle(earn, vp) {
  if (!earn || !vp || !vp.amt) return { earn, cut: 0 };
  if (vp.amt > 0) return { earn: { ...earn, parts: [...(earn.parts || []), { k: 'vehicle', label: vp.label, amt: vp.amt }], bonus: (earn.bonus || 0) + vp.amt, total: (earn.total || 0) + vp.amt }, cut: 0 };
  const cut = Math.min(-vp.amt, earn.pay || 0); return { earn: { ...earn, pay: earn.pay - cut, total: earn.total - cut, vehicleCut: cut, vehicleLabel: vp.label }, cut };
}
/* which weekly-target tiers a rider has reached with n deliveries in the current window */
export const incentiveTiers = (card, n) => { const w = ((card && card.incentives) || {}).weekly; return w && w.on ? (w.tiers || []).filter(t => n >= t.deliveries && t.bonus > 0) : []; };
export const windowOf = (card, now) => { const w = ((card && card.incentives) || {}).weekly, ms = Math.max(1, num(w && w.days, 7)) * 864e5, k = Math.floor(now / ms); return { k, from: k * ms, to: (k + 1) * ms }; };
/* what the customer is charged for delivery on an online chef job */
export function customerCharge(card, roadKilometres, ctx = null) {
  const c = card.customer, d = distOf(card, roadKilometres), parts = []; let amt = rnd(num(c.base, 0) + d.km * num(c.perKm, 0), 50);
  amt = Math.min(Math.max(amt, num(c.min, 0)), num(c.max, 1e9)); parts.push({ k: 'dist', label: `Delivery (${d.km} km)`, amt });
  if (ctx) for (const l of conditions(card, ctx)) if (l.charge > 0) { parts.push({ k: l.k, label: l.label, amt: l.charge }); amt += l.charge; }
  return { v: card.v, km: d.km, estimated: d.estimated, amt: Math.round(amt), parts };
}
/* who funds the courier's pay: the customer's charge first, then FoodVerse tops up to the subsidy cap; any charge left over is delivery margin */
export function settleSplit(card, charge, pay) {
  const cap = Math.max(0, num(card.subsidyCap, 0)), fromCustomer = Math.min(pay, charge), subsidy = Math.min(Math.max(0, pay - charge), cap), courier = fromCustomer + subsidy;
  return { courier, fromCustomer, subsidy, margin: Math.max(0, charge - fromCustomer), cut: Math.max(0, pay - courier) };
}
export function checkCard(c) {
  const bad = [], p = (c && c.pay) || {}, u = (c && c.customer) || {}, rng = (x, lo, hi) => Number.isFinite(Number(x)) && Number(x) >= lo && Number(x) <= hi;
  if (!rng(p.base, 0, 5000)) bad.push('Base pay must be ₦0 to ₦5,000.'); if (!rng(p.perKm, 0, 1000)) bad.push('Pay per km must be ₦0 to ₦1,000.');
  if (!rng(p.minPay, 0, 10000)) bad.push('Minimum pay must be ₦0 to ₦10,000.'); if (!rng(p.maxPay, 500, 50000)) bad.push('Most one job pays must be ₦500 to ₦50,000.');
  if (rng(p.minPay, 0, 1e9) && rng(p.maxPay, 0, 1e9) && Number(p.minPay) > Number(p.maxPay)) bad.push('The minimum pay cannot be more than the most one job pays.');
  if (!rng(p.kmCap, 1, 100)) bad.push('Distance cap must be 1 to 100 km.');
  if (!rng(u.base, 0, 10000)) bad.push('Customer base charge must be ₦0 to ₦10,000.'); if (!rng(u.perKm, 0, 2000)) bad.push('Customer charge per km must be ₦0 to ₦2,000.');
  if (!rng(u.min, 0, 20000)) bad.push('Customer minimum charge must be ₦0 to ₦20,000.'); if (!rng(u.max, 500, 50000)) bad.push('Customer maximum charge must be ₦500 to ₦50,000.');
  if (rng(u.min, 0, 1e9) && rng(u.max, 0, 1e9) && Number(u.min) > Number(u.max)) bad.push('The customer minimum cannot be more than the customer maximum.');
  if (!rng(c && c.roadFactor, 1, 3)) bad.push('Road factor must be 1 to 3.'); if (!rng(c && c.estKm, 0.5, 60)) bad.push('Estimate distance must be 0.5 to 60 km.'); if (!rng(c && c.subsidyCap, 0, 5000)) bad.push('Top-up cap must be ₦0 to ₦5,000.');
  const k = (c && c.cond) || {}, t = x => hm(x) != null, mon = (o, lab) => { if (o && (!rng(o.pay, 0, 5000) || !rng(o.charge, 0, 5000))) bad.push(lab + ': pay and charge must be ₦0 to ₦5,000.'); };
  if (k.night) { mon(k.night, 'Night'); if (!t(k.night.from) || !t(k.night.to)) bad.push('Night hours must be times like 22:00 and 05:00.'); } if (k.rain) mon(k.rain, 'Bad weather'); if (k.heavy) { mon(k.heavy, 'Large order'); if (!rng(k.heavy.portions, 1, 500)) bad.push('Large order portions must be 1 to 500.'); }
  if (!Array.isArray(k.zones) || k.zones.length > 20) bad.push('Zones: at most 20.'); else for (const z of k.zones) { mon(z, 'Zone ' + (z.name || '')); if (!String(z.name || '').trim()) bad.push('Every zone needs a name.'); if (!Array.isArray(z.match) || !z.match.length) bad.push('Zone ' + (z.name || '') + ' needs at least one area name.'); }
  if (!rng(c && c.pickupPerKm, 0, 500)) bad.push('Pickup pay per km must be ₦0 to ₦500.'); if (!rng(c && c.pickupFreeKm, 0, 20)) bad.push('Free pickup distance must be 0 to 20 km.');
  for (const v of VEHICLES) if (c && c.vehicles && !rng(c.vehicles[v], -50, 100)) bad.push(v + ': vehicle adjustment must be -50% to 100%.');
  const w = c && c.incentives && c.incentives.weekly; if (w) { if (!rng(w.days, 1, 31)) bad.push('Incentive window must be 1 to 31 days.'); const ts = w.tiers || []; if (!Array.isArray(ts) || ts.length > 5) bad.push('Incentive tiers: at most 5.'); else { let last = 0; for (const t of ts) { if (!rng(t.deliveries, 1, 500) || !rng(t.bonus, 0, 20000)) bad.push('Each tier needs deliveries 1 to 500 and a bonus of ₦0 to ₦20,000.'); else { if (t.deliveries <= last) bad.push('Tiers must go up in deliveries.'); last = t.deliveries; } } } }
  return bad;
}
/* a new version from an admin's edit; the version number and start time are set here, never taken from the edit */
export const nextCard = (list, edit, now = Date.now()) => { const cur = cardOf(list, now), top = Math.max(1, ...(list || []).map(c => c.v || 0)); return { ...defCard(), ...edit, pay: { ...defCard().pay, ...(edit.pay || {}) }, customer: { ...defCard().customer, ...(edit.customer || {}) }, cond: { ...defCard().cond, ...(edit.cond || {}) }, vehicles: { ...defCard().vehicles, ...(edit.vehicles || {}) }, incentives: { weekly: { ...defCard().incentives.weekly, ...((edit.incentives || {}).weekly || {}) } }, v: top + 1, from: now, note: String(edit.note || '').slice(0, 120), prev: cur.v }; };
