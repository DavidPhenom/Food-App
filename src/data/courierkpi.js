/* Delivery performance, worked out from orders the app already holds. Averages hide the bad deliveries, so the main figures are the 90th percentile
   (nine in ten deliveries finish within this time), the on-time rate and the failure rate. A figure with too few deliveries shows as null, never as a guess. */
export const MIN_JOBS = 3;
export const DEF_TARGET = { pickupToDoor: 30, assignWithin: 2, waitGrace: 10 };   // minutes: starting values an admin can change
const mins = (a, b) => (a && b && b >= a ? (b - a) / 60000 : null);
const pct = (list, p) => { if (!list.length) return null; const a = [...list].sort((x, y) => x - y), i = Math.min(a.length - 1, Math.max(0, Math.ceil(p / 100 * a.length) - 1)); return Math.round(a[i] * 10) / 10; };
const avg = list => (list.length ? Math.round(list.reduce((t, x) => t + x, 0) / list.length * 10) / 10 : null);
const isFood = o => o.kind !== 'chef' && o.mode !== 'pickup' && o.mode !== 'dinein';
const live = ['delivered', 'cancelled', 'failed'];
export function kpis(orders, { now = Date.now(), days = 7, target = DEF_TARGET, courier } = {}) {
  const from = now - days * 864e5, all = orders.filter(o => isFood(o) && o.courier && (o.tAssign || o.t0 || 0) >= from && (!courier || o.courier.name === courier));
  const done = all.filter(o => o.status === 'delivered'), failed = all.filter(o => o.failed || o.status === 'failed'), released = all.reduce((t, o) => t + (o.releases || []).length, 0);
  const door = done.map(o => mins(o.tPick, o.tDone)).filter(v => v != null), assign = all.map(o => mins(o.tReady || o.tPrep || o.t0, o.tAssign)).filter(v => v != null && v >= 0);
  const wait = all.map(o => (o.tArrive && o.tPick ? Math.max(0, (o.tPick - Math.max(o.tArrive, o.readyAt || 0)) / 60000) : null)).filter(v => v != null);
  const arrive = all.map(o => mins(o.tAssign, o.tArrive)).filter(v => v != null);
  const onTime = door.filter(v => v <= target.pickupToDoor).length, jobs = all.length + released, fees = done.reduce((t, o) => t + (o.earn ? o.earn.total : (o.courierFee || 0)), 0);
  const enough = done.length >= MIN_JOBS;
  return {
    jobs, delivered: done.length, enough,
    p90: enough ? pct(door, 90) : null, avgDoor: enough ? avg(door) : null, onTimePct: enough && door.length ? Math.round(onTime / door.length * 100) : null,
    failPct: jobs >= MIN_JOBS ? Math.round((failed.length + released) / jobs * 100) : null, failed: failed.length, released,
    acceptPct: jobs >= MIN_JOBS ? Math.round(all.length / jobs * 100) : null,           // jobs a rider kept, of jobs they took (a released job counts against)
    avgAssign: assign.length >= MIN_JOBS ? avg(assign) : null, avgArrive: arrive.length >= MIN_JOBS ? avg(arrive) : null, avgWait: wait.length >= MIN_JOBS ? avg(wait) : null,
    costPer: enough ? Math.round(fees / done.length) : null,
  };
}
/* Riders working in the window: how many deliveries each made and their hours, to judge how busy the network is. Hours come from shifts the rider app records. */
export function utilisation(orders, shifts, { now = Date.now(), days = 7 } = {}) {
  const from = now - days * 864e5, drops = orders.filter(o => o.courier && o.status === 'delivered' && (o.tDone || 0) >= from).length;
  const hrs = (shifts || []).filter(x => (x.start || 0) >= from).reduce((t, x) => t + (((x.end || now) - x.start) / 36e5), 0);
  return { drops, hours: Math.round(hrs * 10) / 10, perHour: hrs >= 1 ? Math.round(drops / hrs * 10) / 10 : null };
}
/* Retention: of the riders who delivered in the week before last, how many delivered again in the last 7 days. */
export function retention(orders, now = Date.now()) {
  const wk = 7 * 864e5, by = (a, b) => new Set(orders.filter(o => o.courier && o.status === 'delivered' && (o.tDone || 0) >= a && (o.tDone || 0) < b).map(o => o.courier.name));
  const prev = by(now - 2 * wk, now - wk), cur = by(now - wk, now + 1), kept = [...prev].filter(n => cur.has(n)).length;
  return { prev: prev.size, kept, pct: prev.size >= MIN_JOBS ? Math.round(kept / prev.size * 100) : null };
}
/* Where a rider stands right now, from what the app knows. Suspended wins; then busy on a live delivery; otherwise free or inactive. */
export const availability = (orders, name, status) => {
  if (status === 'suspended' || status === 'removed') return ['Suspended', 'bad'];
  if (orders.some(o => o.courier && o.courier.name === name && !live.includes(o.status) && o.status !== 'declined')) return ['Busy on a delivery', 'warn'];
  const last = orders.filter(o => o.courier && o.courier.name === name).reduce((t, o) => Math.max(t, o.tDone || o.tAssign || 0), 0);
  return Date.now() - last < 864e5 ? ['Free, worked in the last day', 'ok'] : ['Inactive over a day', ''];
};
/* Dispatch ranking: not the nearest rider, but the one likely to finish the whole order best. Each factor is shown so a person can overrule it.
   riders: [{ name, km (to the restaurant), busy (jobs now), kpi (from kpis for that rider), vehicle, suspended }] */
export const FACTORS = [['eta', 'Time to the kitchen'], ['load', 'Current workload'], ['accept', 'Keeps jobs it takes'], ['success', 'Successful deliveries'], ['vehicle', 'Vehicle fits the order']];
export function rank(order, riders, { kmh = 22 } = {}) {
  const readyIn = Math.max(0, ((order.readyAt || 0) - Date.now()) / 60000);
  return riders.filter(r => !r.suspended).map(r => {
    const eta = r.km == null ? null : r.km / kmh * 60, wasted = eta == null ? 0 : Math.max(0, readyIn - eta);
    const s = { eta: eta == null ? (r.near != null ? Math.round(r.near * 100) : 50) : Math.max(0, 100 - Math.abs(eta - readyIn) * 4), load: r.busy ? Math.max(0, 100 - r.busy * 60) : 100, accept: r.kpi && r.kpi.acceptPct != null ? r.kpi.acceptPct : 60, success: r.kpi && r.kpi.failPct != null ? 100 - r.kpi.failPct : 60, vehicle: order.big && r.vehicle === 'Bicycle' ? 0 : 100 };
    const score = Math.round(s.eta * .3 + s.load * .25 + s.accept * .15 + s.success * .2 + s.vehicle * .1);
    return { name: r.name, score, parts: s, etaMin: eta == null ? null : Math.round(eta), waitsMin: Math.round(wasted), where: r.where || '' };
  }).sort((a, b) => b.score - a.score);
}
/* The fallback ladder, so a person always knows what happens next when nobody takes a job. */
export const LADDER = ['Offer to the best-ranked free rider', 'If they do not accept in time, offer to the next', 'Offer to fleets that cover the area', 'Tell the dispatch supervisor and assign by hand'];
