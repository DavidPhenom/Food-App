/* What a courier earns on one delivery, split into three parts so nothing is hidden:
   delivery pay (the courier fee less the tip), tips (all of what the customer tipped), and bonus (set by FoodVerse and shown line by line).
   Pure and shared by the app and the server, so both always work out the same figures. Every amount is a starting value an admin can change. */
export const defPay = () => ({
  peak: [{ from: '12:00', to: '14:00', amt: 300 }, { from: '18:00', to: '21:00', amt: 300 }],   // delivered inside a window (Lagos time)
  waitGrace: 10, waitPerMin: 20, waitCap: 600,                                                   // minutes the kitchen keeps a rider waiting past its own ready time
  milestoneEvery: 10, milestoneAmt: 1000,                                                        // every Nth delivery
  on: true,
});
export const payOf = cfg => ({ ...defPay(), ...(cfg || {}) });
const wat = ts => { const d = new Date(ts + 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const mm = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
export const PART_LABEL = { pay: 'Delivery pay', tip: 'Tip', peak: 'Peak-hour bonus', wait: 'Waiting pay', milestone: 'Milestone bonus' };
/* nth = how many deliveries this courier has finished including this one */
export function earnOf(o, cfg, nth) {
  const c = payOf(cfg), fee = Math.max(0, Math.round(o.courierFee || 0)), tip = Math.min(Math.max(0, Math.round(o.tip || 0)), fee), pay = fee - tip, parts = [];
  if (c.on !== false) {
    const at = o.tDone || o.t0 || 0;
    if (at) { const m = wat(at), w = (c.peak || []).find(x => m >= mm(x.from) && m < mm(x.to)); if (w && w.amt > 0) parts.push({ k: 'peak', label: PART_LABEL.peak + ' (' + w.from + ' to ' + w.to + ')', amt: Math.round(w.amt) }); }
    if (o.tArrive && o.tPick) { const waited = (o.tPick - Math.max(o.tArrive, o.readyAt || 0)) / 60000, extra = waited - (c.waitGrace || 0); if (extra > 0 && c.waitPerMin > 0) parts.push({ k: 'wait', by: 'kitchen', label: PART_LABEL.wait + ' (' + Math.round(waited) + ' min at the kitchen, paid by the kitchen)', amt: Math.min(c.waitCap || 0, Math.round(extra) * c.waitPerMin) }); }
    if (nth && c.milestoneEvery > 0 && nth % c.milestoneEvery === 0 && c.milestoneAmt > 0) parts.push({ k: 'milestone', label: PART_LABEL.milestone + ' (delivery ' + nth + ')', amt: Math.round(c.milestoneAmt) });
  }
  const bonus = parts.reduce((t, p) => t + p.amt, 0);
  return { pay, tip, bonus, parts, kitchen: parts.filter(p => p.by === 'kitchen').reduce((s, p) => s + p.amt, 0), total: pay + tip + bonus };
}
/* totals across many deliveries (each carries .earn or is worked out), for the dashboard */
export const sumEarn = list => list.reduce((a, e) => ({ pay: a.pay + (e.pay || 0), tip: a.tip + (e.tip || 0), bonus: a.bonus + (e.bonus || 0), total: a.total + (e.total != null ? e.total : (e.payout || 0)) }), { pay: 0, tip: 0, bonus: 0, total: 0 });
export const checkPay = cfg => { const c = payOf(cfg), bad = []; (c.peak || []).forEach((w, i) => { if (!/^\d{1,2}:\d{2}$/.test(w.from) || !/^\d{1,2}:\d{2}$/.test(w.to) || mm(w.to) <= mm(w.from)) bad.push('Peak window ' + (i + 1) + ' needs a start before its end (for example 12:00 to 14:00).'); if (!(w.amt >= 0 && w.amt <= 5000)) bad.push('Peak bonus must be between ₦0 and ₦5,000.'); });
  if (!(c.waitGrace >= 0 && c.waitGrace <= 60)) bad.push('Waiting grace must be 0 to 60 minutes.'); if (!(c.waitPerMin >= 0 && c.waitPerMin <= 200)) bad.push('Waiting pay per minute must be ₦0 to ₦200.'); if (!(c.waitCap >= 0 && c.waitCap <= 3000)) bad.push('Waiting pay cap must be ₦0 to ₦3,000.');
  if (!(c.milestoneEvery >= 0 && c.milestoneEvery <= 500)) bad.push('Milestone must be every 0 to 500 deliveries.'); if (!(c.milestoneAmt >= 0 && c.milestoneAmt <= 20000)) bad.push('Milestone bonus must be ₦0 to ₦20,000.'); return bad; };
