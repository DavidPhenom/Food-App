import { S, set } from './core';
import { admLog, patchOrder, pushN } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { srvOn, tokenOf, req, extraSync } from './server';
import * as AD from '../data/autodispatch';
import * as VH from '../data/vehicle';
import * as SH from '../data/shifts';
import * as K from '../data/courierkpi';
import * as DZ from '../data/dispatchzones';

/* Automatic offers in the demo app. The same rules as the live server (data/autodispatch.js): rank the riders, offer to one at a time with a timer,
   pass it on after a refusal or a timeout, then open it to everyone or tell a supervisor. Riders other than you are simulated so the hand-over can be seen. */
const live = () => srvOn() && !!tokenOf('admin');
export const SIM = [{ id: 'sim1', name: 'David Musa', rating: 4.8 }, { id: 'sim2', name: 'Ifeoma Nwosu', rating: 4.5 }, { id: 'sim3', name: 'Kola Adeyemi', rating: 4.1 }];
const cfgOf = s => AD.cfgOf(s.admin && s.admin.dispatch);
const hash = str => [...String(str)].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7);
function pool(s, o, now) {
  const Z = DZ.zonesOf(s), pickup = DZ.restPlace(Z, { id: o.rest, area: '' }), busy = {}; s.orders.forEach(x => { if (x.courier && !['delivered', 'cancelled', 'failed', 'declined'].includes(x.status)) busy[x.courier.name] = (busy[x.courier.name] || 0) + 1; });
  const me = { id: 'me', name: s.courier.name, rating: null }, all = [me, ...SIM], resp = AD.responseRates(s.orders);
  return all.map(r => { const rp = DZ.riderPlace(Z, r.name); return { id: r.id, name: r.name, online: r.id === 'me' ? !!s.courier.online && SH.jobOk(s, o, 'me', now) : true, busy: busy[r.name] || (r.id === 'me' && s.courier.active ? 1 : 0), km: null, near: pickup && rp ? DZ.shared(Z, pickup, rp) / Math.max(1, Z.levels.length) : null, rating: r.rating, resp: resp[r.id] ? resp[r.id].pct : null, kpi: K.kpis(s.orders, { now, days: 30, courier: r.name }), vehicle: r.id === 'me' ? ((s.courier.vehicle || {}).type || '') : 'Motorbike', suspended: false }; });
}
function step(s, o, now, ev) {
  const cfg = cfgOf(s); let rk = AD.rankAuto(o, pool(s, o, now), cfg, { now, skip: ((o.offer && o.offer.tried) || []).map(t => t.id) });
  /* In the demo, when you are playing the courier you are the rider being tried out, so you are asked first. The live server never does this. */
  if (s.session && s.session.role === 'courier') { const i = rk.findIndex(x => x.id === 'me'); if (i > 0) rk = [rk[i], ...rk.slice(0, i), ...rk.slice(i + 1)]; }
  const r = AD.advance(o, rk, cfg, now, ev);
  if (!r.changed) return s;
  let n = patchOrder(s, o.id, x => ({ ...x, offer: r.offer, offerLog: [...(x.offerLog || []), ...r.events.map(e => ({ ts: now, what: AD.LOG[e.kind](e) }))] }));
  const off = r.events.find(e => e.kind === 'offer'); if (off && off.who.id === 'me') n = pushN(n, 'courier', { title: 'New delivery offer', body: `${o.kind === 'chef' ? (o.pickupName || 'Chef meal') : o.rest} · accept within ${cfg.secs} seconds`, icon: 'bike', screen: 'kdash' });
  return n;
}
export function install_dispatch() {
  A.autoOffer = {
    cfg: () => cfgOf(S), on: () => cfgOf(S).on,
    setCfg: c => { if (!allow('*') && !allow('orders')) return DENY; const r = AD.checkCfg(c); if (r.error) return { error: r.error };
      set(s => admLog({ ...s, admin: { ...s.admin, dispatch: r.cfg } }, 'dispatch.settings', 'auto-offer', (r.cfg.on ? 'on' : 'off') + ', ' + r.cfg.secs + 's, ' + r.cfg.maxOffers + ' riders'));
      if (live()) Promise.resolve(req('POST', '/admin/dispatch', { cfg: r.cfg }, 'admin')).catch(() => {}); return { ok: true }; },
    vehLimits: () => VH.limitsOf(S.admin.cfg),
    setVehLimits: l => { if (!allow('*') && !allow('orders')) return DENY; const r = VH.checkLimits(l); if (r.error) return { error: r.error };
      set(s => admLog({ ...s, admin: { ...s.admin, cfg: { ...s.admin.cfg, vehLimits: r.limits } } }, 'vehicle.limits', 'size limits', JSON.stringify(r.limits)));
      if (live()) Promise.resolve(req('POST', '/admin/vehicle-limits', { limits: r.limits }, 'admin')).catch(() => {}); return { ok: true }; },
    board: () => (S.dispatchBoard && srvOn()) ? S.dispatchBoard : S.orders.filter(o => !o.server && o.offer && ['offering', 'pool', 'escalated'].includes(o.offer.state)).map(o => ({ id: o.id, rest: o.rest, status: o.status, state: o.offer.state, to: o.offer.to, until: o.offer.until, n: o.offer.n, tried: o.offer.tried || [] })),
    responses: () => (srvOn() && S.dispatchResp) ? S.dispatchResp : AD.responseRates(S.orders),
    openPool: id => { if (!allow('*') && !allow('orders')) return DENY; const o = S.orders.find(x => x.id === id); if (!o) return { error: 'Order not found.' };
      if (o.server) return A.adm.orderAct(id, 'openpool'); set(s => patchOrder(s, id, x => ({ ...x, offer: { ...(x.offer || { tried: [], n: 0 }), state: 'pool', to: null, at: Date.now() }, offerLog: [...(x.offerLog || []), { ts: Date.now(), what: 'opened to every online rider by FoodVerse' }] }))); return { ok: true }; },
    reoffer: id => { if (!allow('*') && !allow('orders')) return DENY; const o = S.orders.find(x => x.id === id); if (!o) return { error: 'Order not found.' };
      if (o.server) return A.adm.orderAct(id, 'reoffer'); set(s => patchOrder(s, id, x => ({ ...x, offer: { state: 'idle', tried: [], n: 0 } }))); return { ok: true }; },
    /* Runs on the app's clock. Starts offers, times them out, and lets the simulated riders answer. */
    tick: () => { const now = Date.now(), c = cfgOf(S); if (!c.on) return; const fns = [];
      for (const o of S.orders) { if (o.server || !AD.needsRider(o)) continue;
        if (o.sched && now < o.sched - 45 * 60000) continue;
        if (AD.shouldStart(o, c, now) || AD.dueNow(o, now)) { fns.push(s => step(s, o, now, null)); continue; }
        const f = o.offer; if (f && f.state === 'offering' && f.to && now - f.at > 4000 && (f.to.id !== 'me' || S.session.role !== 'courier')) {
          if (f.n === 1 && (hash(o.id) % 2 === 0) && f.to.id !== 'me') fns.push(s => step(s, o, now, { kind: 'refuse', id: f.to.id }));
          else fns.push(s => patchOrder(s, o.id, x => ({ ...x, courier: { name: f.to.id === 'me' ? s.courier.name : f.to.name }, cstep: 1, auto: true, tAssign: now, offer: { ...f, state: 'taken', takenBy: f.to.id, to: null, takenAt: now } })));
        } else if (f && f.state === 'pool' && !o.courier && now - f.at > 5000 && S.session.role !== 'courier') fns.push(s => patchOrder(s, o.id, x => ({ ...x, courier: { name: SIM[0].name }, cstep: 1, auto: true, tAssign: now, offer: { ...f, state: 'taken', takenBy: 'sim1', takenAt: now } })));
      }
      if (fns.length) set(s => fns.reduce((t, f) => f(t), s)); },
  };
  { const aj = A.acceptJob; A.acceptJob = id => { const o = S.orders.find(x => x.id === id); if (o && !VH.canCarry((S.courier.vehicle || {}).type, VH.needOf(o))) return { error: VH.whyNot((S.courier.vehicle || {}).type, VH.needOf(o)) + ' Your vehicle is ' + ((S.courier.vehicle || {}).type || 'not set') + '.' }; if (o && o.mine !== undefined && !require_ok(o)) return { error: 'This delivery is being offered to another rider first.' };
    const r = aj(id); if (o && !o.server) set(s => patchOrder(s, id, x => x.courier && x.offer && x.offer.state !== 'taken' ? { ...x, offer: { ...x.offer, state: 'taken', takenBy: 'me', to: null, takenAt: Date.now() } } : x)); return r; }; }
  { const dj = A.declineJob; A.declineJob = id => { const o = S.orders.find(x => x.id === id); if (o && !o.server && o.offer && o.offer.state === 'offering' && o.offer.to && o.offer.to.id === 'me') { set(s => step(s, o, Date.now(), { kind: 'refuse', id: 'me' })); return { ok: true }; } return dj(id); }; }
  extraSync.push(async role => { if (role !== 'admin' || !live()) return; try { const r = await req('GET', '/admin/dispatch', null, 'admin'); if (r && r.cfg) set(s => ({ ...s, admin: { ...s.admin, dispatch: r.cfg }, dispatchBoard: r.board, dispatchResp: r.response })); } catch (e) { /* offline */ } });
}
const require_ok = o => { const on = cfgOf(S).on; return o.server ? (o.offer ? (o.offer.state === 'pool' || !!o.offer.mine) : true) : AD.visibleTo(o, 'me', Date.now(), on); };
