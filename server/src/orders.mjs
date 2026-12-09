import { kobo, r2, addM, subM, sameM, ltM, parseMoney } from '../../src/data/money.js';
import { uid, isStr, bad, forbid, notFound, conflict, safeEq } from './util.mjs';
import * as TR from '../../src/data/trace.js';
import * as SC from '../../src/data/sched.js';
import * as DN from '../../src/data/dine.js';
import * as CP from '../../src/data/courierpay.js';
import * as RC from '../../src/data/ratecard.js';
import * as AD from '../../src/data/autodispatch.js';
import * as K from '../../src/data/courierkpi.js';
import * as GEO from '../../src/data/geo.js';
import * as DZ from '../../src/data/dispatchzones.js';
import * as VH from '../../src/data/vehicle.js';

/* Food orders held on the server. The money moves through the same ledger as contracts: the customer's payment is held,
   then released to the restaurant, the courier and FoodVerse only when the courier enters the customer's delivery code.
   A declined or cancelled order refunds everything. Prices come from the customer's app: the server checks the arithmetic
   and the split but does not yet hold the restaurants' menus, so it cannot check a dish price against a menu. */
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);

/* The restaurant publishes its dishes and extras; the server then checks every item's price against them. */
export function setMenu(d, actor, b, now) {
  const rid = actor.role === 'admin' ? b.rest : actor.role === 'restaurant' ? actor.pid : null;
  if (!rid || !isStr(rid, 2, 40)) throw forbid('Only the restaurant, or an admin for it, can publish its menu.');
  if (b.dishes === null && actor.role === 'admin') { if (d.menus) delete d.menus[rid]; return { removed: true }; }
  if (!Array.isArray(b.dishes) || b.dishes.length > 400) throw bad('A menu has up to 400 dishes.');
  const dishes = b.dishes.map(x => { if (!isStr(x.id, 1, 40) || !isStr(x.name, 1, 80) || !int(x.price, 0, 500000)) throw bad('A dish is not valid.'); return { id: x.id, name: x.name, price: x.price, on: !!x.on, ...(Array.isArray(x.branches) && x.branches.length ? { branches: x.branches.filter(v => isStr(v, 1, 60)).slice(0, 30) } : {}) }; });
  const extras = (Array.isArray(b.extras) ? b.extras : []).slice(0, 40).map(e => { if (!Array.isArray(e) || !isStr(e[0], 1, 40) || !int(e[1], 0, 50000)) throw bad('An extra is not valid.'); return [e[0], e[1]]; });
  const m = b.meta && typeof b.meta === 'object' ? { name: clip(b.meta.name, 80), area: clip(b.meta.area, 60), cuisine: clip(b.meta.cuisine, 80) } : ((d.menus || {})[rid] || {}).meta || null;
  d.menus = d.menus || {}; d.menus[rid] = { dishes, extras, ts: now, by: actor.email, ...(m && m.name ? { meta: m } : {}) }; return { dishes: dishes.length, extras: extras.length };
}
/* Food promo codes (set by admins) and offers (set by admins and by the restaurant) so the server can work out the discount itself. */
const cleanOffer = o => ({ id: clip(o.id, 40), name: clip(o.name, 80), by: clip(o.by, 40), target: o.target ? clip(o.target, 40) : null, pct: int(o.pct, 0, 100) ? o.pct : 0, cap: int(o.cap, 0, 10_000_000) ? o.cap : 0, min: int(o.min, 0, 10_000_000) ? o.min : 0, newOnly: !!o.newOnly, on: !!o.on, startsAt: Number.isFinite(o.startsAt) ? o.startsAt : null, endsAt: Number.isFinite(o.endsAt) ? o.endsAt : null });
export function setPricing(d, actor, b, now) {
  const f = d.fpricing = d.fpricing || { promos: [], admin: [], rest: {} };
  if (actor.role === 'admin' && isStr(b.rest, 2, 40)) {
    if (!Array.isArray(b.offers)) throw bad('Send the offers.'); f.rest[b.rest] = b.offers.filter(o => o.by !== 'admin' && (!o.target || o.target === b.rest)).slice(0, 100).map(cleanOffer);
  } else if (actor.role === 'admin') {
    if (Array.isArray(b.promos)) { if (b.promos.length > 200) throw bad('Too many promo codes.'); f.promos = b.promos.map(p => { if (!/^[A-Z0-9]{3,20}$/.test(p.code || '')) throw bad('A promo code is not valid.'); return { code: p.code, type: p.type === 'pct' ? 'pct' : 'flat', value: int(p.value, 0, 10_000_000) ? p.value : 0, cap: int(p.cap, 0, 10_000_000) ? p.cap : 0, min: int(p.min, 0, 10_000_000) ? p.min : 0, maxUses: int(p.maxUses, 0, 10_000_000) ? p.maxUses : 0, perPerson: int(p.perPerson, 0, 1000) ? p.perPerson : 0, unlimited: !!p.unlimited, newOnly: !!p.newOnly, on: !!p.on, scope: ['food', 'all'].includes(p.scope) ? p.scope : 'food' }; }); }
    if (Array.isArray(b.offers)) f.admin = b.offers.filter(o => o.by === 'admin' && (o.scope || 'food') === 'food').slice(0, 100).map(cleanOffer);
  } else if (actor.role === 'restaurant') {
    if (!Array.isArray(b.offers)) throw bad('Send your offers.'); f.rest[actor.pid] = b.offers.filter(o => o.by !== 'admin' && (!o.target || o.target === actor.pid)).slice(0, 100).map(cleanOffer);
  } else throw forbid('Only admins and the restaurant set food prices.');
  return { promos: f.promos.length, admin: f.admin.length, rest: Object.fromEntries(Object.entries(f.rest).map(([k, v]) => [k, v.length])) };
}
const discountsOf = (d, rest, sub, code, custId, now) => {
  const f = d.fpricing || { promos: [], admin: [], rest: {} }, c = String(code || '').trim().toUpperCase();
  const pr = c ? f.promos.find(x => x.on && x.code === c && ['food', 'all'].includes(x.scope)) : null;
  const isNew = !(d.orders || []).some(o => o.custId === custId && !['expired', 'cancelled'].includes(o.status)) && !(d.contracts || []).some(x => x.customerId === custId);
  const used = pr ? (d.orders || []).filter(o => o.promoCode === pr.code && !['expired', 'cancelled', 'declined'].includes(o.status)) : [];
  const why = !pr ? null : sub < pr.min ? `${pr.code} needs ₦${pr.min.toLocaleString('en-NG')} or more.` : pr.newOnly && !isNew ? `${pr.code} is for a first order only.` : pr.maxUses && used.length >= pr.maxUses ? `${pr.code} has reached its limit.` : (pr.unlimited ? 0 : Math.max(1, pr.perPerson || 1)) && used.filter(o => o.custId === custId).length >= (pr.unlimited ? 0 : Math.max(1, pr.perPerson || 1)) ? `You have already used ${pr.code} the most times it allows.` : null;
  const disc = pr && !why ? (pr.type === 'pct' ? Math.min(pr.cap || Infinity, r2(sub * pr.value / 100)) : pr.value) : 0;
  let offerSum = 0, restSum = 0;
  for (const o of [...f.admin, ...(f.rest[rest] || [])]) { if (!o.on || (o.startsAt && o.startsAt > now) || (o.endsAt && o.endsAt <= now) || (o.target && o.target !== rest) || (o.newOnly && !isNew) || sub < (o.min || 0)) continue;
    const amt = Math.min(o.cap || Infinity, r2(sub * o.pct / 100)); if (amt <= 0) continue; offerSum += amt; if (o.by !== 'admin') restSum += amt; }
  const offerDisc = Math.min(sub, offerSum), restDisc = Math.min(restSum, offerDisc), promoDisc = Math.min(disc, Math.max(0, sub - offerDisc));
  return { restaurant: restDisc, platform: promoDisc + offerDisc - restDisc, code: promoDisc > 0 ? pr.code : null, why };
};
const extraName = e => (typeof e === 'string' ? e : e && e.name) || '';
/* Platform operating hours (Lagos clock, UTC+1 all year) and a scheduled maintenance window. Returns the message customers see, or ''. */
const hmOf = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export const orderingBlock = (r, now) => { r = r || {}; const w = r.maintWindow; if (w && Number(w.from) && Number(w.to) && now >= w.from && now < w.to) return String(w.msg || 'Ordering is paused for scheduled maintenance. Please try again later.');
  const h = r.operatingHours; if (h && h.on) { const a = hmOf(h.open), b = hmOf(h.close), t = new Date(now + 3600000), n = t.getUTCHours() * 60 + t.getUTCMinutes(); if (a != null && b != null && a !== b) { const open = a < b ? n >= a && n < b : n >= a || n < b; if (!open) return String(h.msg || `We take orders from ${h.open} to ${h.close} (Lagos time).`); } } return ''; };
