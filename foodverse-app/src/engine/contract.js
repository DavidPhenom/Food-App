import { sha256 } from '../core/sha256';
import { canon, fmtDate, fmtTime, naira, serviceTs } from '../core/format';

/* =====================================================================
   FoodVerse chef contract engine
   Pure functions: no UI, no storage. The store calls these, and a backend can reuse them.
   ===================================================================== */

export const STATUS = {
  requested: ['Awaiting chef', 'gold'], countered: ['Chef proposed a change', 'gold'], accepted: ['Contract active', 'ok'],
  ing_sub: ['Approve ingredients', 'warn'], ing_ok: ['Ingredients approved', 'ok'], cooking: ['Cooking', 'ok'],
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
});

/* ---------- pricing ---------- */
export function priceFor(chef, b) {
  const base = b.mode === 'online' ? chef.rate.portion * b.portions : chef.rate.hour * b.hours;
  const chefFee = b.feeOverride != null ? b.feeOverride : base;
  const per = b.mode === 'online' ? 3200 : 4200, units = b.mode === 'online' ? b.portions : b.guests;
  const groceries = b.rules.ingredients.buyer === 'chef' ? Math.round(units * per / 100) * 100 : 0;
  const logistics = b.mode === 'online' ? 1500 : chef.travel;
  const platform = Math.round(chefFee * 0.08 / 10) * 10;
  return { chefFee, groceries, logistics, platform, total: chefFee + groceries + logistics + platform };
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
    I('1.3', `Menu agreed: ${b.menu.dishes.length ? b.menu.dishes.join('; ') : 'to be agreed in chat before cooking'}${b.menu.notes ? '. Notes: ' + b.menu.notes : ''}.`),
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
  sec.push({ n: '5', title: 'Hygiene', items: hy });
  sec.push({ n: '6', title: 'Price and escrow', items: [
    I('6.1', `Chef fee ${naira(p.chefFee)}${p.groceries ? `, groceries (estimate) ${naira(p.groceries)}` : ', groceries supplied by the customer'}, ${on ? 'delivery' : 'travel'} ${naira(p.logistics)}, FoodVerse service fee ${naira(p.platform)}. Total ${naira(p.total)}.`),
    I('6.2', `The full amount is held in escrow when the request is sent. ${p.groceries ? `Groceries (${naira(p.groceries)}) are released when the customer approves the ingredient list. ` : ''}The rest is released when the customer confirms the service, or automatically ${AUTO_RELEASE_HOURS} hours after delivery if no issue is reported.`),
    I('6.3', 'If the chef declines or does not respond within ' + RESPOND_HOURS + ' hours, the full amount is refunded.'),
  ] });
  sec.push({ n: '7', title: 'Timing', items: [
    I('7.1', 'Grace period of 15 minutes. After that, 10% of the chef fee is deducted for every further 30 minutes of delay.'),
    I('7.2', 'If the chef is more than 90 minutes late, the customer may cancel for a full refund.'),
  ] });
  sec.push({ n: '8', title: 'Changes and cancellation', items: [
    I('8.1', 'Before the chef accepts: free cancellation, full refund.'),
    I('8.2', 'Customer cancels 48 hours or more before service: full refund. 24 to 48 hours: the chef keeps 25% of their fee. Under 24 hours: 50% of the chef fee.'),
    I('8.3', 'Groceries already released after ingredient approval are not refunded.'),
    I('8.4', 'Chef cancels at any time: full refund to the customer, and a penalty on the chef\'s rating.'),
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
  return { id: b.id, chef: b.chefId, mode: b.mode, date: b.date, time: b.time, portions: b.portions, guests: b.guests, hours: b.hours, menu: b.menu, rules: b.rules, price: b.price, alias: b.alias };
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
  INGREDIENTS_APPROVED: 'Customer approved the ingredients', INGREDIENTS_REJECTED: 'Customer asked for changes', GROCERIES_RELEASED: 'Groceries released to chef', COOKING_STARTED: 'Cooking started',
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
    const declared = ing.allergens || [], implied = detectAllergens(ing.name);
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
  if (r.privacy.noPhotos) L.push({ id: 'photo', label: on ? 'No social media mention of this job' : 'No photos or videos of the customer or home', hard: true });
  return L;
}
export const checklistDone = b => checklistFor(b).every(i => b.checks?.[i.id]);
export const labelsOk = b => !b.rules.ingredients.labels || (b.labels || 0) >= Math.max(1, (b.ingredients?.list || []).filter(i => i.packaged).length);

/* ---------- money ---------- */
export function cancelTerms(b, by, now = Date.now()) {
  const held = b.escrow.held;
  if (['requested', 'countered'].includes(b.status)) return { refund: held, chefKeeps: 0, text: 'Chef has not accepted yet: full refund.' };
  if (by === 'chef') return { refund: held, chefKeeps: 0, penalty: true, text: 'Chef cancelled: full refund to you.' };
  const hrs = (serviceTs(b.date, b.time) - now) / 36e5;
  const pct = hrs >= 48 ? 0 : hrs >= 24 ? .25 : .5;
  const keep = Math.min(held, Math.round(b.price.chefFee * pct));
  return { refund: held - keep, chefKeeps: keep, text: pct === 0 ? 'More than 48 hours before service: full refund of unreleased funds.' : `${pct * 100}% of the chef fee is kept (${naira(keep)}) because it is under ${pct === .25 ? 48 : 24} hours to service.` };
}
export const emptyEscrow = total => ({ held: total, chefPaid: 0, refunded: 0, platform: 0, courier: 0, frozen: false });

/* ---------- seed / create ---------- */
export function newBooking({ id, chef, draft, user, now = Date.now() }) {
  const base = {
    id, chefId: chef.id, alias: draft.alias || (user.name.split(' ')[0] + ' ' + (user.name.split(' ')[1]?.[0] || '') + '.'), mine: true,
    mode: draft.mode, date: draft.date, time: draft.time, portions: draft.portions, guests: draft.guests, hours: draft.hours,
    addressId: draft.addressId, area: draft.area, menu: draft.menu, rules: draft.rules, status: 'requested', createdAt: now,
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
