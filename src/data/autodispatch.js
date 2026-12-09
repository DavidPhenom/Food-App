import * as VH from './vehicle.js';
/* Automatic pick-up offers. The system ranks the riders who are online and free by merit, offers the job to ONE rider at a time with a short timer,
   and passes it to the next rider if they refuse or let the timer run out. When nobody is left it either opens the job to every online rider
   ("pool") or tells a dispatch supervisor ("supervisor"), so a job is never stuck without a person knowing. Pure functions: the server and the
   demo store both use them, so the rules cannot drift apart. Starting values are an admin's to change; none of them is a legal figure. */
export const LIM = { secs: [15, 180], maxOffers: [1, 10], leadMins: [0, 60], maxKm: [0, 60], minRating: [0, 5] };
export const WEIGHTS = [['eta', 'Time to reach the kitchen'], ['load', 'Free right now'], ['success', 'Successful deliveries'], ['rating', 'Customer rating'], ['onTime', 'On-time rate'], ['accept', 'Keeps the jobs it takes'], ['respond', 'Answers offers'], ['vehicle', 'Vehicle fits the order']];
export const defCfg = () => ({ on: true, secs: 45, maxOffers: 5, leadMins: 10, fallback: 'pool', allowBusy: false, minRating: 0, maxKm: 0, level: 'auto',
  weights: { eta: 25, load: 15, success: 15, rating: 15, onTime: 10, accept: 5, respond: 10, vehicle: 5 } });