export function place(d, actor, b, now) {
  const pickup = b.mode === 'pickup', dine = b.mode === 'dinein'; if (b.mode != null && !['delivery', 'pickup', 'dinein'].includes(b.mode)) throw bad('Choose delivery, pickup or dine in.');
  let sched = null, bookAt = null, party = 0;
  if (dine) {
    syncBookings(d, now); party = Number(b.party); bookAt = Number(b.at); const rv = ((((d.restState || {})[b.rest] || {}).v) || {}), cfg = DN.cfgOf(rv.dine), hrs = rv.hours;
    if (DN.blocked(d.bookings, actor.sub, now)) throw conflict('Table bookings are paused for this account after missed bookings.');
    const why0 = SC.schedProblem(bookAt, now, hrs, ts => orderingBlock(d.platformRules, ts)) || DN.problem(cfg, d.bookings, party, bookAt); if (why0) throw conflict(why0);
    sched = Number(b.sched || bookAt); if (sched < bookAt - 30 * 60000 || sched > bookAt + 60 * 60000) throw bad('Food can be ready from 30 minutes before you arrive to 1 hour after.');
    const why1 = SC.schedProblem(sched, now, hrs, ts => orderingBlock(d.platformRules, ts)); if (why1) throw conflict(why1);
  } else
if (b.sched != null && b.sched !== '' && b.sched !== 0) { sched = Number(b.sched); const hrs = ((((d.restState || {})[b.rest] || {}).v) || {}).hours, why = SC.schedProblem(sched, now, hrs, ts => orderingBlock(d.platformRules, ts)); if (why) throw conflict(why); }
  else { const blk = orderingBlock(d.platformRules, now); if (blk) throw conflict(blk); }
  if (!isStr(b.rest, 2, 40) || !(d.menus || {})[b.rest]) throw conflict('This restaurant has not published its menu to the server yet.');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 40) throw bad('An order needs 1 to 40 items.');
  const items = b.items.map(i => { if (!isStr(i.name, 1, 80) || !int(i.q, 1, 50) || !int(i.price, 0, 500000)) throw bad('An item is not valid.'); return { id: clip(i.id, 40), name: i.name, q: i.q, price: i.price, note: clip(i.note, 200), extras: Array.isArray(i.extras) ? i.extras.slice(0, 8).map(e => clip(e, 40)) : [] }; });
  const menu = (d.menus || {})[b.rest]; if (!menu) throw conflict('The restaurant has not published its menu to the server yet.');
  /* Branches: a dish limited to some branches can only be ordered from one of them, and the branch must be open. */
  const reg = ((d.branches || {})[b.rest] || []), limited = items.map(i => menu.dishes.find(x => x.id === i.id)).filter(x => x && x.branches && x.branches.length);
  let branch = null;
  if (reg.length) {
    const open = reg.filter(x => (x.status || 'active') === 'active'), sells = x => limited.every(dd => dd.branches.includes(x.id));
    if (b.branch) { const bb = reg.find(x => x.id === b.branch); if (!bb) throw conflict('That branch does not exist.'); if ((bb.status || 'active') !== 'active') throw conflict('That branch is not taking orders right now.'); if (!sells(bb)) throw conflict('That branch does not sell: ' + limited.filter(dd => !dd.branches.includes(bb.id)).map(dd => dd.name).join(', ') + '.'); branch = bb.id; }
    else if (limited.length) { const fit = open.find(sells); if (!fit) throw conflict('No single open branch sells everything in this order: ' + limited.map(dd => dd.name).join(', ') + '. Order them separately.'); branch = fit.id; }
  }
  for (const i of items) { const dish = menu.dishes.find(x => x.id === i.id); if (!dish) throw bad(`"${i.name}" is not on the restaurant's menu.`); if (!dish.on) throw conflict(`"${dish.name}" is not available right now.`);
    const ex = i.extras.reduce((t, e) => { const m = menu.extras.find(x => x[0] === e); if (!m) throw bad(`Unknown extra "${e}".`); return t + m[1]; }, 0); if (i.price !== dish.price + ex) throw bad(`The price of "${dish.name}" is not the menu price (it is now ₦${(dish.price + ex).toLocaleString('en-NG')}).`); }
  const sub = items.reduce((t, i) => t + i.q * i.price, 0), fee = b.fee, tip = b.tip || 0, disc = b.disc || 0, promoDisc = b.promoDisc || 0, pack = b.pack || 0, peak = b.peak || 0;
  if (![fee, tip, disc, promoDisc, pack, peak].every(v => int(v, 0, 2000000))) throw bad('A money amount is not valid.');
  if (pack > 20000 || peak > 20000) throw bad('The packing or peak-hour fee is out of range.'); if (peak && (pickup || dine)) throw bad('A peak-hour fee applies to delivery only.');
  if (sub !== b.sub) throw bad('The items do not add up to the subtotal.');
  if ((pickup || dine) && (fee || tip || Number(b.courierFee))) throw bad(dine ? 'A dine-in order has no delivery fee, tip or courier.' : 'A pickup order has no delivery fee, tip or courier.');
  if (fee > (d.config.maxFoodFee == null ? 5000 : d.config.maxFoodFee) || tip > 20000) throw bad('The delivery fee or tip is out of range.');
  const dx = discountsOf(d, b.rest, sub, b.promo, actor.sub, now);
  if (disc !== dx.restaurant || promoDisc !== dx.platform) throw conflict(`The discount on this order does not match the current offers and codes (the server works out ₦${(dx.restaurant + dx.platform).toLocaleString('en-NG')}).${dx.why ? ' ' + dx.why : ''}`);
  if (disc + promoDisc > Math.round(sub * (d.config.maxFoodDiscountPct == null ? 60 : d.config.maxFoodDiscountPct) / 100)) throw bad('That discount is larger than the limit.');
  const total = sub + fee + pack + peak + tip - disc - promoDisc; if (total < 100) throw bad('That total is too small.');
  const courierFee = Math.min(int(b.courierFee, 0, 2000000) ? b.courierFee : 0, fee + tip), pct = d.config.foodFeePct == null ? 10 : d.config.foodFeePct;
  const commission = r2(sub * pct / 100), restaurant = subM(subM(sub + pack, disc), commission), platform = subM(subM(total, restaurant), courierFee);
  if (restaurant < 0 || platform < 0) throw bad('That order does not split cleanly.');
  d.orders = d.orders || [];
  let id = b.id; if (!/^FV-\d{4,9}$/.test(id || '') || d.orders.some(o => o.id === id)) id = 'FV-' + (100000 + d.orders.length + 1 + Math.floor(Math.random() * 800000));
  const o = { id, kind: 'food', vehicleNeed: VH.suggestNeed(VH.unitsOf(items), VH.limitsOf(d.config)), vehicleBy: 'auto', ...(branch ? { branch } : {}), mode: pickup ? 'pickup' : dine ? 'dinein' : 'delivery', ...(dine ? { party, at: bookAt } : {}), ...(sched ? { sched } : {}), custId: actor.sub, custEmail: actor.email, rest: b.rest, items, sub, fee, pack, peak, tip, disc, promoDisc, total, courierFee, split: { restaurant, courier: courierFee, platform }, pin: String(1000 + Math.floor(Math.random() * 9000)), cpin: String(1000 + Math.floor(Math.random() * 9000)),
    promoCode: dx.code, status: 'unpaid', pay: { status: 'pending', reference: 'FO-' + uid('', 6) }, cstep: 0, courier: null, ts: now, log: [{ ts: now, what: 'placed', by: actor.role }],
    snap: { cust: clip(b.cust, 40), allergy: b.allergy ? clip(b.allergy, 200) : null, drop: pickup ? 'Pickup at the restaurant' : dine ? `Dine in, table for ${party}` : clip(b.drop, 200), dropArea: clip(b.dropArea, 120), dropNote: clip(b.dropNote, 200), dist: Number(b.dist) > 0 && Number(b.dist) < 100 ? Number(b.dist) : 4, promo: b.promo ? clip(b.promo, 20) : null, when: clip(b.when, 20) } };
  d.orders.unshift(o); if (d.orders.length > 3000) d.orders.length = 3000;
  if (dine) { d.bookings = d.bookings || []; const cfg2 = DN.cfgOf((((d.restState || {})[b.rest] || {}).v || {}).dine), tb = DN.assign(d.bookings, bookAt, cfg2, party), bk = { id: 'BK-' + uid('', 6), rest: b.rest, custId: actor.sub, custEmail: actor.email, name: clip(b.cust, 40), party, at: bookAt, status: 'booked', orderId: o.id, pin: o.pin, ts: now, ...(tb && tb.id ? { table: tb.id, tableName: tb.name, branch: tb.branch } : {}) }; d.bookings.unshift(bk); o.booking = bk.id; }
  return o;
}
/* The customer's payment cleared: now the money is held and the restaurant can see the order. */
import * as WL from './wallet.mjs';
import * as RS from './rshifts.mjs';
export function markPaid(d, o, now) { if (o.pay.status === 'paid') return false; o.pay = { ...o.pay, status: 'paid', paidAt: now }; o.charge = o.pay.reference; o.status = 'new'; o.log.push({ ts: now, what: 'paid', by: 'system' });
  d.ledger.push({ id: uid('L'), ts: now, contractId: o.id, type: 'deposit', amount: o.total, from: 'customer', to: 'escrow', why: 'payment cleared' }); return true; }
