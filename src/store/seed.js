import { DISHES, RESTAURANTS, CHEFS, EXTRAS } from '../data/seed';
import * as C from '../engine/contract';
import * as K from '../engine/catering';
import { CATERERS, catererOf, syncCaterers } from '../data/catering';
import { uid, isoDay, addDays, DAYS, serviceTs, naira, setDisplay, VAT } from '../core/format';
import { MIN, T, pw, sub } from './core';
import { by } from './selectors';
import { adminRole } from './gov';



/* ============================== seed ============================== */
function seedBookings(now) {
  const user = { name: 'Samuel Davids' };
  const mk = (id, chefId, draft, alias, mine) => {
    const chef = CHEFS.find(c => c.id === chefId);
    let b = C.newBooking({ id, chef, draft, user: { name: alias.replace('.', '') + 'x' }, now: now - 6 * 864e5 });
    return { ...b, alias, mine };
  };
  const rules = (over = {}, mode = 'onsite') => ({ ...C.defaultRules({ allergens: [], goals: [] }, mode), ...over });
  const day = n => isoDay(addDays(n));
  // 1. completed past booking for Samuel with Chef Kemi (on-site)
  let b1 = mk('HC-20311', 'kemi', { mode: 'onsite', date: day(-9), time: '18:30', portions: 4, guests: 4, hours: 4, menu: { dishes: ['Roast chicken with plantain', 'Jollof rice', 'Chapman'], notes: 'Birthday dinner' }, rules: rules({ allergens: [{ name: 'Shellfish', severity: 'severe' }], goals: ['High protein'], likes: 'Smoky flavours', dislikes: 'Mushrooms', privacy: { alias: true, noPhotos: true, idCheck: true, alone: true, nda: true, hideAddress: true } }) }, 'Samuel D.', true);
  [['CHEF_SIGNED', 'chef'], ['INGREDIENTS_APPROVED', 'customer'], ['COOKING_STARTED', 'chef'], ['DELIVERED', 'chef'], ['CONFIRMED', 'customer'], ['FUNDS_RELEASED', 'system']].forEach(([t, a], i) => { b1 = C.addEvent(b1, t, a, {}, now - 9 * 864e5 + i * 36e5); });
  b1 = { ...b1, status: 'completed', escrow: { ...b1.escrow, held: 0, chefPaid: b1.price.total - b1.price.platform - b1.price.logistics, platform: b1.price.platform }, review: { stars: 5, text: 'Silent, quick and so careful with the shellfish rule.' }, ingredients: { list: [{ name: 'Chicken', allergens: [] }, { name: 'Rice', allergens: [] }, { name: 'Plantain', allergens: [] }], submittedAt: now - 10 * 864e5, approvedAt: now - 10 * 864e5 }, tDone: now - 9 * 864e5 };
  // 2. incoming request to Chef Amaka from Tolu A. (on-site, severe nut allergy)
  let b2 = mk('HC-20418', 'amaka', { mode: 'onsite', date: day(4), time: '12:00', portions: 4, guests: 3, hours: 3, menu: { dishes: ['Jollof rice', 'Grilled chicken', 'Fried plantain'], notes: 'Lunch for my daughter\'s birthday, kids at the table' }, rules: rules({ allergens: [{ name: 'Nuts', severity: 'severe' }, { name: 'Sesame', severity: 'sensitive' }], goals: [], likes: 'Mild spice, plantain', dislikes: 'Fish', spice: 'Mild', privacy: { alias: true, noPhotos: true, idCheck: true, alone: true, nda: false, hideAddress: true } }) }, 'Tolu A.', false);
  b2 = { ...b2, createdAt: now - 25 * MIN, area: 'Lekki Phase 1' };
  // 3. upcoming accepted booking for Amaka (online)
  let b3 = mk('HC-20395', 'amaka', { mode: 'online', date: day(2), time: '13:00', portions: 4, guests: 2, hours: 3, menu: { dishes: ['Egusi without crayfish', 'Pounded yam'], notes: '' }, rules: rules({ allergens: [{ name: 'Dairy', severity: 'sensitive' }], goals: ['High protein'], likes: 'Smoky flavours', dislikes: '' }, 'online') }, 'Bisi K.', false);
  b3.hardIds.forEach(id => { b3 = C.addEvent(b3, 'CHEF_ACK', 'chef', { id }, now - 20 * 36e5); });
  b3 = C.addEvent(b3, 'CHEF_SIGNED', 'chef', { hash: b3.hash }, now - 20 * 36e5);
  b3 = { ...b3, status: 'accepted', ack: b3.hardIds, tAcc: now - 20 * 36e5, area: 'Ikoyi' };
  // 4. completed earlier job for Amaka (earnings history)
  let b4 = mk('HC-20287', 'amaka', { mode: 'online', date: day(-5), time: '13:00', portions: 3, guests: 3, hours: 3, menu: { dishes: ['Grilled fish', 'Jollof rice'], notes: '' }, rules: rules({ allergens: [{ name: 'Shellfish', severity: 'severe' }], goals: ['Low carb'] }, 'online') }, 'Femi O.', false);
  b4 = { ...b4, status: 'completed', escrow: { ...b4.escrow, held: 0, chefPaid: b4.price.chefFee + b4.price.groceries }, tDone: now - 5 * 864e5, review: { stars: 5, text: 'Exactly what we agreed. Labels attached, on time.' } };
  return [b2, b3, b1, b4, seedDispute(now)];
}


