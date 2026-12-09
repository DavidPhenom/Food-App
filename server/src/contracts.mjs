import * as C from '../../src/engine/contract.js';
import * as RC from '../../src/data/ratecard.js';
import * as K from '../../src/engine/catering.js';
import * as PL from '../../src/engine/plan.js';
import { CHEFS } from '../../src/data/seed.js';
import { CATERERS } from '../../src/data/catering.js';
import { sha256 } from '../../src/core/sha256.js';
import { r2 } from '../../src/data/money.js';
import { HttpError, bad, forbid, notFound, conflict, uid, isStr, isInt, isMoney, isDay, isTime } from './util.mjs';

/* The authoritative contract lifecycle. The browser app runs the same engine for previews, but the server is the only
   place where a contract is created, signed, advanced or paid out. Every transition checks who is asking and what
   state the contract is in, appends to the hash-chained ledger, and moves money only through escrow entries. */

/* a chef's own dish prices, set in the app and kept in the database, sit over the starting ones */
export const chefRates = {};
export const setChefRates = m => { for (const k of Object.keys(chefRates)) delete chefRates[k]; Object.assign(chefRates, m || {}); };
/* chefs who joined after launch, and any chef's own rates and hours, are kept in the database and sit over the starting list */
export const chefListings = {};
export const setChefListings = m => { for (const k of Object.keys(chefListings)) delete chefListings[k]; Object.assign(chefListings, m || {}); };
export const chefOf = id => { const base = CHEFS.find(x => x.id === id), L = chefListings[id]; let c = base; if (L) c = { ...(base || { id, rating: 0, jobs: 0, years: 0, response: '~1 hr', badges: [], specialties: [], reviews: [], cuisine: [] }), ...L, id, rate: { ...((base && base.rate) || {}), ...(L.rate || {}) } }; return c && chefRates[id] ? { ...c, dishRates: chefRates[id] } : c; };
export const catererOf = id => CATERERS.find(c => c.id === id);
export const applyConfig = cfg => { C.CFG.chefFeePct = cfg.chefFeePct; C.CFG.caterFeePct = cfg.caterFeePct; C.CFG.depositPct = cfg.depositPct; for (const k of ['cancelFreeHrs', 'cancelMidHrs', 'cancelMidPct', 'cancelLatePct', 'lateStepMin', 'lateStepPct', 'lateMaxPct', 'custCutMin', 'noDealChefPct', 'windowAnswerHrs']) if (Number.isFinite(cfg[k])) C.CFG[k] = cfg[k]; };
const ACTIVE_CHEF = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering', 'delivered', 'disputed'];
const paidKey = c => (c.kind === 'catering' ? 'paid' : 'chefPaid');
export const providerIdOf = c => (c.kind === 'catering' ? c.catererId : c.chefId);

/* ------------------------------ creation ------------------------------ */
function validateCommon(d) {
  if (!isDay(d.date)) throw bad('Choose a valid date.');
  if (!isTime(d.time)) throw bad('Choose a valid time.');
  if (!d.rules && !d.needs) throw bad('Rules are missing.');
}
export function createContract({ kind, providerId, draft, user, now, discounts, id: idIn, card, kitchen }) {
  if (!draft || typeof draft !== 'object') throw bad('The request is empty.');
  draft = { ...draft, discounts: discounts || null }; // discounts are decided by the server from its own offers, never taken from the client
  validateCommon(draft);
  const pre = kind === 'chef' ? 'HC-' : 'CT-', id = typeof idIn === 'string' && new RegExp('^' + pre + '\\d{5,6}$').test(idIn) ? idIn : pre + (20000 + Math.floor(Math.random() * 79999));
  if (kind === 'chef') {
    const chef = chefOf(providerId); if (!chef) throw notFound('That chef does not exist.');
    if (!chef.modes.includes(draft.mode)) throw bad(`${chef.name} does not offer ${draft.mode} bookings.`);
    if (!isInt(draft.portions, 1, 40)) throw bad('Portions must be between 1 and 40.');
    if (draft.mode === 'onsite' && !isInt(draft.hours, C.MIN_HOURS, 12)) throw bad(`On-site bookings are ${C.MIN_HOURS} to 12 hours.`);
    const ts = new Date(draft.date + 'T' + draft.time + ':00').getTime();
    if (!(ts - now > 6 * 36e5)) throw bad('Book at least 6 hours ahead.');
    if (!chef.days.includes(new Date(draft.date + 'T00:00:00').getDay())) throw bad(`${chef.name} does not work on that day.`);
    if (!draft.rules || !Array.isArray(draft.rules.allergens)) throw bad('Allergen rules are missing.');
    /* An online job's delivery charge comes from the rate card at the distance the customer's address gives. A missing or silly distance falls back to the card's estimate. */
    const gk = card && kitchen && draft.dropGeo ? RC.roadKm(card, kitchen, draft.dropGeo) : null, dk = gk != null ? gk : Number(draft.dropKm), fin = draft.mode === 'online' && card ? RC.customerCharge(card, Number.isFinite(dk) && dk >= 0 && dk <= 200 ? dk : NaN, { time: draft.time, area: draft.dropLine, portions: draft.portions }) : null;
    const b = C.newBooking({ id, chef, draft: { ...draft, hours: draft.hours || C.MIN_HOURS, guests: draft.guests || draft.portions, ...(fin ? { logisticsFixed: fin.amt, dropKm: fin.estimated ? null : fin.km, rateV: fin.v, chargeParts: fin.parts, routed: !!draft.routed } : {}) }, user, now });
    const gp = draft.dropGeo && Number.isFinite(Number(draft.dropGeo.lat)) && Number.isFinite(Number(draft.dropGeo.lng)) && Math.abs(draft.dropGeo.lat) <= 90 && Math.abs(draft.dropGeo.lng) <= 180 ? { lat: +Number(draft.dropGeo.lat).toFixed(5), lng: +Number(draft.dropGeo.lng).toFixed(5) } : null;
    return { ...b, ...(gp ? { dropGeo: gp } : {}), kind: 'chef', customerId: user.id, providerId: chef.id, ...(typeof draft.dropLine === 'string' && draft.dropLine.trim() ? { drop: draft.dropLine.trim().slice(0, 200) } : {}), payment: { status: 'pending' } };
  }
  const cat = catererOf(providerId); if (!cat) throw notFound('That caterer does not exist.');
  const probs = K.problems(cat, draft, now); if (probs.length) throw bad(probs[0], { problems: probs });
  if (!draft.needs || !Array.isArray(draft.needs.allergens)) throw bad('Guest needs are missing.');
  const b = K.newCatering({ id, caterer: cat, draft: { ...draft, mine: true }, user, now });
  return { ...b, customerId: user.id, providerId: cat.id, payment: { status: 'pending' } };
}
export const quoteFor = (kind, providerId, draft) => {
  if (kind === 'chef') { const chef = chefOf(providerId); if (!chef) throw notFound('That chef does not exist.'); return C.priceFor(chef, { mode: draft.mode, portions: draft.portions || 1, hours: draft.hours || C.MIN_HOURS, guests: draft.guests || 1, menu: C.cleanMenu(draft.menu), ...(Number.isFinite(draft.logisticsFixed) ? { logisticsFixed: draft.logisticsFixed } : {}), discounts: draft.discounts || null, rules: draft.rules || { ingredients: { buyer: 'customer' } } }); }
  const cat = catererOf(providerId); if (!cat) throw notFound('That caterer does not exist.'); return K.priceFor(cat, draft);
};

