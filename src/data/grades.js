/* Provider grades: one 0-100 points score for each courier, restaurant, chef, caterer and fleet, worked out only from what the app already holds
   (orders, customer ratings, disputes, document checks and strikes an admin has recorded). Nothing is invented: a measure with too few jobs is left out,
   and a provider with too little to go on shows "Not graded yet" instead of a made-up number. A grade is a prompt for a person to look, never a verdict.
   Probation is a recorded, time-limited status with conditions and a review date. It is visible to the provider and does not by itself stop them working. */
import { restaurantProfile, courierProfile, MIN_N } from './profiles.js';
import { kpis } from './courierkpi.js';
export const TIERS = [['A', 'Excellent', 85], ['B', 'Good', 70], ['C', 'Fair', 55], ['D', 'Needs improvement', 0]];
export const tierOf = pts => (pts == null ? null : TIERS.find(t => pts >= t[2]));
export const KINDS = { courier: 'Courier', restaurant: 'Restaurant', chef: 'Chef', caterer: 'Caterer', fleet: 'Fleet company' };
export const PROBATION_BELOW = 55, STRIKE_PTS = 5, STRIKE_DAYS = 90, DOC_PTS = 5, DISPUTE_PTS = 6, STRIKES_FOR_PROBATION = 3, DEF_DAYS = 30;
export const DONE_ST = ['completed', 'served', 'released', 'delivered', 'settled'], BAD_ST = ['cancelled', 'declined', 'expired', 'rejected', 'failed'];
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
const stars = r => (r == null ? null : clamp(r / 5 * 100));
/* how each kind is measured, with weights; the weights of the measures that have data are rescaled to add up to 100 */
export const WEIGHTS = {
  courier: [['success', 'Deliveries completed', 30], ['ontime', 'On time', 25], ['rating', 'Customer rating', 25], ['kept', 'Keeps jobs it takes', 20]],
  restaurant: [['accept', 'Accepts orders', 25], ['cancel', 'Does not cancel', 20], ['prep', 'Ready when promised', 20], ['rating', 'Customer rating', 35]],
  chef: [['rating', 'Customer rating', 50], ['done', 'Bookings completed', 50]],
  caterer: [['rating', 'Customer rating', 50], ['done', 'Events completed', 50]],
  fleet: [['riders', 'Average of its riders', 70], ['order', 'Rules followed by its riders', 30]],
};
export const METHOD = 'Points are 0 to 100. Each measure is scored out of 100 and weighted; a measure with too few jobs (under ' + MIN_N + ') is left out and the others share its weight. Then points are taken off: ' + DOC_PTS + ' for each document that is not verified (up to 15), ' + DISPUTE_PTS + ' for each dispute (up to 24) and ' + STRIKE_PTS + ' for each strike in the last ' + STRIKE_DAYS + ' days (up to 25). A provider needs at least two measures with enough data to be graded.';
export function metricsFor(s, p, now = Date.now()) {
  const orders = s.orders || [], m = { kind: p.type, key: p.key, name: p.name, rating: p.rating, disputes: p.disputes || 0, docIssues: p.docIssues || 0, suspended: !!p.suspended };
  if (p.type === 'restaurant') { const id = String(p.key).slice(5), r = restaurantProfile(orders, id); Object.assign(m, { n: r.n, accept: r.declinedPct == null || r.n < MIN_N ? null : 100 - r.declinedPct, cancel: r.cancelledPct == null || r.n < MIN_N ? null : 100 - r.cancelledPct, prep: r.prepOverrun == null || r.delivered < MIN_N ? null : clamp(100 - Math.max(0, r.prepOverrun) * 8), starV: r.ratings >= MIN_N ? stars(r.rating) : null }); }
  if (p.type === 'courier') {
    const r = courierProfile(orders, p.name), k = kpis(orders, { now, days: 90, courier: p.name });
    Object.assign(m, { n: r.jobs, success: r.jobs >= MIN_N && r.failurePct != null ? 100 - r.failurePct : null, ontime: k.onTimePct, starV: r.ratings >= MIN_N ? stars(r.rating) : null, kept: k.acceptPct });
  }
  if (p.type === 'chef' || p.type === 'caterer') {
    const list = p.type === 'chef' ? (s.bookings || []).filter(b => String(p.key) === 'chef:' + b.chefId) : (s.caterings || []).filter(b => String(p.key) === 'cat:' + b.catererId), done = list.filter(b => DONE_ST.includes(b.status)).length, bad = list.filter(b => BAD_ST.includes(b.status)).length, den = done + bad;
    Object.assign(m, { n: list.length, done: den >= MIN_N ? Math.round(done / den * 100) : null, starV: p.rating ? stars(p.rating) : null });
  }
  if (p.type === 'fleet') {
    const names = (p.riders || []).map(r => r.name), sc = names.map(n => gradeOne({ ...metricsFor(s, { type: 'courier', key: 'courier:' + n, name: n }, now), strikes: [] })).filter(g => g.points != null), un = (p.standins || []).filter(x => !x.registered).length, all = (p.standins || []).length;
    Object.assign(m, { n: names.length, riders: sc.length >= 1 ? Math.round(sc.reduce((t, g) => t + g.points, 0) / sc.length) : null, order: all ? clamp(100 - un / all * 100) : null });
  }
  return m;
}
export function gradeOne(m, strikes = [], now = Date.now()) {
  const kind = KINDS[m.kind] ? m.kind : 'courier', get = k => (k === 'rating' ? m.starV : m[k]), parts = WEIGHTS[kind].map(([k, label, w]) => ({ k, label, w, v: get(k) == null ? null : clamp(get(k)) })), have = parts.filter(x => x.v != null), tw = have.reduce((t, x) => t + x.w, 0);
  const act = (strikes || []).filter(x => !x.void && now - x.at <= STRIKE_DAYS * 864e5), cuts = [];
  if (m.docIssues) cuts.push({ label: m.docIssues + ' document' + (m.docIssues > 1 ? 's' : '') + ' not verified', pts: Math.min(15, m.docIssues * DOC_PTS) });
  if (m.disputes) cuts.push({ label: m.disputes + ' dispute' + (m.disputes > 1 ? 's' : ''), pts: Math.min(24, m.disputes * DISPUTE_PTS) });
  if (act.length) cuts.push({ label: act.length + ' strike' + (act.length > 1 ? 's' : '') + ' in ' + STRIKE_DAYS + ' days', pts: Math.min(25, act.length * STRIKE_PTS) });
  const graded = have.length >= 2 && tw > 0, base = graded ? have.reduce((t, x) => t + x.v * x.w, 0) / tw : null, off = cuts.reduce((t, c) => t + c.pts, 0), points = graded ? clamp(base - off) : null;
  return { kind, key: m.key, name: m.name, points, tier: tierOf(points), parts: parts.map(x => ({ ...x, share: x.v == null || !tw ? 0 : Math.round(x.w / tw * 100) })), cuts, strikes: act, graded, why: graded ? '' : 'Not enough finished jobs yet to grade fairly (needs at least two measures with ' + MIN_N + ' or more jobs).' };
}
/* probation record: s.admin.probation[key] = { on, since, review, reason, conditions, by, log:[{at,by,act,note}] } */
export const probOf = (s, key) => (s.admin && s.admin.probation && s.admin.probation[key]) || null;
export const strikesOf = (s, key) => ((s.admin && s.admin.strikes) || []).filter(x => x.key === key);
/* what the grade suggests: a prompt only; a person decides */
export function suggest(g, pr, now = Date.now()) {
  if (pr && pr.on) return pr.review && pr.review <= now ? { kind: 'review', text: 'Probation review date has passed: lift it or extend it with a reason.' } : null;
  if (g.graded && g.points < PROBATION_BELOW) return { kind: 'place', text: 'Points are below ' + PROBATION_BELOW + '. Consider probation.' };
  if (g.strikes.length >= STRIKES_FOR_PROBATION) return { kind: 'place', text: g.strikes.length + ' strikes in ' + STRIKE_DAYS + ' days. Consider probation.' };
  return null;
}
export function standing(s, p, now = Date.now()) { const m = metricsFor(s, p, now), g = gradeOne(m, strikesOf(s, p.key), now), pr = probOf(s, p.key); return { ...g, prob: pr && pr.on ? pr : null, probLog: pr ? pr.log || [] : [], suggest: suggest(g, pr, now), suspended: m.suspended }; }
/* every provider the console knows, as { key, type, name } with the extra facts grading needs */
export function providers(s, parties, fleetList) {
  const base = parties.filter(p => ['restaurant', 'chef', 'caterer', 'courier'].includes(p.type)), have = new Set(base.filter(p => p.type === 'courier').map(p => p.name));
  const extra = [...new Set((s.orders || []).filter(o => o.courier && o.courier.name && !have.has(o.courier.name)).map(o => o.courier.name))].map(n => ({ key: 'courier:' + n, id: 'courier:' + n, type: 'courier', name: n, disputes: 0, docIssues: 0 }));
  return [...base, ...extra, ...(fleetList || []).map(f => ({ key: 'fleet:' + f.id, id: 'fleet:' + f.id, type: 'fleet', name: f.name, riders: f.riders, standins: f.standins, disputes: 0, docIssues: 0, suspended: f.status !== 'active' }))];
}
