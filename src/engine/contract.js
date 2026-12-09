// @ts-nocheck  (shared with the browser build; object shapes are built up step by step, so the server type gate skips this file)
import { r2 } from '../data/money.js';
import { estimateForChef } from '../data/dishprice.js';
import { sha256 } from '../core/sha256';
import { canon, fmtDate, fmtTime, naira, serviceTs } from '../core/format';

/* Platform settings the admin console can change. Mutated by the store; read when a new quote is built. */
export const CFG = { chefFeePct: 8, caterFeePct: 6, depositPct: 30, cancelFreeHrs: 48, cancelMidHrs: 24, cancelMidPct: 25, cancelLatePct: 50, lateStepMin: 30, lateStepPct: 10, lateMaxPct: 50, custCutMin: 60, noDealChefPct: 50, windowAnswerHrs: 12 };
/* the late-cancellation rule is set by an admin. It is copied onto each booking when it is made, so a later change never alters a booking already signed. */
/* customer-delay and chef-lateness rules; a signed booking keeps the rule it was made under */
export const svcTs = serviceTs;
export const lateRule = b => (b && b.lateRule) || { stepMin: CFG.lateStepMin, stepPct: CFG.lateStepPct, maxPct: CFG.lateMaxPct, cutMin: CFG.custCutMin, noDealPct: CFG.noDealChefPct, answerHrs: CFG.windowAnswerHrs };
export const cancelPolicy = (b) => (b && b.cancelPolicy) || { free: CFG.cancelFreeHrs, mid: CFG.cancelMidHrs, midPct: CFG.cancelMidPct, latePct: CFG.cancelLatePct };

/* =====================================================================
   FoodVerse chef contract engine
   Pure functions: no UI, no storage. The store calls these, and a backend can reuse them.
   ===================================================================== */

export const STATUS = {
  requested: ['Awaiting response', 'gold'], countered: ['Chef proposed a change', 'gold'], accepted: ['Contract active', 'ok'],
  ing_sub: ['Ingredient list to approve', 'warn'], ing_ok: ['Ingredients approved', 'ok'], cooking: ['Cooking', 'ok'],
  delivering: ['On the way', 'ok'], delivered: ['Confirm delivery', 'warn'], completed: ['Completed', 'ok'],
  declined: ['Declined', 'danger'], cancelled: ['Cancelled', 'danger'], disputed: ['Under review', 'danger'], expired: ['Expired', 'danger'],
};
export const ACTIVE = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering', 'delivered', 'disputed'];
export const statusLabel = b => b.status === 'delivered' && b.mode === 'onsite' ? 'Confirm service' : STATUS[b.status][0];

export const GENESIS = '0'.repeat(64);
export const MIN_HOURS = 3;
export const RESPOND_HOURS = 12;
export const AUTO_RELEASE_HOURS = 24;

/* ---------- default customer rulebook ---------- */
export const defaultRules = (user, mode = 'online') => ({
  allergens: (user.allergens || []).map(name => ({ name, severity: (user.severity || {})[name] || 'severe' })),
  cross: { utensils: true, surfaces: true, oil: true },
  goals: user.goals?.filter(g => g !== 'No preference') || [],
  kcal: 700, spice: 'Medium',
  likes: user.likes || '', dislikes: user.dislikes || '',
  hygiene: { gloves: true, handwash: true, equipment: mode === 'onsite' ? false : true, cleanup: mode === 'onsite' },
  privacy: { alias: true, noPhotos: true, idCheck: mode === 'onsite', alone: mode === 'onsite', nda: false, hideAddress: true },
  ingredients: { approval: '24', labels: true, buyer: 'chef' },
  customHygiene: [], custom: [],
});

/* ---------- pricing ---------- */
/* A promo code on a chef or catering booking is paid by FoodVerse out of its own fee: it can never push the fee below zero. */
export const codeOff = (c, rem) => (!c || rem <= 0 ? 0 : Math.min(rem, c.type === 'pct' ? Math.min(c.cap || Infinity, Math.round(rem * c.value / 100 / 10) * 10) : c.value));
/* ---------- what is cooked: dishes, and how many of each ----------
   menu = { dishes: [name], qty?: { name: portions }, notes? }. Without qty every portion is the whole menu, so each dish's extra is charged on every portion;
   with qty each dish has its own number, which is how a household where two people want one meal and two want others is captured. */
export const sameDish = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/* the dish's extra per portion: the chef's own price when set, nothing for the rest of the chef's list, a guide estimate for a dish typed in */
export const dishExtraOf = (chef, dish) => {
  const rates = chef.dishRates || {}, k = Object.keys(rates).find(x => sameDish(x, dish)); if (k) return Math.round(+rates[k] || 0);
  return (chef.specialties || []).some(x => sameDish(x, dish)) ? 0 : estimateForChef(chef.dishRates, dish);
};
export const isEstimate = (chef, dish) => !Object.keys(chef.dishRates || {}).some(x => sameDish(x, dish)) && !(chef.specialties || []).some(x => sameDish(x, dish));
/* A dish that is not on the chef's list is priced by a guide until the chef answers. quoteOf says where each one stands:
   asked (chef has not answered), proposed (chef named another price, the customer decides), confirmed, declined (the chef does not cook it) */
