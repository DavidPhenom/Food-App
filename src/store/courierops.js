import * as CP from '../data/courierpay';
import { S, set } from './core';
import { admLog } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { srvOn, tokenOf, req, extraSync } from './server';

/* Courier operations: the bonus rules (what a rider can earn on top of delivery pay), shown to riders so the rules are never a surprise. */
const live = role => srvOn() && !!tokenOf(role);
export const payRules = s => CP.payOf((s.courierPayRules) || (s.admin && s.admin.courierPay));
extraSync.push(async role => { if ((role === 'courier' || role === 'partner') && live(role === 'partner' ? 'fleet' : 'courier')) { const r = await req('GET', '/courier-pay', null, role === 'partner' ? 'fleet' : 'courier').catch(() => null); if (r && r.pay) set(s => ({ ...s, courierPayRules: r.pay })); } });
export function install_courierops() {
  A.courierPay = {
    get: () => payRules(S),
    set: cfg => {
      if (!allow('*')) return DENY; const c = CP.payOf(cfg), bad = CP.checkPay(c); if (bad.length) return { error: bad[0] };
      set(s => admLog({ ...s, admin: { ...s.admin, courierPay: c } }, 'courier.pay', 'bonus rules', 'peak ' + c.peak.map(w => w.from + '-' + w.to + ' ₦' + w.amt).join(', ') + '; waiting ₦' + c.waitPerMin + '/min after ' + c.waitGrace + ' min; milestone ₦' + c.milestoneAmt + ' every ' + c.milestoneEvery));
      if (live('admin')) Promise.resolve(req('POST', '/admin/courier-pay', c, 'admin')).catch(() => {}); return { ok: true };
    },
  };
}
