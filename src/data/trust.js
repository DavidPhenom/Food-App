/* Fraud and trust and safety. A flag is a concern about a person or business. Trust staff recommend restrictions;
   a different admin who may suspend decides. Thresholds are starting values you set. */
import { parties } from '../apps/admin/data.js';
export const KINDS = { refunds: 'Many refunds', chargebacks: 'Chargebacks', promo: 'Promotion abuse', accounts: 'Several accounts, one person', fake: 'Fake or paid reviews', courier: 'Courier fraud', safety: 'Safety concern', other: 'Other' };
export const SEV = { low: 'Low', medium: 'Medium', high: 'High' };
export const SEV_TONE = { low: 'grey', medium: 'amber', high: 'red' };
export const STATUS = { open: 'Open', recommended: 'Restriction recommended', restricted: 'Restricted', cleared: 'Cleared', declined: 'Restriction declined' };
export const STATUS_TONE = { open: 'amber', recommended: 'blue', restricted: 'red', cleared: 'ok', declined: 'grey' };
export const defTrust = () => ({ n: 0, flags: [], cfg: { refundCount: 3, promoUses: 3 } });   // 3 refunds and 3 uses of one code are starting values
export const trustOf = s => s.trust || defTrust();
const live = f => f.status === 'open' || f.status === 'recommended';
export const flagsFor = (T, key) => T.flags.filter(f => f.key === key);
/* signals found from the data, for a person to look at. They are prompts, not findings. */
export const signals = s => {
  const T = trustOf(s), out = [], seen = key => T.flags.some(f => f.key === key && live(f));
  parties(s).filter(p => p.riskLevel === 'high' && !seen(p.key)).forEach(p => out.push({ key: p.key, name: p.name, kind: 'other', sev: 'high', why: 'High risk score from disputes, document problems or a suspension.' }));
  const R = (s.refunds && s.refunds.list) || [], by = {};
  R.filter(r => r.status === 'executed').forEach(r => { const o = (s.orders || []).find(x => x.id === r.order); if (o && o.cust) by[o.cust] = (by[o.cust] || 0) + 1; });
  const n = T.cfg.refundCount;
  if (n > 0) Object.keys(by).filter(c => by[c] >= n).forEach(c => { const p = parties(s).find(x => x.type === 'customer' && x.name === c); const key = p ? p.key : 'name:' + c; if (!seen(key)) out.push({ key, name: c, kind: 'refunds', sev: 'medium', why: by[c] + ' paid refunds (your threshold is ' + n + ').' }); });
  const pu = T.cfg.promoUses == null ? 3 : T.cfg.promoUses, byP = {};
  if (pu > 0) { (s.orders || []).filter(o => o.promo && o.cust && o.status !== 'cancelled' && o.status !== 'declined').forEach(o => { const k = o.cust + '|' + o.promo; byP[k] = (byP[k] || 0) + 1; });
    Object.keys(byP).filter(k => byP[k] >= pu).forEach(k => { const [c, code] = k.split('|'), p = parties(s).find(x => x.type === 'customer' && x.name === c), key = p ? p.key : 'name:' + c; if (!seen(key)) out.push({ key, name: c, kind: 'promo', sev: 'low', why: 'Used the code ' + code + ' ' + byP[k] + ' times (your threshold is ' + pu + ').' }); }); }
  return out;
};
export const openFlags = s => trustOf(s).flags.filter(live);
