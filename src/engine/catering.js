// @ts-nocheck  (shared with the browser build; object shapes are built up step by step, so the server type gate skips this file)
import { r2 } from '../data/money.js';
import { sha256 } from '../core/sha256';
import { canon, fmtDate, fmtTime, naira, addDays, isoDay } from '../core/format';
import * as C from './contract';
import { STYLES, ADDONS, SIZES, catererOf } from '../data/catering';

/* Catering booking engine. Pure functions, reusing the chef-contract ledger and allergen scanner. */
export const CSTATUS = {
  requested: ['Awaiting caterer', 'gold'], quoted: ['New price proposed', 'gold'], confirmed: ['Confirmed, menu next', 'ok'], menu_sub: ['Approve the menu', 'warn'],
  ready: ['Menu approved', 'ok'], serving: ['Service in progress', 'ok'], served: ['Confirm service', 'warn'], completed: ['Completed', 'ok'],
  declined: ['Declined', 'danger'], cancelled: ['Cancelled', 'danger'], disputed: ['Under review', 'danger'],
};
export const CACTIVE = ['requested', 'quoted', 'confirmed', 'menu_sub', 'ready', 'serving', 'served', 'disputed'];
export const DEPOSIT_PCT = .3, RESPOND_HOURS = 24, AUTO_HOURS = 24;

export const sizeOf = n => SIZES.find(s => n >= s.min && n <= s.max) || SIZES[SIZES.length - 1];
export const discountFor = n => (n >= 200 ? .12 : n >= 100 ? .08 : n >= 50 ? .05 : 0);
export const staffFor = (guests, style) => Math.max(2, Math.ceil(guests / style.staffPer));

export const defaultNeeds = user => ({ veg: 0, halal: 0, kids: 0, allergens: (user.allergens || []).map(name => ({ name, severity: (user.severity || {})[name] || 'severe', guests: 1 })) });
export const defaultEvent = (caterer, user, addr) => {
  const pkg = caterer.packages[0], guests = Math.max(caterer.minGuests, 30);
  return { catererId: caterer.id, step: 1, type: 'Birthday', date: isoDay(addDays(caterer.leadDays + 5)), time: '14:00', addressId: addr ? addr.id : null, venue: '', guests, style: caterer.styles[0], packageId: pkg.id, addons: { staff: true, equip: true }, menuNotes: '', needs: defaultNeeds(user), likes: user.likes || '', dislikes: user.dislikes || '', privacy: { alias: true, nda: false, noPhotos: false }, pay: null, confirmed: false };
};

export function problems(caterer, e, now = Date.now()) {
  const out = [];
  if (e.guests < caterer.minGuests) out.push(`${caterer.name} caters for at least ${caterer.minGuests} guests.`);
  if (e.guests > caterer.maxGuests) out.push(`${caterer.name} caters for up to ${caterer.maxGuests} guests.`);
  if (!e.date) out.push('Choose a date.');
  else if (new Date(e.date + 'T' + e.time + ':00').getTime() - now < caterer.leadDays * 864e5) out.push(`Book at least ${caterer.leadDays} days ahead.`);
  if (!e.addressId && !String(e.venue).trim()) out.push('Add the event venue.');
  if (e.type === 'Other' && String(e.typeNote || '').trim().length < 3) out.push('Tell the caterer what you are celebrating.');
  return out;
}