export const priceOverride = (b, dish) => { const o = (b && b.dishPrices) || {}, k = Object.keys(o).find(x => sameDish(x, dish)); return k ? Math.round(+o[k]) : null; };
export const quoteOf = (chef, b, dish) => {
  const q = (b.dishQuotes || {})[dish]; if (q) return q;
  const ov = priceOverride(b, dish); if (ov != null) return { status: 'confirmed', each: ov, guide: dishExtraOf(chef, dish) };
  return isEstimate(chef, dish) ? { status: 'asked', each: dishExtraOf(chef, dish), guide: dishExtraOf(chef, dish) } : null;
};
export const openQuotes = (chef, b) => ((b.menu && b.menu.dishes) || []).filter(d => (quoteOf(chef, b, d) || {}).status === 'asked');
export function cleanMenu(m) {
  const dishes = [...new Set(((m && m.dishes) || []).map(x => String(x).trim().slice(0, 60)).filter(Boolean))].slice(0, 12), out = { ...(m || {}), dishes };
  if (m && m.qty && typeof m.qty === 'object') { const q = {}; dishes.forEach(d => { const n = Math.round(+m.qty[d]); if (n >= 1 && n <= 30) q[d] = n; }); if (Object.keys(q).length) out.qty = q; else delete out.qty; } else delete out.qty;
  return out;
}
export const cleanRecipient = r => { if (!r || typeof r !== 'object') return null; const name = String(r.name || '').trim().slice(0, 60); if (!name) return null; return { name, phone: String(r.phone || '').replace(/[^0-9+ ]/g, '').trim().slice(0, 20) }; };
export const recipientText = r => (r && r.name ? 'Deliver to ' + r.name + (r.phone ? ', ' + r.phone : '') : '');
export const qtyTotal = m => (m && m.qty ? Object.values(m.qty).reduce((t, n) => t + n, 0) : 0);
/* "2 x Jollof rice, 1 x Egusi soup" */
export const menuText = (m, none = 'Menu agreed in chat') => { const d = (m && m.dishes) || []; return d.length ? d.map(x => (m.qty && m.qty[x] ? m.qty[x] + ' × ' : '') + x).join(', ') : none; };
export function priceFor(chef, b) {
  const dishes = (b.menu && b.menu.dishes) || [], units = b.mode === 'online' ? b.portions : b.guests;
  const dishLines = dishes.map(d => { const q = b.menu.qty && b.menu.qty[d] != null ? b.menu.qty[d] : units, ov = priceOverride(b, d), each = ov != null ? ov : dishExtraOf(chef, d); return { dish: d, qty: q, each, total: each * q, est: ov == null && isEstimate(chef, d) }; });
  let dishExtra = dishLines.reduce((t, l) => t + l.total, 0); const core = b.mode === 'online' ? chef.rate.portion * b.portions : chef.rate.hour * b.hours;
  dishExtra = Math.max(dishExtra, -Math.round(core * 0.4 / 10) * 10); /* dishes can lower the price, never by more than 40% of the standard rate */
  const base = core + dishExtra;
  const dz = b.discounts || {}, listFee = b.feeOverride != null ? b.feeOverride : base;
  /* A fee the chef and customer agreed by counter-offer is final; the chef's own discount only applies to the listed rate. */
  const offerDisc = b.feeOverride != null ? 0 : Math.round(base * (dz.providerPct || 0) / 100 / 10) * 10, chefFee = listFee - offerDisc;
  const per = b.mode === 'online' ? 3200 : 4200;
  const groceries = b.rules.ingredients.buyer === 'chef' ? Math.round(units * per / 100) * 100 : 0;
  const logistics = b.mode === 'online' ? (Number.isFinite(b.logisticsFixed) ? b.logisticsFixed : 1500) : chef.travel;
  const fullFee = Math.round(chefFee * CFG.chefFeePct / 100 / 10) * 10, feeDisc = Math.round(fullFee * Math.min(100, dz.feePct || 0) / 100 / 10) * 10, codeDisc = codeOff(dz.code, fullFee - feeDisc), platform = fullFee - feeDisc - codeDisc;
  return { chefFee, listFee, offerDisc, dishExtra, dishLines, groceries, logistics, platform, fullFee, feeDisc, codeDisc, total: chefFee + groceries + logistics + platform };
}

