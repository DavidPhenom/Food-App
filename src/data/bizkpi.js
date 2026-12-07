/* Key figures for restaurants, chefs, caterers, fleet companies, support and the whole platform. All worked out from records the app holds.
   A figure with fewer than 3 cases shows null and is displayed as a dash, never a guess. Targets are starting values an admin can read, not legal figures. */
import { kpis as courierKpis, DEF_TARGET } from './courierkpi.js';
import { restaurantProfile, MIN_N } from './profiles.js';
import { DONE_ST, BAD_ST } from './grades.js';
import { kpis as svcKpis } from './csrm.js';
export const TARGETS = { accept: 90, prepOverrun: 5, cancel: 5, rating: 4.2, completed: 90, onTime: 85, p90: 40, failed: 5, standin: 10, firstReply: 60 };
const day = 864e5, nn = (v, n) => (n >= MIN_N ? v : null), pc = (a, b) => (b ? Math.round(a / b * 100) : null), r1 = v => Math.round(v * 10) / 10, avg = a => (a.length ? r1(a.reduce((t, x) => t + x, 0) / a.length) : null);
const stars = o => (o.rating == null ? null : typeof o.rating === 'number' ? o.rating : o.rating.stars || null);
const inWin = (o, now, days) => (o.t0 || 0) >= now - days * day;
const foodOrders = (s, now, days) => (s.orders || []).filter(o => o.kind !== 'chef' && inWin(o, now, days));
export function restaurant(s, rid, { now = Date.now(), days = 30 } = {}) {
  const os = foodOrders(s, now, days).filter(o => o.rest === rid), p = restaurantProfile(os, rid), del = os.filter(o => o.status === 'delivered'), gmv = del.reduce((t, o) => t + (o.total || 0), 0);
  const cust = {}; os.forEach(o => { if (o.cust) cust[o.cust] = (cust[o.cust] || 0) + 1; }); const names = Object.keys(cust);
  return { n: os.length, accept: nn(p.declinedPct == null ? null : 100 - p.declinedPct, os.length), avgAccept: nn(p.avgAccept, os.length), prepOverrun: nn(p.prepOverrun, del.length), cancel: nn(p.cancelledPct, os.length), rating: p.ratings >= MIN_N ? p.rating : null, gmv, aov: nn(del.length ? Math.round(gmv / del.length) : null, del.length), repeat: nn(pc(names.filter(k => cust[k] > 1).length, names.length), names.length) };
}
const bookingsOf = (s, kind, id) => (kind === 'chef' ? (s.bookings || []).filter(b => b.chefId === id) : (s.caterings || []).filter(b => b.catererId === id));
export function booker(s, kind, id, { now = Date.now(), days = 90 } = {}) {
  const list = bookingsOf(s, kind, id).filter(b => !(b.t0 || b.createdAt || b.at) || (b.t0 || b.createdAt || b.at) >= now - days * day), done = list.filter(b => DONE_ST.includes(b.status)), bad = list.filter(b => BAD_ST.includes(b.status)), den = done.length + bad.length;
  const val = b => (b.price && b.price.total) || (b.escrow && b.escrow.paid) || 0, rate = done.map(b => (b.review && b.review.stars) || (typeof b.rating === 'number' ? b.rating : b.rating && b.rating.stars) || null).filter(Boolean);
  const cl = {}; list.forEach(b => { const k = b.alias || b.cust || b.customer; if (k) cl[k] = (cl[k] || 0) + 1; }); const ks = Object.keys(cl);
  return { n: list.length, completed: nn(pc(done.length, den), den), cancelled: nn(pc(bad.length, den), den), revenue: done.reduce((t, b) => t + val(b), 0), avgValue: nn(done.length ? Math.round(done.reduce((t, b) => t + val(b), 0) / done.length) : null, done.length), rating: rate.length >= MIN_N ? avg(rate) : null, repeat: nn(pc(ks.filter(k => cl[k] > 1).length, ks.length), ks.length), avgGuests: kind === 'caterer' ? nn(done.length ? Math.round(done.reduce((t, b) => t + (b.guests || 0), 0) / done.length) : null, done.length) : null };
}
export function fleet(s, f, { now = Date.now(), days = 30, target = DEF_TARGET } = {}) {
  const names = new Set((f.riders || []).map(r => r.name)), fid = f.id, orders = (s.orders || []).filter(o => o.courier && (names.has(o.courier.name) || o.courier.fleet === fid || o.courier.fleet === f.name));
  const k = courierKpis(orders, { now, days, target }), si = (f.standins || []).filter(x => (x.at || now) >= now - days * day), un = si.filter(x => !x.registered).length, active = new Set(orders.filter(o => o.status === 'delivered' && (o.tDone || 0) >= now - days * day).map(o => o.courier.name)).size;
  const pay = orders.filter(o => o.status === 'delivered' && o.earn && (o.tDone || 0) >= now - days * day).reduce((t, o) => t + o.earn.total, 0);
  return { riders: names.size, active, delivered: k.delivered, onTime: k.onTimePct, p90: k.p90, failed: k.failPct, kept: k.acceptPct, perRider: active ? r1(k.delivered / active) : null, standins: si.length, standinPct: si.length >= MIN_N ? pc(un, si.length) : null, paid: pay };
}
export function platform(s, { now = Date.now(), days = 30 } = {}) {
  const os = foodOrders(s, now, days), del = os.filter(o => o.status === 'delivered'), bad = os.filter(o => ['cancelled', 'failed', 'declined', 'rejected'].includes(o.status)), gmv = del.reduce((t, o) => t + (o.total || 0), 0);
  const cust = {}; os.forEach(o => { if (o.cust) cust[o.cust] = (cust[o.cust] || 0) + 1; }); const names = Object.keys(cust);
  const tt = del.map(o => (o.tDone && o.t0 ? (o.tDone - o.t0) / 60000 : null)).filter(v => v != null), rate = del.map(stars).filter(Boolean);
  const refunds = ((s.refunds && s.refunds.list) || []).filter(r => r.status === 'executed' && (r.at || now) >= now - days * day), cases = ((s.cases && s.cases.list) || []).filter(c => c.opened >= now - days * day).length + ((s.admin && s.admin.tickets) || []).filter(t => t.ts >= now - days * day).length;
  return { orders: os.length, delivered: del.length, gmv, aov: nn(del.length ? Math.round(gmv / del.length) : null, del.length), cancelPct: nn(pc(bad.length, os.length), os.length), customers: names.length, repeat: nn(pc(names.filter(k => cust[k] > 1).length, names.length), names.length), avgTotal: nn(avg(tt), tt.length), rating: rate.length >= MIN_N ? avg(rate) : null, refundPct: nn(pc(refunds.length, os.length), os.length), complaintsPer100: os.length >= MIN_N ? r1(cases / os.length * 100) : null };
}
export function support(s, { now = Date.now() } = {}) {
  const k = svcKpis(s, now), tk = (s.admin && s.admin.tickets) || [], solved = tk.filter(t => t.solvedAt && t.ts), res = solved.map(t => (t.solvedAt - t.ts) / 3600000), re = tk.filter(t => t.reopened || t.reopens).length;
  const cs = ((s.cases && s.cases.list) || []).filter(c => c.status === 'closed' && c.closed && c.opened).map(c => (c.closed - c.opened) / 3600000);
  const all = res.concat(cs);
  return { ...k, avgResolveH: all.length >= MIN_N ? r1(all.reduce((a, b) => a + b, 0) / all.length) : null, reopenPct: tk.length >= MIN_N ? pc(re, tk.length) : null, solved: solved.length + cs.length };
}