export const cfgOf = x => { const d = defCfg(), c = x || {}; return { ...d, ...c, weights: { ...d.weights, ...(c.weights || {}) } }; };
const num = v => (v === '' || v == null ? NaN : Number(v));
export function checkCfg(c) {
  const x = cfgOf(c);
  for (const k of ['secs', 'maxOffers', 'leadMins', 'maxKm', 'minRating']) { const v = num(x[k]); if (!(v >= LIM[k][0] && v <= LIM[k][1])) return { error: 'Use a number from ' + LIM[k][0] + ' to ' + LIM[k][1] + ' for ' + ({ secs: 'the time to accept', maxOffers: 'riders to try', leadMins: 'minutes before ready', maxKm: 'the distance limit', minRating: 'the lowest rating' })[k] + '.' }; x[k] = v; }
  if (!['pool', 'supervisor'].includes(x.fallback)) return { error: 'Choose what happens when nobody accepts.' };
  let tot = 0; for (const [k] of WEIGHTS) { const v = num(x.weights[k]); if (!(v >= 0 && v <= 100)) return { error: 'Each weight must be 0 to 100.' }; x.weights[k] = v; tot += v; }
  if (tot <= 0) return { error: 'At least one factor needs a weight above zero.' };
  x.on = !!x.on; x.allowBusy = !!x.allowBusy; x.level = String(x.level || 'auto').slice(0, 20);
  return { ok: true, cfg: x };
}
const clamp = v => Math.max(0, Math.min(100, v));
/* riders: [{ id, name, online, km (to the kitchen, or null), near (0..1 from shared place, or null), busy (jobs now), kpi (courierkpi.kpis), rating (1..5 or null), resp (0..100 or null), vehicle, suspended }] */
export function rankAuto(order, riders, cfg, { now = Date.now(), kmh = 22, skip = [] } = {}) {
  const c = cfgOf(cfg), readyIn = Math.max(0, ((order.readyAt || 0) - now) / 60000), W = c.weights, tot = Object.values(W).reduce((t, v) => t + v, 0) || 1;
  return riders.filter(r => r.online !== false && !r.suspended && VH.canCarry(r.vehicle, VH.needOf(order)) && !skip.includes(r.id) && (c.allowBusy || !r.busy) && !(c.maxKm > 0 && r.km != null && r.km > c.maxKm) && !(c.minRating > 0 && r.rating != null && r.rating < c.minRating)).map(r => {
    const eta = r.km == null ? null : r.km / kmh * 60, k = r.kpi || {};
    const p = { eta: eta == null ? (r.near != null ? Math.round(r.near * 100) : 50) : clamp(100 - Math.abs(eta - readyIn) * 4), load: r.busy ? clamp(100 - r.busy * 60) : 100,
      success: k.failPct != null ? clamp(100 - k.failPct) : 60, rating: r.rating == null ? 60 : clamp((r.rating - 1) / 4 * 100), onTime: k.onTimePct != null ? k.onTimePct : 60,
      accept: k.acceptPct != null ? k.acceptPct : 60, respond: r.resp == null ? 60 : r.resp, vehicle: order.bulky && /bicycle|bike/i.test(r.vehicle || '') ? 40 : 100 };
    const score = Math.round(Object.keys(W).reduce((t, f) => t + W[f] * (p[f] || 0), 0) / tot * 10) / 10;
    const top = Object.keys(W).map(f => [f, W[f] * p[f]]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => (WEIGHTS.find(w => w[0] === x[0]) || [0, x[0]])[1].toLowerCase());
    return { id: r.id, name: r.name, score, parts: p, etaMin: eta == null ? null : Math.round(eta), km: r.km == null ? null : Math.round(r.km * 10) / 10, why: 'Strongest on ' + top.join(' and ') };
  }).sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name)));
}
const closed = ['delivered', 'cancelled', 'failed', 'declined', 'rejected', 'expired', 'unpaid'];
export const needsRider = o => !!o && (!o.mode || o.mode === 'delivery') && ['prep', 'ready'].includes(o.status) && !o.courier && !closed.includes(o.status);
/* Offers begin a little before the food is ready, so the rider is travelling while the kitchen finishes. */
export const shouldStart = (o, cfg, now = Date.now()) => { const c = cfgOf(cfg); if (!c.on || !needsRider(o)) return false; const st = o.offer && o.offer.state; if (st && st !== 'idle') return false; return o.status === 'ready' || !o.readyAt || o.readyAt - now <= c.leadMins * 60000; };
export const isLive = o => !!(o && o.offer && o.offer.state === 'offering');
export const dueNow = (o, now = Date.now()) => isLive(o) && now >= o.offer.until;
/* One step of the offer. ev: null (time check) or { kind: 'refuse', id }. Returns { offer, events, changed }. Never mutates. */
export function advance(order, ranked, cfg, now = Date.now(), ev = null) {
  const c = cfgOf(cfg), cur = order.offer || { state: 'idle', tried: [], n: 0 }, o = { ...cur, tried: [...(cur.tried || [])] }, events = [];
  if (['pool', 'escalated', 'taken'].includes(o.state)) return { offer: cur, events, changed: false };
  if (o.state === 'offering') {
    if (ev && ev.kind === 'refuse' && o.to && o.to.id === ev.id) { o.tried.push({ id: o.to.id, name: o.to.name, res: 'declined', at: now }); events.push({ kind: 'declined', who: o.to }); o.to = null; }
    else if (now >= o.until) { o.tried.push({ id: o.to.id, name: o.to.name, res: 'timeout', at: now }); events.push({ kind: 'timeout', who: o.to }); o.to = null; }
    else return { offer: cur, events, changed: false };
  }
  const triedIds = o.tried.map(t => t.id), next = ranked.filter(r => !triedIds.includes(r.id))[0];
  if (o.n >= c.maxOffers || !next) { o.state = c.fallback === 'pool' ? 'pool' : 'escalated'; o.to = null; o.at = now; events.push({ kind: o.state === 'pool' ? 'pool' : 'escalate' }); return { offer: o, events, changed: true }; }
  o.state = 'offering'; o.n += 1; o.to = { id: next.id, name: next.name, score: next.score, why: next.why }; o.at = now; o.until = now + c.secs * 1000; o.firstAt = o.firstAt || now;
  events.push({ kind: 'offer', who: o.to, n: o.n }); return { offer: o, events, changed: true };
}
/* Can this rider take the job right now? Without an offer (feature off, or an older order) it is open as before. */
export function canTake(order, riderId, now = Date.now(), on = false) {
  const f = order.offer; if (!f || f.state === 'idle') return !on; if (f.state === 'pool') return true;
  if (f.state === 'offering') return !!f.to && f.to.id === riderId && now < f.until; return false;
}
/* What a rider's app sees: only their own live offer, never who else was asked. */
export const courierView = (o, riderId, now = Date.now()) => { const f = o.offer; if (!f) return null; return { state: f.state, mine: f.state === 'offering' && !!f.to && f.to.id === riderId, ...(f.state === 'offering' && f.to && f.to.id === riderId ? { until: f.until, left: Math.max(0, Math.ceil((f.until - now) / 1000)) } : {}) }; };
/* For a rider to see this job at all: it is theirs to answer, or open to everyone. Older orders with no offer stay visible. */
export const visibleTo = (o, riderId, now = Date.now(), on = false) => { const f = o.offer; if (!f || f.state === 'idle') return !on; if (f.state === 'pool') return true; return f.state === 'offering' && !!f.to && f.to.id === riderId && now < f.until; };
export const LOG = { offer: e => 'offered to ' + e.who.name + ' (try ' + e.n + ')', timeout: e => e.who.name + ' did not answer in time', declined: e => e.who.name + ' declined', pool: () => 'nobody accepted; opened to every online rider', escalate: () => 'nobody accepted; sent to the dispatch supervisor' };
/* Response record per rider from finished offers: of offers made, how many were taken. Fewer than 3 offers shows null, not a guess. */
export function responseRates(orders) {
  const m = {}; const add = (id, k) => { if (!id) return; (m[id] = m[id] || { offered: 0, taken: 0, declined: 0, timeout: 0 })[k]++; };
  for (const o of orders || []) { const f = o.offer; if (!f) continue; for (const t of f.tried || []) { add(t.id, 'offered'); add(t.id, t.res === 'timeout' ? 'timeout' : 'declined'); } if (f.state === 'taken' && f.takenBy) { add(f.takenBy, 'offered'); add(f.takenBy, 'taken'); } }
  const out = {}; for (const id of Object.keys(m)) out[id] = { ...m[id], pct: m[id].offered >= 3 ? Math.round(m[id].taken / m[id].offered * 100) : null };
  return out;
}