/* ---------- clauses: the human-readable contract, generated from the rulebook ---------- */
export function buildClauses(b, chef) {
  const r = b.rules, p = b.price, on = b.mode === 'online';
  const sec = [];
  const I = (id, text, kind = 'std') => ({ id, text, kind });
  sec.push({ n: '1', title: 'Parties and service', items: [
    I('1.1', `Customer "${b.alias}" (identity verified by FoodVerse) hires ${chef.name} (ID verified) through FoodVerse.`),
    I('1.2', on
      ? `Service: the chef cooks ${b.portions} portion${b.portions > 1 ? 's' : ''} in their own kitchen (${chef.kitchen.where}). FoodVerse delivers the food to the customer on ${fmtDate(b.date)} at ${fmtTime(b.time)} (±15 minutes).`
      : `Service: the chef cooks for ${b.guests} guest${b.guests > 1 ? 's' : ''} at the customer's home on ${fmtDate(b.date)}, arriving at ${fmtTime(b.time)} (±15 minutes) for up to ${b.hours} hours.`),
    I('1.3', `Menu agreed: ${b.menu.dishes.length ? b.menu.dishes.map(x => (b.menu.qty && b.menu.qty[x] ? b.menu.qty[x] + ' × ' : '') + x).join('; ') : 'to be agreed in chat before cooking'}${b.menu.notes ? '. Notes: ' + b.menu.notes : ''}.`),
  ] });
  const hard = [];
  r.allergens.forEach((a, i) => hard.push(I(`2.${i + 1}`, `ALLERGEN EXCLUSION (${a.severity === 'severe' ? 'life-threatening' : 'sensitivity'}): no ingredient, stock, seasoning, oil, garnish or sauce may contain or be derived from ${a.name.toLowerCase()}${a.name === 'Shellfish' ? ' (including crayfish, shrimp paste and seafood stock cubes)' : a.name === 'Nuts' ? ' (including groundnut oil and yaji spice)' : ''}.`, 'hard')));
  let k = r.allergens.length;
  const cc = [r.cross.utensils && 'separate, freshly washed utensils and boards', r.cross.surfaces && 'sanitised surfaces and cookware', r.cross.oil && 'fresh oil only, never a shared fryer'].filter(Boolean);
  if (r.allergens.length && cc.length) hard.push(I(`2.${++k}`, `CROSS-CONTACT CONTROLS: the chef will use ${cc.join(', ')}.`, 'hard'));
  hard.push(I(`2.${++k}`, `INGREDIENT DISCLOSURE: the chef submits a complete ingredient list (brands, seasoning cubes and oils included) at least ${r.ingredients.approval} hours before cooking. Cooking starts only after the customer approves it.`, 'hard'));
  hard.push(I(`2.${++k}`, 'NO SUBSTITUTIONS: any change to the approved list needs the customer\'s approval first.', 'hard'));
  if (r.ingredients.labels) hard.push(I(`2.${++k}`, 'LABEL PROOF: the chef photographs the label of every packaged ingredient at cooking time and uploads it to the contract.', 'hard'));
  sec.push({ n: '2', title: 'Food-safety rules (must follow)', items: hard });
  const soft = [];
  if (r.goals.length) soft.push(I('3.1', `Diet goals: ${r.goals.join(' and ').toLowerCase()}, about ${r.kcal} kcal per portion. The chef shares estimated macros with the menu.`, 'soft'));
  soft.push(I('3.2', `Spice level: ${r.spice.toLowerCase()}.`, 'soft'));
  if (r.likes) soft.push(I('3.3', `Likes (the chef will favour these): ${r.likes}.`, 'soft'));
  if (r.dislikes) soft.push(I('3.4', `Dislikes (the chef will avoid these): ${r.dislikes}.`, 'soft'));
  sec.push({ n: '3', title: 'Diet goals and taste', items: soft });
  const pv = [];
  const pr = r.privacy; let j = 0;
  if (pr.alias) pv.push(I(`4.${++j}`, `The chef sees the customer only as "${b.alias}". Real name, phone and email stay hidden.`, 'hard'));
  if (on) pv.push(I(`4.${++j}`, 'The customer\'s address is never shown to the chef. Only the FoodVerse courier sees it.', 'hard'));
  if (pr.noPhotos) pv.push(I(`4.${++j}`, on ? 'The chef will not mention or post the customer or their order on social media.' : 'No photos or videos of the customer, their family, their home or their documents.', 'hard'));
  if (!on && pr.idCheck) pv.push(I(`4.${++j}`, 'On arrival the chef shows ID and a one-time arrival code that the customer checks in the app before opening the door.', 'hard'));
  if (!on && pr.alone) pv.push(I(`4.${++j}`, 'The chef arrives alone. No assistants or visitors.', 'hard'));
  if (pr.nda) pv.push(I(`4.${++j}`, 'The chef keeps everything seen or heard during the job confidential (NDA).', 'hard'));
  pv.push(I(`4.${++j}`, 'Booking details are deleted from FoodVerse chef view 30 days after completion.', 'std'));
  sec.push({ n: '4', title: 'Privacy and conduct', items: pv });
  const hy = []; j = 0;
  if (r.hygiene.handwash) hy.push(I(`5.${++j}`, 'Hands washed before cooking and after handling raw food.', 'std'));
  if (r.hygiene.gloves) hy.push(I(`5.${++j}`, 'Clean apron and gloves for ready-to-eat food.', 'std'));
  if (!on && r.hygiene.equipment) hy.push(I(`5.${++j}`, 'The chef brings their own knives and equipment.', 'std'));
  if (!on && r.hygiene.cleanup) hy.push(I(`5.${++j}`, 'The kitchen is cleaned and left tidy before the chef leaves.', 'std'));
  if (on) hy.push(I(`5.${++j}`, 'Food is sealed in tamper-evident packaging and kept hot or chilled until the courier collects it.', 'std'));
  (r.customHygiene || []).forEach((x, i) => hy.push(I(`5.${++j}`, `CUSTOMER HYGIENE REQUIREMENT: ${x}`, 'hard')));
  sec.push({ n: '5', title: 'Hygiene', items: hy });
  const cu = (r.custom || []);
  if (cu.length) sec.push({ n: 'A', title: 'Additional rules from the customer', items: cu.map((x, i) => I(`A.${i + 1}`, x.must ? `MUST: ${x.text}` : `Preference: ${x.text}`, x.must ? 'hard' : 'soft')) });
  sec.push({ n: '6', title: 'Price and escrow', items: [
    I('6.1', `Chef fee ${naira(p.chefFee)}${p.groceries ? `, groceries (estimate) ${naira(p.groceries)}` : ', groceries supplied by the customer'}, ${on ? 'delivery' : 'travel'} ${naira(p.logistics)}, FoodVerse service fee ${naira(p.platform)}. Total ${naira(p.total)}.`),
    I('6.2', `The full amount is held in escrow when the request is sent. ${p.groceries ? `Groceries (${naira(p.groceries)}) are released when the customer approves the ingredient list. ` : ''}The rest is released when the customer confirms the service, or automatically ${AUTO_RELEASE_HOURS} hours after delivery if no issue is reported.`),
    I('6.3', 'If the chef declines or does not respond within ' + RESPOND_HOURS + ' hours, the full amount is refunded.'),
  ] });
  sec.push({ n: '7', title: 'Timing', items: [
    I('7.1', 'Grace period of 15 minutes. After that, 10% of the chef fee is deducted for every full 30 minutes of delay that is the chef\'s own (up to 50%), and returned to the customer when the job is paid out. Time lost because customer-supplied ingredients arrived late is not counted.'),
    I('7.2', 'If the chef is more than 90 minutes late, the customer may cancel for a full refund.'),
    ...((r => [I('7.3', `If customer-supplied ingredients arrive ${r.cutMin} minutes or more after they were needed, the chef\'s time may have run into another job. The chef may offer a new cooking window, and the customer may accept or decline within ${r.answerHrs} hours. The chef is not blamed for the delay. If no new window is agreed, the booking ends: the chef keeps ${r.noDealPct}% of the chef fee, FoodVerse keeps its platform fee, and the rest is returned to the customer.`)])(lateRule(b))),
  ] });
  sec.push({ n: '8', title: 'Changes and cancellation', items: [
    I('8.1', 'Before the chef accepts: free cancellation, full refund.'),
    I('8.2', (cp => `Customer cancels ${cp.free} hours or more before service: full refund. ${cp.mid} to ${cp.free} hours: the chef keeps ${cp.midPct}% of their fee. Under ${cp.mid} hours: ${cp.latePct}% of the chef fee.`)(cancelPolicy(b))),
    I('8.3', 'Groceries already released after ingredient approval are not refunded.'),
    I('8.4', 'Chef cancels at any time: full refund to the customer, and a penalty on the chef\'s rating.'),
    ...teamClauses(b),
  ] });
  sec.push({ n: '9', title: 'Breach and disputes', items: [
    I('9.1', 'If any "must follow" rule is broken, or an undeclared ingredient is found, the job stops and the escrow is frozen immediately.'),
    I('9.2', 'FoodVerse reviews the evidence within 24 hours. Unreleased funds go back to the customer in a confirmed breach, and the chef is suspended during review.'),
    I('9.3', 'If anyone shows signs of an allergic reaction: stop eating, use prescribed medication, and call 112 or go to the nearest hospital first. Report afterwards.'),
  ] });
  sec.push({ n: '10', title: 'Limits', items: [
    I('10.1', 'The customer is responsible for declaring allergies accurately and completely. FoodVerse checks chef identity, certificates and kitchen declarations, and enforces these rules through the platform, but cannot guarantee any food is free of an allergen.'),
    I('10.2', 'This is a digital agreement signed in the app. It is recorded in a tamper-evident log so neither side can edit it later.'),
  ] });
  return sec;
}
export const hardIds = clauses => clauses.flatMap(s => s.items).filter(i => i.kind === 'hard').map(i => i.id);