/* A past online job with a reported allergen incident: gives the admin console a real dispute to work on. */
function seedDispute(now) {
  const chef = CHEFS.find(c => c.id === 'tunde') || CHEFS[1], t0 = now - 3 * 36e5 * 10;
  const rules = { ...C.defaultRules({ allergens: [], goals: [] }, 'online'), allergens: [{ name: 'Shellfish', severity: 'severe' }], goals: [], likes: '', dislikes: '' };
  const wd = chef.days.includes(new Date(isoDay(addDays(-1))).getDay());
  let b = C.newBooking({ id: 'HC-20344', chef, draft: { mode: 'online', date: isoDay(addDays(-1)), time: '13:00', portions: 3, guests: 3, hours: 3, menu: { dishes: ['Ofada rice and ayamase'], notes: '' }, rules, pay: 'Mastercard ending 4410' }, user: { name: 'Ada Okafor' }, now: t0 });
  b = { ...b, alias: 'Ada O.', mine: false, area: 'Lekki Phase 1' };
  b.hardIds.forEach((id, i) => { b = C.addEvent(b, 'CHEF_ACK', 'chef', { id }, t0 + 36e5 + i); });
  b = C.addEvent(b, 'CHEF_SIGNED', 'chef', { hash: b.hash }, t0 + 37e5);
  const list = [{ name: 'Ofada rice', allergens: [] }, { name: 'Palm oil', allergens: [] }, { name: 'Seasoning cubes', allergens: [], packaged: true, brand: 'Generic cube' }, { name: 'Peppers and onions', allergens: [] }];
  b = C.addEvent({ ...b, status: 'ing_sub', ingredients: { list, submittedAt: t0 + 4e6, approvedAt: null, note: '' } }, 'INGREDIENTS_SUBMITTED', 'chef', { count: list.length }, t0 + 4e6);
  const g = b.price.groceries;
  b = C.addEvent({ ...b, status: 'ing_ok', ingredients: { ...b.ingredients, approvedAt: t0 + 5e6 }, escrow: { ...b.escrow, held: b.escrow.held - g, chefPaid: b.escrow.chefPaid + g } }, 'INGREDIENTS_APPROVED', 'customer', {}, t0 + 5e6);
  b = C.addEvent(b, 'COOKING_STARTED', 'chef', {}, t0 + 6e6); b = C.addEvent({ ...b, status: 'delivered', tDelivered: now - 5 * 36e5 }, 'DELIVERED', 'chef', {}, now - 5 * 36e5);
  b = C.addEvent({ ...b, status: 'disputed', prevStatus: 'delivered', dispute: { reason: 'Allergic reaction', text: 'My son had a mild reaction. The seasoning cube on the label lists crayfish, which was not on the ingredient list.', ts: now - 3 * 36e5, state: 'review' } }, 'DISPUTE_OPENED', 'customer', { reason: 'Allergic reaction' }, now - 3 * 36e5);
  return C.addEvent({ ...b, escrow: { ...b.escrow, frozen: true }, labels: 1 }, 'FUNDS_FROZEN', 'system', {}, now - 3 * 36e5 + 1);
}
function seedOrders(now) {
  const it = (id, q) => { const d = DISHES.find(x => x.id === id); return { id, name: d.name, q, price: d.price }; };
  const mk = o => { const sub = o.items.reduce((s, i) => s + i.q * i.price, 0); return { fee: 2000, tip: 0, disc: 0, sub, total: sub + (o.fee ?? 2000), courierFee: 1800, pin: String(1000 + Math.floor(Math.random() * 8999)), pay: 'Paid online', mine: false, kind: 'food', noExpire: true, t0: now - 40 * MIN, ...o }; };
  const mins = n => now + n * MIN;
  return [
    mk({ id: 'FV-89241', rest: 'royal', cust: 'Ada O.', items: [it('jollof', 2), it('egusi', 2), it('chapman', 1)], fee: 0, status: 'new', t0: now - 60000, allergy: 'Peanuts', drop: '8 Ligali Ayorinde Street, Victoria Island', dropArea: 'Ligali Ayorinde St, VI', dist: 3.1 }),
    mk({ id: 'FV-89235', rest: 'royal', cust: 'Emeka N.', items: [it('akara', 2), it('suya', 2), it('chapman', 1)], status: 'prep', tPrep: now - 8 * MIN, readyAt: mins(4), allergy: 'Crabs, mayonnaise', drop: 'Adeola Odeku Street, Victoria Island', dropArea: 'Adeola Odeku Street, VI', dist: 4.2, pin: '7314' }),
    mk({ id: 'FV-89228', rest: 'royal', cust: 'Kayode R.', items: [it('egusi', 1), it('pepper', 1)], status: 'ready', tPrep: now - 20 * MIN, tReady: now - 3 * MIN, courier: { name: 'David Musa' }, cstep: 0, drop: 'Akin Adesola Street, Victoria Island', dropArea: 'Akin Adesola St, VI', dist: 2.2, pin: '2290' }),
    mk({ id: 'FV-89240', rest: 'cass', cust: 'Ngozi P.', items: [it('amala', 1), it('csalad', 1)], status: 'prep', tPrep: now - 5 * MIN, readyAt: mins(6), drop: 'Ozumba Mbadiwe Avenue, VI', dropArea: 'Ozumba Mbadiwe Ave, VI', dist: 0.8, courierFee: 1450 }),
    mk({ id: 'FV-89238', rest: 'terra', cust: 'Jide F.', items: [it('power', 1), it('quinoa', 1)], status: 'prep', tPrep: now - 3 * MIN, readyAt: mins(9), drop: 'Sanusi Fafunwa Street, VI', dropArea: 'Sanusi Fafunwa St, VI', dist: 1.4, courierFee: 2100 }),
    // royal history
    mk({ id: 'FV-89211', rest: 'royal', cust: 'Lola A.', items: [it('jollof', 1), it('plantain', 1)], status: 'delivered', t0: now - 3 * 36e5, tDone: now - 2.4 * 36e5, drop: 'Eko Hotel', dropArea: 'Eko Hotel, VI', dist: 2 }),
    mk({ id: 'FV-89207', promo: 'TOLA10', rest: 'royal', cust: 'Obi C.', items: [it('suya', 2)], status: 'delivered', t0: now - 5 * 36e5, tDone: now - 4.4 * 36e5, drop: 'Ahmadu Bello Way, VI', dropArea: 'Ahmadu Bello Way, VI', dist: 1.6 }),
    mk({ id: 'FV-89199', rest: 'royal', cust: 'Yetunde S.', items: [it('ofada', 2), it('chapman', 1)], status: 'delivered', t0: now - 7 * 36e5, tDone: now - 6.5 * 36e5, drop: 'Adetokunbo Ademola St, VI', dropArea: 'Adetokunbo Ademola, VI', dist: 3.3 }),
    mk({ id: 'FV-89190', rest: 'royal', cust: 'Peter K.', items: [it('tilapia', 1)], status: 'declined', declineReason: 'Out of stock', t0: now - 8 * 36e5, drop: 'Lekki', dropArea: 'Lekki Phase 1', dist: 5 }),
    mk({ id: 'FV-89104', promo: 'TOLA10', rest: 'royal', cust: 'Hadiza B.', items: [it('egusi', 2), it('efo', 1)], status: 'delivered', t0: now - 26 * 36e5, tDone: now - 25.4 * 36e5, drop: 'Oniru', dropArea: 'Oniru, VI', dist: 4.1 }),
    mk({ id: 'FV-89088', promo: 'TOLA10', rest: 'royal', cust: 'Segun T.', items: [it('jollof', 3)], status: 'delivered', t0: now - 29 * 36e5, tDone: now - 28.5 * 36e5, drop: 'Ikoyi', dropArea: 'Ikoyi', dist: 3.8 }),
    // Samuel's own past orders
    mk({ id: 'FV-82651', rest: 'royal', mine: true, cust: 'Samuel D.', items: [it('suya', 1), it('pepper', 1)], status: 'delivered', t0: now - 4 * 864e5, tDone: now - 4 * 864e5 + 50 * MIN, drop: '12 Adeola Odeku Street, Victoria Island, Lagos', dropArea: 'Adeola Odeku St, VI', dist: 4.2, rating: { stars: 5, text: 'Hot and on time.' } }),
    mk({ id: 'FV-82590', rest: 'terra', mine: true, cust: 'Samuel D.', items: [it('power', 1)], status: 'delivered', t0: now - 9 * 864e5, tDone: now - 9 * 864e5 + 45 * MIN, drop: '12 Adeola Odeku Street, Victoria Island, Lagos', dropArea: 'Adeola Odeku St, VI', dist: 1.4, rating: null }),
  ];
}


