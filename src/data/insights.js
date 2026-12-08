/* Light job insights for chefs and independent caterers. Pure functions over their own bookings.
   Money is what the booking records say was paid out (escrow), never an estimate of future income. */
const DAY = 864e5;
const FIRST_REPLY = ['CHEF_SIGNED', 'DECLINED', 'COUNTER', 'CAT_ACK', 'CAT_COUNTER'];
const norm = (b, kind) => {
  const chef = kind === 'chef', led = b.ledger || [];
  const reply = led.find(e => e.actor === (chef ? 'chef' : 'caterer') && FIRST_REPLY.includes(e.type) || e.type === 'DECLINED' && e.actor !== 'customer');
  const paid = chef ? (b.escrow?.chefPaid || 0) : (b.escrow?.paid || 0);
  const st = b.status;
  return {
    id: b.id, at: b.createdAt || 0, status: st, paid, who: b.alias || 'Customer', stars: b.review ? b.review.stars : null,
    type: chef ? (b.mode === 'onsite' ? 'On-site cook' : 'Online, delivered') : (b.type || 'Other'),
    guests: chef ? 0 : (b.guests || 0), value: chef ? (b.price?.chefFee || 0) : (b.price?.total || 0),
    replyMs: reply ? Math.max(0, reply.ts - (b.createdAt || reply.ts)) : null,
    done: st === 'completed', declined: st === 'declined', cancelled: st === 'cancelled', disputed: st === 'disputed' || !!b.dispute,
    open: !['completed', 'declined', 'cancelled'].includes(st),
  };
};
export function insights(bookings, kind, now = Date.now()) {
  const rows = (bookings || []).map(b => norm(b, kind));
  const m0 = new Date(now); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const prevStart = new Date(m0); prevStart.setMonth(prevStart.getMonth() - 1);
  const inR = (r, a, z) => r.at >= a && r.at < z;
  const thisM = rows.filter(r => inR(r, m0.getTime(), Infinity)), lastM = rows.filter(r => inR(r, prevStart.getTime(), m0.getTime()));
  const sum = (l, f) => l.reduce((t, r) => t + f(r), 0);
  const answered = rows.filter(r => r.status !== 'requested' || r.replyMs != null);
  const accepted = rows.filter(r => !r.declined && (r.replyMs != null || !r.open || r.status !== 'requested'));
  const decided = rows.filter(r => r.status !== 'requested');
  const rate = decided.length ? Math.round(100 * decided.filter(r => !r.declined).length / decided.length) : null;
  const replies = rows.map(r => r.replyMs).filter(x => x != null).sort((a, b) => a - b);
  const median = replies.length ? replies[Math.floor(replies.length / 2)] : null;
  const done = rows.filter(r => r.done), stars = rows.map(r => r.stars).filter(x => x != null);
  const byType = {}; rows.filter(r => !r.declined && !r.cancelled).forEach(r => { const o = byType[r.type] || (byType[r.type] = { type: r.type, n: 0, paid: 0 }); o.n++; o.paid += r.paid; });
  const seen = {}; rows.forEach(r => { seen[r.who] = (seen[r.who] || 0) + 1; });
  const repeat = Object.values(seen).filter(n => n > 1).length;
  const days = {}; rows.forEach(r => { const d = new Date(r.at).getDay(); days[d] = (days[d] || 0) + 1; });
  return {
    total: rows.length, open: rows.filter(r => r.open).length, done: done.length,
    declined: rows.filter(r => r.declined).length, cancelled: rows.filter(r => r.cancelled).length, disputed: rows.filter(r => r.disputed).length,
    acceptRate: rate, medianReplyMs: median,
    paidAll: sum(rows, r => r.paid), paidThis: sum(thisM, r => r.paid), paidLast: sum(lastM, r => r.paid),
    jobsThis: thisM.length, jobsLast: lastM.length,
    avgValue: done.length ? Math.round(sum(done, r => r.value) / done.length) : 0,
    rating: stars.length ? Math.round(10 * stars.reduce((t, x) => t + x, 0) / stars.length) / 10 : null, rated: stars.length,
    byType: Object.values(byType).sort((a, b) => b.n - a.n), repeatCustomers: repeat, customers: Object.keys(seen).length,
    busiestDay: Object.keys(days).sort((a, b) => days[b] - days[a])[0] ?? null,
    answered: answered.length, accepted: accepted.length,
  };
}
export const fmtMs = ms => (ms == null ? 'none yet' : ms < 6e4 ? 'under a minute' : ms < 36e5 ? Math.round(ms / 6e4) + ' min' : ms < DAY ? (ms / 36e5).toFixed(1) + ' hrs' : (ms / DAY).toFixed(1) + ' days');