export function terms(b) {
  return { id: b.id, chef: b.chefId, mode: b.mode, date: b.date, time: b.time, portions: b.portions, guests: b.guests, hours: b.hours, menu: b.menu, rules: b.rules, price: b.price, alias: b.alias, ...(b.cancelPolicy ? { cancelPolicy: b.cancelPolicy } : {}) };
}
export const fingerprint = b => sha256(canon(terms(b)));

/* ---------- tamper-evident ledger (hash chain) ---------- */
export function addEvent(b, type, actor, data = {}, ts = Date.now()) {
  const prev = b.ledger.length ? b.ledger[b.ledger.length - 1].hash : GENESIS;
  const body = { i: b.ledger.length, ts, type, actor, data };
  return { ...b, ledger: [...b.ledger, { ...body, prev, hash: sha256(prev + canon(body)) }] };
}
export function verifyLedger(ledger) {
  let prev = GENESIS;
  for (const e of ledger) {
    const body = { i: e.i, ts: e.ts, type: e.type, actor: e.actor, data: e.data };
    if (e.prev !== prev || sha256(prev + canon(body)) !== e.hash) return { ok: false, at: e.i };
    prev = e.hash;
  }
  return { ok: true, n: ledger.length };
}
export const EVENT_LABEL = {
  REQUEST_SIGNED: 'Customer signed the request', ESCROW_HELD: 'Funds placed in escrow', CHEF_ACK: 'Chef acknowledged a rule', CHEF_SIGNED: 'Chef signed the contract',
  COUNTER: 'Chef proposed a new fee', COUNTER_ACCEPTED: 'Customer accepted the new fee', DECLINED: 'Chef declined', CANCELLED: 'Cancelled', INGREDIENTS_SUBMITTED: 'Ingredient list submitted',
  ITEMS_CONTESTED: 'Customer disputes the recorded arrival time', LATE_DEDUCTED: 'Late-delivery deduction applied', RESCHED_PROPOSED: 'Chef offered a new cooking window', RESCHED_AGREED: 'Customer accepted the new window', RESCHED_DECLINED: 'No new window agreed', NO_DEAL_SETTLED: 'Booking ended without a new window: money split', CONTEST_RULED: 'Admin ruled on the arrival time', TEAM_INVITED: 'Helper invited to the team', TEAM_ACCEPTED: 'Helper accepted their share', TEAM_DECLINED: 'Helper declined', TEAM_NOSHOW: 'Helper did not show up', TEAM_PAID: 'Helper paid from the chef fee', ITEMS_RECEIVED: 'Customer-supplied ingredients arrived', LATENESS_NOTE: 'System note on lateness', INGREDIENTS_APPROVED: 'Customer approved the ingredients', INGREDIENTS_REJECTED: 'Customer asked for changes', GROCERIES_RELEASED: 'Groceries released to chef', COOKING_STARTED: 'Cooking started',
  CHECK: 'Checklist item completed', LABELS_UPLOADED: 'Label photos uploaded', DISPATCHED: 'Handed to courier', DELIVERED: 'Delivered', CONFIRMED: 'Customer confirmed', FUNDS_RELEASED: 'Funds released to chef',
  DISPUTE_OPENED: 'Issue reported', FUNDS_FROZEN: 'Escrow frozen', REFUND: 'Refund issued', AUTO_RELEASE: 'Auto-release after 24 hours', MESSAGE: 'Message',
  CAT_ACK: 'Caterer acknowledged a rule', CAT_SIGNED: 'Caterer signed the contract', CAT_COUNTER: 'Caterer proposed a new price', CAT_COUNTER_OK: 'Customer accepted the new price', DEPOSIT_RELEASED: 'Deposit released to caterer',
  MENU_SUBMITTED: 'Final menu submitted', MENU_APPROVED: 'Customer approved the menu', MENU_REJECTED: 'Customer asked for menu changes', SERVICE_STARTED: 'Service started', SERVICE_ENDED: 'Service finished',
};

