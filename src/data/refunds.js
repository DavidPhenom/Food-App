/* Refunds on delivered food orders: request, approval and payout are three separate keys held by different people.
   Orders cancelled or declined before delivery are already refunded automatically by the order flow. */
export const REASONS = { missing: 'Order did not arrive', wrong: 'Wrong or missing items', quality: 'Food quality', safety: 'Food safety or allergy', late: 'Very late', duplicate: 'Charged twice', other: 'Other' };
export const BEARERS = { platform: 'FoodVerse pays', merchant: 'Restaurant pays', courier: 'Courier pays', shared: 'Shared' };
export const METHODS = { original: 'Back to the original payment', credit: 'As FoodVerse credit' };
export const STATUS = { requested: 'Waiting for approval', approved: 'Approved, waiting to be paid', executed: 'Paid out', declined: 'Declined', reversed: 'Reversed' };
export const TONE = { requested: 'amber', approved: 'blue', executed: 'ok', declined: 'grey', reversed: 'red' };
export const defRefunds = () => ({ n: 0, list: [], cfg: { slaHours: 24 }, closes: [] });   // 24 hours is a starting value, set by you
export const refundsOf = s => s.refunds || defRefunds();
const live = r => r.status === 'requested' || r.status === 'approved' || r.status === 'executed';
export const refundedOf = (R, orderId) => R.list.filter(r => r.order === orderId && live(r)).reduce((n, r) => n + r.amount, 0);
export const refundable = (s, o) => Math.max(0, Math.round(o.total || 0) - refundedOf(refundsOf(s), o.id));
export const eligibleOrders = s => (s.orders || []).filter(o => o.kind !== 'chef' && o.status === 'delivered' && refundable(s, o) > 0);
const H = 36e5;
export const stageAge = (r, now = Date.now()) => Math.round((now - (r.status === 'approved' ? r.approvedAt : r.requestedAt)) / H);
export const overdue = (s, now = Date.now()) => { const R = refundsOf(s), lim = R.cfg.slaHours; return lim > 0 ? R.list.filter(r => (r.status === 'requested' || r.status === 'approved') && stageAge(r, now) >= lim) : []; };
/* money the restaurant, courier or the sharing agreement still owes the platform after a refund was paid: a pending adjustment, never silent */
export const pendingAdjustments = s => refundsOf(s).list.filter(r => r.status === 'executed' && r.bearer !== 'platform' && !r.settled);
/* checks a finance person should look at every day */
export const moneyChecks = (s, now = Date.now()) => {
  const R = refundsOf(s), out = [];
  const od = overdue(s, now); if (od.length) out.push({ sev: 'red', text: od.length + ' refund' + (od.length > 1 ? 's' : '') + ' past the ' + R.cfg.slaHours + ' hour target.' });
  (s.orders || []).filter(o => o.kind !== 'chef' && o.status === 'delivered').forEach(o => {
    const sum = R.list.filter(r => r.order === o.id && r.status === 'executed').reduce((n, r) => n + r.amount, 0);
    if (sum > o.total) out.push({ sev: 'red', text: 'Order ' + o.id + ' has more refunded (' + sum + ') than it cost (' + o.total + ').' });
  });
  const dup = {}; R.list.filter(r => r.status === 'executed' && r.ref).forEach(r => { dup[r.ref] = (dup[r.ref] || 0) + 1; });
  Object.keys(dup).filter(k => dup[k] > 1).forEach(k => out.push({ sev: 'red', text: 'Payment reference ' + k + ' is used on ' + dup[k] + ' refunds.' }));
  const pa = pendingAdjustments(s); if (pa.length) out.push({ sev: 'amber', text: pa.length + ' paid refund' + (pa.length > 1 ? 's' : '') + ' still to be recovered from a restaurant, courier or shared bearer.' });
  const solo = R.list.filter(r => r.soloApprove || r.soloExecute); if (solo.length) out.push({ sev: 'amber', text: solo.length + ' refund' + (solo.length > 1 ? 's' : '') + ' went through with one person holding two keys. Review them.' });
  return out;
};
export const todayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