export function expireUnpaid(d, now, ms = 30 * 60000) { let n = 0; for (const o of d.orders || []) if (o.status === 'unpaid' && now - o.ts > ms) { o.status = 'expired'; o.log.push({ ts: now, what: 'payment window closed', by: 'system' }); n++; } return n; }
const refund = (d, o, now, why) => { if (o.payGroup) { for (const p of o.payGroup.parts) WL.credit(d, p.uid, 'refund', p.amt, o.id, 'Refund: ' + why, now); if (o.payGroup.tip) WL.credit(d, o.payGroup.tipBy, 'refund', o.payGroup.tip, o.id, 'Refund: ' + why, now); return; } if (o.payWallet) { WL.credit(d, o.custId, 'refund', o.total, o.id, 'Refund: ' + why, now); return; } d.ledger.push({ id: uid('L'), ts: now, contractId: o.id, type: 'refund', amount: o.total, from: 'escrow', to: 'customer', why }); d.outbox.push({ id: uid('O'), kind: 'refund', contractId: o.id, amount: o.total, reference: o.id + ':refund', charge: o.charge || null, status: 'pending', attempts: 0, ts: now }); };
/* Pays out a delivered order. The courier's money is three ledger lines (delivery pay, tip, bonus) so each can be shown and traced. Bonus is paid by FoodVerse, not taken from the customer's money. */
/* Weekly target: when a rider's finished deliveries in the window reach a tier, FoodVerse pays that tier's bonus once, and it shows on the order's earnings. */
const incentive = (d, o, now) => { const card = RC.cardOf((d.config || {}).rateCards, now);  if (!o.courier || !((card.incentives || {}).weekly || {}).on) return;
  const w = RC.windowOf(card, now), n = (d.orders || []).filter(x => x.id === o.id || (x.status === 'delivered' && x.courier && x.courier.id === o.courier.id && ((x.earn && x.earn.at) || x.tDone || x.ts || 0) >= w.from && ((x.earn && x.earn.at) || x.tDone || x.ts || 0) < w.to)).filter(x => x.courier && x.courier.id === o.courier.id).length; d.incentives = d.incentives || {};
  for (const t of RC.incentiveTiers(card, n)) { const key = o.courier.id + '|' + w.k + '|' + t.deliveries; if (d.incentives[key]) continue; d.incentives[key] = { ts: now, amount: t.bonus, order: o.id };
    const to = 'provider:' + (o.courier.fleet || o.courier.pid), why = 'Weekly target: ' + t.deliveries + ' deliveries'; d.ledger.push({ id: uid('L'), ts: now, contractId: o.id, type: 'release', amount: t.bonus, from: 'platform', to, part: 'bonus', why });
    if (o.earn) o.earn = { ...o.earn, parts: [...(o.earn.parts || []), { k: 'incentive', label: why, amt: t.bonus }], bonus: (o.earn.bonus || 0) + t.bonus, total: (o.earn.total || 0) + t.bonus }; } };
