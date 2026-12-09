/* Double-entry ledger, built from the orders and refunds the app holds. Nothing here is typed in: every entry comes from an order or a paid refund,
   so totals cannot be edited by hand. Every journal balances (debits equal credits) and the screen checks that.
   Not built: a stored, closed-period ledger; settlement with a bank; tax treatment (an accountant decides it); gateway fees unless you set a rate. */
import { refundsOf } from './refunds.js';
export const ACCOUNTS = {
  cust: { name: 'Customer payments', side: 'asset', paper: 'Customer payments' },
  rest: { name: 'Restaurant earnings', side: 'liability', paper: 'Restaurant earnings' },
  rider: { name: 'Rider earnings', side: 'liability', paper: 'Rider earnings' },
  plat: { name: 'Platform revenue', side: 'income', paper: 'Platform revenue' },
  promo: { name: 'Promotional expenses', side: 'expense', paper: 'Promotional expenses' },
  refund: { name: 'Refunds and reversals', side: 'expense', paper: 'Refunds and reversals' },
  gate: { name: 'Payment gateway charges', side: 'expense', paper: 'Payment gateway charges' },
  tax: { name: 'Taxes and statutory liabilities', side: 'liability', paper: 'Taxes and statutory liabilities' },
  gclr: { name: 'Gateway fees owed', side: 'liability', paper: 'Payment gateway charges (owed)' },
};
const r2 = n => Math.round(Number(n) || 0);
export const commissionOf = (s, o) => r2((o.sub || 0) * ((s.admin && s.admin.cfg && s.admin.cfg.commissionPct) || 0) / 100);
/* the restaurant's share of one delivered food order: food + packing, less commission on the food and any discount the restaurant funded. One formula for the ledger, the transactions list and the payout balance. */
export const restPayOf = (s, o) => r2(o.sub) + r2(o.pack) - commissionOf(s, o) - r2(o.restDisc);
/* one balanced journal per delivered food order and per paid refund */
export function journals(s) {
  const J = [], cfg = (s.admin && s.admin.cfg) || {}, gate = cfg.gatewayPct == null || cfg.gatewayPct === '' ? null : Number(cfg.gatewayPct);
  for (const o of (s.orders || [])) {
    if (o.kind === 'chef' || o.status !== 'delivered') continue;
    const sub = r2(o.sub), fee = r2(o.fee), tip = r2(o.tip), pk = r2(o.pack), pe = r2(o.peak), total = r2(o.total), rd = r2(o.restDisc), cf = r2(o.courierFee), comm = commissionOf(s, o);
    const gross = sub + fee + tip + pk + pe, D = gross - total - rd, platFee = fee + pe - (cf - tip), restPay = restPayOf(s, o), plat = comm + platFee;
    const L = [{ a: 'cust', dr: total }, { a: 'promo', dr: D }, { a: 'rest', cr: restPay }, { a: 'plat', cr: plat }, { a: 'rider', cr: cf }].filter(l => l.dr || l.cr);
    if (gate != null && gate > 0) { const g = r2(total * gate / 100); if (g) { L.push({ a: 'gate', dr: g }, { a: 'gclr', cr: g }); } }
    J.push({ id: 'J-' + o.id, at: o.tDone || o.createdAt || 0, ref: o.id, kind: 'order', memo: 'Delivered order ' + o.id, lines: L });
  }
  for (const r of refundsOf(s).list) if (r.status === 'executed') J.push({ id: 'J-' + r.id, at: r.executedAt || r.approvedAt || r.requestedAt || 0, ref: r.id, kind: 'refund', memo: 'Refund on ' + r.order, lines: [{ a: 'refund', dr: r2(r.amount) }, { a: 'cust', cr: r2(r.amount) }] });
  return J.sort((a, b) => b.at - a.at);
}
export const balanced = j => j.lines.reduce((n, l) => n + (l.dr || 0) - (l.cr || 0), 0) === 0;
export function trial(js) { const t = Object.fromEntries(Object.keys(ACCOUNTS).map(k => [k, { dr: 0, cr: 0 }])); js.forEach(j => j.lines.forEach(l => { t[l.a].dr += l.dr || 0; t[l.a].cr += l.cr || 0; })); return t; }
/* payment-record figures the paper asks for, from the same orders */
export function flows(s) {
  const food = (s.orders || []).filter(o => o.kind !== 'chef'), live = food.filter(o => !['declined'].includes(o.status));
  const sum = a => a.reduce((n, o) => n + r2(o.total), 0), R = refundsOf(s);
  return { authorised: sum(live), captured: sum(food.filter(o => o.status === 'delivered')), reversed: sum(food.filter(o => ['cancelled', 'declined'].includes(o.status))) + R.list.filter(r => r.status === 'executed').reduce((n, r) => n + r2(r.amount), 0), subsidy: journals(s).reduce((n, j) => n + j.lines.filter(l => l.a === 'promo').reduce((m, l) => m + (l.dr || 0), 0), 0) };
}
export const journalCsv = js => { const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; return ['Journal,Reference,Memo,Account,Debit,Credit', ...js.flatMap(j => j.lines.map(l => [j.id, j.ref, j.memo, ACCOUNTS[l.a].name, l.dr || 0, l.cr || 0].map(q).join(',')))].join('\n'); };