/* ---------- allergen knowledge: catches ingredients the chef forgot to declare ---------- */
const KW = {
  Shellfish: ['shrimp', 'prawn', 'crayfish', 'crab', 'lobster', 'oyster', 'periwinkle', 'mussel', 'clam', 'squid', 'snail', 'seafood', 'shellfish'],
  Dairy: ['milk', 'butter', 'cheese', 'cream', 'yoghurt', 'yogurt', 'ghee', 'whey', 'mozzarella', 'pecorino', 'nono'],
  Gluten: ['wheat', 'flour', 'bread', 'pasta', 'semolina', 'couscous', 'soy sauce', 'beer', 'noodle', 'barley', 'breadcrumb'],
  Nuts: ['groundnut', 'peanut', 'cashew', 'almond', 'walnut', 'pistachio', 'kuli', 'yaji', 'suya spice', 'hazelnut', 'coconut milk powder'],
  Soy: ['soy', 'soya', 'tofu', 'tempeh', 'edamame', 'soy sauce'],
  Eggs: ['egg', 'mayonnaise', 'mayo', 'meringue'],
  Fish: ['fish', 'tilapia', 'catfish', 'mackerel', 'titus', 'stockfish', 'anchovy', 'salmon', 'tuna', 'sardine', 'croaker', 'panla', 'bonga'],
  Sesame: ['sesame', 'tahini', 'benne'],
};
const MAY = [
  [['seasoning cube', 'stock cube', 'maggi', 'knorr', 'bouillon'], ['Shellfish', 'Soy', 'Gluten', 'Fish'], 'Seasoning cubes often list crustacean, soy or wheat. Check the label'],
  [['curry powder', 'spice mix', 'suya'], ['Nuts', 'Gluten', 'Sesame'], 'Spice mixes can hide peanut, wheat or sesame. Check the label'],
  [['vegetable oil', 'cooking oil', 'groundnut oil'], ['Nuts', 'Soy'], 'Cooking oils can be peanut or soy. Check the label'],
];
export const detectAllergens = name => { const n = String(name).toLowerCase().replace(/eggplant|garden egg|coconut milk|coconut cream|cocoa butter|nutmeg|peanut butter/g, m => m === 'peanut butter' ? 'peanut' : ''); return Object.keys(KW).filter(a => KW[a].some(k => new RegExp(`(^|[^a-z])${k}`).test(n))); };