const settle = (d, o, now) => { settleCore(d, o, now); incentive(d, o, now); };
const settleCore = (d, o, now) => { const e = (type, amount, to, extra = {}) => { if (amount > 0) d.ledger.push({ id: uid('L'), ts: now, contractId: o.id, type, amount, from: extra.from || 'escrow', to, why: extra.why || 'delivered with the right code', ...(extra.part ? { part: extra.part } : {}) }); };
  if (o.kind === 'chef') { /* The customer's delivery charge sits in the contract. The rider is paid what the rate card quoted when the job was called: the charge first, then a capped FoodVerse top-up if the quote is more than the charge. Anything left of the charge is delivery margin. Bonuses (peak, waiting, milestone) are FoodVerse's. */
    const c = (d.contracts || []).find(x => x.id === o.bookingId);
    if (o.courier && c && !o.paidFromContract && o.quote) {
      const card = RC.cardOf((d.config || {}).rateCards, o.ts), charge = Math.max(0, Math.min(c.price.logistics || 0, c.escrow.held)), to = 'provider:' + (o.courier.fleet || o.courier.pid),
        nth = (d.orders || []).filter(x => x.status === 'delivered' && x.courier && x.courier.id === o.courier.id && x.id !== o.id).length + 1,
        earn = CP.earnOf({ ...o, courierFee: o.quote.total }, (d.config || {}).courierPay, nth), sp = RC.settleSplit(card, charge, earn.pay), L = (amt, extra) => { if (amt > 0) d.ledger.push({ id: uid('L'), ts: now, type: 'release', amount: amt, to, ...extra }); };
      c.escrow = { ...c.escrow, held: c.escrow.held - charge, courier: (c.escrow.courier || 0) + charge }; c.deliveryMargin = sp.margin; o.paidFromContract = true;
      L(sp.fromCustomer, { contractId: c.id, from: 'escrow', part: 'pay', why: 'delivery pay from the customer\'s delivery charge for ' + o.id });
      if (sp.margin > 0) d.ledger.push({ id: uid('L'), ts: now, contractId: c.id, type: 'fee', amount: sp.margin, from: 'escrow', to: 'platform', why: 'delivery margin on ' + o.id });
      L(sp.subsidy, { contractId: o.id, from: 'platform', part: 'pay', why: 'FoodVerse top-up so the rider gets the quoted pay on ' + o.id });
      /* Waiting at the kitchen is the chef's cost, never FoodVerse's: it comes out of the chef's fee, capped at what the chef would earn. */
      let room = Math.max(0, c.price.chefFee - (c.waitCharge || 0)); const parts = earn.parts.map(p => { if (p.by !== 'kitchen') return p; const amt = Math.min(p.amt, room); room -= amt; return { ...p, amt }; }).filter(p => p.amt > 0), waitAmt = parts.filter(p => p.by === 'kitchen').reduce((s, p) => s + p.amt, 0);
      if (waitAmt > 0) { c.waitCharge = (c.waitCharge || 0) + waitAmt; c.escrow = { ...c.escrow, held: c.escrow.held - waitAmt, courier: (c.escrow.courier || 0) + waitAmt }; }
      for (const p of parts) L(p.amt, p.by === 'kitchen' ? { contractId: c.id, from: 'escrow', part: 'bonus', why: p.label + ' (taken from the chef\'s fee)' } : { contractId: o.id, from: 'platform', part: 'bonus', why: p.label });
      earn.parts = parts; earn.bonus = parts.reduce((s, p) => s + p.amt, 0);
      o.earn = { pay: sp.courier, tip: 0, bonus: earn.bonus, parts: earn.parts, total: sp.courier + earn.bonus, at: now, rate: { v: o.quote.v, km: o.quote.km, estimated: o.quote.estimated, lines: o.quote.parts, fromCustomer: sp.fromCustomer, subsidy: sp.subsidy, margin: sp.margin } };
    }
    return; }
  const pre = o.courier ? CP.earnOf({ ...o, courierFee: o.split.courier }, (d.config || {}).courierPay, 1) : null, waitCap = pre ? Math.min(pre.kitchen || 0, o.split.restaurant) : 0; /* waiting at the kitchen comes out of the restaurant's payout, never FoodVerse's */
  let vcut = 0;
  e('release', o.split.restaurant - waitCap, 'provider:' + o.rest);
  if (o.courier) { const to = 'provider:' + (o.courier.fleet || o.courier.pid), nth = (d.orders || []).filter(x => x.status === 'delivered' && x.courier && x.courier.id === o.courier.id && x.id !== o.id).length + 1;
    o.earn = CP.earnOf({ ...o, courierFee: o.split.courier }, (d.config || {}).courierPay, nth); o.earn.at = now; vcut = 0; { const r = RC.earnWithVehicle(o.earn, o.vehPay); o.earn = r.earn; vcut = r.cut; }
    e('release', o.earn.pay, to, { part: 'pay' }); e('release', o.earn.tip, to, { part: 'tip', why: 'tip from the customer' });
    { let room = waitCap; o.earn.parts = o.earn.parts.map(p => { if (p.by !== 'kitchen') return p; const amt = Math.min(p.amt, room); room -= amt; return { ...p, amt }; }).filter(p => p.amt > 0); o.earn.bonus = o.earn.parts.reduce((s, p) => s + p.amt, 0); o.earn.kitchen = o.earn.parts.filter(p => p.by === 'kitchen').reduce((s, p) => s + p.amt, 0); o.earn.total = o.earn.pay + o.earn.tip + o.earn.bonus; }
    o.earn.parts.forEach(p => e('release', p.amt, to, p.by === 'kitchen' ? { part: 'bonus', from: 'escrow', why: p.label + ' (taken from the restaurant\'s payout)' } : { part: 'bonus', from: 'platform', why: p.label })); }
  e('fee', o.split.platform + vcut, 'platform'); };

/* A chef's sealed meal needs a courier. This makes the delivery job from the contract: the chef's kitchen is the pickup, the customer's saved address the drop. The chef never sees the drop address or the delivery code. Courier pay is the delivery charge the customer already paid inside the contract. */
/* Notices to the chef about their sealed meal. They go out as web push, so they reach a chef whose app is closed, if the chef has allowed notifications on that device. */
export function chefTells(d, o, what) {
  if (!o || o.kind !== 'chef') return []; const u = (d.users || []).find(x => x.providerId === String(o.rest).slice(5) && !x.disabled); if (!u) return [];
  const who = o.courier ? o.courier.name : 'A courier', T = { claim: ['Courier accepted', `${who} is coming to collect the sealed meal. Open the app for the collection code.`], pickedup: ['Meal collected', `${who} collected the meal and is on the way to the customer.`], delivered: ['Meal delivered', 'The courier handed the meal over with the right code. The customer confirms next.'], nocourier: ['No courier yet', 'Nobody has taken your sealed meal. Open the app to call a courier again.'] }[what];
  return T ? [{ user: u.id, title: T[0], body: T[1], tag: 'chef-' + o.id }] : [];
}
function chefQuote(d, c, now, kitchen) {
  const card = RC.cardOf((d.config || {}).rateCards, now), charge = Math.max(0, Math.round(((c.price || {}).logistics) || 0)),
    rk = c.routed && Number.isFinite(c.dropKm) ? c.dropKm : RC.roadKm(card, kitchen, c.dropGeo), km = rk != null ? rk : (Number.isFinite(c.dropKm) ? c.dropKm : NaN), q = RC.quote(card, km, { time: c.time, area: c.drop, portions: c.portions }, Number.isFinite(kitchen.pickKm) ? kitchen.pickKm : null), room = charge + Math.max(0, card.subsidyCap || 0);
  if (q.total > room) { q.parts.push({ k: 'limit', label: 'Limited to what this job can fund', amt: room - q.total }); q.total = room; }
  Object.defineProperty(q, 'meta', { value: { room, ctx: { time: c.time, area: c.drop, portions: c.portions }, km: Number.isFinite(km) ? km : NaN }, enumerable: false }); return q;
}
/* The customer moved the drop. An open job that no rider has picked up yet takes the new distance and pay. */
export function requoteChef(d, c, now) {
  const o = (d.orders || []).find(x => x.kind === 'chef' && x.bookingId === c.id && !['delivered', 'cancelled', 'failed', 'pickedup'].includes(x.status)); if (!o) return null;
  const q = chefQuote(d, c, now, c.pickup || {}), was = o.courierFee;
  o.quote = q; o.fee = q.total; o.courierFee = q.total; o.split = { restaurant: 0, courier: q.total, platform: 0 };
  o.snap = { ...o.snap, drop: String(c.drop || o.snap.drop).slice(0, 200), dropArea: String(c.drop || '').split(',').slice(0, 2).join(',').slice(0, 120), dist: q.km, distEstimated: q.estimated };
  o.log.push({ ts: now, what: 'customer changed the drop address: ' + q.km + ' km, courier pay ₦' + q.total + (was !== q.total ? ' (was ₦' + was + ')' : ''), by: 'customer' }); o.ts = now; return o;
}
export function chefDelivery(d, c, now, kitchen = {}) {
  d.orders = d.orders || [];
  const old = d.orders.find(o => o.kind === 'chef' && o.bookingId === c.id && !['delivered', 'cancelled', 'failed'].includes(o.status)); if (old) return old;
  const n = d.orders.filter(o => o.kind === 'chef' && o.bookingId === c.id).length, q = chefQuote(d, c, now, kitchen);
  const fee = q.total;
  const o = { id: 'FV-C' + c.id.replace(/\D/g, '') + (n ? '-' + (n + 1) : ''), kind: 'chef', mode: 'delivery', vehicleNeed: VH.isNeed(c.vehicleNeed) ? c.vehicleNeed : VH.suggestNeed(c.portions || 1, VH.limitsOf(d.config)), vehicleBy: VH.isNeed(c.vehicleNeed) ? 'chef' : 'auto', bookingId: c.id, rest: 'chef:' + (c.chefId || c.providerId), custId: c.customerId, items: [{ name: 'Chef-cooked meal x' + (c.portions || 1), q: 1, price: 0 }], sub: 0, fee, tip: 0, disc: 0, total: 0, courierFee: fee, quote: q, split: { restaurant: 0, courier: fee, platform: 0 },
    pin: String(1000 + Math.floor(Math.random() * 9000)), cpin: String(1000 + Math.floor(Math.random() * 9000)), status: 'ready', readyAt: now, pay: { status: 'paid', paidAt: now, reference: c.id }, noExpire: true, cstep: 0, courier: null, ts: now, log: [{ ts: now, what: 'sealed meal ready, courier requested', by: 'chef' }],
    snap: { cust: c.alias || 'Customer', allergy: ((c.rules || {}).allergens || []).join(', ') || null, drop: String(c.drop || 'Address not supplied. Ask the customer in the app.').slice(0, 200), dropArea: String(c.drop || '').split(',').slice(0, 2).join(',').slice(0, 120), dropNote: c.recipient && c.recipient.name ? 'Deliver to ' + c.recipient.name + (c.recipient.phone ? ', ' + c.recipient.phone : '') : '', dist: q.km, distEstimated: q.estimated, pickup: kitchen.where || '', pickupName: kitchen.name || 'Chef kitchen' } };
  if (Number.isFinite(kitchen.lat) && Number.isFinite(kitchen.lng)) o.kitchen = { lat: kitchen.lat, lng: kitchen.lng }; o.qmeta = q.meta; o.qAt = now;
  d.orders.unshift(o); return o;
}
/* When the rider takes a chef's meal, their vehicle and (if they share where they are) the empty trip to the kitchen are priced in, within what the job can fund. */
export function addPickupLeg(d, o, here, now, routedKm, vehicle) {
  if (!o || o.kind !== 'chef' || !o.qmeta || o.pickLegDone) return false;
  const card = RC.cardOf((d.config || {}).rateCards, o.qAt || now), okHere = here && Number.isFinite(Number(here.lat)) && Number.isFinite(Number(here.lng)) && Math.abs(here.lat) <= 90 && Math.abs(here.lng) <= 180 && o.kitchen;
  const pk = !okHere ? null : Number.isFinite(routedKm) ? routedKm : RC.roadKm(card, { lat: Number(here.lat), lng: Number(here.lng) }, o.kitchen);
  let q = RC.quote(card, o.qmeta.km, o.qmeta.ctx, pk); q = RC.withVehicle(card, q, vehicle); const room = o.qmeta.room; if (q.total > room) { q.parts.push({ k: 'limit', label: 'Limited to what this job can fund', amt: room - q.total }); q.total = room; }
  o.pickLegDone = true; if (q.total === o.courierFee) return false; const was = o.courierFee; o.quote = q; o.fee = q.total; o.courierFee = q.total; o.split = { restaurant: 0, courier: q.total, platform: 0 };
  o.log.push({ ts: now, what: [pk != null ? 'rider ' + pk + ' km from the kitchen' : '', vehicle || ''].filter(Boolean).join(', ') + ': pay ₦' + was + ' to ₦' + q.total, by: 'system' }); return true;
}

