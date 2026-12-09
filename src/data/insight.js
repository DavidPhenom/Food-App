/* Small, honest calculations from the orders and deliveries the app really holds. No invented days, no fitted curves. */
const net = o => (o.sub || 0) - (o.restDisc || 0) - (o.promoDisc || 0);
export const orderNet = net;
const hourIn = (ts, tz) => { try { return +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: tz || 'Africa/Lagos' }).format(ts); } catch (e) { return new Date(ts).getHours(); } };
/* net sales and order counts for each hour of the day */
export function byHour(orders, tz) {
  const h = Array.from({ length: 24 }, (_, i) => ({ h: i, n: 0, v: 0 }));
  orders.forEach(o => { const i = hourIn(o.t0, tz); if (h[i]) { h[i].n++; h[i].v += net(o); } });
  const top = [...h].sort((a, b) => b.n - a.n || b.v - a.v)[0];
  return { hours: h, peak: top && top.n ? top : null, total: orders.length };
}
export const hourLabel = h => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
export function byWeekday(orders) { const d = Array.from({ length: 7 }, (_, i) => ({ d: i, n: 0, v: 0 })); orders.forEach(o => { const i = new Date(o.t0).getDay(); d[i].n++; d[i].v += net(o); }); return d; }
/* the last 7 days against the 7 days before */
export function weekCompare(orders, now = Date.now()) {
  const W = 7 * 864e5, pick = (a, b) => orders.filter(o => o.t0 > now - b && o.t0 <= now - a), cur = pick(0, W), prev = pick(W, 2 * W);
  const sum = l => ({ n: l.length, v: l.reduce((t, o) => t + net(o), 0) });
  const c = sum(cur), p = sum(prev), pct = (a, b) => (b ? (a - b) / b : null);
  return { cur: c, prev: p, dn: pct(c.n, p.n), dv: pct(c.v, p.v) };
}
export function ratingDist(ratings) { const d = [0, 0, 0, 0, 0]; ratings.forEach(r => { const i = Math.min(5, Math.max(1, Math.round(r))) - 1; d[i]++; }); return { d, n: ratings.length, avg: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null }; }
/* courier: earnings per day for the last n days, and by part of the day. history: [{ ts, payout }] */
export function courierDays(history, n = 14, now = Date.now()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0); const t0 = start.getTime();
  return Array.from({ length: n }, (_, i) => { const a = t0 - (n - 1 - i) * 864e5, l = history.filter(h => h.ts >= a && h.ts < a + 864e5); return { ts: a, v: l.reduce((t, h) => t + h.payout, 0), n: l.length }; });
}
export const PARTS = [['Morning', 5, 11], ['Afternoon', 11, 16], ['Evening', 16, 21], ['Night', 21, 29]];
export function courierParts(history) { return PARTS.map(([l, a, b]) => { const sel = history.filter(h => { let x = new Date(h.ts).getHours(); if (x < 5) x += 24; return x >= a && x < b; }); return { l, n: sel.length, v: sel.reduce((t, h) => t + h.payout, 0) }; }); }
/* per-order arithmetic check: does the stored total equal what its parts add up to? */
export function orderCalc(o) { const parts = [['Items', o.sub || 0], ['Delivery fee', o.fee || 0], ['Tip', o.tip || 0], ['Discounts', -((o.disc != null ? o.disc : (o.restDisc || 0) + (o.promoDisc || 0)) || 0)]], want = parts.reduce((t, p) => t + p[1], 0); return { parts, want, total: o.total || 0, ok: Math.abs(want - (o.total || 0)) < 1 }; }
