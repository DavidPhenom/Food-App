import { S, set } from './core';
import { admLog, pushN } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { srvOn, tokenOf, req, extraSync } from './server';
import * as LY from '../data/loyalty';

/* Rewards. The scheme is set by an admin and is off until switched on. On the live server the server counts the points and credits the wallet; in the local demo
   the same rules run here and the wallet credit is simulated, like every other demo wallet movement. */
const live = () => srvOn() && !!tokenOf('customer');
const cfg = s => LY.cfgOf(s.admin && s.admin.loyalty);
const mine = s => (s.session.guest ? [] : s.orders.filter(o => o.mine && o.kind !== 'chef'));
const used = s => (s.loyaltyRed || []).reduce((t, x) => t + x.pts, 0);
const pull = async role => { if (role !== 'customer' || !live()) return; try { const r = await req('GET', '/me/loyalty', null, 'customer'); if (r && typeof r.balance === 'number') set(s => ({ ...s, loyaltyLive: r })); } catch (e) { /* keep the last figures */ } };
export function install_loyalty() {
  extraSync.push(pull);
  A.loyalty = {
    cfg: () => cfg(S),
    /* the signed-in customer's points, from the server when live */
    me: () => { if (live() && S.loyaltyLive) { const r = S.loyaltyLive; return { on: r.on, bal: r.balance, lifetime: r.lifetime, soon: r.expiringSoon, tier: r.tier, cfg: r.cfg, live: true }; }
      const c = cfg(S), os = mine(S), e = LY.earned(c, os), bal = LY.balance(c, os, used(S)); return { on: c.on, bal, lifetime: e.lifetime, soon: e.soon, tier: LY.tierOf(c, e.lifetime), cfg: c, live: false }; },
    redeem: async pts => {
      const m = A.loyalty.me(), why = LY.redeemCheck(m.cfg, m.bal, Number(pts)); if (why) return { error: why }; if (S.session.guest) return { error: 'Create a free account first.' };
      if (m.live) { try { const r = await req('POST', '/me/loyalty/redeem', { points: Number(pts) }, 'customer'); await pull('customer'); await Promise.all(extraSync.map(f => f('customer'))); return { ok: true, value: r.value }; } catch (e) { return { error: e.message }; } }
      const value = LY.valueOf(m.cfg, Number(pts)), id = 'LY-' + ((S.loyaltyRed || []).length + 1);
      set(s => pushN({ ...s, loyaltyRed: [{ id, at: Date.now(), pts: Number(pts), value }, ...(s.loyaltyRed || [])], wallet: { ...(s.wallet || { balance: 0, tx: [] }), balance: ((s.wallet || {}).balance || 0) + value, tx: [{ id: 'WT-L' + id, ts: Date.now(), kind: 'loyalty', amount: value, balance: ((s.wallet || {}).balance || 0) + value, ref: id, why: 'Loyalty points redeemed (' + pts + ')' }, ...((s.wallet || {}).tx || [])].slice(0, 200) } }, 'customer', { title: 'Points redeemed', body: '₦' + value.toLocaleString('en-NG') + ' added to your wallet for ' + pts + ' points.', icon: 'wallet' })); return { ok: true, value };
    },
    /* admin: set the scheme */
    setCfg: async (patch, why) => {
      if (!allow('*')) return DENY; if (!String(why || '').trim() || String(why).trim().length < 8) return { error: 'Say why (at least 8 characters).' };
      const c = { ...LY.cfgOf(S.admin.loyalty), ...patch }; ['earnPer', 'redeemValue', 'minRedeem', 'expiryDays'].forEach(k => { c[k] = Number(c[k]); }); const e = LY.checkCfg(c); if (e.length) return { error: e[0] };
      if (srvOn() && tokenOf('admin')) { try { await req('POST', '/admin/loyalty', { ...c, why: String(why).trim() }, 'admin'); } catch (x) { return { error: x.message }; } }
      set(s => admLog({ ...s, admin: { ...s.admin, loyalty: c } }, 'loyalty.config', 'rewards', (c.on ? 'on' : 'off') + ' · ' + String(why).trim())); return { ok: true };
    },
    /* admin: one customer's points, worked out from their delivered orders */
    of: name => { const c = cfg(S), os = S.orders.filter(o => o.cust === name && o.kind !== 'chef'), e = LY.earned(c, os); return { on: c.on, lifetime: e.lifetime, live: e.live, tier: LY.tierOf(c, e.lifetime).name }; },
  };
}