const FAIL_KINDS = { no_answer: 'Customer did not answer', wrong_address: 'Address could not be found', refused: 'Customer refused the order', unsafe: 'Unsafe to deliver', no_access: 'Could not get access to the building', other: 'Another reason' };
/* One transition. Returns { o, tell: [{ who, title, body }] } so the caller can push after saving. */
export function act(d, actor, id, action, body, now) {
  const o = (d.orders || []).find(x => x.id === id); if (!o) throw notFound('No such order.');
  const isAdm = actor.role === 'admin', isRest = (actor.role === 'restaurant' && actor.pid === o.rest) || isAdm, isCust = actor.role === 'customer' && actor.sub === o.custId, isCour = actor.role === 'courier' && o.courier && o.courier.id === actor.sub;
  const log = what => o.log.push({ ts: now, what: isAdm && !/cancel/.test(what) ? what + ' (by an admin for the restaurant)' : what, by: actor.role, ...(isAdm ? { admin: actor.email } : {}) }), tell = [];
  if (o.status === 'unpaid') { if (action === 'cancel' && isCust) { o.status = 'cancelled'; log('cancelled before paying'); return { o, tell }; } throw conflict('The payment for this order has not cleared yet.'); }
  switch (action) {
    case 'accept': if (!isRest) throw forbid('Only the restaurant can accept.'); if (o.status !== 'new') throw conflict('This order is not waiting for a decision.');
      { const mins = int(body.mins, 1, 180) ? body.mins : 20; o.status = 'prep'; o.tPrep = now; o.readyAt = o.sched ? Math.max(now + mins * 60000, o.sched) : now + mins * 60000; o.prepMins = mins; { const rv = (((d.restState || {})[o.rest] || {}).v) || {}, tr = TR.pickLots(rv.lots || [], o.items, rv.recipes || {}, now); if (tr.length) o.trace = tr; } log('accepted'); tell.push({ user: o.custId, title: 'Order accepted', body: `${o.id} is being prepared` }, { role: 'courier', title: 'New delivery request', body: `${o.rest} · ₦${o.courierFee.toLocaleString('en-NG')}` }); } break;
    case 'vehicle': { const isChef = actor.role === 'chef' && o.rest === 'chef:' + actor.pid; if (!isRest && !isChef) throw forbid('Only the kitchen, the chef or FoodVerse can set the vehicle.'); if (!VH.isNeed(body.need)) throw bad('Choose Any, Motorbike, Tricycle or Car.');
      if (o.courier) throw conflict('A courier has already taken this delivery.'); if (!['new', 'prep', 'ready'].includes(o.status)) throw conflict('This order is closed.'); if (o.mode === 'pickup' || o.mode === 'dinein') throw conflict('This order has no delivery.');
      const was = VH.needOf(o); o.vehicleNeed = body.need; o.vehicleBy = isAdm ? 'admin' : isChef ? 'chef' : 'kitchen';
      if (o.offer && o.offer.state && o.offer.state !== 'taken') o.offer = { state: 'idle', tried: [], n: 0 };   /* an offer already out may be to a rider who cannot carry it: start the offers again */
      log('vehicle needed changed from ' + was + ' to ' + body.need); break; }
    case 'decline': if (!isRest) throw forbid('Only the restaurant can decline.'); if (!['new', 'prep'].includes(o.status)) throw conflict('It is too late to decline this order.'); if (!isStr(body.reason, 2, 120)) throw bad('Give a short reason.');
      o.status = 'declined'; o.declineReason = body.reason; refund(d, o, now, 'declined by the restaurant'); log('declined'); tell.push({ user: o.custId, title: 'Order declined', body: `${o.id} could not be taken (${body.reason.toLowerCase()}). You have been refunded.` }); break;
    case 'ready': if (!isRest) throw forbid('Only the restaurant can mark it ready.'); if (o.status !== 'prep') throw conflict('The order is not being prepared.'); if (o.sched && now < o.sched - (o.prepMins || 20) * 60000 - SC.COOK_EARLY) throw conflict('This order is for ' + SC.whenText(o.sched, now) + '. Start cooking at ' + SC.hhmm(o.sched - (o.prepMins || 20) * 60000) + '.'); o.status = 'ready'; o.tReady = now; log('ready'); tell.push({ user: o.custId, title: 'Your order is ready', body: o.mode === 'dinein' ? `${o.id} is ready for your table.` : o.mode === 'pickup' ? `${o.id} is ready. Show your code at the counter.` : `${o.id} is waiting for the courier` }); break;
    case 'cancel': if (isAdm) { if (!['new', 'prep', 'ready', 'pickedup'].includes(o.status)) throw conflict('This order is already closed.'); o.status = 'cancelled'; refund(d, o, now, 'cancelled by FoodVerse support'); log('cancelled by an admin'); tell.push({ user: o.custId, title: 'Order cancelled', body: `${o.id} was cancelled by FoodVerse support. You have been refunded.` }); break; }
      if (!isCust) throw forbid('Only the customer can cancel.'); if (o.status !== 'new') throw conflict('The restaurant has already started on this order.'); o.status = 'cancelled'; refund(d, o, now, 'cancelled by the customer'); log('cancelled'); break;
    case 'claim': if (actor.role !== 'courier') throw forbid('Only couriers take deliveries.'); if (o.mode === 'pickup' || o.mode === 'dinein') throw conflict('This order has no delivery.'); if (o.sched && now < o.sched - SC.COURIER_WINDOW) throw conflict('This delivery is for ' + SC.whenText(o.sched, now) + '. It opens to couriers 45 minutes before.'); if (o.courier) throw conflict('Another courier already has this delivery.'); if (!['prep', 'ready'].includes(o.status)) throw conflict('This order is not ready for a courier yet.'); { const mv = ((d.users || []).find(u => u.id === actor.sub) || {}).vehicle; if (!VH.canCarry(mv, VH.needOf(o))) throw conflict(VH.whyNot(mv, VH.needOf(o)) + ' Your vehicle is ' + (mv || 'not set') + '.'); } if (!AD.canTake(o, actor.sub, now, dispatchCfg(d).on)) throw conflict(o.offer && o.offer.state === 'offering' ? 'This delivery is being offered to another rider first.' : 'This delivery is not open to you right now.');
      if (!RS.jobOk(d, actor.sub, o, now)) throw conflict(RS.paused(d, actor.sub, now) ? 'New jobs are paused. Your reserved shift starts soon: head to the area.' : 'During your reserved shift you take only the area and kind of job FoodVerse set.');
      const cu = (d.users || []).find(x => x.id === actor.sub) || {}; if (cu.fleet && cu.fleetStatus === 'suspended') throw forbid('Your fleet has suspended you. Contact your fleet manager.'); if (cu.fleet && (((d.fleets || {})[cu.fleet] || {}).status === 'suspended')) throw forbid('Your fleet is suspended by FoodVerse.');
      o.courier = { id: actor.sub, name: actor.name || 'Courier', pid: actor.pid || ('c-' + actor.sub), ...(cu.phone ? { phone: cu.phone } : {}), ...(cu.plate ? { plate: cu.plate } : {}), ...(cu.fleet ? { fleet: cu.fleet, riderId: cu.riderId } : {}) }; o.cstep = 0; o.tAssign = now; addPickupLeg(d, o, body && body.here, now, body && body._pk, ((d.users || []).find(u => u.id === actor.sub) || {}).vehicle); if (o.kind !== 'chef') { const vh = ((d.users || []).find(u => u.id === actor.sub) || {}).vehicle || ''; o.courier.vehicle = vh; o.vehPay = RC.vehicleLine(RC.cardOf((d.config || {}).rateCards, o.ts || now), o.dist, vh) || undefined; } if (o.offer) o.offer = { ...o.offer, state: 'taken', takenBy: actor.sub, to: null, takenAt: now }; log('courier assigned'); tell.push({ user: o.custId, title: 'Courier assigned', body: `${o.courier.name} will collect ${o.id}` }); break;
    /* The rider the system offered this job to says no, so the next rider in merit is asked at once. */
    /* A person at FoodVerse opens a stuck job to every online rider, or sends it back through the merit order. */
    case 'openpool': { if (!isAdm) throw forbid('Only FoodVerse staff can do this.'); if (o.courier) throw conflict('A rider already has this delivery.'); o.offer = { ...(o.offer || { tried: [], n: 0 }), state: 'pool', to: null, at: now, by: actor.email || 'admin' }; log('opened to every online rider by FoodVerse'); tell.push({ role: 'courier', title: 'Delivery open to all riders', body: `${o.rest} · ₦${(o.courierFee || 0).toLocaleString('en-NG')}` }); break; }
    case 'reoffer': { if (!isAdm) throw forbid('Only FoodVerse staff can do this.'); if (o.courier) throw conflict('A rider already has this delivery.'); o.offer = { state: 'idle', tried: [], n: 0 }; log('sent back through the merit order by FoodVerse'); break; }
    case 'refuse': { if (actor.role !== 'courier') throw forbid('Only couriers answer offers.'); if (!o.offer || o.offer.state !== 'offering' || !o.offer.to || o.offer.to.id !== actor.sub) throw conflict('This delivery is not offered to you.'); const r = dispatchStep(d, o, now, { kind: 'refuse', id: actor.sub }); tell.push(...r.tell); break; }
    /* A person at FoodVerse offers a waiting delivery to a named rider. The rider is recorded exactly as if they had taken it. */
    case 'assign': { if (!isAdm) throw forbid('Only FoodVerse staff can assign a rider.'); if (o.courier) throw conflict('A rider already has this delivery.'); if (o.mode === 'pickup' || o.mode === 'dinein') throw conflict('This order has no delivery.'); if (!['prep', 'ready'].includes(o.status)) throw conflict('This order is not ready for a rider yet.');
      const cu = (d.users || []).find(x => x.role === 'courier' && ((body.courierId && x.id === body.courierId) || (!body.courierId && isStr(body.name, 2, 80) && x.name === body.name))); if (!cu) throw bad('No rider with that name or ID.');
      if (cu.fleet && (cu.fleetStatus === 'suspended' || ((d.fleets || {})[cu.fleet] || {}).status === 'suspended')) throw conflict('That rider is suspended.');
      o.courier = { id: cu.id, name: cu.name || 'Courier', pid: cu.pid || ('c-' + cu.id), ...(cu.phone ? { phone: cu.phone } : {}), ...(cu.plate ? { plate: cu.plate } : {}), ...(cu.fleet ? { fleet: cu.fleet, riderId: cu.riderId } : {}), assignedBy: actor.email || actor.name || 'admin' }; o.cstep = 0; o.tAssign = now; if (o.offer) o.offer = { ...o.offer, state: 'taken', takenBy: cu.id, to: null, takenAt: now, byAdmin: true }; log('rider assigned by FoodVerse: ' + o.courier.name);
      tell.push({ user: o.custId, title: 'Courier assigned', body: `${o.courier.name} will collect ${o.id}` }, { user: cu.id, title: 'A delivery was assigned to you', body: `${o.id} is waiting for you at the restaurant.` }); break; }
    case 'step': if (!isCour) throw forbid('This is not your delivery.'); if (o.cstep === 1 && o.status !== 'ready') throw conflict('The kitchen has not marked this order ready yet.'); if (o.status === 'delivered') throw conflict('Already delivered.');
      if (o.cstep === 1 && !o.cpinOk) throw conflict('Ask the restaurant for the 4-digit collection code first.');
      if (o.cstep === 1) { o.cstep = 2; o.status = 'pickedup'; o.tPick = now; log('picked up'); tell.push({ user: o.custId, title: 'On the way', body: `${o.courier.name} picked up ${o.id}. Delivery code: ${o.pin}` }); } else { o.cstep++; if (o.cstep === 1) { o.tArrive = now; log('arrived at the kitchen'); } else if (o.cstep === 3) { o.tDoor = now; log('arrived at the customer'); tell.push({ user: o.custId, title: 'Your rider has arrived', body: `${o.courier.name} is at your door with ${o.id}. Have your delivery code ready: ${o.pin}` }); } } break;
    /* A person who was not in the original assignment makes the delivery. The delivery is stamped with who they are, who stood them in and why, so it can always be traced to a person. */
    case 'standin': { if (!isCour) throw forbid('This is not your delivery.'); if (!o.courier.fleet) throw conflict('Only fleet riders can hand a delivery to a stand-in. Release the order instead.'); if (o.status === 'delivered' || o.status === 'cancelled') throw conflict('This order is closed.');
      const f = ((d.fleets || {})[o.courier.fleet] || {}), reg = (f.standins || []).find(x => x.id === body.standinId);
      if (body.standinId && !reg) throw bad('That stand-in is not on your fleet list.'); if (!isStr(body.reason, 8, 200)) throw bad('Say why someone else is making this delivery (at least 8 characters).');
      let st; if (reg) st = { id: reg.id, name: reg.name, phone: reg.phone, registered: true }; else { if (!isStr(body.name, 3, 60) || !isStr(body.phone, 7, 20)) throw bad('Enter the stand-in\'s full name and phone number.'); st = { id: 'UNREG', name: body.name.trim(), phone: body.phone.trim(), registered: false }; }
      o.courier.sub = { ...st, reason: body.reason.trim(), at: now, by: o.courier.riderId || o.courier.name }; log('delivery handed to a stand-in: ' + st.name + (st.registered ? ' (' + st.id + ')' : ' (not on the fleet list)'));
      tell.push({ user: o.custId, title: 'A different rider is delivering', body: `${st.name} is making your delivery for ${o.courier.name}${o.courier.fleet ? ' (' + o.courier.fleet + ')' : ''}.` }); break; }
    case 'deliver': if (!isCour) throw forbid('This is not your delivery.'); if (o.status !== 'pickedup') throw conflict('The order has not been picked up.'); if ((o.badPins || 0) >= 5) throw conflict('Too many wrong codes. Support has been told; ask the customer to contact them.');
      if (!safeEq(String(body.pin || ''), o.pin)) { o.badPins = (o.badPins || 0) + 1; log('wrong code'); return { o, tell, err: `That code is not right. Ask the customer to check their app. (${5 - o.badPins} tries left)` }; }
      o.status = 'delivered'; o.tDone = now; { const sh = ((d.shifts || {})[o.courier.id] || [])[0]; if (sh && !sh.end) sh.drops = (sh.drops || 0) + 1; } settle(d, o, now); log('delivered'); tell.push({ user: o.custId, title: 'Order delivered', body: `${o.id} was delivered. Enjoy!` }); break;
    case 'handover': if (!isRest) throw forbid('Only the restaurant hands over a pickup order.'); if (o.mode !== 'pickup' && o.mode !== 'dinein') throw conflict('This order is for delivery.'); if (o.status !== 'ready') throw conflict('Mark the order ready first.'); if ((o.badPins || 0) >= 5) throw conflict('Too many wrong codes. Support has been told; ask the customer to contact them.');
      if (!isAdm && !safeEq(String(body.pin || ''), o.pin)) { o.badPins = (o.badPins || 0) + 1; log('wrong pickup code'); return { o, tell, err: `That code is not right. Ask the customer to check their app. (${5 - o.badPins} tries left)` }; }
      o.status = 'delivered'; o.tDone = now; settle(d, o, now); log('handed over'); if (o.mode === 'pickup' && !o.pickupCredit) { const pc = WL.pickupCreditOf(d); if (pc > 0) { WL.credit(d, o.custId, 'pickup_credit', pc, o.id, 'You collected ' + o.id + ' yourself: the courier share of ₦' + pc.toLocaleString('en-NG') + ' is yours', now); o.pickupCredit = pc; log('pickup credit ₦' + pc); tell.push({ user: o.custId, title: 'Wallet credit', body: '₦' + pc.toLocaleString('en-NG') + ' added to your wallet for collecting ' + o.id + ' yourself.' }); } } tell.push({ user: o.custId, title: 'Order collected', body: `${o.id} was collected. Enjoy!` }); break;
    case 'collect': if (!isCour) throw forbid('This is not your delivery.'); if (o.cpinOk) return { o, tell }; if ((o.badCpins || 0) >= 5) throw conflict('Too many wrong codes. Ask support to help.');
      if (!safeEq(String(body.pin || ''), o.cpin)) { o.badCpins = (o.badCpins || 0) + 1; log('wrong collection code'); return { o, tell, err: `That code is not right. Ask the restaurant staff. (${5 - o.badCpins} tries left)` }; }
      o.cpinOk = now; log('collection code confirmed'); break;
    case 'release': if (!isCour) throw forbid('This is not your delivery.'); if (o.cstep > 1 || o.status === 'pickedup' || o.status === 'delivered') throw conflict('You have already collected this order. Report a failed delivery instead.'); if (!isStr(body.reason, 8, 200)) throw bad('Say why you are releasing it (at least 8 characters).');
      o.releases = [...(o.releases || []), { at: now, by: o.courier.name, reason: body.reason.trim() }]; o.courier = null; o.vehPay = undefined; o.cstep = 0; o.tArrive = undefined; o.tAssign = undefined; o.cpinOk = undefined; o.courierLoc = null; log('courier released the delivery'); tell.push({ role: 'courier', title: 'Delivery available again', body: `${o.rest} · ₦${o.courierFee.toLocaleString('en-NG')}` }); return { o, tell };
    case 'fail': { if (!isCour) throw forbid('This is not your delivery.'); if (o.status !== 'pickedup') throw conflict('Only a delivery in progress can be reported as failed.'); if (o.failed) throw conflict('A failure is already reported for this order.');
      const k = FAIL_KINDS[body.kind]; if (!k) throw bad('Choose a reason.'); if (body.kind === 'other' && !isStr(body.note, 8, 300)) throw bad('Describe what happened (at least 8 characters).');
      o.failed = { kind: body.kind, label: k, note: String(body.note || '').trim().slice(0, 300), at: now, by: o.courier.name, photo: !!(o.pod && o.pod.img) }; log('delivery failed: ' + k); tell.push({ user: o.custId, title: 'Delivery could not be completed', body: `${k}. Support will contact you about ${o.id}.` }); return { o, tell }; }
    case 'resolve': if (!isAdm) throw forbid('Only support can resolve this.'); if (!o.failed) throw conflict('No failed delivery on this order.'); if (!isStr(body.note, 8, 300)) throw bad('Say how it was resolved (at least 8 characters).');
      o.failed.resolved = { at: now, by: actor.email, note: body.note.trim() }; log('failed delivery resolved'); return { o, tell };
    case 'rate': { if (!isCust) throw forbid('Only the customer can rate this order.'); if (o.status !== 'delivered') throw conflict('You can rate an order once it is delivered.');
      const st = v => { const n = Math.round(Number(v)); return n >= 1 && n <= 5 ? n : null; }, k = st(body.stars); if (!k) throw bad('Give the restaurant 1 to 5 stars.');
      const asp = {}; for (const a of ['food', 'packaging', 'value', 'speed']) { const n = st(body.aspects && body.aspects[a]); if (n) asp[a] = n; }
      const part = x => (x && st(x.stars) ? { stars: st(x.stars), text: clip(x.text, 300) } : undefined);
      o.rating = { stars: k, text: clip(body.text, 400), aspects: asp, ...(part(body.courier) ? { courier: part(body.courier) } : {}), ...(part(body.platform) ? { platform: part(body.platform) } : {}), at: now, courierName: o.courier ? o.courier.name : null, courierId: o.courier ? o.courier.id : null, ...(o.rating && o.rating.reply ? { reply: o.rating.reply } : {}) };
      log('rated'); return { o, tell }; }
    case 'reply': { if (!isRest || isAdm) throw forbid('Only the restaurant can reply to its reviews.'); if (!o.rating) throw conflict('There is no review to answer.'); if (o.rating.reply) throw conflict('You have already replied to this review.');
      if (!isStr(body.text, 5, 400)) throw bad('Write a reply of 5 to 400 characters.'); o.rating.reply = { text: body.text.trim(), at: now, by: actor.email || actor.role }; log('replied to review'); tell.push({ user: o.custId, title: 'The restaurant replied to your review', body: body.text.trim().slice(0, 80) }); return { o, tell }; }
    case 'location': { if (!isCour) throw forbid('This is not your delivery.'); if (!['ready', 'pickedup'].includes(o.status)) throw conflict('Location is only shared while a delivery is in progress.');
      const la = Number(body.lat), lo = Number(body.lng); if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180) || (la === 0 && lo === 0)) throw bad('That location does not look right.');
      const pt = { lat: +la.toFixed(5), lng: +lo.toFixed(5), ts: now, acc: Math.max(0, Math.min(5000, Math.round(Number(body.acc) || 0))) }; o.courierLoc = pt; o.trail = [...(o.trail || []), pt].slice(-80); return { o, tell }; }
    case 'photo': { if (!isCour) throw forbid('This is not your delivery.'); if (o.status !== 'pickedup') throw conflict('A delivery photo can be added once the order is picked up.');
      const img = String(body.img || ''); if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img)) throw bad('Use a JPEG photo.'); if (img.length > 130000) throw bad('That photo is too large.'); o.pod = { img, at: now }; log('delivery photo added'); return { o, tell }; }
    default: throw bad('Unknown action.');
  }
  if (action === 'deliver') o.courierLoc = null;
  return { o, tell };
}
export const viewFor = (o, actor, now = Date.now()) => { const { pin, charge, cpin, ...rest } = o; if (actor.role === 'courier' || actor.role === 'customer' || actor.role === 'restaurant') { if (o.offer) rest.offer = actor.role === 'courier' ? AD.courierView(o, actor.sub, now) : { state: o.offer.state }; } if (actor.role === 'restaurant' || actor.role === 'admin' || actor.role === 'chef') rest.cpin = cpin; if (actor.role === 'chef') { delete rest.courierLoc; delete rest.trail; delete rest.pod; rest.snap = { ...rest.snap }; delete rest.snap.drop; delete rest.snap.dropArea; delete rest.snap.dropNote; } if (actor.role === 'restaurant') { delete rest.courierLoc; delete rest.trail; delete rest.pod; } if (actor.role === 'courier') delete rest.rating; if (actor.role === 'customer' && o.status !== 'pickedup') delete rest.courierLoc; if (actor.role === 'customer') delete rest.trail; if (!(actor.role === 'customer' && actor.sub === o.custId)) rest.pay = { status: rest.pay.status }; return actor.role === 'customer' && actor.sub === o.custId ? { ...rest, pin } : rest; };

