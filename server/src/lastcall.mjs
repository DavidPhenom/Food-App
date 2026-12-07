import { r2, kobo, subM } from '../../src/data/money.js';
import * as LC from '../../src/data/lastcall.js';
import * as WL from './wallet.mjs';
import { uid, bad, conflict, notFound } from './util.mjs';
/* Last Call on the server: a restaurant posts a bag of food it will not sell tomorrow, a customer reserves it from the wallet, and the money
   is held (escrow) until the restaurant types the customer's 4-digit code at pickup. Rules come from the same file the app uses (src/data/lastcall.js),
   so the screens and the server can never disagree; the server checks everything again and moves all the money. */
export const L = d => { const x = (d.lastcall = d.lastcall || { bags: [], claims: [] }); x.bags = x.bags || []; x.claims = x.claims || []; return x; };
const feePct = d => Number((d.config || {}).lastcallFeePct) || 0;
const feeOf = (d, amt) => r2(amt * feePct(d) / 100);
const n0 = v => '₦' + Number(v).toLocaleString('en-NG');

/* what a restaurant sends -> a clean bag. Times arrive as exact moments (the app turns "18:30" into one in the person's own clock), and are bounded here. */
export function checkBag(v, now) {
  v = v || {}; const title = String(v.title || '').trim().replace(/\s+/g, ' '); if (title.length < 3 || title.length > 60) throw bad('Give the bag a name of 3 to 60 characters.');
  const kind = v.kind === 'named' ? 'named' : 'surprise', what = String(v.what || '').trim(); if (what.length < 5 || what.length > 300) throw bad('Say what is in the bag (5 to 300 characters).');
  const qty = Number(v.qty); if (!Number.isInteger(qty) || qty < 1 || qty > LC.MAX_BAGS) throw bad('How many bags: a whole number from 1 to ' + LC.MAX_BAGS + '.');
  const price = Number(v.price), value = Number(v.value);
  if (!(value > 0) || kobo(value) !== Math.round(kobo(value))) throw bad('Enter what the food would usually cost.'); if (!(price >= LC.MIN_PRICE) || kobo(price) !== Math.round(kobo(price))) throw bad('The bag price must be at least ₦' + LC.MIN_PRICE + '.'); if (!(price < value)) throw bad('The bag price must be lower than the usual price.');
  const from = Number(v.from), to = Number(v.to); if (!Number.isFinite(from) || !Number.isFinite(to)) throw bad('Enter the pickup times.');
  if (to <= now) throw bad('The pickup window must end later today.'); if (to - from < LC.MIN_WINDOW_MIN * 60000) throw bad('The pickup window must be at least ' + LC.MIN_WINDOW_MIN + ' minutes long.'); if (to > now + 24 * 3600000 || from < now - 12 * 3600000) throw bad('Pickup must be today.');
  const made = String(v.made || '').trim(); if (made.length < 3 || made.length > 60) throw bad('Say when the food was made, for example "cooked today from 12:00".');
  const allergens = [...new Set((Array.isArray(v.allergens) ? v.allergens : []).filter(a => LC.ALLERGEN_CHOICES.includes(a)))]; if (v.allergensDone !== true) throw bad('Confirm the allergen list first.');
  return { title, kind, what, qty, left: qty, price: r2(price), value: r2(value), from, to, made, allergens, allergensDone: true };
}
export function postBag(d, rid, restName, v, now) {
  const mine = L(d).bags.filter(b => b.rest === rid && b.status === 'open' && b.to > now).length; if (mine >= 10) throw conflict('You already have 10 live bags. Close one first.');
  const bag = { id: uid('LC', 5), rest: rid, restName: String(restName || 'Restaurant').slice(0, 60), ...checkBag(v, now), status: 'open', createdTs: now }; L(d).bags.unshift(bag); if (L(d).bags.length > 600) L(d).bags.length = 600; return bag;
}
const bagOf = (d, id) => { const b = L(d).bags.find(x => x.id === id); if (!b) throw notFound('That bag is not available.'); return b; };
const newCode = d => { const used = new Set(L(d).claims.filter(c => c.status === 'reserved').map(c => c.code)); for (let i = 0; i < 200; i++) { const c = String(1000 + Math.floor(Math.random() * 9000)); if (!used.has(c)) return c; } throw conflict('Busy right now. Try again.'); };