/* ------------------------------ actors ------------------------------ */
const isCustomer = (c, a) => a.role === 'customer' && a.sub === c.customerId;
const isProvider = (c, a) => (a.role === 'chef' || a.role === 'restaurant' || a.role === 'caterer') && a.pid === providerIdOf(c);
const need = (ok, msg) => { if (!ok) throw forbid(msg); };
const inStatus = (c, list, msg) => { if (!list.includes(c.status)) throw conflict(msg || `This cannot be done while the contract is "${c.status}".`); };
const addAcks = (c, acks, type, actor) => { let y = c; for (const h of acks) y = C.addEvent(y, type, actor, { id: h }); return y; };
const allAcked = (c, acks) => { const missing = c.hardIds.filter(h => !(acks || []).includes(h)); if (missing.length) throw bad(`Tick all ${c.hardIds.length} must-follow rules first.`, { missing }); };
const clean = s => String(s || '').trim().slice(0, 600);

/* Applies one action. Returns { c, payment? } where payment is a new payment intent the caller must create. */
export function act(c0, action, p, actor, now) {
  p = p || {};
  if (c0.payment.status !== 'paid' && action !== 'cancelUnpaid') throw conflict('The customer has not paid into escrow yet.');
  const chef = c0.kind === 'chef' ? chefOf(c0.chefId) : null, cater = c0.kind === 'catering' ? catererOf(c0.catererId) : null;
  const L = c0.kind === 'chef' ? 'chef' : 'caterer';
  let c = c0;
  const E = (t, who, data) => { c = C.addEvent(c, t, who, data || {}, now); };
  const esc = patch => { const e = { ...c.escrow, ...patch }; for (const k of Object.keys(e)) if (typeof e[k] === 'number') e[k] = r2(e[k]); c = { ...c, escrow: e }; }; /* every escrow figure stays exact to the kobo */
  /* While a bank chargeback is open the held money is frozen: nothing may release or refund it (that would pay it out twice). */
  if (c.chargeback && c.chargeback.state === 'open' && ['confirm', 'autoRelease', 'cancel', 'decline', 'expire', 'resolve', 'noShow', 'teamNoShow'].includes(action)) throw conflict('A bank chargeback is open on this, so the money stays frozen until it is decided.');
  if (action === 'resolve' && p.outcome === 'split') {
    need(actor.role === 'admin', 'Only an admin can resolve a dispute.'); inStatus(c, ['disputed']);
    const h = c.escrow.held, amt = p.amount; if (!isMoney(amt, 1, h - 1)) throw bad('A split refund must be between ₦1 and the held amount less ₦1, in naira and kobo.');
    const pk = paidKey(c); c = { ...c, status: 'completed', dispute: { ...c.dispute, state: 'split', refundAmount: amt, by: actor.sub, at: now } };
    esc({ frozen: false, held: 0, refunded: c.escrow.refunded + amt, [pk]: (c.escrow[pk] || 0) + (h - amt) }); E('DISPUTE_RESOLVED', 'admin', { outcome: 'split', refund: amt, note: clean(p.note) }); return { c };
  }
  /* A chargeback is the customer's bank taking a payment back. Opening it freezes whatever is still held; the admin then records that the bank sided with us (the freeze lifts) or with the customer (the held money goes back, and anything already paid out is a recorded loss). */
  if (action === 'chargebackOpen') {
    need(actor.role === 'admin', 'Only an admin can record a chargeback.'); if (c.chargeback && c.chargeback.state === 'open') throw conflict('A chargeback is already open on this.');
    const reason = clean(p.reason); if (!reason) throw bad('Record the reason the bank gave.'); const amount = r2((c.price && c.price.total) || 0); if (!(amount > 0)) throw bad('Nothing to charge back.');
    const id = 'CB-' + Date.now().toString(36).toUpperCase(); c = { ...c, chargeback: { id, reason: reason.slice(0, 300), amount, ts: now, state: 'open', by: actor.email || actor.sub, frozen: c.escrow.held > 0 } };
    if (c.escrow.held > 0) esc({ frozen: true }); E('CHARGEBACK_OPENED', 'admin', { id, amount }); return { c };
  }
  if (action === 'chargebackWon' || action === 'chargebackLost') {
    need(actor.role === 'admin', 'Only an admin can decide a chargeback.'); const cb = c.chargeback; if (!cb || cb.state !== 'open') throw conflict('There is no open chargeback on this.'); const note = clean(p.note); if (!note) throw bad('A decision needs a note.');
    if (action === 'chargebackWon') { c = { ...c, chargeback: { ...cb, state: 'won', note, at: now, by2: actor.email || actor.sub } }; esc({ frozen: c.status === 'disputed' }); E('CHARGEBACK_WON', 'admin', { id: cb.id }); return { c }; }
    const held = c.escrow.held || 0, loss = Math.max(0, r2(cb.amount - held)); c = { ...c, status: c.status === 'completed' ? c.status : 'cancelled', chargeback: { ...cb, state: 'lost', note, at: now, by2: actor.email || actor.sub, recovered: held, loss } };
    esc({ frozen: false, held: 0, refunded: c.escrow.refunded + held }); E('CHARGEBACK_LOST', 'admin', { id: cb.id, recovered: held, loss }); return { c };
  }
  if (action === 'evidence') {
    need(isProvider(c, actor) || isCustomer(c, actor), 'Only the customer or the provider can add photos.');
    if (['declined', 'cancelled', 'expired'].includes(c.status)) throw conflict('This job is closed.');
    const photo = String(p.photo || ''); if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 600000) throw bad('Add a JPG, PNG or WebP photo under about 400 KB.');
    if ((c.evidence || []).length >= 40) throw bad('This job already has 40 photos.');
    const sha = sha256(photo), by = isProvider(c, actor) ? L : 'customer';
    if ((c.evidence || []).some(x => x.sha === sha)) throw conflict('That photo is already on this job.');
    const item = { id: 'EV' + ((c.evidence || []).length + 1), ts: now, by, stage: clean(p.stage).slice(0, 60) || 'Photo', note: clean(p.note).slice(0, 300), photo, sha };
    c = { ...c, evidence: [...(c.evidence || []), item] }; E('EVIDENCE', by, { id: item.id, stage: item.stage, sha }); return { c };
  }
  if (c.kind === 'chef') {
    switch (action) {
      case 'accept': { need(isProvider(c, actor), 'Only the chef can sign.'); inStatus(c, ['requested', 'countered']); allAcked(c, p.acks); { const tp = C.teamPending(c); if (tp.length) throw conflict('Waiting for ' + tp.map(h => h.name).join(', ') + ' to accept their share before you can sign.'); }
        c = addAcks(c, p.acks, 'CHEF_ACK', 'chef'); E('CHEF_SIGNED', 'chef', { hash: c.hash }); c = { ...c, status: 'accepted', ack: p.acks, tAcc: now }; break; }
      case 'decline': { need(isProvider(c, actor), 'Only the chef can decline.'); inStatus(c, ['requested', 'countered', 'accepted']);
        const held = c.escrow.held; c = { ...c, status: 'declined', declineReason: clean(p.reason) || 'Declined' }; esc({ refunded: c.escrow.refunded + held, held: 0 }); E('DECLINED', 'chef', { reason: c.declineReason }); break; }
      case 'counter': { need(isProvider(c, actor), 'Only the chef can propose a fee.'); inStatus(c, ['requested']); allAcked(c, p.acks);
        if (!isInt(p.fee, 1000, 5e6) || p.fee === c.price.chefFee) throw bad('Enter a different fee between ₦1,000 and ₦5,000,000.');
        const from = c.price.chefFee; c = { ...c, status: 'countered', proposedFee: p.fee, pendingAck: p.acks }; E('COUNTER', 'chef', { from, to: p.fee }); break; }
      case 'acceptCounter': { need(isCustomer(c, actor), 'Only the customer can accept the new fee.'); inStatus(c, ['countered']);
        let y = { ...c, feeOverride: c.proposedFee }; y = { ...y, price: C.priceFor(chef, y) }; const delta = y.price.total - c.price.total;
        y = { ...y, hash: C.fingerprint(y) };
        if (delta > 0 && !p._paid) return { c: { ...c, topup: { amount: delta, next: 'acceptCounter' } }, intent: { purpose: 'topup', amount: delta, action: 'acceptCounter' } };
        c = y; c = { ...c, escrow: { ...c.escrow, held: r2(c.escrow.held + delta), refunded: r2(c.escrow.refunded + (delta < 0 ? -delta : 0)) }, topup: null };
        if (delta < 0) c = { ...c, escrow: { ...c.escrow, held: c.escrow.held - (-delta) + 0 } };
        E('COUNTER_ACCEPTED', 'customer', { fee: c.proposedFee, hash: c.hash }); c = addAcks(c, c.pendingAck || [], 'CHEF_ACK', 'chef'); E('CHEF_SIGNED', 'chef', { hash: c.hash }); c = { ...c, status: 'accepted', ack: c.pendingAck, tAcc: now }; break; }
      case 'submitIngredients': { need(isProvider(c, actor), 'Only the chef can submit ingredients.'); inStatus(c, ['accepted']);
        if (!Array.isArray(p.list) || !p.list.length || p.list.length > 80) throw bad('Add between 1 and 80 ingredients.');
        const list = p.list.map(i => ({ name: clean(i.name).slice(0, 80), allergens: Array.isArray(i.allergens) ? i.allergens.map(a => clean(a).slice(0, 40)).slice(0, 12) : [], packaged: !!i.packaged, brand: clean(i.brand).slice(0, 80) }));
        if (list.some(i => !i.name)) throw bad('Every ingredient needs a name.');
        const r = C.checkIngredients(list, c.rules); if (!r.ok) throw bad((r.conflicts[0] && r.conflicts[0].text) || 'The list conflicts with the customer rules.', { conflicts: r.conflicts });
        c = { ...c, status: 'ing_sub', ingredients: { list, submittedAt: now, approvedAt: null, note: '', warnings: r.warnings } }; E('INGREDIENTS_SUBMITTED', 'chef', { count: list.length, hash: sha256(JSON.stringify(list)).slice(0, 16) }); break; }
      case 'approveIngredients': { need(isCustomer(c, actor), 'Only the customer can approve.'); inStatus(c, ['ing_sub']);
        const g = c.price.groceries; c = { ...c, status: 'ing_ok', ingredients: { ...c.ingredients, approvedAt: now }, tIng: now }; E('INGREDIENTS_APPROVED', 'customer', { hash: sha256(JSON.stringify(c.ingredients.list)).slice(0, 16) });
        if (g) { esc({ held: c.escrow.held - g, chefPaid: c.escrow.chefPaid + g }); E('GROCERIES_RELEASED', 'system', { amount: g }); } break; }
      case 'rejectIngredients': { need(isCustomer(c, actor), 'Only the customer can ask for changes.'); inStatus(c, ['ing_sub']); c = { ...c, status: 'accepted', tAcc: now, ingredients: { ...c.ingredients, note: clean(p.note) } }; E('INGREDIENTS_REJECTED', 'customer', { note: clean(p.note) }); break; }
      case 'startCooking': { need(isProvider(c, actor), 'Only the chef can start.'); inStatus(c, ['ing_ok'], 'The customer must approve the ingredient list first.'); c = { ...c, status: 'cooking', tCook: now, tAuto: now }; E('COOKING_STARTED', 'chef'); break; }
      case 'toggleCheck': { need(isProvider(c, actor), 'Only the chef can tick the checklist.'); inStatus(c, ['cooking']); if (!C.checklistFor(c).some(i => i.id === p.key)) throw bad('Unknown checklist item.'); const on = !c.checks[p.key]; c = { ...c, checks: { ...c.checks, [p.key]: on } }; if (on) E('CHECK', 'chef', { key: p.key }); break; }
      case 'uploadLabel': { need(isProvider(c, actor), 'Only the chef can upload labels.'); inStatus(c, ['cooking']); c = { ...c, labels: c.labels + 1 }; E('LABELS_UPLOADED', 'chef', { n: c.labels }); break; }
      case 'changeDrop': { need(isCustomer(c, actor), 'Only the customer can change the delivery address.'); if (c.mode !== 'online') throw conflict('Only online bookings have a delivery address.'); if (!isOpen(c) || ['disputed', 'completed', 'delivered'].includes(c.status)) throw conflict('This booking can no longer change its address.'); if (p._lock) throw conflict('The courier already has the meal. The address can no longer change.');
        const line = clean(p.dropLine).slice(0, 200); if (line.length < 5) throw bad('Enter the full delivery address.');
        const g = p.dropGeo && Number.isFinite(Number(p.dropGeo.lat)) && Number.isFinite(Number(p.dropGeo.lng)) && Math.abs(p.dropGeo.lat) <= 90 && Math.abs(p.dropGeo.lng) <= 180 ? { lat: +Number(p.dropGeo.lat).toFixed(5), lng: +Number(p.dropGeo.lng).toFixed(5) } : null;
        const card = p._card, kit = p._kitchen, rk = Number.isFinite(p._routedKm) ? p._routedKm : card && kit && g ? RC.roadKm(card, kit, g) : null, nk = rk != null ? rk : Number(p.dropKm);
        if (!card || !Number.isFinite(nk) || nk < 0 || nk > 200) throw bad('The distance could not be worked out. Pin the new address on the map.');
        const fin = RC.customerCharge(card, nk, { time: c.time, area: line, portions: c.portions }), oldAmt = Number.isFinite(c.logisticsFixed) ? c.logisticsFixed : c.price.logistics, delta = fin.amt - oldAmt;
        let y = { ...c, drop: line, ...(g ? { dropGeo: g } : {}), dropKm: nk, routed: Number.isFinite(p._routedKm), logisticsFixed: fin.amt, chargeParts: fin.parts }; y = { ...y, price: C.priceFor(chef, y) }; y = { ...y, hash: C.fingerprint(y) };
        c = { ...y, walletMove: delta, escrow: { ...y.escrow, held: r2(y.escrow.held + delta), refunded: r2(y.escrow.refunded + (delta < 0 ? -delta : 0)) }, topup: null, dropChanges: [...(c.dropChanges || []), { ts: now, from: c.drop || '', to: line, kmFrom: c.dropKm == null ? null : c.dropKm, kmTo: nk, delta }] };
        E('DROP_CHANGED', 'customer', { from: (c.dropChanges.slice(-1)[0] || {}).from, to: line, km: nk, delta, hash: c.hash }); break; }
      case 'changeSession': { need(isCustomer(c, actor), 'Only the customer can change a booked day.'); const lock = PL.changeLock(c, now); if (lock) throw conflict(lock);
        const pt = p.patch && typeof p.patch === 'object' ? p.patch : {};
        if (pt.skip) { const t = c.escrow.held; c = { ...c, status: 'cancelled', walletMove: -t }; esc({ held: 0, refunded: r2(c.escrow.refunded + t) }); E('CANCELLED', 'customer', { reason: 'Skipped by the customer', refund: t }); break; }
        if (pt.time != null && !isTime(pt.time)) throw bad('That time is not valid.'); if (pt.portions != null && !(Number.isInteger(pt.portions) && pt.portions >= 1 && pt.portions <= 30)) throw bad('Portions must be 1 to 30.'); if (pt.guests != null && !(Number.isInteger(pt.guests) && pt.guests >= 1 && pt.guests <= 30)) throw bad('Guests must be 1 to 30.'); if (pt.hours != null && !(Number.isInteger(pt.hours) && pt.hours >= 2 && pt.hours <= 10)) throw bad('Hours must be 2 to 10.');
        if (pt.dishes != null && !(Array.isArray(pt.dishes) && pt.dishes.length <= 12 && pt.dishes.every(x => isStr(x, 1, 60)))) throw bad('The dishes are not valid.');
        if (pt.qty != null && !(typeof pt.qty === 'object' && !Array.isArray(pt.qty) && Object.keys(pt.qty).length <= 12 && Object.values(pt.qty).every(n => Number.isInteger(n) && n >= 1 && n <= 30))) throw bad('The quantities are not valid.');
        const ch = PL.applyPatch(chef, c, { time: pt.time, portions: pt.portions, guests: pt.guests, hours: pt.hours, dishes: pt.dishes, ...(pt.qty !== undefined ? { qty: pt.qty } : {}) }), delta = ch.delta; let y = { ...ch.y }; y = { ...y, hash: C.fingerprint(y) };
        c = { ...y, walletMove: delta, escrow: { ...y.escrow, held: r2(y.escrow.held + delta), refunded: r2(y.escrow.refunded + (delta < 0 ? -delta : 0)) }, topup: null };
        E('SESSION_CHANGED', 'customer', { date: c.date, time: c.time, dishes: (c.menu.dishes || []).length, delta, hash: c.hash }); break; }
      case 'dispatch': { need(isProvider(c, actor), 'Only the chef can dispatch.'); inStatus(c, ['cooking']); if (c.mode !== 'online') throw conflict('On-site jobs are finished on site.'); if (!C.checklistDone(c)) throw conflict('Complete the compliance checklist first.'); if (!C.labelsOk(c)) throw conflict('Upload a label photo for each packaged ingredient first.');
        c = { ...c, status: 'delivering', tDisp: now, pickup: { where: String(p.where || '').slice(0, 200), name: String(p.name || '').slice(0, 80), ...(Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? { lat: +Number(p.lat).toFixed(5), lng: +Number(p.lng).toFixed(5) } : {}) } }; E('DISPATCHED', 'chef', {}); break; }
      case 'itemsReceived': { need(isProvider(c, actor), 'Only the chef records this.'); if (!(c.rules.ingredients.buyer === 'customer')) throw conflict('The chef buys the groceries on this job.'); if (c.tSupplies) throw conflict('Already recorded.'); inStatus(c, ['accepted', 'ing_sub', 'ing_ok', 'cooking']); c = { ...c, tSupplies: now }; E('ITEMS_RECEIVED', 'chef'); break; }
      case 'itemsContest': { need(isCustomer(c, actor), 'Only the customer can do this.'); if (!c.tSupplies) throw conflict('No arrival time has been recorded.'); if (c.suppliesContest) throw conflict('Already disputed.'); if (!isStr(p.text, 3, 200)) throw bad('Say when you handed the items over.'); c = { ...c, suppliesContest: { text: clean(p.text), ts: now } }; E('ITEMS_CONTESTED', 'customer', { text: c.suppliesContest.text }); break; }
      case 'teamInvite': { need(isProvider(c, actor), 'Only the lead chef can add helpers.'); inStatus(c, ['requested', 'countered'], 'Helpers are added before you sign the job.'); if (!isStr(p.id, 1, 80) || !isStr(p.name, 1, 80)) throw bad('Choose a helper.'); if (p.id === c.chefId) throw bad('You are the lead.'); const r = C.teamAdd(c, { id: clean(p.id), name: clean(p.name), share: p.share }); if (r.error) throw bad(r.error); c = { ...c, team: { ...(c.team || {}), leadId: c.chefId, helpers: [...((c.team || {}).helpers || []), r.helper] } }; E('TEAM_INVITED', 'chef', { text: r.helper.name + ' at ' + r.helper.share + '%' }); break; }
      case 'teamRemove': { need(isProvider(c, actor), 'Only the lead chef can remove helpers.'); inStatus(c, ['requested', 'countered'], 'The team is locked once you sign.'); c = { ...c, team: { ...c.team, helpers: ((c.team || {}).helpers || []).map(h => (h.id === p.id ? { ...h, status: 'removed' } : h)) } }; break; }
      case 'teamRespond': { const h = ((c.team || {}).helpers || []).find(x => x.id === actor.pid && x.status === 'invited'); need(actor.role === 'chef' && !!h, 'There is no open invite for you.'); const acc = p.accept === true; c = { ...c, team: { ...c.team, helpers: c.team.helpers.map(x => (x.id === h.id ? { ...x, status: acc ? 'accepted' : 'declined' } : x)) } }; E(acc ? 'TEAM_ACCEPTED' : 'TEAM_DECLINED', 'chef', { text: h.name }); break; }
      case 'teamNoShow': { need(isProvider(c, actor), 'Only the lead chef can report this.'); inStatus(c, ['accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering', 'delivered']); const h = C.teamOf(c).find(x => x.id === p.id); if (!h) throw conflict('Helper not found.'); const hs = c.team.helpers.map(x => (x.id === h.id ? { ...x, status: 'noshow' } : x)); let add = null; if (p.replacementId) { const r = C.teamAdd({ ...c, team: { ...c.team, helpers: hs } }, { id: clean(p.replacementId), name: clean(p.replacementName || ''), share: h.share }); if (r.error) throw bad(r.error); add = r.helper; } c = { ...c, team: { ...c.team, helpers: [...hs, ...(add ? [add] : [])] } }; E('TEAM_NOSHOW', 'chef', { text: h.name + (add ? '; replacement ' + add.name + ' at ' + add.share + '%' : '; lead covers the share') }); break; }
      case 'proposeWindow': { need(isProvider(c, actor), 'Only the chef can offer a new window.'); if (!C.custDelay(c, now).lost) throw conflict('A new window can be offered once the customer\'s delay has reached the limit.'); if (c.resched && c.resched.state === 'proposed') throw conflict('A window is already offered.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.date)) || !/^\d{2}:\d{2}$/.test(String(p.time))) throw bad('Choose a date and time.'); if (C.svcTs(p.date, p.time) <= now + 36e5) throw bad('Choose a time at least an hour from now.'); c = { ...c, resched: { state: 'proposed', date: p.date, time: p.time, ts: now, fromDate: c.date, fromTime: c.time } }; E('RESCHED_PROPOSED', 'chef', { text: p.date + ' ' + p.time }); break; }
      case 'answerWindow': { need(isCustomer(c, actor), 'Only the customer can answer.'); if (!c.resched || c.resched.state !== 'proposed') throw conflict('There is no new window to answer.'); if (p.accept === true) { c = { ...c, date: c.resched.date, time: c.resched.time, resched: { ...c.resched, state: 'agreed', at: now } }; E('RESCHED_AGREED', 'customer', { text: c.date + ' ' + c.time }); break; } E('RESCHED_DECLINED', 'customer', {}); return act(c, 'settleNoDeal', { why: 'The customer declined the new window.' }, { role: 'system' }, now); }
      case 'noWindow': { need(isProvider(c, actor), 'Only the chef can do this.'); if (!C.custDelay(c, now).lost) throw conflict('This is only for a job delayed by the customer\'s ingredients.'); return act(c, 'settleNoDeal', { why: 'The chef has no free window.' }, { role: 'system' }, now); }
      case 'settleNoDeal': { need(actor.role === 'system', 'System only.'); inStatus(c, ['accepted', 'ing_sub', 'ing_ok']); const d = C.noDealSplit(c), tm = C.teamSplit(c, d.chef); c = { ...c, status: 'cancelled', resched: { ...(c.resched || {}), state: 'nodeal' } }; esc({ held: 0, refunded: (c.escrow.refunded || 0) + d.customer, chefPaid: c.escrow.chefPaid + d.chef, platform: d.platform }); E('NO_DEAL_SETTLED', 'system', { text: String(p.why || '') + ' Chef ' + d.pct + '% ' + d.chef + ', FoodVerse ' + d.platform + ', customer ' + d.customer + '.' }); if (tm.lines.length) { c = { ...c, team: { ...c.team, paid: tm.lines } }; tm.lines.forEach(l => E('TEAM_PAID', 'system', { text: l.name + ': ' + l.amount + ' (' + l.share + '%)' })); } break; }
      case 'resolveContest': { need(actor.role === 'admin', 'Only an admin can rule on this.'); if (!c.suppliesContest || c.suppliesContest.ruled) throw conflict('Nothing to rule on.'); const custTime = p.outcome === 'customer'; if (!custTime && p.outcome !== 'chef') throw bad('Outcome must be customer or chef.'); if (custTime) { if (!Number.isFinite(p.at)) throw bad('Say when the items arrived.'); c = { ...c, tSupplies: p.at }; } c = { ...c, suppliesContest: { ...c.suppliesContest, ruled: p.outcome } }; E('CONTEST_RULED', 'admin', { text: custTime ? 'Customer\'s time accepted.' : 'Chef\'s recorded time stands.' }); break; }
      case 'recallCourier': { need(isProvider(c, actor), 'Only the chef can call a courier.'); inStatus(c, ['delivering']); c = { ...c, courierCalls: (c.courierCalls || 0) + 1 }; E('COURIER_RECALLED', 'chef', { n: c.courierCalls }); break; }
      case 'markDelivered': { need(isProvider(c, actor) || actor.role === 'courier' || actor.role === 'admin', 'Not allowed.'); inStatus(c, ['delivering']); c = { ...c, status: 'delivered', tDelivered: now }; E('DELIVERED', actor.role === 'courier' ? 'courier' : 'chef', {}); break; }
      case 'finishOnsite': { need(isProvider(c, actor), 'Only the chef can finish.'); inStatus(c, ['cooking']); if (c.mode !== 'onsite') throw conflict('Online jobs are dispatched.'); if (!C.checklistDone(c)) throw conflict('Complete the compliance checklist first.'); c = { ...c, status: 'delivered', tDelivered: now }; E('DELIVERED', 'chef'); break; }
      case 'confirm': case 'autoRelease': { const auto = action === 'autoRelease'; if (!auto) need(isCustomer(c, actor), 'Only the customer can confirm.'); else need(actor.role === 'system', 'System only.'); inStatus(c, ['delivered']);
        const held = c.escrow.held, dd = C.lateDeduction(c, now), gets = c.price.chefFee - (c.waitCharge || 0) - dd.amount + (c.mode === 'onsite' ? c.price.logistics : 0), logistics = Math.max(0, held - gets - c.price.platform - dd.amount);
        c = { ...c, status: 'completed', tDone: now }; E(auto ? 'AUTO_RELEASE' : 'CONFIRMED', auto ? 'system' : 'customer');
        if (dd.amount) E('LATE_DEDUCTED', 'system', { amount: dd.amount, text: dd.chefMin + ' min of the chef\'s own delay: ' + dd.pct + '% returned to the customer.' });
        esc({ held: 0, chefPaid: c.escrow.chefPaid + gets, refunded: (c.escrow.refunded || 0) + dd.amount, platform: c.price.platform, courier: (c.escrow.courier || 0) + logistics }); E('FUNDS_RELEASED', 'system', { amount: gets });
        { const tm = C.teamSplit(c, gets); if (tm.lines.length) { c = { ...c, team: { ...c.team, paid: tm.lines } }; tm.lines.forEach(l => E('TEAM_PAID', 'system', { text: l.name + ': ' + l.amount + ' (' + l.share + '%)' })); } } break; }
      case 'cancel': { const byChef = isProvider(c, actor); need(isCustomer(c, actor) || byChef, 'Not allowed.'); inStatus(c, ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok'], 'It is too late to cancel. Report an issue instead.');
        const t = C.cancelTerms(c, byChef ? 'chef' : 'customer', now); c = { ...c, status: 'cancelled' }; esc({ held: 0, refunded: c.escrow.refunded + t.refund, chefPaid: c.escrow.chefPaid + t.chefKeeps }); E('CANCELLED', byChef ? 'chef' : 'customer', { refund: t.refund, kept: t.chefKeeps }); break; }
      case 'dispute': { need(isCustomer(c, actor), 'Only the customer can report an issue.'); inStatus(c, ['cooking', 'delivering', 'delivered']); if (!isStr(p.reason, 3, 120)) throw bad('Say what went wrong.');
        c = { ...c, status: 'disputed', prevStatus: c.status, dispute: { reason: clean(p.reason).slice(0, 120), text: clean(p.text), ts: now, state: 'review' } }; E('DISPUTE_OPENED', 'customer', { reason: c.dispute.reason }); { const l = C.lateOf(c, now); if (l.custSupplies && l.custMin > 0) E('LATENESS_NOTE', 'system', { text: 'Customer-supplied ingredients arrived ' + l.custMin + ' min after they were needed. Chef-attributable delay: ' + l.chefMin + ' min.' }); } esc({ frozen: true }); E('FUNDS_FROZEN', 'system'); break; }
      case 'resolve': { need(actor.role === 'admin', 'Only an admin can resolve a dispute.'); inStatus(c, ['disputed']); const refund = p.outcome === 'refund'; if (!refund && p.outcome !== 'pay') throw bad('Outcome must be refund or pay.');
        const h = c.escrow.held; c = { ...c, status: refund ? 'cancelled' : 'completed', dispute: { ...c.dispute, state: refund ? 'upheld' : 'rejected', by: actor.sub, at: now } }; esc({ frozen: false, held: 0, refunded: c.escrow.refunded + (refund ? h : 0), chefPaid: c.escrow.chefPaid + (refund ? 0 : h) }); E(refund ? 'REFUND' : 'FUNDS_RELEASED', 'system', { amount: h }); break; }
      case 'review': { need(isCustomer(c, actor), 'Only the customer can review.'); inStatus(c, ['completed']); if (c.review) throw conflict('Already reviewed.'); if (!isInt(p.stars, 1, 5)) throw bad('Rate from 1 to 5.'); c = { ...c, review: { stars: p.stars, text: clean(p.text), ts: now } }; break; }
      default: throw bad('Unknown action.');
    }
    return { c };
  }
  /* ---- catering ---- */
  switch (action) {
    case 'accept': { need(isProvider(c, actor), 'Only the caterer can sign.'); inStatus(c, ['requested', 'quoted']); allAcked(c, p.acks); c = acceptCat(c, p.acks, now); break; }
    case 'decline': { need(isProvider(c, actor), 'Only the caterer can decline.'); inStatus(c, ['requested', 'quoted', 'confirmed']); const h = c.escrow.held; c = { ...c, status: 'declined', declineReason: clean(p.reason) || 'Declined' }; esc({ refunded: c.escrow.refunded + h, held: 0 }); E('DECLINED', 'caterer', { reason: c.declineReason }); break; }
    case 'counter': { need(isProvider(c, actor), 'Only the caterer can propose a price.'); inStatus(c, ['requested']); allAcked(c, p.acks); if (!isInt(p.total, 10000, 1e8) || p.total === c.price.total) throw bad('Enter a different total.'); const from = c.price.total; c = { ...c, status: 'quoted', proposedTotal: p.total, pendingAck: p.acks }; E('CAT_COUNTER', 'caterer', { from, to: p.total }); break; }
    case 'acceptQuote': { need(isCustomer(c, actor), 'Only the customer can accept.'); inStatus(c, ['quoted']);
      let y = { ...c, feeOverride: c.proposedTotal }; y = { ...y, price: K.priceFor(cater, y) }; const delta = y.price.total - c.price.total;
      if (delta > 0 && !p._paid) return { c: { ...c, topup: { amount: delta, next: 'acceptQuote' } }, intent: { purpose: 'topup', amount: delta, action: 'acceptQuote' } };
      y = { ...y, hash: K.fingerprint(y), escrow: { ...y.escrow, held: y.escrow.held + delta, refunded: y.escrow.refunded + (delta < 0 ? -delta : 0) }, topup: null }; if (delta < 0) y = { ...y, escrow: { ...y.escrow, held: y.escrow.held + delta } };
      y = C.addEvent(y, 'CAT_COUNTER_OK', 'customer', { total: y.price.total, hash: y.hash }, now); c = acceptCat(y, c.pendingAck || y.hardIds, now); break; }
    case 'submitMenu': { need(isProvider(c, actor), 'Only the caterer can submit the menu.'); inStatus(c, ['confirmed']); if (!Array.isArray(p.list) || !p.list.length || p.list.length > 60) throw bad('Add between 1 and 60 dishes.');
      const list = p.list.map(d => ({ name: clean(d.name).slice(0, 80), allergens: Array.isArray(d.allergens) ? d.allergens.map(a => clean(a).slice(0, 40)).slice(0, 12) : [] })); if (list.some(d => !d.name)) throw bad('Every dish needs a name.');
      const r = K.checkMenu(list, c.needs); if (!r.ok) throw bad((r.conflicts[0] && r.conflicts[0].text) || 'The menu conflicts with guest needs.', { conflicts: r.conflicts });
      c = { ...c, status: 'menu_sub', menu: { list, submittedAt: now, approvedAt: null, note: '', warnings: r.warnings } }; E('MENU_SUBMITTED', 'caterer', { count: list.length, hash: sha256(JSON.stringify(list)).slice(0, 16) }); break; }
    case 'approveMenu': { need(isCustomer(c, actor), 'Only the customer can approve.'); inStatus(c, ['menu_sub']); c = { ...c, status: 'ready', menu: { ...c.menu, approvedAt: now }, tMenu: now }; E('MENU_APPROVED', 'customer', { hash: sha256(JSON.stringify(c.menu.list)).slice(0, 16) }); break; }
    case 'rejectMenu': { need(isCustomer(c, actor), 'Only the customer can ask for changes.'); inStatus(c, ['menu_sub']); c = { ...c, status: 'confirmed', tAcc: now, menu: { list: [], submittedAt: null, approvedAt: null, note: clean(p.note) } }; E('MENU_REJECTED', 'customer', { note: clean(p.note) }); break; }
    case 'start': { need(isProvider(c, actor), 'Only the caterer can start.'); inStatus(c, ['ready'], 'The customer must approve the menu first.'); if (K.eventTs(c) - now > 3 * 36e5) throw conflict('Service can start within 3 hours of the event time.'); c = { ...c, status: 'serving', tServe: now }; E('SERVICE_STARTED', 'caterer'); break; }
    case 'served': { need(isProvider(c, actor), 'Only the caterer can finish.'); inStatus(c, ['serving']); c = { ...c, status: 'served', tServed: now, tDelivered: now }; E('SERVICE_ENDED', 'caterer', { checks: Array.isArray(p.checks) ? p.checks.slice(0, 30) : [] }); break; }
    case 'confirm': case 'autoRelease': { const auto = action === 'autoRelease'; if (!auto) need(isCustomer(c, actor), 'Only the customer can confirm.'); else need(actor.role === 'system', 'System only.'); inStatus(c, ['served']);
      const rel = Math.max(0, c.escrow.held - c.price.platform); c = { ...c, status: 'completed', tDone: now }; E(auto ? 'AUTO_RELEASE' : 'CONFIRMED', auto ? 'system' : 'customer'); esc({ held: 0, paid: c.escrow.paid + rel, platform: c.price.platform }); E('FUNDS_RELEASED', 'system', { amount: rel }); break; }
    case 'cancel': { const byProvider = isProvider(c, actor); need(isCustomer(c, actor) || byProvider, 'Not allowed.'); inStatus(c, ['requested', 'quoted', 'confirmed', 'menu_sub', 'ready'], 'It is too late to cancel. Report an issue instead.');
      if (byProvider) { const h = c.escrow.held, paid = c.escrow.paid; c = { ...c, status: 'cancelled' }; esc({ held: 0, refunded: c.escrow.refunded + h + paid, paid: 0 }); E('CANCELLED', 'caterer', { refund: h + paid }); break; }
      const t = K.cancelTerms(c, now), extra = Math.max(0, t.keeps - c.escrow.paid); c = { ...c, status: 'cancelled' }; esc({ held: 0, refunded: c.escrow.refunded + t.refund, paid: c.escrow.paid + extra }); E('CANCELLED', 'customer', { refund: t.refund, kept: t.keeps }); break; }
    case 'dispute': { need(isCustomer(c, actor), 'Only the customer can report an issue.'); inStatus(c, ['serving', 'served']); if (!isStr(p.reason, 3, 120)) throw bad('Say what went wrong.');
      c = { ...c, status: 'disputed', prevStatus: c.status, dispute: { reason: clean(p.reason).slice(0, 120), text: clean(p.text), ts: now, state: 'review' } }; E('DISPUTE_OPENED', 'customer', { reason: c.dispute.reason }); esc({ frozen: true }); E('FUNDS_FROZEN', 'system'); break; }
    case 'resolve': { need(actor.role === 'admin', 'Only an admin can resolve a dispute.'); inStatus(c, ['disputed']); const refund = p.outcome === 'refund'; if (!refund && p.outcome !== 'pay') throw bad('Outcome must be refund or pay.');
      const h = c.escrow.held; c = { ...c, status: refund ? 'cancelled' : 'completed', dispute: { ...c.dispute, state: refund ? 'upheld' : 'rejected', by: actor.sub, at: now } }; esc({ frozen: false, held: 0, refunded: c.escrow.refunded + (refund ? h : 0), paid: c.escrow.paid + (refund ? 0 : h) }); E(refund ? 'REFUND' : 'FUNDS_RELEASED', 'system', { amount: h }); break; }
    case 'review': { need(isCustomer(c, actor), 'Only the customer can review.'); inStatus(c, ['completed']); if (c.review) throw conflict('Already reviewed.'); if (!isInt(p.stars, 1, 5)) throw bad('Rate from 1 to 5.'); c = { ...c, review: { stars: p.stars, text: clean(p.text), ts: now } }; break; }
    default: throw bad('Unknown action.');
  }
  return { c };
}
function acceptCat(b, acks, now) {
  let y = b; acks.forEach((h, i) => { y = C.addEvent(y, 'CAT_ACK', 'caterer', { id: h }, now + i); });
  y = C.addEvent(y, 'CAT_SIGNED', 'caterer', { hash: y.hash }, now + acks.length);
  const dep = Math.min(y.escrow.held, y.price.deposit);
  return C.addEvent({ ...y, status: 'confirmed', ack: acks, tAcc: now, escrow: { ...y.escrow, held: y.escrow.held - dep, paid: y.escrow.paid + dep } }, 'DEPOSIT_RELEASED', 'system', { amount: dep }, now + acks.length + 1);
}

/* ------------------------------ integrity ------------------------------ */
export function integrity(c) {
  const e = c.escrow, sum = e.held + (e[paidKey(c)] || 0) + e.refunded + e.platform + (e.courier || 0);
  const chain = C.verifyLedger(c.ledger), fp = (c.kind === 'chef' ? C.fingerprint(c) : K.fingerprint(c)) === c.hash;
  const settled = ['completed', 'cancelled', 'declined', 'expired'].includes(c.status);
  const balanced = c.payment.status !== 'paid' ? true : sum === c.price.total && (!settled || e.held === 0);
  return { chainOk: chain.ok, chainAt: chain.ok ? null : chain.at, events: c.ledger.length, fingerprintOk: fp, escrowBalanced: balanced, sum, total: c.price.total, ok: chain.ok && fp && balanced };
}
export const isOpen = c => !['completed', 'cancelled', 'declined', 'expired'].includes(c.status);
export const respondMs = c => (c.kind === 'chef' ? C.RESPOND_HOURS : K.RESPOND_HOURS) * 36e5;
export const autoMs = c => (c.kind === 'chef' ? C.AUTO_RELEASE_HOURS : K.AUTO_HOURS) * 36e5;
/* Scheduled work: unanswered requests expire with a full refund, delivered work auto-releases. */
export function dueActions(c, now) {
  const out = []; if (c.chargeback && c.chargeback.state === 'open') return out;
  if (c.payment.status === 'paid' && ['requested', 'quoted'].includes(c.status) && now - c.createdAt > respondMs(c)) out.push('expire');
  if (c.kind === 'chef' && c.status === 'delivered' && now - (c.tDelivered || now) > autoMs(c)) out.push('autoRelease');
  if (c.kind === 'chef' && c.resched && c.resched.state === 'proposed' && now - c.resched.ts > C.lateRule(c).answerHrs * 36e5) out.push('windowExpired');
  if (c.kind === 'catering' && c.status === 'served' && now - (c.tServed || now) > autoMs(c)) out.push('autoRelease');
  return out;
}
export function expire(c, now) {
  const h = c.escrow.held; let y = { ...c, status: 'declined', declineReason: 'No response' }; y = { ...y, escrow: { ...y.escrow, refunded: y.escrow.refunded + h, held: 0 } };
  return C.addEvent(y, 'DECLINED', 'system', { reason: 'No response in time' }, now);
}
export { ACTIVE_CHEF, paidKey, uid, HttpError };