/* ---- automatic offers ---- */
const RIDER_STALE = 10 * 60e3, liveSt = ['delivered', 'cancelled', 'failed', 'declined', 'rejected', 'expired', 'unpaid'];
export const dispatchCfg = d => AD.cfgOf((d.config || {}).dispatch);
/* Who could take this job now: on shift, not suspended, with distance from their last shared position when both ends are known. */
export function riderPool(d, o, now) {
  const cfg = dispatchCfg(d), Z = (d.config || {}).zones || DZ.defZones(), spot = (((d.restState || {})[o.rest] || {}).v || {}).geo, pickup = Z.rest && Z.rest[o.rest] ? Z.rest[o.rest] : null;
  const busy = {}; for (const x of d.orders || []) if (x.courier && !liveSt.includes(x.status)) busy[x.courier.id] = (busy[x.courier.id] || 0) + 1;
  const resp = AD.responseRates(d.orders), recent = (d.orders || []).filter(x => x.courier && (x.tAssign || x.ts || 0) > now - 30 * 864e5);
  const rate = {}; for (const x of d.orders || []) { const r = x.rating && x.rating.courier && x.rating.courierId; if (r) (rate[r] = rate[r] || []).push(x.rating.courier.stars); }
  return (d.users || []).filter(u => u.role === 'courier' && !u.disabled).map(u => {
    const L = (d.shifts || {})[u.id], online = !!(L && L[0] && !L[0].end) && RS.jobOk(d, u.id, o, now), p = (d.riderLoc || {})[u.id], fresh = p && now - p.ts <= RIDER_STALE && !(p.flags && p.flags.length);
    const suspended = !!(u.fleet && (u.fleetStatus === 'suspended' || ((d.fleets || {})[u.fleet] || {}).status === 'suspended'));
    const km = fresh && spot && spot.lat != null ? GEO.km(p, spot) : null, rp = DZ.riderPlace(Z, u.name), near = km == null && pickup && rp ? DZ.shared(Z, pickup, rp) / Math.max(1, Z.levels.length) : null, rs = rate[u.id] || [];
    return { id: u.id, name: u.name || 'Courier', online, suspended, km, near, busy: busy[u.id] || 0, vehicle: u.vehicle || '', rating: rs.length >= 3 ? Math.round(rs.reduce((t, v) => t + v, 0) / rs.length * 10) / 10 : null, resp: resp[u.id] ? resp[u.id].pct : null, kpi: K.kpis(recent, { now, days: 30, courier: u.name }) };
  });
}
/* Move one order's offer on (start, time out, or refuse) and say who to tell. */
export function dispatchStep(d, o, now, ev) {
  const cfg = dispatchCfg(d), tell = [], r = AD.advance(o, AD.rankAuto(o, riderPool(d, o, now), cfg, { now, skip: (o.offer && o.offer.tried || []).map(t => t.id) }), cfg, now, ev);
  if (!r.changed) return { changed: false, tell };
  o.offer = r.offer; for (const e of r.events) { (o.log = o.log || []).push({ ts: now, what: AD.LOG[e.kind](e), by: 'system' }); }
  const offer = r.events.find(e => e.kind === 'offer');
  if (offer) tell.push({ user: offer.who.id, title: 'New delivery offer', body: `${o.rest} · ₦${(o.courierFee || 0).toLocaleString('en-NG')} · accept within ${cfg.secs} seconds` });
  if (r.events.some(e => e.kind === 'pool')) tell.push({ role: 'courier', title: 'Delivery open to all riders', body: `${o.rest} · ₦${(o.courierFee || 0).toLocaleString('en-NG')}` });
  if (r.events.some(e => e.kind === 'escalate')) tell.push({ role: 'admin', title: 'Nobody accepted a delivery', body: `${o.id} needs a rider assigned by hand.` });
  return { changed: true, tell };
}
/* Orders whose offer must start or has run out. Read-only, so the timer loop can ask cheaply without writing. */
const winOk = (o, now) => !(o.sched && now < o.sched - SC.COURIER_WINDOW);
export const dispatchDue = (d, now) => { const c = dispatchCfg(d); return c.on && (d.orders || []).some(o => winOk(o, now) && (AD.shouldStart(o, c, now) || AD.dueNow(o, now))); };
export function dispatchTick(d, now) { const tell = []; const c = dispatchCfg(d); if (!c.on) return tell; for (const o of d.orders || []) { if (winOk(o, now) && (AD.shouldStart(o, c, now) || AD.dueNow(o, now))) tell.push(...dispatchStep(d, o, now, null).tell); } return tell; }
export const listFor = (d, actor, now = Date.now()) => { const all = d.orders || [], myVeh = actor.role === 'courier' ? ((d.users || []).find(u => u.id === actor.sub) || {}).vehicle : '';
  const mine = actor.role === 'admin' ? all : actor.role === 'customer' ? all.filter(o => o.custId === actor.sub) : actor.role === 'restaurant' ? all.filter(o => o.rest === actor.pid) : actor.role === 'chef' ? all.filter(o => o.rest === 'chef:' + actor.pid)
    : actor.role === 'courier' ? all.filter(o => (!o.courier && VH.canCarry(myVeh, VH.needOf(o)) && (!o.mode || o.mode === 'delivery') && ['prep', 'ready'].includes(o.status) && !(o.sched && now < o.sched - SC.COURIER_WINDOW) && AD.visibleTo(o, actor.sub, now, dispatchCfg(d).on)) || (o.courier && o.courier.id === actor.sub)) : [];
  return mine.filter(o => actor.role === 'admin' || actor.role === 'customer' || !['unpaid', 'expired'].includes(o.status)).slice(0, 100).map(o => viewFor(o, actor, now)); };