function seedCaterings(now) {
  const day = n => isoDay(addDays(n));
  const needs = (al = [], over = {}) => ({ veg: 0, halal: 0, kids: 0, allergens: al, ...over });
  const mk = (id, cid, draft, alias, mine, ago) => {
    const caterer = catererOf(cid);
    const b = K.newCatering({ id, caterer, draft: { alias, mine, addons: { staff: true, equip: true }, privacy: { alias: true, nda: false, noPhotos: false }, likes: '', dislikes: '', menuNotes: '', pay: 'p1', venueLabel: 'Event venue', area: 'Lagos', style: caterer.styles[0], packageId: caterer.packages[0].id, ...draft }, user: { name: alias.replace('.', '') + 'x' }, now: now - ago });
    return { ...b, alias, mine };
  };
  // past, completed for Samuel with Bellfield
  let c1 = mk('CT-30112', 'bellfield', { type: 'Birthday', date: day(-12), time: '15:00', guests: 45, needs: needs([{ name: 'Shellfish', severity: 'severe', guests: 2 }]), venueLabel: '12 Adeola Odeku Street, Victoria Island', area: 'Victoria Island' }, 'Samuel D.', true, 30 * 864e5);
  c1 = acceptCat(c1, c1.hardIds, now - 29 * 864e5);
  c1 = { ...c1, menu: { list: [{ name: 'Jollof rice', allergens: [] }, { name: 'Grilled chicken', allergens: [] }, { name: 'Garden salad', allergens: [] }], submittedAt: now - 20 * 864e5, approvedAt: now - 19 * 864e5, note: '' } };
  [['MENU_SUBMITTED', 'caterer'], ['MENU_APPROVED', 'customer'], ['SERVICE_STARTED', 'caterer'], ['SERVICE_ENDED', 'caterer'], ['CONFIRMED', 'customer']].forEach(([t, a], i) => { c1 = C.addEvent(c1, t, a, {}, now - 12 * 864e5 + i * 36e5); });
  const rel = c1.escrow.held - c1.price.platform;
  c1 = { ...c1, status: 'completed', tDone: now - 12 * 864e5, escrow: { ...c1.escrow, held: 0, paid: c1.escrow.paid + rel, platform: c1.price.platform }, review: { stars: 5, text: 'Every tray was labelled and the shellfish rule was followed to the letter.' } };
  // incoming enquiry for Royal Taste Catering
  let c2 = mk('CT-30244', 'royal', { type: 'Naming ceremony', date: day(16), time: '12:00', guests: 60, style: 'buffet', packageId: 'royal', needs: needs([{ name: 'Nuts', severity: 'severe', guests: 2 }, { name: 'Sesame', severity: 'sensitive', guests: 1 }], { veg: 6, kids: 8 }), likes: 'Mild spice, plenty of jollof', dislikes: 'Very oily food', venueLabel: 'Event hall in Lekki Phase 1', area: 'Lekki Phase 1', menuNotes: 'Elderly guests, please keep the pepper low.' }, 'Tolu A.', false, 25 * MIN);
  // confirmed, waiting for menu
  let c3 = mk('CT-30231', 'royal', { type: 'Wedding', date: day(12), time: '16:00', guests: 120, style: 'plated', packageId: 'grand', addons: { staff: true, equip: true, furniture: true, drinks: true, decor: true }, needs: needs([{ name: 'Shellfish', severity: 'severe', guests: 3 }], { halal: 20, veg: 10 }), privacy: { alias: true, nda: true, noPhotos: true }, venueLabel: 'Banquet hall in Ikoyi', area: 'Ikoyi' }, 'Bisi K.', false, 2 * 864e5);
  c3 = acceptCat(c3, c3.hardIds, now - 2 * 864e5 + 36e5);
  let c4 = mk('CT-30318', 'bellfield', { type: 'Corporate lunch', date: day(9), time: '15:00', guests: 80, needs: needs([{ name: 'Shellfish', severity: 'severe', guests: 2 }]), venueLabel: '12 Adeola Odeku Street, Victoria Island', area: 'Victoria Island' }, 'Samuel D.', true, 30 * 864e5);
  c4 = acceptCat(c4, c4.hardIds, now - 864e5);
  return [c2, c3, c1, c4];
}
function acceptCat(b, acks, ts = T()) {
  let y = b; acks.forEach((h, i) => { y = C.addEvent(y, 'CAT_ACK', 'caterer', { id: h }, ts + i); });
  y = C.addEvent(y, 'CAT_SIGNED', 'caterer', { hash: y.hash }, ts + acks.length);
  const dep = Math.min(y.escrow.held, y.price.deposit);
  y = C.addEvent({ ...y, status: 'confirmed', ack: acks, tAcc: ts, escrow: { ...y.escrow, held: y.escrow.held - dep, paid: y.escrow.paid + dep } }, 'DEPOSIT_RELEASED', 'system', { amount: dep }, ts + acks.length + 1);
  return y;
}