export function reserve(d, actor, bagId, qty, myAllergens, now) {
  const b = bagOf(d, bagId); const ph = LC.phase(b, now); if (ph === 'soldout') throw conflict('Sold out.'); if (ph === 'ended' || ph === 'closed') throw conflict('This bag is no longer on sale.');
  qty = Number(qty); if (!Number.isInteger(qty) || qty < 1 || qty > LC.MAX_PER_CLAIM) throw bad('You can reserve 1 to ' + LC.MAX_PER_CLAIM + ' bags at a time.'); if (qty > b.left) throw conflict('Only ' + b.left + ' left.');
  const cl = LC.clash(b, { allergens: (Array.isArray(myAllergens) ? myAllergens : []).filter(x => typeof x === 'string').slice(0, 20) }); if (cl.length) throw conflict(cl[0] === LC.UNKNOWN ? 'This kitchen cannot rule out any allergen in the bag, and you have allergies on your profile, so it is blocked for you.' : 'This bag may contain ' + cl.join(', ') + ', which are on your allergy list.');
  const mine = L(d).claims.filter(c => c.bag === bagId && c.custId === actor.sub && c.status === 'reserved').reduce((t, c) => t + c.qty, 0); if (mine + qty > LC.MAX_PER_CLAIM) throw conflict('You already hold ' + mine + ' of these. The most is ' + LC.MAX_PER_CLAIM + '.');
  const total = r2(b.price * qty), id = uid('LB', 5);
  WL.debit(d, actor.sub, total, id, 'Last Call: ' + b.title, now); /* refuses when the wallet is short or frozen */
  const c = { id, bag: bagId, custId: actor.sub, cust: actor.email, name: String(actor.name || 'Customer').split(' ')[0].slice(0, 20), qty, total, code: newCode(d), status: 'reserved', ts: now };
  b.left -= qty; L(d).claims.unshift(c); if (L(d).claims.length > 3000) L(d).claims.length = 3000; return { claim: c, bag: b };
}
const refund = (d, c, b, now, why, status, endWhy) => { WL.credit(d, c.custId, 'refund', c.total, c.id, why, now); c.status = status; c.endTs = now; if (endWhy) c.why = endWhy; };
export function cancel(d, actor, claimId, now) {
  const c = L(d).claims.find(x => x.id === claimId && x.custId === actor.sub); if (!c) throw notFound('Reservation not found.'); if (c.status !== 'reserved') throw conflict('This reservation is already ' + c.status + '.'); const b = bagOf(d, c.bag);
  if (!LC.canCancel(c, b, now)) throw conflict('Free cancelling ended ' + LC.CANCEL_BEFORE_MIN + ' minutes before pickup opens. The food has been set aside for you.');
  refund(d, c, b, now, 'Refund: you cancelled ' + b.title, 'cancelled'); b.left += c.qty; return c;
}
export function closeBag(d, bagId, now, { rid, by, why } = {}) {
  const b = bagOf(d, bagId); if (rid && b.rest !== rid) throw notFound('Bag not found.'); if (b.status === 'closed') throw conflict('Already closed.');
  b.status = 'closed'; b.closedTs = now; if (by) b.closedBy = by; const held = L(d).claims.filter(c => c.bag === bagId && c.status === 'reserved');
  for (const c of held) refund(d, c, b, now, 'Refund: ' + b.title + ' was closed' + (by === 'admin' ? ' by FoodVerse support' : ' by the restaurant'), 'refunded', by === 'admin' ? 'Closed by FoodVerse support' : 'The restaurant closed this bag'); return { bag: b, refunded: held };
}
export function refundClaim(d, claimId, now) {
  const c = L(d).claims.find(x => x.id === claimId); if (!c) throw notFound('Reservation not found.'); if (c.status !== 'reserved') throw conflict('This reservation is already ' + c.status + '.'); const b = bagOf(d, c.bag);
  refund(d, c, b, now, 'Refund: FoodVerse support (' + b.title + ')', 'refunded', 'Refunded by FoodVerse support'); b.left += c.qty; return c;
}
/* money reaches the restaurant only now (or at the end of an uncollected window): its share goes to its withdrawable balance, the fee to FoodVerse */
const payRest = (d, c, b, now, why) => { const fee = feeOf(d, c.total); d.ledger.push({ id: uid('L'), ts: now, contractId: c.id, type: 'release', amount: subM(c.total, fee), from: 'escrow', to: 'provider:' + b.rest, why }); if (fee > 0) d.ledger.push({ id: uid('L'), ts: now, contractId: c.id, type: 'fee', amount: fee, from: 'escrow', to: 'platform', why: why + ' (fee)' }); return fee; };
export function handOver(d, rid, code, now) {
  const c = L(d).claims.find(x => x.status === 'reserved' && x.code === String(code || '').trim() && L(d).bags.some(b => b.id === x.bag && b.rest === rid)); if (!c) throw notFound('No waiting reservation has that code.');
  const b = bagOf(d, c.bag); if (now < b.from) throw conflict('Pickup opens at ' + new Date(b.from).toISOString() + '.'); if (now > b.to) throw conflict('The pickup window has ended.');
  const fee = payRest(d, c, b, now, 'Last Call collected: ' + b.title); c.status = 'collected'; c.endTs = now; c.fee = fee; return { claim: c, bag: b, fee };
}
/* once the window has ended, food that was not collected stays paid for (the restaurant made it and held it) */
export function sweep(d, now) {
  let n = 0; for (const c of L(d).claims) { if (c.status !== 'reserved') continue; const b = L(d).bags.find(x => x.id === c.bag); if (!b || b.to >= now) continue; c.fee = payRest(d, c, b, now, 'Last Call not collected: ' + b.title); c.status = 'noshow'; c.endTs = now; n++; } return n;
}
/* what each person may see: customers the bags on sale and their own reservations (with the code), a restaurant its own bags and who reserved (never the code), an admin everything (never a code) */
export const bagView = b => ({ id: b.id, rest: b.rest, restName: b.restName, title: b.title, kind: b.kind, what: b.what, qty: b.qty, left: b.left, price: b.price, value: b.value, from: b.from, to: b.to, made: b.made, allergens: b.allergens, allergensDone: true, status: b.status, createdTs: b.createdTs, closedTs: b.closedTs, closedBy: b.closedBy });
const claimView = (c, withCode) => ({ id: c.id, bag: c.bag, cust: withCode ? c.cust : undefined, name: c.name, qty: c.qty, total: c.total, status: c.status, ts: c.ts, endTs: c.endTs, fee: c.fee, why: c.why, ...(withCode ? { code: c.code } : {}) });
export function viewFor(d, actor, rid, now) {
  const x = L(d), live = x.bags.filter(b => now - (b.to || 0) < 36e5 * 36);
  if (actor.role === 'customer') return { bags: live.filter(b => b.status === 'open' || x.claims.some(c => c.bag === b.id && c.custId === actor.sub)).map(bagView), claims: x.claims.filter(c => c.custId === actor.sub).slice(0, 100).map(c => claimView(c, true)), feePct: feePct(d) };
  if (actor.role === 'restaurant') { const mine = new Set(x.bags.filter(b => b.rest === rid).map(b => b.id)); return { bags: x.bags.filter(b => b.rest === rid).slice(0, 100).map(bagView), claims: x.claims.filter(c => mine.has(c.bag)).slice(0, 300).map(c => claimView(c, false)), feePct: feePct(d) }; }
  return { bags: x.bags.slice(0, 300).map(bagView), claims: x.claims.slice(0, 600).map(c => claimView(c, false)), feePct: feePct(d) };
}