export function priceFor(caterer, e) {
  const pkg = caterer.packages.find(p => p.id === e.packageId) || caterer.packages[0], style = STYLES.find(s => s.id === e.style) || STYLES[0];
  const disc = discountFor(e.guests), base = pkg.perHead * style.mult, perHead = Math.round(base * (1 - disc) / 50) * 50;
  const food = perHead * e.guests, lines = [];
  ADDONS.filter(a => caterer.addons.includes(a.id) && e.addons[a.id]).forEach(a => {
    const qty = a.unit === 'staff' ? staffFor(e.guests, style) : a.unit === 'guest' ? e.guests : 1;
    lines.push({ id: a.id, label: a.label, qty, unit: a.unit, amount: a.price * qty });
  });
  const addons = lines.reduce((t, l) => t + l.amount, 0), delivery = caterer.delivery;
  const dz = e.discounts || {}, offerDisc = Math.round((food + addons) * (dz.providerPct || 0) / 100 / 10) * 10, netFood = food + addons - offerDisc;
  const fullFee = Math.round((netFood + delivery) * C.CFG.caterFeePct / 100 / 10) * 10, feeDisc = Math.round(fullFee * Math.min(100, dz.feePct || 0) / 100 / 10) * 10, codeDisc = C.codeOff(dz.code, fullFee - feeDisc), platform = fullFee - feeDisc - codeDisc, computed = netFood + delivery + platform;
  const total = e.feeOverride != null ? e.feeOverride : computed, deposit = Math.round(total * C.CFG.depositPct / 10000) * 100;
  return { perHead, listPerHead: Math.round(pkg.perHead * style.mult), discount: disc, food, lines, addons, delivery, platform, fullFee, feeDisc, codeDisc, offerDisc, total, deposit, balance: total - deposit, computed };
}