export function checkIngredients(list, rules) {
  const mine = rules.allergens.map(a => a.name), conflicts = [], warnings = [];
  list.forEach(ing => {
    const declared = ing.allergens || [], implied = [...detectAllergens(ing.name), ...mine.filter(a => !KW[a] && a.length > 2 && ing.name.toLowerCase().includes(a.toLowerCase()))];
    mine.forEach(a => {
      if (declared.includes(a)) conflicts.push({ ing: ing.name, a, type: 'declared', text: `${ing.name} contains ${a.toLowerCase()}, which the customer must avoid.` });
      else if (implied.includes(a)) conflicts.push({ ing: ing.name, a, type: 'undeclared', text: `"${ing.name}" looks like ${a.toLowerCase()} but was not declared. Declare it or remove it.` });
    });
    MAY.forEach(([names, als, note]) => {
      if (names.some(n => ing.name.toLowerCase().includes(n))) {
        const hit = als.filter(a => mine.includes(a));
        if (hit.length && !conflicts.some(c => c.ing === ing.name)) warnings.push({ ing: ing.name, a: hit[0], type: 'verify', text: `${ing.name}: ${note} (${hit.join(', ').toLowerCase()}).` });
      }
    });
  });
  return { conflicts, warnings, ok: conflicts.length === 0 && list.length > 0 };
}

/* ---------- compliance checklist the chef works through while cooking ---------- */
export function checklistFor(b) {
  const r = b.rules, on = b.mode === 'online', L = [];
  L.push({ id: 'list', label: 'Cooking only from the approved ingredient list', hard: true });
  if (r.hygiene.handwash) L.push({ id: 'hands', label: 'Hands washed, clean apron on', hard: false });
  if (r.allergens.length && r.cross.surfaces) L.push({ id: 'surf', label: 'Surfaces and cookware sanitised', hard: true });
  if (r.allergens.length && r.cross.utensils) L.push({ id: 'uten', label: 'Separate, freshly washed utensils in use', hard: true });
  if (r.allergens.length && r.cross.oil) L.push({ id: 'oil', label: 'Fresh oil, no shared fryer', hard: true });
  if (!on && r.privacy.idCheck) L.push({ id: 'id', label: 'ID shown and arrival code confirmed by the customer', hard: true });
  (r.customHygiene || []).forEach((x, i) => L.push({ id: 'ch' + i, label: x, hard: true }));
  (r.custom || []).forEach((x, i) => { if (x.must) L.push({ id: 'cr' + i, label: x.text, hard: true }); });
  if (r.privacy.noPhotos) L.push({ id: 'photo', label: on ? 'No social media mention of this job' : 'No photos or videos of the customer or home', hard: true });
  return L;
}
export const checklistDone = b => checklistFor(b).every(i => b.checks?.[i.id]);
export const labelsOk = b => !b.rules.ingredients.labels || (b.labels || 0) >= Math.max(1, (b.ingredients?.list || []).filter(i => i.packaged).length);

/* ---------- lateness, and whose it is ----------
   When the customer supplies the ingredients, the chef cannot start until they arrive. The time the items are late is the customer's,
   so it is taken off before anything is counted against the chef. The chef gets 15 minutes of grace on top. */