const hours = () => Object.fromEntries(DAYS.slice(1).concat(DAYS[0]).map(d => [d, { on: true, open: '10:00', close: '22:30' }]));
const notif = (title, body, icon, screen, params, ageMin = 0, read = false) => ({ id: uid('N'), ts: T() - ageMin * MIN, title, body, icon, screen, params: params || {}, read });


const pdocs = names => names.map((n, i) => ({ id: 'd' + i, name: n, status: 'review' }));
const seedPartners = now => ({
  list: [
    { id: 'PT-S1', type: 'supplier', name: 'Lagos Fresh Farms', email: 'orders@lagosfresh.ng', contact: 'Bola Adeyemi', categories: ['Produce', 'Peppers'], terms: { payDays: 7 }, status: 'active', createdAt: now - 40 * 864e5, docs: pdocs(['CAC registration', 'Food-handling certificate', 'Cold-chain inspection']).map(d => ({ ...d, status: 'verified' })) },
    { id: 'PT-S2', type: 'supplier', name: 'Mama Put Spices Ltd', email: 'hello@mamaputspices.ng', contact: 'Ngozi Peters', categories: ['Spices', 'Packaged'], terms: { payDays: 14 }, status: 'pending', createdAt: now - 3 * 864e5, docs: pdocs(['CAC registration', 'Food-handling certificate', 'Cold-chain inspection']) },
    { id: 'PT-C1', type: 'creator', name: 'Tola Cooks', email: 'tola@tolacooks.ng', contact: '@tolacooks · 48k followers', code: 'TOLA10', terms: { commissionPct: 3, discountPct: 10 }, status: 'active', createdAt: now - 25 * 864e5, docs: pdocs(['Photo ID', 'Channel proof', 'Tax ID']).map(d => ({ ...d, status: 'verified' })) },
    { id: 'PT-F1', type: 'franchise', name: 'Royal Taste Group', email: 'group@royaltaste.ng', contact: 'Ngozi Eze', outlets: ['royal'], terms: { royaltyPct: 4 }, status: 'active', createdAt: now - 60 * 864e5, docs: pdocs(['Franchise agreement', 'CAC registration', 'Brand standards sign-off']).map(d => ({ ...d, status: 'verified' })) },
    { id: 'PT-L1', type: 'fleet', name: 'Swift Riders Ltd', email: 'ops@swiftriders.ng', contact: 'Kunle Bamidele', code: 'SWF', terms: {}, status: 'active', createdAt: now - 90 * 864e5, docs: pdocs(['CAC registration', 'Fleet list and vehicle details', 'Company insurance']).map(d => ({ ...d, status: 'verified' })),
      riders: [{ id: 'SWF-001', name: 'David Musa', phone: '+234 803 555 0101', email: 'david@swiftriders.ng', vehicle: 'Motorbike', plate: 'LND-482XA', status: 'active', since: now - 80 * 864e5 }, { id: 'SWF-002', name: 'Chuks Adams', phone: '+234 802 555 0102', email: 'chuks@foodverse.app', vehicle: 'Motorbike', plate: 'KJA-117BC', status: 'active', since: now - 60 * 864e5 }, { id: 'SWF-003', name: 'Bisi Okon', phone: '+234 805 555 0103', email: 'bisi@swiftriders.ng', vehicle: 'Bicycle', plate: 'No plate', status: 'active', since: now - 30 * 864e5 }, { id: 'SWF-004', name: 'Ifeanyi Eze', phone: '+234 809 555 0104', email: 'ifeanyi@swiftriders.ng', vehicle: 'Motorbike', plate: 'APP-903DE', status: 'suspended', reason: 'Two late deliveries without notice, under review', since: now - 45 * 864e5 }] },
  ],
  pos: [
    { id: 'PO-1001', supplier: 'PT-S1', buyer: 'rest:royal', items: 'Tomatoes 40kg, peppers 20kg', amount: 86000, status: 'delivered', ts: now - 3 * 864e5, log: [{ ts: now - 4 * 864e5, s: 'requested' }, { ts: now - 3.5 * 864e5, s: 'confirmed' }, { ts: now - 3 * 864e5, s: 'delivered' }] },
  ],
  payouts: [],
});
const seedOffers = now => [
  { id: 'OF-SEED1', by: 'admin', name: 'Welcome: half off the FoodVerse fee', scope: 'chef', target: null, pct: 50, cap: 0, min: 0, newOnly: true, startsAt: null, endsAt: now + 30 * 864e5, on: true, used: 4, given: 6400, createdAt: now - 9 * 864e5 },
  { id: 'OF-SEED2', by: 'admin', name: 'Weekend food treat: 5% off', scope: 'food', target: null, pct: 5, cap: 1500, min: 8000, newOnly: false, startsAt: null, endsAt: now + 14 * 864e5, on: true, used: 21, given: 18900, createdAt: now - 6 * 864e5 },
  { id: 'OF-SEED3', by: 'rest:royal', name: 'Lunch special: 10% off', scope: 'food', target: 'royal', pct: 10, cap: 0, min: 0, newOnly: false, startsAt: null, endsAt: now + 7 * 864e5, on: true, used: 9, given: 11300, createdAt: now - 3 * 864e5 },
];
function seedAdmin(now) {
  return {
    cfg: { chefFeePct: 8, caterFeePct: 6, depositPct: 30, cancelFreeHrs: 48, cancelMidHrs: 24, cancelMidPct: 25, cancelLatePct: 50, lateStepMin: 30, lateStepPct: 10, lateMaxPct: 50, custCutMin: 60, noDealChefPct: 50, windowAnswerHrs: 12, deliveryFee: 2000, commissionPct: 15, reviewAbove: 500000, dualAbove: 100000, vatPct: 7.5, rates: { USD: 1600, GBP: 2000, EUR: 1750 } },
    promos: [
      { code: 'WELCOME10', desc: '10% off your first order, up to ₦2,000', type: 'pct', value: 10, cap: 2000, min: 0, on: true, used: 38, newOnly: true, perPerson: 1 },
      { code: 'FVHEALTH', desc: '₦500 off orders of ₦5,000 or more', type: 'flat', value: 500, cap: 0, min: 5000, on: true, used: 12 },
    ],
    meet: { providers: { fv: true, meet: false, teams: false, zoom: false }, rooms: {}, managers: [], meetings: [], log: [] },
    kb: [
      { id: 'KB-1', cat: 'Orders', title: 'My order is late', body: 'Delivery times shown are estimates. If your order is more than 20 minutes past the estimate, open the order and tap Track. Mixing dishes from different kitchens can add time. If the courier has not collected it after 15 minutes, reply here and we will chase the restaurant.', published: true, by: 'system', ts: now },
      { id: 'KB-2', cat: 'Payments', title: 'I was charged twice', body: 'A pending second charge is usually a bank authorisation hold that drops off within 3 to 5 working days. If it is a real duplicate charge, send us the order number and a screenshot and we will refund it in full.', published: true, by: 'system', ts: now },
      { id: 'KB-3', cat: 'Safety', title: 'I think my food made me unwell', body: 'Please stop eating it, keep the packaging, and contact a doctor or call 112 if you feel unwell. Tell us the order number and what happened. A senior team member opens a food-safety case and contacts you.', published: true, by: 'system', ts: now },
      { id: 'KB-4', cat: 'Chef and catering', title: 'Cancelling a chef or caterer booking', body: 'Cancelling early returns your payment in full. Closer to the date, part of the deposit is kept to pay the provider for the time they held. Your contract shows the exact terms for your booking.', published: false, by: 'system', ts: now },
    ], sla: null, ptags: {}, tickets: [],
    exc: {}, reviews: [], glass: null, cfgHistory: [], exports: [], suspended: {}, payoutHold: {}, flags: {}, notes: {}, caseNotes: {}, reviewed: {}, approvals: [], owners: {}, appeals: [], incidents: [], chargebacks: [],
    team: [
      { id: 'adm1', email: 'admin@foodverse.app', name: 'FoodVerse Admin', role: 'super' },
      { id: 'adm2', email: 'support@foodverse.app', name: 'Ifeoma Support', role: 'support' },
      { id: 'adm3', email: 'finance@foodverse.app', name: 'Tunde Finance', role: 'finance' },
    ],
    audit: [{ id: 'AU-1', ts: now - 2 * 864e5, who: 'system', action: 'Console created', target: 'FoodVerse', detail: 'Default settings applied' }],
  };
}
const ADMIN_ACCOUNTS = [
  { email: 'admin@foodverse.app', role: 'admin', adminRole: 'super', name: 'FoodVerse Admin' },
  { email: 'support@foodverse.app', role: 'admin', adminRole: 'support', name: 'Ifeoma Support' },
  { email: 'finance@foodverse.app', role: 'admin', adminRole: 'finance', name: 'Tunde Finance' },
  { email: 'ngozi@royaltaste.ng', role: 'restaurant', staffOf: 'royal', staffRole: 'manager', name: 'Ngozi Eze' },
  { email: 'tunji@royaltaste.ng', role: 'restaurant', staffOf: 'royal', staffRole: 'kitchen', name: 'Tunji Bello' },
  { email: 'tola@tolacooks.ng', role: 'partner', name: 'Tola Cooks' },
  { email: 'orders@lagosfresh.ng', role: 'partner', name: 'Lagos Fresh Farms' },
  { email: 'group@royaltaste.ng', role: 'partner', name: 'Royal Taste Group' },
];
const restDocs = now => [
  { id: 'cac', name: 'CAC registration', status: 'verified', exp: null }, { id: 'food', name: 'Food safety certificate', status: 'review', exp: '2027-02-28' },
  { id: 'tax', name: 'Tax ID (TIN)', status: 'verified', exp: null }, { id: 'insp', name: 'Kitchen hygiene inspection', status: 'expiring', exp: isoDay(addDays(18)) },
];
const seedApplications = now => [
  { ref: 'FVP-20411', role: 'restaurant', business: "Mama Nkechi's Kitchen", name: 'Nkechi Okoro', email: 'nkechi@mamankechi.ng', phone: '+234 803 100 2211', ts: now - 30 * 36e5, status: 'pending', area: 'Surulere', docs: [{ id: 'cac', name: 'CAC registration', status: 'review' }, { id: 'food', name: 'Food safety certificate', status: 'review' }, { id: 'bank', name: 'Bank account name match', status: 'review' }] },
  { ref: 'FVP-20418', role: 'courier', business: '', name: 'Ibrahim Sule', email: 'ibrahim.sule@gmail.com', phone: '+234 806 555 7712', ts: now - 5 * 36e5, status: 'pending', area: 'Yaba', docs: [{ id: 'dl', name: "Driver's licence", status: 'review' }, { id: 'veh', name: 'Vehicle papers', status: 'review' }, { id: 'id', name: 'National ID (NIN slip)', status: 'review' }] },
];
function seed() {
  const now = T();
  const bookings = seedBookings(now), orders = seedOrders(now), caterings = seedCaterings(now);
  return {
    v: 3, seededAt: now, auto: true, autoV: 2, demo: true, counter: 1,
    session: { role: null, email: null },
    accounts: [
      { email: 'samuel@foodverse.app', role: 'customer', name: 'Samuel Davids', pw: pw('foodverse') },
      { email: 'royal@foodverse.app', role: 'restaurant', name: 'Royal Taste Restaurant', pw: pw('foodverse') },
      { email: 'chuks@foodverse.app', role: 'courier', name: 'Chuks Adams', pw: pw('foodverse') },
      { email: 'amaka@foodverse.app', role: 'chef', name: 'Chef Amaka Obi', pw: pw('foodverse') },
      { email: 'events@foodverse.app', role: 'caterer', name: 'Bellfield Events Catering', pw: pw('foodverse') },
      { email: 'kemi@foodverse.app', role: 'crew', name: 'Kemi Adeyemi', pw: pw('foodverse'), mid: 'CT-1001', cid: 'bellfield' },
      ...ADMIN_ACCOUNTS.map(a => ({ ...a, pw: pw('foodverse') })),
    ],
    eventDesk: { 'CT-30318': { staff: [{ id: 'CT-1001', name: 'Kemi Adeyemi', role: 'Head chef' }] } },
    catTeam: [{ id: 'CT-1001', name: 'Kemi Adeyemi', role: 'Head chef', contact: '', email: 'kemi@foodverse.app', head: true, at: now }],
    admin: seedAdmin(now),
    offers: seedOffers(now),
    partners: seedPartners(now),
    applications: seedApplications(now),
    user: {
      name: 'Samuel Davids', email: 'samuel@foodverse.app', phone: '+234 803 555 0142', goals: ['High protein', 'Low carb'], allergens: ['Shellfish'], severity: { Shellfish: 'severe' },
      household: '2 adults, 1 child', likes: 'Smoky flavours, plantain, pepper sauce', dislikes: 'Mushrooms, coriander', learning: true, photo: null,
      addresses: [{ id: 'a1', label: 'Home', line: '12 Adeola Odeku Street, Victoria Island, Lagos', notes: 'Gate code 1944. Call on arrival.', def: true }, { id: 'a2', label: 'Work', line: 'Block C, Admiralty Way, Lekki Phase 1, Lagos', notes: 'Reception, 3rd floor', def: false }],
      payments: [{ id: 'p1', kind: 'card', brand: 'Mastercard', last4: '2086', exp: '08/28', label: 'Mastercard ending 2086', sub: 'Personal wallet', def: true }, { id: 'p2', kind: 'transfer', label: 'Bank transfer', sub: 'Pay from any Nigerian bank' }, { id: 'p3', kind: 'ussd', label: 'USSD', sub: 'No data needed' }],
      favourites: ['egusi', 'akara'], rulebook: null,
    },
    cart: { rest: 'royal', promo: null, lines: [{ key: 'jollof||', id: 'jollof', q: 1, extras: [], spice: 'Medium', note: '' }, { key: 'pepper||', id: 'pepper', q: 1, extras: [], spice: 'Medium', note: '' }] },
    menu: DISHES.map(d => ({ ...d })), chefs: CHEFS.map(c => JSON.parse(JSON.stringify(c))),
    orders, bookings, tables: [], caterings, msgs: {
      ['catering:CT-30244']: [{ from: 'customer', text: 'Two guests have a severe nut allergy. Please read the rule before you accept.', ts: now - 24 * MIN }],
      ['booking:HC-20418']: [{ from: 'customer', text: 'Hi Chef. Please read the nut rule carefully. My daughter reacts to even a trace.', ts: now - 24 * MIN }],
    },
    notifs: {
      customer: [notif('Order delivered', 'Your Beef Suya Platter order FV-82651 was delivered. How was it?', 'check', 'orders', {}, 5760), notif('New: Hire a chef', 'Hire a chef under a contract that enforces your allergy rules.', 'spark', 'chefs', {}, 120)],
      restaurant: [notif('New catering enquiry', 'Tolu A. · 60 guests · Naming ceremony · 2 guests with a severe nut allergy', 'cal', 'enquiry', { catering: 'CT-30244' }, 25), notif('New order FV-89241', '5 items · Customer allergy: peanuts', 'bolt', 'orders', {}, 1), notif('3 dishes need nutrition info', 'They are hidden from health searches.', 'alert', 'menu', {}, 180)],
      courier: [notif('Busy zone on Victoria Island', 'Earn 1.4× on deliveries until 3 PM.', 'flame', 'kdash', {}, 40), notif('Vehicle papers expire in 21 days', 'Renew to keep getting requests.', 'alert', 'kdocs', {}, 600)],
      caterer: [notif('Welcome to your catering desk', 'Enquiries from customers appear here with their allergy rules attached.', 'cal', 'events', {}, 30)],
      chef: [notif('New booking request', 'Tolu A. wants you for an on-site lunch. Respond within 12 hours.', 'bolt', 'crequest', { booking: 'HC-20418' }, 25), notif('Upcoming job in 2 days', 'Bisi K. · Online · Egusi without crayfish', 'cal', 'cdash', {}, 300)],
    },
    rest: {
      docs: restDocs(now), open: true, busy: false, services: { catering: true, chef: false, chefOnsite: false }, profile: { name: 'Royal Taste Restaurant', cuisine: 'Royal African and tropical dishes', addr: '14B Walter Carrington Crescent, Victoria Island, Lagos', phone: '+234 803 291 4482', desc: 'Authentic African and tropical dishes, cooked fresh to order.' },
      hours: hours(), payout: { bank: 'Access Bank', acct: '0123453317', name: 'ROYAL TASTE LTD' }, balance: 184500, payouts: [{ id: 'P-4410', ts: now - 8 * 864e5, amount: 612300, status: 'Paid' }, { id: 'P-4377', ts: now - 15 * 864e5, amount: 587900, status: 'Paid' }],
      team: [{ id: 't1', name: 'Ngozi Eze', role: 'Manager', contact: 'ngozi@royaltaste.ng' }, { id: 't2', name: 'Tunji Bello', role: 'Kitchen', contact: 'tunji@royaltaste.ng' }],
      base: { orders: 15, revenue: 86825, completed: 13 },
    },
    courier: {
      name: 'Chuks Adams', online: true, active: null, declined: [], vehicle: { type: 'Motorbike', plate: 'LSD-482-KJ' }, balance: 12400, base: { week: 48600, deliveries: 27 },
      payout: { bank: 'GTBank', acct: '0456126120', name: 'CHUKS ADAMS' }, payouts: [{ id: 'W-2201', ts: now - 7 * 864e5, amount: 41200, status: 'Paid' }],
      docs: [{ id: 'dl', name: "Driver's licence", status: 'verified', exp: '2028-03-14' }, { id: 'veh', name: 'Vehicle papers', status: 'expiring', exp: isoDay(addDays(21)) }, { id: 'ins', name: 'Insurance certificate', status: 'verified', exp: '2027-01-10' }, { id: 'nin', name: 'National ID (NIN slip)', status: 'verified', exp: null }],
      history: [['Domino Pizza', '#FV-82910', 1800, 0.3], ['Terra Kulture Bistro', '#FV-82894', 2100, 1.4], ['Mama Cass Kitchen', '#FV-82845', 1450, 3.2], ['Royal Taste Restaurant', '#FV-82790', 1800, 26], ['Mama Put Express', '#FV-82744', 1300, 27.5], ['Domino Pizza', '#FV-82702', 1900, 30], ['Terra Kulture Bistro', '#FV-82655', 2100, 49], ['Royal Taste Restaurant', '#FV-82610', 1800, 52]].map(([r, id, p, h]) => ({ id, rest: r, payout: p, ts: now - h * 36e5 })),
    },
    lastcall: { bags: [{ id: 'LC-DEMO1', rest: 'royal', restName: 'Royal Taste Restaurant', title: 'Evening jollof bag', kind: 'surprise', what: 'Jollof rice with chicken or fish and a side. We cook more than we sell on busy days.', qty: 6, left: 6, price: 1800, value: 4500, from: now + 40 * MIN, to: now + 4 * 36e5, made: 'Cooked today from 12:00', allergens: ['Fish', 'Gluten'], allergensDone: true, status: 'open', createdTs: now }], claims: [], log: [] },
    catAcct: (() => { const done = caterings.filter(c => c.catererId === 'bellfield' && c.status === 'completed'), paid = done.reduce((x, c) => x + (c.escrow.paid || 0), 0); return { id: 'bellfield', name: 'Bellfield Events Catering', balance: paid, earned: paid, payouts: [], ledger: done.map(c => ({ ts: c.tDone || now, id: c.id, amount: c.escrow.paid || 0 })) }; })(),
    coverPool: CHEFS.filter(c => !c.hidden && c.id !== 'amaka').slice(0, 3).map(c => c.id),
    chefAcct: {
      id: 'amaka', accepting: true, balance: 86500, bank: { bank: 'Zenith Bank', acct: '2087745512', name: 'AMAKA OBI' }, payouts: [{ id: 'C-1180', ts: now - 6 * 864e5, amount: 142000, status: 'Paid' }],
      blocked: [], days: [1, 2, 3, 4, 5, 6], docs: [{ id: 'id', name: 'National ID', status: 'verified', exp: null }, { id: 'food', name: 'Food handler certificate', status: 'verified', exp: '2027-03-31' }, { id: 'allergen', name: 'Allergen safety certificate', status: 'verified', exp: '2027-06-30' }, { id: 'kitchen', name: 'Kitchen inspection', status: 'verified', exp: '2027-09-15' }],
    },
    ui: { dish: 'jollof', query: 'high protein lunch', rest: 'royal', chef: 'amaka', booking: null, order: null, hire: null, caterer: 'royal', catering: null, cater: null, edit: null, thread: null, resetEmail: '', appRef: null, onbPrefs: null, cartConflict: null },
  };
}
export { seedBookings, seedDispute, seedOrders, seedCaterings, acceptCat, hours, notif, pdocs, seedPartners, seedOffers, seedAdmin, ADMIN_ACCOUNTS, restDocs, seedApplications, seed };