/* ---------- clauses ---------- */
export function buildClauses(b, caterer) {
  const r = b.needs, p = b.price, I = (id, text, kind = 'std') => ({ id, text, kind });
  const pkg = caterer.packages.find(x => x.id === b.packageId) || caterer.packages[0], style = STYLES.find(s => s.id === b.style) || STYLES[0];
  const al = r.allergens.filter(a => a.guests > 0), sec = [];
  sec.push({ n: '1', title: 'Event and service', items: [
    I('1.1', `Customer "${b.alias}" hires ${caterer.name} for a ${b.type.toLowerCase()} for ${b.guests} guests on ${fmtDate(b.date)} at ${fmtTime(b.time)} (±20 minutes).`),
    I('1.2', `Service: ${style.label.toLowerCase()} using the "${pkg.name}" package. Venue: ${b.venueLabel || 'as agreed'}.`),
    I('1.3', `Menu: ${pkg.dishes.map(d => d.name).join(', ')}${b.menuNotes ? '. Notes: ' + b.menuNotes : ''}. The final menu is confirmed in writing before the event.`),
  ] });
  const hard = []; let k = 0;
  al.forEach(a => hard.push(I(`2.${++k}`, `ALLERGEN EXCLUSION (${a.severity === 'severe' ? 'life-threatening' : 'sensitivity'}, ${a.guests} guest${a.guests > 1 ? 's' : ''}): no dish served to those guests may contain or be cross-contaminated with ${a.name.toLowerCase()}. Any ${a.name.toLowerCase()}-containing dish at the event must be on a separate, labelled line.`, 'hard')));
  if (al.length) {
    hard.push(I(`2.${++k}`, 'ALLERGEN LABELS: every dish carries a card listing its allergens. Dishes for guests with allergies are prepared first on cleaned surfaces with separate utensils and oil.', 'hard'));
    hard.push(I(`2.${++k}`, 'SERVING LINE: allergen-free dishes are served from their own covered containers with their own serving spoons, and staff are briefed on which guests are affected.', 'hard'));
  }
  if (r.veg > 0) hard.push(I(`2.${++k}`, `VEGETARIAN: ${r.veg} vegetarian portion${r.veg > 1 ? 's' : ''} are prepared separately from meat and fish and are labelled.`, 'hard'));
  if (r.halal > 0) hard.push(I(`2.${++k}`, `HALAL: ${r.halal} halal portion${r.halal > 1 ? 's' : ''} use certified halal meat and are prepared and served separately.`, 'hard'));
  (r.custom || []).filter(x => x.must).forEach(x => hard.push(I(`2.${++k}`, `CUSTOMER RULE (must follow): ${x.text}`, 'hard')));
  hard.push(I(`2.${++k}`, 'MENU DISCLOSURE: at least 72 hours before the event the caterer submits the final dish list with every ingredient allergen declared. Cooking starts only after the customer approves it.', 'hard'));
  hard.push(I(`2.${++k}`, 'NO SUBSTITUTIONS: any change to the approved menu needs the customer\'s approval first.', 'hard'));
  sec.push({ n: '2', title: 'Food-safety and dietary rules (must follow)', items: hard });
  const soft = [];
  if (r.kids > 0) soft.push(I('3.1', `${r.kids} child portions at a smaller size.`, 'soft'));
  if (b.likes) soft.push(I('3.2', `Likes: ${b.likes}.`, 'soft'));
  if (b.dislikes) soft.push(I('3.3', `Dislikes (avoided where possible): ${b.dislikes}.`, 'soft'));
  (r.custom || []).filter(x => !x.must).forEach(x => soft.push(I(`3.${soft.length + 1}`, `Preference: ${x.text}`, 'soft')));
  if (!soft.length) soft.push(I('3.1', 'No extra taste preferences were set.', 'soft'));
  sec.push({ n: '3', title: 'Guests and taste', items: soft });
  const lines = p.lines.map(l => `${l.label.toLowerCase()} ${naira(l.amount)}`).join(', ');
  const pv = []; let j = 0; const pr = b.privacy;
  if (pr.alias) pv.push(I(`4.${++j}`, `The caterer sees the customer only as "${b.alias}" until the day of the event.`, 'hard'));
  if (pr.noPhotos) pv.push(I(`4.${++j}`, 'No photos or videos of guests, the venue or the family by caterer staff.', 'hard'));
  if (pr.nda) pv.push(I(`4.${++j}`, 'The caterer and staff keep everything seen or heard at the event confidential (NDA).', 'hard'));
  pv.push(I(`4.${++j}`, 'Staff wear identification and are supplied by the caterer, who is responsible for their conduct.'));
  sec.push({ n: '4', title: 'Privacy and conduct', items: pv });
  sec.push({ n: '5', title: 'Price and escrow', items: [
    I('5.1', `${b.guests} guests at ${naira(p.perHead)} each = ${naira(p.food)}${lines ? `; ${lines}` : ''}; setup and delivery ${naira(p.delivery)}; FoodVerse fee ${naira(p.platform)}. Total ${naira(p.total)}.`),
    I('5.2', `The full amount is held in escrow when the request is sent. ${naira(p.deposit)} (${C.CFG.depositPct}%) is released to the caterer on confirmation to buy ingredients and book staff. The balance is released when the customer confirms the service, or ${AUTO_HOURS} hours after service if no issue is reported.`),
    I('5.3', `If the caterer declines or does not respond within ${RESPOND_HOURS} hours, everything is refunded.`),
  ] });
  sec.push({ n: '6', title: 'Changes and cancellation', items: [
    I('6.1', 'Before the caterer confirms: free cancellation, full refund.'),
    I('6.2', 'After confirmation the deposit is non-refundable. Cancelling 14 or more days before the event keeps only the deposit. 7 to 14 days: 50% of the total is kept. Under 7 days: 75%.'),
    I('6.3', 'Guest numbers can go up at any time. They can go down by up to 10% until 7 days before the event, at no charge.'),
    I('6.4', 'If the caterer cancels at any time, the customer is refunded in full and the caterer\'s rating is penalised.'),
  ] });
  sec.push({ n: '7', title: 'Breach and disputes', items: [
    I('7.1', 'If any "must follow" rule is broken, or an undeclared allergen is found, service stops and escrow is frozen immediately.'),
    I('7.2', 'FoodVerse reviews photos, the menu approval and this log within 24 hours.'),
    I('7.3', 'If anyone shows signs of an allergic reaction: stop eating, use prescribed medication and call 112 first. Report afterwards.'),
  ] });
  sec.push({ n: '8', title: 'Limits', items: [
    I('8.1', 'The customer is responsible for declaring guest allergies accurately and completely. FoodVerse verifies caterer registration and kitchen declarations and enforces these rules through the platform, but cannot guarantee any food is free of an allergen.'),
    I('8.2', 'This is a digital agreement signed in the app, recorded in a tamper-evident log. It is not legal advice.'),
  ] });
  return sec;
}
export const hardIds = secs => secs.flatMap(s => s.items).filter(i => i.kind === 'hard').map(i => i.id);
export const eventLabel = b => (b.type === 'Other' && b.typeNote ? `Other: ${b.typeNote}` : b.type);
export const terms = b => ({ caterer: b.catererId, type: b.type, date: b.date, time: b.time, guests: b.guests, style: b.style, pkg: b.packageId, addons: b.addons, needs: b.needs, privacy: b.privacy, total: b.price.total });
export const fingerprint = b => sha256(canon(terms(b)));

