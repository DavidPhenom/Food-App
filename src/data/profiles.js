/* Performance profiles and customer behaviour, all worked out from orders the app already holds. Nothing is invented: a figure with too few orders to mean anything is shown as "not enough data". */
export const MIN_N = 3;
const avg = a => (a.length ? Math.round(a.reduce((t, x) => t + x, 0) / a.length * 10) / 10 : null);
const min = (a, b) => (a && b && b >= a ? (b - a) / 60000 : null);
const dn = (o) => o.status === 'delivered';
const kStars = o => (o.rating == null ? null : typeof o.rating === 'number' ? o.rating : o.rating.stars || null);
const cStars = o => (o.rating && typeof o.rating === 'object' && o.rating.courier ? o.rating.courier.stars || null : null);
export const METHOD = {
  restaurant: 'Accept time is from order placed to accepted. Prep overrun is actual preparation time minus the time the kitchen promised. Decline and cancel rates are of all orders received. Rating is the average of customer ratings on delivered orders.',
  courier: 'Delivery time is pickup to delivered. Failure rate counts reported failed deliveries and releases against all jobs the courier accepted. Rating is the average of customer ratings on delivered orders.',
  customer: 'Worked out from this customer’s own orders only: how often they order, what they spend, where and when. Cancellations count orders the customer cancelled.',
};
export const restaurantProfile = (orders, rid) => {
  const o = orders.filter(x => x.rest === rid && x.kind !== 'chef'), n = o.length, del = o.filter(dn);
  const acc = o.map(x => min(x.t0, x.tPrep)).filter(v => v != null), over = del.map(x => { const m = min(x.tPrep, x.tReady); return m == null ? null : m - (x.prepMins || 20); }).filter(v => v != null), rate = del.map(kStars).filter(Boolean);
  return { n, delivered: del.length, declinedPct: n ? Math.round(o.filter(x => ['declined', 'rejected'].includes(x.status)).length / n * 100) : null, cancelledPct: n ? Math.round(o.filter(x => x.status === 'cancelled').length / n * 100) : null, avgAccept: avg(acc), prepOverrun: avg(over), rating: avg(rate), ratings: rate.length, enough: n >= MIN_N };
};
export const courierProfile = (orders, name) => {
  const o = orders.filter(x => (x.courier && x.courier.name) === name), rel = orders.reduce((t, x) => t + (x.releases || []).filter(r => r.by === name).length, 0), jobs = o.length + rel, del = o.filter(dn), failed = o.filter(x => x.failed).length;
  const dt = del.map(x => min(x.tPick, x.tDone)).filter(v => v != null), rate = del.map(cStars).filter(Boolean);
  return { jobs, delivered: del.length, failed, released: rel, failurePct: jobs ? Math.round((failed + rel) / jobs * 100) : null, avgDelivery: avg(dt), rating: avg(rate), ratings: rate.length, enough: jobs >= MIN_N };
};
export const customerNames = orders => [...new Set(orders.filter(x => x.kind !== 'chef' && x.cust).map(x => x.cust))];
export const customerBehaviour = (orders, who, restName) => {
  const o = orders.filter(x => x.cust === who && x.kind !== 'chef'), live = o.filter(x => !['cancelled', 'declined', 'rejected'].includes(x.status)), n = o.length, spend = live.reduce((t, x) => t + (x.total || 0), 0);
  const by = f => { const m = {}; live.forEach(x => { const k = f(x); if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const hr = by(x => (x.t0 ? new Date(x.t0).getHours() : null)), last = o.reduce((t, x) => Math.max(t, x.t0 || 0), 0);
  return { n, spend, avgBasket: live.length ? Math.round(spend / live.length) : null, cancelled: o.filter(x => x.status === 'cancelled').length, favRest: (by(x => x.rest)[0] || [])[0] ? restName(by(x => x.rest)[0][0]) : null, peakHour: hr[0] ? hr[0][0] + ':00' : null, repeat: by(x => x.rest).filter(e => e[1] > 1).length, lastAt: last || null, enough: n >= MIN_N };
};
export const PREF_FIELDS = [['spice', 'Spice level', ['', 'mild', 'medium', 'hot']], ['portion', 'Usual portion size', ['', 'small', 'regular', 'large']], ['when', 'Usual ordering time', ['', 'morning', 'lunch', 'evening', 'late']], ['channel', 'How you want to be contacted', ['', 'in-app only', 'in-app and call for problems']], ['marketing', 'Offers and promotions', ['', 'yes', 'no']], ['access', 'Access needs for delivery (for example: please call, do not ring bell)', null], ['support', 'Support preference (for example: written replies only)', null]];