export const LATE_GRACE_MIN = 15;
export const cookMinutes = b => (b.mode === 'onsite' ? 0 : Math.max(90, Math.round((b.portions || 1) * 10 / 15) * 15));
/* Team events: the lead chef signs, helpers are paid from the lead's fee by fixed percentages each helper accepted. */
export const teamOf = b => ((b && b.team && b.team.helpers) || []).filter(h => h.status !== 'declined' && h.status !== 'removed' && h.status !== 'noshow');
export const teamSharePct = b => teamOf(b).reduce((a, h) => a + (h.share || 0), 0);
export const teamPending = b => teamOf(b).filter(h => h.status === 'invited');
export function teamAdd(b, h) {
  const pct = Math.round(Number(h.share)); if (!h.id || !h.name) return { error: 'Choose a helper.' };
  if (!(pct >= 1 && pct <= 90)) return { error: 'A helper share is between 1% and 90% of the chef fee.' };
  if (teamOf(b).some(x => x.id === h.id)) return { error: 'That helper is already on the team.' };
  if (teamSharePct(b) + pct > 90) return { error: 'Helper shares cannot add up to more than 90%: the lead keeps at least 10%.' };
  return { ok: true, helper: { id: h.id, name: h.name, share: pct, status: 'invited' } };
}
/* helpers who accepted get their percentage (rounded down to the naira); the lead keeps the rest. */
export function teamSplit(b, amount) {
  const lines = teamOf(b).filter(h => h.status === 'accepted').map(h => ({ id: h.id, name: h.name, share: h.share, amount: Math.floor(amount * h.share / 100) }));
  return { lines, lead: amount - lines.reduce((a, l) => a + l.amount, 0) };
}
export function teamClauses(b) {
  const hs = teamOf(b); if (!hs.length) return [];
  return [
    ['8.5', `This is a team job. The lead chef signs this agreement and answers for the whole job. Helpers: ${hs.map(h => `${h.name} (${h.share}%)`).join(', ')}.`],
    ['8.6', 'Each helper is paid the fixed percentage above of the chef fee, out of the lead chef\'s payment, on the day the lead is paid. The customer\'s price does not change.'],
    ['8.7', 'If a helper does not show up, the lead chef stays responsible for the job and may name a replacement who accepts a share. A helper who did not show up is not paid.'],
  ].map(([id, text]) => ({ id, text, kind: 'std' }));
}
export function lateOf(b, now = Date.now()) {
  const promised = serviceTs(b.date, b.time), custSupplies = b.rules && b.rules.ingredients && b.rules.ingredients.buyer === 'customer', dueBy = promised - cookMinutes(b) * 60000;
  const recv = b.tSupplies || null, waiting = !!custSupplies && !recv && !['completed', 'cancelled', 'declined', 'expired', 'disputed'].includes(b.status), pending = custSupplies && b.status !== 'requested' && b.status !== 'countered';
  const custMin = custSupplies && pending ? Math.max(0, Math.round(((recv || (waiting ? now : dueBy)) - dueBy) / 60000)) : 0;
  const finished = b.mode === 'onsite' ? b.tCook : (b.tDisp || b.tReady), ref = finished || (['cooking', 'ing_ok', 'ing_sub', 'accepted'].includes(b.status) ? now : null);
  const total = ref == null ? 0 : Math.max(0, Math.round((ref - promised) / 60000)), chefMin = Math.max(0, total - custMin - LATE_GRACE_MIN);
  return { promised, dueBy, custSupplies: !!custSupplies, received: recv, waiting, custMin, total, chefMin, finished: !!finished };
}
/* Clause 7.1, now applied: 10% of the chef fee per full 30 minutes of the chef's own delay beyond grace, capped at half the fee. */
export const LATE_STEP_MIN = 30, LATE_STEP_PCT = 10, LATE_MAX_PCT = 50;
export function lateDeduction(b, now = Date.now()) {
  const r = lateRule(b), l = lateOf(b, b.tDelivered || now), steps = Math.floor(l.chefMin / r.stepMin), pct = Math.min(r.maxPct, steps * r.stepPct);
  return { steps, pct, chefMin: l.chefMin, amount: Math.min(b.price.chefFee, Math.round(b.price.chefFee * pct / 100 / 10) * 10) };
}
/* The customer was so late that the chef's slot has run into their next job: the chef may offer a new cooking window. */
export function custDelay(b, now = Date.now()) {
  const l = lateOf(b, now), r = lateRule(b), active = ['accepted', 'ing_sub', 'ing_ok'].includes(b.status), agreed = b.resched && b.resched.state === 'agreed';
  return { lost: !!(l.custSupplies && active && !agreed && l.custMin >= r.cutMin), custMin: l.custMin, cutMin: r.cutMin, rule: r };
}
/* No agreement on a new window: the chef keeps the admin-set share of their fee, FoodVerse keeps its platform fee, the rest goes back to the customer. */
export function noDealSplit(b) {
  const held = b.escrow.held, r = lateRule(b), chef = Math.min(held, Math.round(b.price.chefFee * r.noDealPct / 100 / 10) * 10), platform = Math.min(b.price.platform || 0, held - chef);
  return { chef, platform, customer: held - chef - platform, pct: r.noDealPct };
}
export const lateText = (l, now = Date.now()) => { if (!l.custSupplies) return l.chefMin > 0 ? `Running ${l.chefMin} min behind the promised time.` : null; if (l.waiting && now > l.dueBy) return `The customer's ingredients have not arrived. They were needed by ${fmtTime(new Date(l.dueBy).toTimeString().slice(0, 5))}. The clock is paused for the chef: ${l.custMin} min so far are the customer's.`; if (l.received && l.custMin > 0) return `Ingredients arrived ${l.custMin} min late (customer's side). ${l.chefMin > 0 ? 'The chef is also ' + l.chefMin + ' min behind.' : 'None of the delay counts against the chef.'}`; return l.chefMin > 0 ? `Running ${l.chefMin} min behind the promised time.` : null; };

