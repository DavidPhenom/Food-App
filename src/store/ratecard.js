import * as RC from '../data/ratecard';
import * as GEO from '../data/geo';
import { S, set } from './core';
import { admLog } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { srvOn, tokenOf, req, extraSync } from './server';

/* The courier rate card (see data/ratecard.js). In the demo the admin's versions live in the app's own state; with a server connected the server's card is the one that counts and is read back for every role. */
const live = role => srvOn() && !!tokenOf(role);
export const rateCards = s => (s.rateCardsLive && s.rateCardsLive.length ? s.rateCardsLive : (s.admin && s.admin.rateCards) || []);
export const cardNow = (s, at) => RC.cardOf(rateCards(s), at);
/* distance and delivery charge for an online chef job: the chef's kitchen point to the customer's address point; estimated when either is missing */
export const hireCharge = (s, chef, addr, ctx) => { const kp = GEO.kitchenPoint(chef && chef.kitchen), card = cardNow(s), p = addr ? GEO.pointOf(addr) : null, km = kp && p ? RC.roadKm(card, kp, p) : null, c = RC.customerCharge(card, km, ctx || { area: addr && addr.line }); return { ...c, card, approx: (p && !p.exact ? p.area : null) || (kp && !kp.exact ? 'the kitchen area' : null), dropGeo: p ? { lat: p.lat, lng: p.lng } : null }; };
extraSync.push(async role => { const tk = ['admin', 'customer', 'chef', 'courier'].find(r => role === r && live(r)); if (!tk) return; const r = await req('GET', '/rate-card', null, tk).catch(() => null); if (r && r.card) set(s => ({ ...s, rateCardsLive: r.history && r.history.length ? [...r.history].reverse() : [r.card] })); });
export function install_ratecard() {
  A.rateCard = {
    /* what a different address would cost for an existing online booking: the same maths the server runs */
    dropQuote: (id, addr) => { const b = S.bookings.find(x => x.id === id), chef = b && (S.chefs || []).find(c => c.id === b.chefId), kp = GEO.kitchenPoint(chef && chef.kitchen); if (!b || !addr) return { error: 'No booking.' };
      const card = cardNow(S, b.createdAt), pt = GEO.pointOf(addr), km = kp && pt ? RC.roadKm(card, kp, pt) : null, f = RC.customerCharge(card, km, { time: b.time, area: addr.line, portions: b.portions }), was = Number.isFinite(b.logisticsFixed) ? b.logisticsFixed : (b.price && b.price.logistics) || 0;
      return { km: f.km, estimated: f.estimated, amt: f.amt, parts: f.parts, was, delta: f.amt - was, geo: pt ? { lat: pt.lat, lng: pt.lng } : null, approx: (pt && !pt.exact ? pt.area : null) || (kp && !kp.exact ? 'the kitchen area' : null) }; },
    /* with a server, the exact charge (road distance, the server's own kitchen point); null in demo or on any failure, so the local estimate stands */
    liveQuote: args => live('customer') ? req('POST', '/delivery/quote', args, 'customer').catch(() => null) : Promise.resolve(null),
    now: () => cardNow(S), charge: (chef, addr, ctx) => hireCharge(S, chef, addr, ctx), history: () => [...rateCards(S)].reverse(),
    save: edit => {
      if (!allow('*')) return DENY; const list = rateCards(S), nx = RC.nextCard(list, edit || {}), bad = RC.checkCard(nx); if (bad.length) return { error: bad[0] };
      const apply = () => set(s => admLog({ ...s, admin: { ...s.admin, rateCards: [...((s.admin && s.admin.rateCards) || []), nx].slice(-50) } }, 'courier.ratecard', 'v' + nx.v, 'pay ₦' + nx.pay.base + ' + ₦' + nx.pay.perKm + '/km, min ₦' + nx.pay.minPay + '; customer ₦' + nx.customer.base + ' + ₦' + nx.customer.perKm + '/km'));
      /* With a server, the server decides: a lone admin saves at once, with a second admin on the team the change waits for that admin's approval and nothing changes here until it is approved. */
      if (live('admin')) return Promise.resolve(req('POST', '/admin/rate-card', edit, 'admin')).then(r => { if (r && r.pending) return { ok: true, pending: true, approvalId: r.approvalId }; if (r && r.card) { set(s => ({ ...s, rateCardsLive: [...(s.rateCardsLive || []), r.card] })); apply(); return { ok: true, v: r.card.v }; } apply(); return { ok: true, v: nx.v }; }).catch(e => ({ error: e.message || 'The server refused this change.' }));
      apply(); return { ok: true, v: nx.v };
    },
  };
}