/* Keep bookings in step with their orders and the clock: a cancelled or declined order frees its seats; a served order means the guests are seated;
   a booking not claimed within the hold time is a no-show; a seated booking is done once the usual stay is over. */
export function syncBookings(d, now) {
  for (const b of d.bookings || []) {
    const cfg = DN.cfgOf((((d.restState || {})[b.rest] || {}).v || {}).dine);
    if (b.orderId) { const o = (d.orders || []).find(x => x.id === b.orderId); if (o) { if (['cancelled', 'declined', 'expired'].includes(o.status) && DN.live(b)) b.status = 'cancelled'; else if (o.status === 'delivered' && b.status === 'booked') { b.status = 'seated'; b.seatedAt = b.seatedAt || o.tDone || now; } } }
    if (b.status === 'booked' && now > b.at + cfg.hold * 60000) { b.status = 'noshow'; if (b.deposit && b.deposit.state === 'held') b.deposit = { ...b.deposit, state: 'kept', at: now }; WL.settleDeposit(d, b, now); }
    if (b.status === 'seated' && b.deposit && b.deposit.state === 'held') b.deposit = { ...b.deposit, state: 'applied', at: now }; WL.settleDeposit(d, b, now);
    if (b.status === 'seated' && now > DN.endOf(b, cfg)) b.status = 'done';
  }
  if ((d.bookings || []).length > 5000) d.bookings.length = 5000;
}
export const orderingBlockAt = (d, ts) => orderingBlock(d.platformRules, ts);