export function checkMenu(list, needs) {
  return C.checkIngredients(list, { allergens: needs.allergens.filter(a => a.guests > 0) });
}

export function cancelTerms(b, now = Date.now()) {
  const held = b.escrow.held, paid = b.escrow.paid;
  if (['requested', 'quoted'].includes(b.status)) return { refund: held, keeps: 0, text: 'The caterer has not confirmed yet: full refund.' };
  const days = (new Date(b.date + 'T' + b.time + ':00').getTime() - now) / 864e5, total = b.price.total;
  const pct = days >= 14 ? 0 : days >= 7 ? .5 : .75, keep = Math.min(total, Math.max(paid, r2(total * pct)));
  return { refund: Math.min(held, Math.max(0, total - keep)), keeps: keep, text: pct === 0 ? `14 or more days before the event: only the ${naira(paid)} deposit is kept.` : `${pct * 100}% of the total (${naira(keep)}) is kept because it is under ${pct === .5 ? 14 : 7} days to the event.` };
}

export function newCatering({ id, caterer, draft, user, now = Date.now() }) {
  const parts = (user.name || 'Guest').split(' ');
  const base = { id, kind: 'catering', typeNote: String(draft.typeNote || '').trim().slice(0, 140), catererId: caterer.id, alias: draft.alias || (parts[0] + ' ' + (parts[1] ? parts[1][0] + '.' : '')).trim(), mine: draft.mine !== false, discounts: draft.discounts || null, type: draft.type, date: draft.date, time: draft.time, guests: draft.guests, style: draft.style, packageId: draft.packageId, addons: draft.addons, menuNotes: draft.menuNotes || '', needs: draft.needs, likes: draft.likes || '', dislikes: draft.dislikes || '', privacy: draft.privacy, addressId: draft.addressId, venueLabel: draft.venueLabel, area: draft.area, status: 'requested', createdAt: now, menu: { list: [], submittedAt: null, approvedAt: null, note: '' }, review: null, dispute: null, ledger: [], ack: [] };
  base.price = priceFor(caterer, base);
  const clauses = buildClauses(base, caterer);
  let b = { ...base, hash: fingerprint(base), hardIds: hardIds(clauses), escrow: { held: base.price.total, paid: 0, refunded: 0, platform: 0, frozen: false }, pay: draft.pay };
  b = C.addEvent(b, 'REQUEST_SIGNED', 'customer', { hash: b.hash }, now);
  b = C.addEvent(b, 'ESCROW_HELD', 'system', { amount: b.price.total }, now + 1);
  return b;
}
export { catererOf };

export const eventTs = b => new Date(b.date + 'T' + b.time + ':00').getTime();

export const contractText = b => `FOODVERSE CATERING CONTRACT ${b.id}\nFingerprint: ${b.hash}\n\n` + buildClauses(b, catererOf(b.catererId)).map(s => `${s.n}. ${s.title.toUpperCase()}\n` + s.items.map(i => `  ${i.id} ${i.kind === 'hard' ? '[MUST FOLLOW] ' : ''}${i.text}`).join('\n')).join('\n\n') + '\n';