/* ---------- money ---------- */
export function cancelTerms(b, by, now = Date.now()) {
  const held = b.escrow.held;
  if (['requested', 'countered'].includes(b.status)) return { refund: held, chefKeeps: 0, text: 'Chef has not accepted yet: full refund.' };
  if (by === 'chef') return { refund: held, chefKeeps: 0, penalty: true, text: 'Chef cancelled: full refund to you.' };
  if (lateOf(b, now).chefMin > 90) return { refund: held, chefKeeps: 0, text: 'The chef is more than 90 minutes late: full refund.' };
  const hrs = (serviceTs(b.date, b.time) - now) / 36e5;
  const cp = cancelPolicy(b), pct = hrs >= cp.free ? 0 : hrs >= cp.mid ? cp.midPct / 100 : cp.latePct / 100;
  const keep = Math.min(held, r2(b.price.chefFee * pct));
  return { refund: held - keep, chefKeeps: keep, text: pct === 0 ? `${hrs >= cp.free ? 'More than ' + cp.free + ' hours' : 'Under the fee-free window'} before service: full refund of unreleased funds.` : `${Math.round(pct * 100)}% of the chef fee is kept (${naira(keep)}) because it is under ${hrs >= cp.mid ? cp.free : cp.mid} hours to service.` };
}
export const emptyEscrow = total => ({ held: total, chefPaid: 0, refunded: 0, platform: 0, courier: 0, frozen: false });

/* ---------- seed / create ---------- */
export function newBooking({ id, chef, draft, user, now = Date.now() }) {
  const menu = cleanMenu(draft.menu), qt = qtyTotal(menu), online = draft.mode === 'online';
  const base = {
    id, chefId: chef.id, alias: draft.alias || (user.name.split(' ')[0] + ' ' + (user.name.split(' ')[1]?.[0] || '') + '.'), mine: true,
    cancelPolicy: cancelPolicy(null), lateRule: lateRule(null), mode: draft.mode, date: draft.date, time: draft.time, portions: online && qt ? qt : draft.portions, guests: !online && qt ? qt : draft.guests, hours: draft.hours,
    addressId: draft.addressId, area: draft.area, ...(cleanRecipient(draft.recipient) ? { recipient: cleanRecipient(draft.recipient) } : {}), ...(Number.isFinite(draft.logisticsFixed) ? { logisticsFixed: draft.logisticsFixed, dropKm: draft.dropKm == null ? null : draft.dropKm, rateV: draft.rateV || 1, ...(draft.chargeParts ? { chargeParts: draft.chargeParts } : {}), routed: !!draft.routed } : {}), menu, rules: draft.rules, discounts: draft.discounts || null, status: 'requested', createdAt: now,
    ingredients: { list: [], submittedAt: null, approvedAt: null, note: '' }, checks: {}, labels: 0, ack: [], messages: [], dispute: null, review: null, ledger: [],
  };
  base.price = priceFor(chef, base);
  const clauses = buildClauses(base, chef);
  let b = { ...base, hash: fingerprint(base), hardIds: hardIds(clauses), escrow: emptyEscrow(base.price.total), pay: draft.pay };
  b = addEvent(b, 'REQUEST_SIGNED', 'customer', { hash: b.hash }, now);
  b = addEvent(b, 'ESCROW_HELD', 'system', { amount: b.price.total }, now + 1);
  return b;
}
export const contractText = (b, chef) => {
  const c = buildClauses(b, chef);
  return `FOODVERSE CHEF CONTRACT ${b.id}\nFingerprint: ${b.hash}\n\n` + c.map(s => `${s.n}. ${s.title.toUpperCase()}\n` + s.items.map(i => `  ${i.id} ${i.kind === 'hard' ? '[MUST FOLLOW] ' : ''}${i.text}`).join('\n')).join('\n\n') + `\n\nLEDGER\n` + b.ledger.map(e => `  #${e.i} ${new Date(e.ts).toISOString()} ${e.type} (${e.actor}) ${e.hash.slice(0, 12)}`).join('\n') + '\n';
};
