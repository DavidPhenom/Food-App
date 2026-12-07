import { useSyncExternalStore } from 'react';
import { DISHES, RESTAURANTS, CHEFS, EXTRAS } from '../data/seed';
import { sha256 } from '../core/sha256';
import * as C from '../engine/contract';
import * as K from '../engine/catering';
import { CATERERS, catererOf } from '../data/catering';
import { uid, isoDay, addDays, DAYS, serviceTs } from '../core/format';

const KEY = 'fv.state.v3';
const pw = p => sha256('fv:' + p);
const T = () => Date.now();
const MIN = 60000;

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
  return [b2, b3, b1, b4];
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
    mk({ id: 'FV-89207', rest: 'royal', cust: 'Obi C.', items: [it('suya', 2)], status: 'delivered', t0: now - 5 * 36e5, tDone: now - 4.4 * 36e5, drop: 'Ahmadu Bello Way, VI', dropArea: 'Ahmadu Bello Way, VI', dist: 1.6 }),
    mk({ id: 'FV-89199', rest: 'royal', cust: 'Yetunde S.', items: [it('ofada', 2), it('chapman', 1)], status: 'delivered', t0: now - 7 * 36e5, tDone: now - 6.5 * 36e5, drop: 'Adetokunbo Ademola St, VI', dropArea: 'Adetokunbo Ademola, VI', dist: 3.3 }),
    mk({ id: 'FV-89190', rest: 'royal', cust: 'Peter K.', items: [it('tilapia', 1)], status: 'declined', declineReason: 'Out of stock', t0: now - 8 * 36e5, drop: 'Lekki', dropArea: 'Lekki Phase 1', dist: 5 }),
    mk({ id: 'FV-89104', rest: 'royal', cust: 'Hadiza B.', items: [it('egusi', 2), it('efo', 1)], status: 'delivered', t0: now - 26 * 36e5, tDone: now - 25.4 * 36e5, drop: 'Oniru', dropArea: 'Oniru, VI', dist: 4.1 }),
    mk({ id: 'FV-89088', rest: 'royal', cust: 'Segun T.', items: [it('jollof', 3)], status: 'delivered', t0: now - 29 * 36e5, tDone: now - 28.5 * 36e5, drop: 'Ikoyi', dropArea: 'Ikoyi', dist: 3.8 }),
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
  return [c2, c3, c1];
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

export function seed() {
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
    ],
    applications: [],
    user: {
      name: 'Samuel Davids', email: 'samuel@foodverse.app', phone: '+234 803 555 0142', goals: ['High protein', 'Low carb'], allergens: ['Shellfish'], severity: { Shellfish: 'severe' },
      household: '2 adults, 1 child', likes: 'Smoky flavours, plantain, pepper sauce', dislikes: 'Mushrooms, coriander', learning: true, photo: null,
      addresses: [{ id: 'a1', label: 'Home', line: '12 Adeola Odeku Street, Victoria Island, Lagos', notes: 'Gate code 1944. Call on arrival.', def: true }, { id: 'a2', label: 'Work', line: 'Block C, Admiralty Way, Lekki Phase 1, Lagos', notes: 'Reception, 3rd floor', def: false }],
      payments: [{ id: 'p1', kind: 'card', brand: 'Mastercard', last4: '2086', exp: '08/28', label: 'Mastercard ending 2086', sub: 'Personal wallet', def: true }, { id: 'p2', kind: 'transfer', label: 'Bank transfer', sub: 'Pay from any Nigerian bank' }, { id: 'p3', kind: 'ussd', label: 'USSD', sub: 'No data needed' }],
      favourites: ['egusi', 'akara'], rulebook: null,
    },
    cart: { rest: 'royal', promo: null, lines: [{ key: 'jollof||', id: 'jollof', q: 1, extras: [], spice: 'Medium', note: '' }, { key: 'pepper||', id: 'pepper', q: 1, extras: [], spice: 'Medium', note: '' }] },
    menu: DISHES.map(d => ({ ...d })), chefs: CHEFS.map(c => JSON.parse(JSON.stringify(c))),
    orders, bookings, caterings, msgs: {
      ['catering:CT-30244']: [{ from: 'customer', text: 'Two guests have a severe nut allergy. Please read the rule before you accept.', ts: now - 24 * MIN }],
      ['booking:HC-20418']: [{ from: 'customer', text: 'Hi Chef. Please read the nut rule carefully. My daughter reacts to even a trace.', ts: now - 24 * MIN }],
    },
    notifs: {
      customer: [notif('Order delivered', 'Your Beef Suya Platter order FV-82651 was delivered. How was it?', 'check', 'orders', {}, 5760), notif('New: Hire a chef', 'Hire a chef under a contract that enforces your allergy rules.', 'spark', 'chefs', {}, 120)],
      restaurant: [notif('New catering enquiry', 'Tolu A. · 60 guests · Naming ceremony · 2 guests with a severe nut allergy', 'cal', 'enquiry', { catering: 'CT-30244' }, 25), notif('New order FV-89241', '5 items · Customer allergy: peanuts', 'bolt', 'orders', {}, 1), notif('3 dishes need nutrition info', 'They are hidden from health searches.', 'alert', 'menu', {}, 180)],
      courier: [notif('Busy zone on Victoria Island', 'Earn 1.4× on deliveries until 3 PM.', 'flame', 'kdash', {}, 40), notif('Vehicle papers expire in 21 days', 'Renew to keep getting requests.', 'alert', 'kdocs', {}, 600)],
      chef: [notif('New booking request', 'Tolu A. wants you for an on-site lunch. Respond within 12 hours.', 'bolt', 'crequest', { booking: 'HC-20418' }, 25), notif('Upcoming job in 2 days', 'Bisi K. · Online · Egusi without crayfish', 'cal', 'cdash', {}, 300)],
    },
    rest: {
      open: true, busy: false, profile: { name: 'Royal Taste Restaurant', cuisine: 'Royal African and tropical dishes', addr: '14B Walter Carrington Crescent, Victoria Island, Lagos', phone: '+234 803 291 4482', desc: 'Authentic African and tropical dishes, cooked fresh to order.' },
      hours: hours(), payout: { bank: 'Access Bank', acct: '0123453317', name: 'ROYAL TASTE LTD' }, balance: 184500, payouts: [{ id: 'P-4410', ts: now - 8 * 864e5, amount: 612300, status: 'Paid' }, { id: 'P-4377', ts: now - 15 * 864e5, amount: 587900, status: 'Paid' }],
      team: [{ id: 't1', name: 'Ngozi Eze', role: 'Manager', contact: 'ngozi@royaltaste.ng' }, { id: 't2', name: 'Tunji Bello', role: 'Kitchen', contact: '+234 802 114 7733' }],
      base: { orders: 15, revenue: 86825, completed: 13 },
    },
    courier: {
      name: 'Chuks Adams', online: true, active: null, declined: [], vehicle: { type: 'Motorbike', plate: 'LSD-482-KJ' }, balance: 12400, base: { week: 48600, deliveries: 27 },
      payout: { bank: 'GTBank', acct: '0456126120', name: 'CHUKS ADAMS' }, payouts: [{ id: 'W-2201', ts: now - 7 * 864e5, amount: 41200, status: 'Paid' }],
      docs: [{ id: 'dl', name: "Driver's licence", status: 'verified', exp: '2028-03-14' }, { id: 'veh', name: 'Vehicle papers', status: 'expiring', exp: isoDay(addDays(21)) }, { id: 'ins', name: 'Insurance certificate', status: 'verified', exp: '2027-01-10' }, { id: 'nin', name: 'National ID (NIN slip)', status: 'verified', exp: null }],
      history: [['Domino Pizza', '#FV-82910', 1800, 0.3], ['Terra Kulture Bistro', '#FV-82894', 2100, 1.4], ['Mama Cass Kitchen', '#FV-82845', 1450, 3.2], ['Royal Taste Restaurant', '#FV-82790', 1800, 26], ['Mama Put Express', '#FV-82744', 1300, 27.5], ['Domino Pizza', '#FV-82702', 1900, 30], ['Terra Kulture Bistro', '#FV-82655', 2100, 49], ['Royal Taste Restaurant', '#FV-82610', 1800, 52]].map(([r, id, p, h]) => ({ id, rest: r, payout: p, ts: now - h * 36e5 })),
    },
    chefAcct: {
      id: 'amaka', accepting: true, balance: 86500, bank: { bank: 'Zenith Bank', acct: '2087745512', name: 'AMAKA OBI' }, payouts: [{ id: 'C-1180', ts: now - 6 * 864e5, amount: 142000, status: 'Paid' }],
      blocked: [], days: [1, 2, 3, 4, 5, 6], docs: [{ id: 'id', name: 'National ID', status: 'verified', exp: null }, { id: 'food', name: 'Food handler certificate', status: 'verified', exp: '2027-03-31' }, { id: 'allergen', name: 'Allergen safety certificate', status: 'verified', exp: '2027-06-30' }, { id: 'kitchen', name: 'Kitchen inspection', status: 'verified', exp: '2027-09-15' }],
    },
    ui: { dish: 'jollof', query: 'high protein lunch', rest: 'royal', chef: 'amaka', booking: null, order: null, hire: null, caterer: 'royal', catering: null, cater: null, edit: null, thread: null, resetEmail: '', appRef: null, onbPrefs: null, cartConflict: null },
  };
}

/* ============================== storage ============================== */
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 3) { if (s.autoV !== 2) { s.auto = true; s.autoV = 2; } if (!s.caterings) s.caterings = seedCaterings(Date.now()); s.ui = { caterer: 'royal', catering: null, cater: null, ...s.ui }; return s; } } } catch (e) { /* storage unavailable */ }
  return seed();
}
let S = load();
const subs = new Set();
let timer = null;
function persist() { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* quota or blocked */ } }, 250); }
function set(fn) { S = fn(S); persist(); subs.forEach(f => f()); }
const sub = f => { subs.add(f); return () => subs.delete(f); };
export const getState = () => S;
export const useStore = () => useSyncExternalStore(sub, () => S);

/* ============================== selectors ============================== */
export const dishOf = (s, id) => s.menu.find(d => d.id === id);
export const restOf = id => RESTAURANTS.find(r => r.id === id);
export const chefOf = (s, id) => s.chefs.find(c => c.id === id);
export const lineDish = (s, l) => dishOf(s, l.id);
export const linePrice = (s, l) => { const d = dishOf(s, l.id); return d ? (d.price + l.extras.reduce((t, e) => t + (EXTRAS.find(x => x[0] === e)?.[1] || 0), 0)) * l.q : 0; };
export function cartTotals(s) {
  const sub = s.cart.lines.reduce((t, l) => t + linePrice(s, l), 0), fee = s.cart.lines.length ? 2000 : 0;
  const p = s.cart.promo; let disc = 0;
  if (p === 'WELCOME10') disc = Math.min(2000, Math.round(sub * .1)); if (p === 'FVHEALTH' && sub >= 5000) disc = 500;
  return { sub, fee, disc, total: Math.max(0, sub + fee - disc), count: s.cart.lines.reduce((t, l) => t + l.q, 0) };
}
export const myOrders = s => s.orders.filter(o => o.mine && o.kind !== 'chef').sort((a, b) => b.t0 - a.t0);
export const activeOrder = s => myOrders(s).find(o => !['delivered', 'declined', 'cancelled', 'rejected'].includes(o.status));
export const royalOrders = s => s.orders.filter(o => o.rest === 'royal');
export const courierJobs = s => s.orders.filter(o => ['prep', 'ready'].includes(o.status) && !o.courier && !s.courier.declined.includes(o.id)).sort((a, b) => (a.dist || 0) - (b.dist || 0));
export const custBookings = s => s.bookings.filter(b => b.mine).sort((a, b) => b.createdAt - a.createdAt);
export const chefBookings = s => s.bookings.filter(b => b.chefId === 'amaka').sort((a, b) => b.createdAt - a.createdAt);
export const custCaterings = s => (s.caterings || []).filter(b => b.mine).sort((a, b) => b.createdAt - a.createdAt);
export const royalCaterings = s => (s.caterings || []).filter(b => b.catererId === 'royal').sort((a, b) => b.createdAt - a.createdAt);
export const cateringOf = (s, id) => (s.caterings || []).find(b => b.id === id);
export const unread = (s, role) => (s.notifs[role] || []).filter(n => !n.read).length;
export const stageOf = o => ({ new: 0, prep: 1, ready: 1, pickedup: 3, delivered: 4 }[o.status] ?? 0);
export const etaOf = o => o.status === 'new' ? 32 : o.status === 'prep' ? Math.max(5, Math.ceil(((o.readyAt || T()) - T()) / MIN)) + 14 : o.status === 'ready' ? 16 : o.status === 'pickedup' ? 9 : 0;
export const courierEarnedWeek = s => s.courier.base.week + s.courier.history.filter(h => h.live).reduce((t, h) => t + h.payout, 0);
export const todayRest = s => {
  const live = royalOrders(s).filter(o => !o.seed && o.t0 > s.seededAt);
  const rev = live.filter(o => !['declined', 'cancelled', 'rejected', 'new'].includes(o.status)).reduce((t, o) => t + o.total - o.fee, 0);
  return { orders: s.rest.base.orders + live.filter(o => o.status !== 'new').length, revenue: s.rest.base.revenue + rev, completed: s.rest.base.completed + live.filter(o => o.status === 'delivered').length };
};

/* ============================== helpers ============================== */
const by = (arr, id, fn, key = 'id') => arr.map(x => x[key] === id ? fn(x) : x);
const pushN = (s, role, n) => ({ ...s, notifs: { ...s.notifs, [role]: [notif(n.title, n.body, n.icon || 'bell', n.screen, n.params), ...s.notifs[role]].slice(0, 50) } });
const patchBooking = (s, id, fn) => ({ ...s, bookings: by(s.bookings, id, fn) });
const patchOrder = (s, id, fn) => ({ ...s, orders: by(s.orders, id, fn) });
const ev = (b, type, actor, data) => C.addEvent(b, type, actor, data);
const patchCat = (s, id, fn) => ({ ...s, caterings: by(s.caterings, id, fn) });
const catName = b => catererOf(b.catererId).name;
const chefName = (s, b) => chefOf(s, b.chefId).name;

/* ============================== actions ============================== */
export const A = {
  /* ---- demo / meta ---- */
  setDemo: v => set(s => ({ ...s, demo: v })), setAuto: v => set(s => ({ ...s, auto: v })),
  ui: patch => set(s => ({ ...s, ui: { ...s.ui, ...patch } })),
  reset: () => { try { localStorage.removeItem(KEY); } catch (e) { /* */ } S = seed(); subs.forEach(f => f()); persist(); },
  markRead: (role, id) => set(s => ({ ...s, notifs: { ...s.notifs, [role]: s.notifs[role].map(n => n.id === id ? { ...n, read: true } : n) } })),
  markAllRead: role => set(s => ({ ...s, notifs: { ...s.notifs, [role]: s.notifs[role].map(n => ({ ...n, read: true })) } })),
  send: (thread, from, text) => set(s => ({ ...s, msgs: { ...s.msgs, [thread]: [...(s.msgs[thread] || []), { from, text, ts: T() }] } })),
  ticket: (role, type, text) => { const id = uid('TK-', 4); set(s => pushN(s, role, { title: 'Support request ' + id, body: `${type}: we'll reply within 24 hours.`, icon: 'help' })); return id; },

  /* ---- auth ---- */
  signup: ({ name, email, password }) => {
    const e = email.trim().toLowerCase(); if (S.accounts.some(a => a.email === e)) return { error: 'An account with this email already exists. Log in instead.' };
    const pref = S.ui.onbPrefs;
    set(s => ({ ...s, accounts: [...s.accounts, { email: e, role: 'customer', name: name.trim(), pw: pw(password) }], session: { role: 'customer', email: e }, user: { ...s.user, name: name.trim(), email: e, ...(pref ? { goals: pref.goals, allergens: pref.allergens, severity: Object.fromEntries(pref.allergens.map(a => [a, 'severe'])) } : {}) } }));
    return { ok: true };
  },
  login: (email, password) => {
    const em = email.trim().toLowerCase(), a = S.accounts.find(x => x.email === em);
    if (!a) { const ap = S.applications.find(x => x.email.trim().toLowerCase() === em && x.status !== 'approved'); if (ap) return { error: `Your application ${ap.ref} is still being reviewed. We'll email you when it's approved.`, pending: true }; }
    if (!a || a.pw !== pw(password)) return { error: 'Incorrect email or password.' };
    set(s => ({ ...s, session: { role: a.role, email: a.email } })); return { ok: true, role: a.role };
  },
  approveApplication: ref => set(s => { const a = s.applications.find(x => x.ref === ref); if (!a || a.status === 'approved') return s; const email = a.email.trim().toLowerCase(); const accounts = s.accounts.some(x => x.email === email) ? s.accounts : [...s.accounts, { email, role: a.role, name: a.business || a.name, pw: pw('foodverse') }]; return { ...s, accounts, applications: s.applications.map(x => x.ref === ref ? { ...x, status: 'approved' } : x) }; }),
  changePassword: (oldPw, newPw) => { const a = S.accounts.find(x => x.email === S.session.email); if (!a || a.pw !== pw(oldPw)) return { error: 'Current password is incorrect.' }; set(s => ({ ...s, accounts: s.accounts.map(x => x.email === a.email ? { ...x, pw: pw(newPw) } : x) })); return { ok: true }; },
  deleteAccount: () => set(s => { const e = s.session.email; return { ...s, accounts: s.accounts.filter(x => x.email !== e), session: { role: null, email: null } }; }),
  logout: () => set(s => ({ ...s, session: { role: null, email: null } })),
  forgot: email => { const ok = S.accounts.some(a => a.email === email.trim().toLowerCase()); set(s => ({ ...s, ui: { ...s.ui, resetEmail: email.trim().toLowerCase() } })); return { ok }; },
  resetPassword: password => { const e = S.ui.resetEmail; if (!S.accounts.some(a => a.email === e)) return { error: 'This reset link has expired.' }; set(s => ({ ...s, accounts: s.accounts.map(a => a.email === e ? { ...a, pw: pw(password) } : a) })); return { ok: true }; },
  apply: ({ role, business, name, email, phone }) => { const ref = 'FVP-' + (20400 + S.applications.length * 7 + 18); set(s => ({ ...s, applications: [...s.applications, { ref, role, business, name, email, phone, ts: T() }], ui: { ...s.ui, appRef: ref } })); return ref; },

  /* ---- customer profile ---- */
  updateUser: patch => set(s => ({ ...s, user: { ...s.user, ...patch } })),
  setAllergens: (list, severity) => set(s => ({ ...s, user: { ...s.user, allergens: list, severity: { ...s.user.severity, ...severity } } })),
  addAddress: a => set(s => { const id = uid('a'); const list = a.def ? s.user.addresses.map(x => ({ ...x, def: false })) : s.user.addresses; return { ...s, user: { ...s.user, addresses: [...list, { ...a, id, def: a.def || !list.length }] } }; }),
  updateAddress: (id, a) => set(s => ({ ...s, user: { ...s.user, addresses: s.user.addresses.map(x => x.id === id ? { ...x, ...a } : a.def ? { ...x, def: false } : x) } })),
  removeAddress: id => set(s => { let l = s.user.addresses.filter(x => x.id !== id); if (l.length && !l.some(x => x.def)) l = l.map((x, i) => i ? x : { ...x, def: true }); return { ...s, user: { ...s.user, addresses: l } }; }),
  addPayment: p => set(s => ({ ...s, user: { ...s.user, payments: [...s.user.payments.map(x => p.def ? { ...x, def: false } : x), { ...p, id: uid('p') }] } })),
  removePayment: id => set(s => ({ ...s, user: { ...s.user, payments: s.user.payments.filter(x => x.id !== id) } })),
  setDefaultPayment: id => set(s => ({ ...s, user: { ...s.user, payments: s.user.payments.map(x => ({ ...x, def: x.id === id })) } })),
  toggleFav: id => set(s => ({ ...s, user: { ...s.user, favourites: s.user.favourites.includes(id) ? s.user.favourites.filter(x => x !== id) : [...s.user.favourites, id] } })),

  /* ---- cart & orders ---- */
  addToCart: (id, o = {}, force = false) => {
    const d = dishOf(S, id); if (!d || !d.on) return { error: 'This dish is sold out right now.' };
    if (!force && S.cart.lines.length && S.cart.rest !== d.rest) return { conflict: true, from: S.cart.rest, to: d.rest };
    const { q = 1, extras = [], spice = 'Medium', note = '' } = o, key = [id, extras.slice().sort().join(','), note.trim()].join('|');
    set(s => { const base = force && s.cart.rest !== d.rest ? { rest: d.rest, promo: null, lines: [] } : { ...s.cart, rest: d.rest }; const ex = base.lines.find(l => l.key === key);
      return { ...s, cart: { ...base, lines: ex ? base.lines.map(l => l.key === key ? { ...l, q: l.q + q } : l) : [...base.lines, { key, id, q, extras, spice, note }] } }; });
    return { ok: true };
  },
  setQty: (key, q) => set(s => ({ ...s, cart: { ...s.cart, lines: q <= 0 ? s.cart.lines.filter(l => l.key !== key) : s.cart.lines.map(l => l.key === key ? { ...l, q } : l) } })),
  clearCart: () => set(s => ({ ...s, cart: { rest: null, promo: null, lines: [] } })),
  promo: code => { const c = code.trim().toUpperCase(); if (!['WELCOME10', 'FVHEALTH'].includes(c)) return { error: 'That code is not valid.' }; if (c === 'FVHEALTH' && cartTotals(S).sub < 5000) return { error: 'FVHEALTH needs ₦5,000 or more in your cart.' }; set(s => ({ ...s, cart: { ...s.cart, promo: c } })); return { ok: true, code: c }; },
  clearPromo: () => set(s => ({ ...s, cart: { ...s.cart, promo: null } })),
  placeOrder: ({ addressId, payId, tip = 0, when = 'now' }) => {
    const t = cartTotals(S); if (!t.count) return { error: 'Your cart is empty.' };
    const addr = S.user.addresses.find(a => a.id === addressId) || S.user.addresses[0], pay = S.user.payments.find(p => p.id === payId);
    const id = 'FV-' + (89300 + S.counter), items = S.cart.lines.map(l => { const d = dishOf(S, l.id); return { id: l.id, name: d.name, q: l.q, price: d.price + l.extras.reduce((x, e) => x + (EXTRAS.find(z => z[0] === e)?.[1] || 0), 0), note: l.note, extras: l.extras }; });
    const o = { id, rest: S.cart.rest, kind: 'food', mine: true, cust: S.user.name.split(' ')[0] + ' ' + (S.user.name.split(' ')[1]?.[0] || '') + '.', items, sub: t.sub, fee: t.fee, tip, disc: t.disc, total: t.total + tip, status: 'new', t0: T(), when,
      allergy: S.user.allergens.join(', ') || null, drop: addr.line, dropArea: addr.line.split(',').slice(0, 2).join(','), dropNote: addr.notes, dist: 4.2, courierFee: Math.round((t.fee * .9) / 50) * 50 + tip, pin: String(1000 + Math.floor(Math.random() * 8999)), pay: pay ? pay.label : 'Paid online', prepMins: 20 };
    set(s => { let n = { ...s, counter: s.counter + 1, orders: [o, ...s.orders], cart: { rest: null, promo: null, lines: [] }, ui: { ...s.ui, order: id } };
      n = pushN(n, 'customer', { title: 'Order placed', body: `${id} · waiting for ${restOf(o.rest).short} to accept`, icon: 'receipt', screen: 'tracking', params: { order: id } });
      if (o.rest === 'royal') n = pushN(n, 'restaurant', { title: `New order ${id}`, body: `${items.reduce((x, i) => x + i.q, 0)} items${o.allergy ? ' · Customer allergy: ' + o.allergy.toLowerCase() : ''}`, icon: 'bolt', screen: 'orders' });
      return n; });
    return { ok: true, id };
  },
  cancelOrder: id => set(s => { const o = s.orders.find(x => x.id === id); if (!o || o.status !== 'new') return s; return pushN(patchOrder(s, id, x => ({ ...x, status: 'cancelled' })), 'customer', { title: 'Order cancelled', body: `${id} · refund of ₦${o.total.toLocaleString('en-NG')} on its way`, icon: 'check' }); }),
  rateOrder: (id, r) => set(s => patchOrder(s, id, o => ({ ...o, rating: r }))),
  reorder: id => { const o = S.orders.find(x => x.id === id); if (!o) return; set(s => ({ ...s, cart: { rest: o.rest, promo: null, lines: o.items.filter(i => dishOf(s, i.id)?.on).map(i => ({ key: i.id + '||' + (i.note || ''), id: i.id, q: i.q, extras: [], spice: 'Medium', note: i.note || '' })) } })); },

  /* ---- restaurant ---- */
  acceptOrder: (id, mins = 20) => set(s => { const o = s.orders.find(x => x.id === id); if (!o || o.status !== 'new') return s; let n = patchOrder(s, id, x => ({ ...x, status: 'prep', tPrep: T(), readyAt: T() + mins * MIN, prepMins: mins }));
    if (o.mine) n = pushN(n, 'customer', { title: 'Order accepted', body: `${restOf(o.rest).short} is preparing ${id}`, icon: 'utensils', screen: 'tracking', params: { order: id } });
    return pushN(n, 'courier', { title: 'New delivery request', body: `${restOf(o.rest).short} · ${o.dist} km · ₦${o.courierFee.toLocaleString('en-NG')}`, icon: 'bike', screen: 'kdash' }); }),
  declineOrder: (id, reason) => set(s => { const o = s.orders.find(x => x.id === id); let n = patchOrder(s, id, x => ({ ...x, status: 'declined', declineReason: reason })); if (o?.mine) n = pushN(n, 'customer', { title: 'Order declined', body: `${restOf(o.rest).short} could not take ${id} (${reason.toLowerCase()}). You have been refunded.`, icon: 'alert', screen: 'orders' }); return n; }),
  markReady: id => set(s => { const o = s.orders.find(x => x.id === id); let n = patchOrder(s, id, x => ({ ...x, status: 'ready', tReady: T() })); if (o?.mine) n = pushN(n, 'customer', { title: 'Your order is ready', body: `${id} is waiting for the courier`, icon: 'bag', screen: 'tracking', params: { order: id } }); if (o?.courier) n = pushN(n, 'courier', { title: 'Order ready for pickup', body: `${id} at ${restOf(o.rest)?.short || 'the kitchen'}`, icon: 'bag', screen: 'kactive' }); return n; }),
  notifyCourier: id => set(s => pushN(s, 'courier', { title: 'Restaurant is asking about pickup', body: `Order ${id} is ready`, icon: 'bag', screen: 'kdash' })),
  setOpen: v => set(s => ({ ...s, rest: { ...s.rest, open: v } })), setBusy: v => set(s => ({ ...s, rest: { ...s.rest, busy: v } })),
  saveDish: dish => { const id = dish.id || 'd' + uid('', 4).toLowerCase(); const ready = !!(dish.kcal && dish.protein); set(s => { const d = { rest: 'royal', on: true, tags: [], al: [], rating: 4.5, desc: '', cat: 'Mains', art: 'jollof', ...dish, id, ready }; const exists = s.menu.some(x => x.id === id); return { ...s, menu: exists ? s.menu.map(x => x.id === id ? { ...x, ...d } : x) : [d, ...s.menu] }; }); return id; },
  toggleDish: (id, on) => set(s => ({ ...s, menu: by(s.menu, id, d => ({ ...d, on })) })),
  deleteDish: id => set(s => ({ ...s, menu: s.menu.filter(d => d.id !== id) })),
  updateRest: patch => set(s => ({ ...s, rest: { ...s.rest, profile: { ...s.rest.profile, ...patch } } })),
  setHours: (day, patch) => set(s => ({ ...s, rest: { ...s.rest, hours: { ...s.rest.hours, [day]: { ...s.rest.hours[day], ...patch } } } })),
  addTeam: m => set(s => ({ ...s, rest: { ...s.rest, team: [...s.rest.team, { ...m, id: uid('t') }] } })),
  removeTeam: id => set(s => ({ ...s, rest: { ...s.rest, team: s.rest.team.filter(t => t.id !== id) } })),
  setRestPayout: p => set(s => ({ ...s, rest: { ...s.rest, payout: p } })),
  withdrawRest: amount => { if (amount < 1000 || amount > S.rest.balance) return { error: 'Enter an amount between ₦1,000 and your balance.' }; set(s => ({ ...s, rest: { ...s.rest, balance: s.rest.balance - amount, payouts: [{ id: uid('P-', 4), ts: T(), amount, status: 'Processing' }, ...s.rest.payouts] } })); return { ok: true }; },

  /* ---- courier ---- */
  setOnline: v => set(s => ({ ...s, courier: { ...s.courier, online: v } })),
  acceptJob: id => set(s => { const o = s.orders.find(x => x.id === id); if (!o || o.courier) return s; let n = patchOrder(s, id, x => ({ ...x, courier: { name: s.courier.name }, cstep: 0 })); n = { ...n, courier: { ...n.courier, active: id } };
    if (o.mine) n = pushN(n, 'customer', { title: 'Courier assigned', body: `${s.courier.name} will collect ${id}`, icon: 'bike', screen: o.kind === 'chef' ? 'booking' : 'tracking', params: o.kind === 'chef' ? { booking: o.bookingId } : { order: id } });
    return n; }),
  declineJob: id => set(s => ({ ...s, courier: { ...s.courier, declined: [...s.courier.declined, id] } })),
  courierStep: id => { const o = S.orders.find(x => x.id === id); if (!o) return { error: 'Order not found.' };
    if (o.cstep === 1 && o.status !== 'ready') return { error: 'The kitchen has not marked this order ready yet.' };
    set(s => { let n = patchOrder(s, id, x => x.cstep === 1 ? { ...x, cstep: 2, status: 'pickedup', tPick: T() } : { ...x, cstep: x.cstep + 1 });
      if (o.cstep === 1 && o.mine) n = pushN(n, 'customer', { title: 'On the way', body: `${o.courier.name} picked up ${id}. Delivery code: ${o.pin}`, icon: 'bike', screen: o.kind === 'chef' ? 'booking' : 'tracking', params: o.kind === 'chef' ? { booking: o.bookingId } : { order: id } });
      return n; }); return { ok: true }; },
  completeDelivery: (id, pin) => { const o = S.orders.find(x => x.id === id); if (!o) return { error: 'Order not found.' }; if (String(pin) !== String(o.pin)) return { error: 'That code is not right. Ask the customer to check their app.' };
    set(s => { let n = patchOrder(s, id, x => ({ ...x, status: 'delivered', tDone: T() })); n = { ...n, courier: { ...n.courier, active: null, balance: n.courier.balance + o.courierFee, history: [{ id: '#' + id, rest: o.kind === 'chef' ? 'Chef delivery' : restOf(o.rest)?.name || 'Restaurant', payout: o.courierFee, ts: T(), live: true }, ...n.courier.history] } };
      if (o.kind === 'chef') n = patchBooking(n, o.bookingId, b => ev({ ...b, status: 'delivered', tDelivered: T() }, 'DELIVERED', 'courier', { order: id }));
      if (o.mine) n = pushN(n, 'customer', { title: o.kind === 'chef' ? 'Your chef meal has arrived' : 'Order delivered', body: o.kind === 'chef' ? 'Please check it matches your rules, then confirm.' : `${id} was delivered. Enjoy!`, icon: 'check', screen: o.kind === 'chef' ? 'booking' : 'orderdetail', params: o.kind === 'chef' ? { booking: o.bookingId } : { order: id } });
      if (o.kind === 'chef') n = pushN(n, 'chef', { title: 'Food delivered', body: `Waiting for the customer to confirm ${o.bookingId}`, icon: 'check', screen: 'cjob', params: { booking: o.bookingId } });
      return n; }); return { ok: true }; },
  courierIssue: (id, type) => { set(s => pushN(s, 'courier', { title: 'Issue reported', body: `${type} on ${id}. Support will contact you.`, icon: 'help' })); },
  withdrawCourier: amount => { if (amount < 1000 || amount > S.courier.balance) return { error: 'Enter an amount between ₦1,000 and your balance.' }; set(s => ({ ...s, courier: { ...s.courier, balance: s.courier.balance - amount, payouts: [{ id: uid('W-', 4), ts: T(), amount, status: 'Processing' }, ...s.courier.payouts] } })); return { ok: true }; },
  setVehicle: v => set(s => ({ ...s, courier: { ...s.courier, vehicle: v } })),
  setCourierPayout: p => set(s => ({ ...s, courier: { ...s.courier, payout: p } })),
  uploadDoc: (kind, id, exp) => set(s => kind === 'courier' ? { ...s, courier: { ...s.courier, docs: by(s.courier.docs, id, d => ({ ...d, status: 'review', exp: exp || d.exp })) } } : { ...s, chefAcct: { ...s.chefAcct, docs: by(s.chefAcct.docs, id, d => ({ ...d, status: 'review', exp: exp || d.exp })) } }),

  /* ---- hire a chef: wizard ---- */
  startHire: chefId => { const chef = chefOf(S, chefId); const mode = chef.modes.includes('online') ? 'online' : 'onsite'; const addr = S.user.addresses.find(a => a.def) || S.user.addresses[0];
    const rules = S.user.rulebook ? JSON.parse(JSON.stringify(S.user.rulebook)) : C.defaultRules(S.user, mode);
    set(s => ({ ...s, ui: { ...s.ui, chef: chefId, hire: { chefId, step: 1, mode, date: isoDay(addDays(chef.days.includes(addDays(5).getDay()) ? 5 : 6)), time: '13:00', portions: 2, guests: 2, hours: 3, addressId: addr.id, menu: { dishes: [], notes: '' }, rules, saveRules: true, pay: (s.user.payments.find(p => p.def) || s.user.payments[0]).id, confirmed: false } } })); },
  hire: patch => set(s => ({ ...s, ui: { ...s.ui, hire: { ...s.ui.hire, ...(typeof patch === 'function' ? patch(s.ui.hire) : patch) } } })),
  hireMode: mode => set(s => { const h = s.ui.hire, base = C.defaultRules(s.user, mode); return { ...s, ui: { ...s.ui, hire: { ...h, mode, rules: { ...h.rules, privacy: { ...h.rules.privacy, idCheck: mode === 'onsite' ? true : false, alone: mode === 'onsite' }, hygiene: base.hygiene } } } }; }),
  submitHire: () => { const h = S.ui.hire, chef = chefOf(S, h.chefId); if (!h.confirmed) return { error: 'Please confirm your allergy information is accurate.' };
    const addr = S.user.addresses.find(a => a.id === h.addressId) || S.user.addresses[0]; const id = 'HC-' + (20500 + S.counter);
    const b = C.newBooking({ id, chef, draft: { ...h, area: addr.line.split(',')[1]?.trim() || 'Lagos' }, user: S.user });
    set(s => { let n = { ...s, counter: s.counter + 1, bookings: [b, ...s.bookings], user: h.saveRules ? { ...s.user, rulebook: h.rules } : s.user, ui: { ...s.ui, booking: id, hire: null } };
      n = pushN(n, 'chef', { title: 'New booking request', body: `${b.alias} wants you for ${b.mode === 'online' ? 'an online order' : 'an on-site job'}. Respond within ${C.RESPOND_HOURS} hours.`, icon: 'bolt', screen: 'crequest', params: { booking: id } });
      return pushN(n, 'customer', { title: 'Request sent', body: `${chef.name} has ${C.RESPOND_HOURS} hours to respond. Your ${'₦' + b.price.total.toLocaleString('en-NG')} is held in escrow.`, icon: 'shield', screen: 'booking', params: { booking: id } }); });
    return { ok: true, id }; },

  /* ---- chef actions ---- */
  chefAccept: (id, acks) => { const b = S.bookings.find(x => x.id === id); if (!b || !['requested', 'countered'].includes(b.status)) return { error: 'This request is no longer open.' };
    const missing = b.hardIds.filter(h => !acks.includes(h)); if (missing.length) return { error: `Tick all ${b.hardIds.length} "must follow" rules first.` };
    set(s => { let n = patchBooking(s, id, x => { let y = x; acks.forEach(h => { y = ev(y, 'CHEF_ACK', 'chef', { id: h }); }); y = ev(y, 'CHEF_SIGNED', 'chef', { hash: y.hash }); return { ...y, status: 'accepted', ack: acks, tAcc: T() }; });
      n = pushN(n, 'customer', { title: 'Chef accepted', body: `${chefName(s, b)} signed the contract. Next: they submit the ingredient list.`, icon: 'check', screen: 'booking', params: { booking: id } }); return n; }); return { ok: true }; },
  chefDecline: (id, reason) => set(s => { const b = s.bookings.find(x => x.id === id); if (!b) return s; return pushN(patchBooking(s, id, x => ev({ ...x, status: 'declined', declineReason: reason, escrow: { ...x.escrow, refunded: x.escrow.held, held: 0 } }, 'DECLINED', 'chef', { reason })), 'customer', { title: 'Chef declined', body: `${chefName(s, b)} can't take this one (${reason.toLowerCase()}). Your ₦${b.escrow.held.toLocaleString('en-NG')} is refunded in full.`, icon: 'alert', screen: 'booking', params: { booking: id } }); }),
  chefCounter: (id, fee, acks) => { const b = S.bookings.find(x => x.id === id); const missing = b.hardIds.filter(h => !acks.includes(h)); if (missing.length) return { error: `Tick all ${b.hardIds.length} "must follow" rules first.` };
    set(s => pushN(patchBooking(s, id, x => ev({ ...x, status: 'countered', proposedFee: fee, pendingAck: acks }, 'COUNTER', 'chef', { from: x.price.chefFee, to: fee })), 'customer', { title: 'Chef proposed a new fee', body: `${chefName(s, b)} suggests ₦${fee.toLocaleString('en-NG')} instead of ₦${b.price.chefFee.toLocaleString('en-NG')}.`, icon: 'tag', screen: 'booking', params: { booking: id } })); return { ok: true }; },
  acceptCounter: id => { set(s => { const b = s.bookings.find(x => x.id === id), chef = chefOf(s, b.chefId); let y = { ...b, feeOverride: b.proposedFee }; y = { ...y, price: C.priceFor(chef, y) }; y = { ...y, hash: C.fingerprint(y), escrow: { ...y.escrow, held: y.price.total } };
    y = ev(y, 'COUNTER_ACCEPTED', 'customer', { fee: y.proposedFee, hash: y.hash }); (b.pendingAck || []).forEach(h => { y = ev(y, 'CHEF_ACK', 'chef', { id: h }); }); y = ev(y, 'CHEF_SIGNED', 'chef', { hash: y.hash }); y = { ...y, status: 'accepted', ack: b.pendingAck, tAcc: T() };
    return pushN({ ...s, bookings: by(s.bookings, id, () => y) }, 'chef', { title: 'Customer accepted your fee', body: `Contract ${id} is active. Submit the ingredient list when ready.`, icon: 'check', screen: 'cjob', params: { booking: id } }); }); },
  customerCancel: id => { const b = S.bookings.find(x => x.id === id), t = C.cancelTerms(b, 'customer'); set(s => pushN(patchBooking(s, id, x => ev({ ...x, status: 'cancelled', escrow: { ...x.escrow, held: 0, refunded: t.refund, chefPaid: x.escrow.chefPaid + t.chefKeeps } }, 'CANCELLED', 'customer', { refund: t.refund, kept: t.chefKeeps })), 'chef', { title: 'Booking cancelled', body: `${b.alias} cancelled ${id}.`, icon: 'alert', screen: 'cdash' })); return t; },
  submitIngredients: (id, list) => { const b = S.bookings.find(x => x.id === id); const r = C.checkIngredients(list, b.rules); if (!r.ok) return { error: r.conflicts[0]?.text || 'Add at least one ingredient.', result: r };
    set(s => pushN(patchBooking(s, id, x => ev({ ...x, status: 'ing_sub', ingredients: { list, submittedAt: T(), approvedAt: null, note: '', warnings: r.warnings } }, 'INGREDIENTS_SUBMITTED', 'chef', { count: list.length, hash: sha256(JSON.stringify(list)).slice(0, 16) })), 'customer', { title: 'Approve the ingredient list', body: `${chefName(s, b)} submitted ${list.length} ingredients. Review before cooking starts.`, icon: 'alert', screen: 'booking', params: { booking: id } })); return { ok: true }; },
  approveIngredients: id => set(s => { const b = s.bookings.find(x => x.id === id); const g = b.price.groceries; let n = patchBooking(s, id, x => { let y = ev({ ...x, status: 'ing_ok', ingredients: { ...x.ingredients, approvedAt: T() }, tIng: T() }, 'INGREDIENTS_APPROVED', 'customer', { hash: sha256(JSON.stringify(x.ingredients.list)).slice(0, 16) });
      if (g) y = ev({ ...y, escrow: { ...y.escrow, held: y.escrow.held - g, chefPaid: y.escrow.chefPaid + g } }, 'GROCERIES_RELEASED', 'system', { amount: g }); return y; });
    if (g) n = { ...n, chefAcct: { ...n.chefAcct, balance: n.chefAcct.balance + g } };
    return pushN(n, 'chef', { title: 'Ingredients approved', body: g ? `₦${g.toLocaleString('en-NG')} for groceries released to you.` : 'You can start cooking on the day.', icon: 'check', screen: 'cjob', params: { booking: id } }); }),
  rejectIngredients: (id, note) => set(s => pushN(patchBooking(s, id, x => ev({ ...x, status: 'accepted', tAcc: T(), ingredients: { ...x.ingredients, note } }, 'INGREDIENTS_REJECTED', 'customer', { note })), 'chef', { title: 'Customer asked for changes', body: note || 'Please revise the ingredient list.', icon: 'alert', screen: 'cjob', params: { booking: id } })),
  startCooking: id => { const b = S.bookings.find(x => x.id === id); if (b.status !== 'ing_ok') return { error: 'The customer must approve the ingredient list first.' }; set(s => pushN(patchBooking(s, id, x => ev({ ...x, status: 'cooking', tCook: T(), tAuto: T() }, 'COOKING_STARTED', 'chef', {})), 'customer', { title: 'Cooking has started', body: `${chefName(s, b)} is cooking from your approved list.`, icon: 'flame', screen: 'booking', params: { booking: id } })); return { ok: true }; },
  toggleCheck: (id, key) => set(s => patchBooking(s, id, x => { const on = !x.checks[key]; const y = { ...x, checks: { ...x.checks, [key]: on } }; return on ? ev(y, 'CHECK', 'chef', { key }) : y; })),
  uploadLabel: id => set(s => patchBooking(s, id, x => ev({ ...x, labels: x.labels + 1 }, 'LABELS_UPLOADED', 'chef', { n: x.labels + 1 }))),
  dispatch: id => { const b = S.bookings.find(x => x.id === id); if (!C.checklistDone(b)) return { error: 'Complete the compliance checklist first.' }; if (!C.labelsOk(b)) return { error: 'Upload a label photo for each packaged ingredient first.' };
    const chef = chefOf(S, b.chefId), addr = S.user.addresses.find(a => a.id === b.addressId) || S.user.addresses[0], oid = 'FV-C' + (3000 + S.counter);
    const o = { id: oid, rest: 'chef:' + chef.id, kind: 'chef', bookingId: id, mine: b.mine, cust: b.alias, items: [{ name: `Chef-cooked meal ×${b.portions}`, q: 1, price: 0 }], sub: 0, fee: 0, tip: 0, disc: 0, total: 0, status: 'ready', t0: T(), tReady: T(), pickup: chef.kitchen.where, pickupName: chef.name + "'s kitchen", drop: addr.line, dropArea: addr.line.split(',').slice(0, 2).join(','), dist: 5.1, courierFee: 1350, pin: String(1000 + Math.floor(Math.random() * 8999)), pay: 'Prepaid (contract)', allergy: b.rules.allergens.map(a => a.name).join(', ') || null, noExpire: true };
    set(s => { let n = { ...s, counter: s.counter + 1, orders: [o, ...s.orders] }; n = patchBooking(n, id, x => ev({ ...x, status: 'delivering', orderId: oid, tDisp: T() }, 'DISPATCHED', 'chef', { order: oid }));
      n = pushN(n, 'courier', { title: 'Chef delivery request', body: `Sealed meal from ${chef.name} · ₦1,350`, icon: 'bike', screen: 'kdash' });
      return pushN(n, 'customer', { title: 'Your meal is on the way', body: `Sealed and handed to a courier. Delivery code: ${o.pin}`, icon: 'bike', screen: 'booking', params: { booking: id } }); }); return { ok: true, oid }; },
  finishOnsite: id => { const b = S.bookings.find(x => x.id === id); if (!C.checklistDone(b)) return { error: 'Complete the compliance checklist first.' }; set(s => pushN(patchBooking(s, id, x => ev({ ...x, status: 'delivered', tDelivered: T() }, 'DELIVERED', 'chef', {})), 'customer', { title: 'Service finished', body: 'Please confirm everything matched your rules.', icon: 'check', screen: 'booking', params: { booking: id } })); return { ok: true }; },
  confirmBooking: (id, auto = false) => set(s => { const b = s.bookings.find(x => x.id === id); if (!b || b.status !== 'delivered') return s; const chefGets = b.price.chefFee + (b.mode === 'onsite' ? b.price.logistics : 0);
    let n = patchBooking(s, id, x => { let y = ev({ ...x, status: 'completed', tDone: T() }, auto ? 'AUTO_RELEASE' : 'CONFIRMED', auto ? 'system' : 'customer', {}); y = ev({ ...y, escrow: { ...y.escrow, held: 0, chefPaid: y.escrow.chefPaid + chefGets, platform: y.price.platform } }, 'FUNDS_RELEASED', 'system', { amount: chefGets }); return y; });
    n = { ...n, chefAcct: { ...n.chefAcct, balance: n.chefAcct.balance + chefGets } };
    return pushN(n, 'chef', { title: 'Payment released', body: `₦${chefGets.toLocaleString('en-NG')} for ${id} is in your balance.`, icon: 'wallet', screen: 'cearn' }); }),
  openDispute: (id, d) => set(s => { const b = s.bookings.find(x => x.id === id); let n = patchBooking(s, id, x => { let y = ev({ ...x, status: 'disputed', prevStatus: x.status, dispute: { ...d, ts: T(), state: 'review' } }, 'DISPUTE_OPENED', 'customer', { reason: d.reason }); return ev({ ...y, escrow: { ...y.escrow, frozen: true } }, 'FUNDS_FROZEN', 'system', {}); });
    n = pushN(n, 'chef', { title: 'An issue was reported', body: `${b.alias} reported "${d.reason}" on ${id}. Funds are frozen while we review.`, icon: 'alert', screen: 'cjob', params: { booking: id } });
    return pushN(n, 'customer', { title: 'We are reviewing your report', body: 'Funds are frozen. Our team replies within 24 hours.', icon: 'shield', screen: 'booking', params: { booking: id } }); }),
  resolveDispute: (id, outcome) => set(s => { const b = s.bookings.find(x => x.id === id); if (!b || b.status !== 'disputed') return s; const refund = outcome === 'refund';
    return patchBooking(s, id, x => { let y = { ...x, status: refund ? 'cancelled' : 'completed', dispute: { ...x.dispute, state: refund ? 'upheld' : 'rejected' }, escrow: { ...x.escrow, frozen: false, refunded: refund ? x.escrow.held : 0, held: 0, chefPaid: x.escrow.chefPaid + (refund ? 0 : x.escrow.held) } }; return ev(y, refund ? 'REFUND' : 'FUNDS_RELEASED', 'system', { amount: x.escrow.held }); }); }),
  reviewBooking: (id, r) => set(s => patchBooking(s, id, b => ({ ...b, review: r }))),
  setChefAccepting: v => set(s => ({ ...s, chefAcct: { ...s.chefAcct, accepting: v } })),
  chefDay: d => set(s => ({ ...s, chefAcct: { ...s.chefAcct, days: s.chefAcct.days.includes(d) ? s.chefAcct.days.filter(x => x !== d) : [...s.chefAcct.days, d] } })),
  chefBlock: date => set(s => ({ ...s, chefAcct: { ...s.chefAcct, blocked: s.chefAcct.blocked.includes(date) ? s.chefAcct.blocked.filter(x => x !== date) : [...s.chefAcct.blocked, date] } })),
  chefProfile: patch => set(s => ({ ...s, chefs: by(s.chefs, 'amaka', c => ({ ...c, ...patch })) })),
  chefKitchen: patch => set(s => ({ ...s, chefs: by(s.chefs, 'amaka', c => ({ ...c, kitchen: { ...c.kitchen, ...patch } })) })),
  withdrawChef: amount => { if (amount < 1000 || amount > S.chefAcct.balance) return { error: 'Enter an amount between ₦1,000 and your balance.' }; set(s => ({ ...s, chefAcct: { ...s.chefAcct, balance: s.chefAcct.balance - amount, payouts: [{ id: uid('C-', 4), ts: T(), amount, status: 'Processing' }, ...s.chefAcct.payouts] } })); return { ok: true }; },
  setChefBank: p => set(s => ({ ...s, chefAcct: { ...s.chefAcct, bank: p } })),


  /* ---- catering: customer ---- */
  startCater: cid => { const caterer = catererOf(cid); const addr = S.user.addresses.find(a => a.def) || S.user.addresses[0]; set(s => ({ ...s, ui: { ...s.ui, caterer: cid, cater: { ...K.defaultEvent(caterer, s.user, addr), pay: (s.user.payments.find(p => p.def) || s.user.payments[0]).id } } })); },
  cater: patch => set(s => ({ ...s, ui: { ...s.ui, cater: { ...s.ui.cater, ...(typeof patch === 'function' ? patch(s.ui.cater) : patch) } } })),
  submitCater: () => { const e = S.ui.cater, caterer = catererOf(e.catererId); const pr = K.problems(caterer, e); if (pr.length) return { error: pr[0] }; if (!e.confirmed) return { error: 'Please confirm your allergy information is accurate.' };
    const addr = S.user.addresses.find(a => a.id === e.addressId), id = 'CT-' + (30300 + S.counter);
    const b = K.newCatering({ id, caterer, draft: { ...e, venueLabel: addr ? addr.line : e.venue, area: addr ? (addr.line.split(',')[1] || '').trim() || 'Lagos' : e.venue }, user: S.user });
    set(s => { let n = { ...s, counter: s.counter + 1, caterings: [b, ...s.caterings], ui: { ...s.ui, catering: id, cater: null } };
      if (b.catererId === 'royal') n = pushN(n, 'restaurant', { title: 'New catering enquiry', body: `${b.alias} · ${b.guests} guests · ${b.type}${b.needs.allergens.length ? ' · allergy rules attached' : ''}`, icon: 'cal', screen: 'enquiry', params: { catering: id } });
      return pushN(n, 'customer', { title: 'Catering request sent', body: `${catererOf(b.catererId).name} has ${K.RESPOND_HOURS} hours to respond. ₦${b.price.total.toLocaleString('en-NG')} is held in escrow.`, icon: 'shield', screen: 'cbooking', params: { catering: id } }); });
    return { ok: true, id }; },
  catAcceptQuote: id => set(s => { const b = cateringOf(s, id); if (!b || b.status !== 'quoted') return s; const caterer = catererOf(b.catererId);
    let y = { ...b, feeOverride: b.proposedTotal }; y = { ...y, price: K.priceFor(caterer, y) }; y = { ...y, hash: K.fingerprint(y), escrow: { ...y.escrow, held: y.price.total } };
    y = C.addEvent(y, 'CAT_COUNTER_OK', 'customer', { total: y.price.total, hash: y.hash }); y = acceptCat(y, b.pendingAck || y.hardIds);
    let n = { ...s, caterings: by(s.caterings, id, () => y) }; if (b.catererId === 'royal') n = { ...n, rest: { ...n.rest, balance: n.rest.balance + y.price.deposit } };
    return b.catererId === 'royal' ? pushN(n, 'restaurant', { title: 'Customer accepted your price', body: `${id} is confirmed. Deposit released to you.`, icon: 'check', screen: 'enquiry', params: { catering: id } }) : n; }),
  catCancel: id => { const b = cateringOf(S, id), t = K.cancelTerms(b); set(s => { const extra = Math.max(0, t.keeps - b.escrow.paid); let n = patchCat(s, id, x => C.addEvent({ ...x, status: 'cancelled', escrow: { ...x.escrow, held: 0, refunded: t.refund, paid: x.escrow.paid + extra } }, 'CANCELLED', 'customer', { refund: t.refund, kept: t.keeps }));
      if (b.catererId === 'royal') n = pushN({ ...n, rest: { ...n.rest, balance: n.rest.balance + extra } }, 'restaurant', { title: 'Catering cancelled', body: `${b.alias} cancelled ${id}.`, icon: 'alert', screen: 'enquiries' }); return n; }); return t; },
  catSetMenu: (id, list) => set(s => patchCat(s, id, x => ({ ...x, menu: { ...x.menu, draft: list } }))),
  catApproveMenu: id => set(s => { const b = cateringOf(s, id); if (!b || b.status !== 'menu_sub') return s; let n = patchCat(s, id, x => C.addEvent({ ...x, status: 'ready', menu: { ...x.menu, approvedAt: T() }, tMenu: T() }, 'MENU_APPROVED', 'customer', { hash: sha256(JSON.stringify(x.menu.list)).slice(0, 16) }));
    return b.catererId === 'royal' ? pushN(n, 'restaurant', { title: 'Menu approved', body: `${b.alias} approved the menu for ${id}. You can start service on the day.`, icon: 'check', screen: 'enquiry', params: { catering: id } }) : n; }),
  catRejectMenu: (id, note) => set(s => { const b = cateringOf(s, id); let n = patchCat(s, id, x => C.addEvent({ ...x, status: 'confirmed', tAcc: T(), menu: { list: [], submittedAt: null, approvedAt: null, note } }, 'MENU_REJECTED', 'customer', { note }));
    return b.catererId === 'royal' ? pushN(n, 'restaurant', { title: 'Customer asked for menu changes', body: note || 'Please revise the menu.', icon: 'alert', screen: 'enquiry', params: { catering: id } }) : n; }),
  catFast: id => set(s => { const b = cateringOf(s, id); return b ? patchCat(s, id, x => ({ ...x, fast: true, tFast: T() })) : s; }),
  catConfirm: (id, auto = false) => set(s => { const b = cateringOf(s, id); if (!b || b.status !== 'served') return s; const rel = Math.max(0, b.escrow.held - b.price.platform), royal = b.catererId === 'royal';
    let n = patchCat(s, id, x => { let y = C.addEvent({ ...x, status: 'completed', tDone: T() }, auto ? 'AUTO_RELEASE' : 'CONFIRMED', auto ? 'system' : 'customer', {}); return C.addEvent({ ...y, escrow: { ...y.escrow, held: 0, paid: y.escrow.paid + rel, platform: y.price.platform } }, 'FUNDS_RELEASED', 'system', { amount: rel }); });
    if (royal) n = pushN({ ...n, rest: { ...n.rest, balance: n.rest.balance + rel } }, 'restaurant', { title: 'Catering payment released', body: `₦${rel.toLocaleString('en-NG')} for ${id} is in your balance.`, icon: 'wallet', screen: 'enquiry', params: { catering: id } }); return n; }),
  catDispute: (id, d) => set(s => { const b = cateringOf(s, id); let n = patchCat(s, id, x => { const y = C.addEvent({ ...x, status: 'disputed', prevStatus: x.status, dispute: { ...d, ts: T(), state: 'review' } }, 'DISPUTE_OPENED', 'customer', { reason: d.reason }); return C.addEvent({ ...y, escrow: { ...y.escrow, frozen: true } }, 'FUNDS_FROZEN', 'system', {}); });
    if (b.catererId === 'royal') n = pushN(n, 'restaurant', { title: 'An issue was reported', body: `${b.alias} reported "${d.reason}" on ${id}. Funds are frozen while we review.`, icon: 'alert', screen: 'enquiry', params: { catering: id } });
    return pushN(n, 'customer', { title: 'We are reviewing your report', body: 'Funds are frozen. Our team replies within 24 hours.', icon: 'shield', screen: 'cbooking', params: { catering: id } }); }),
  resolveCatDispute: (id, outcome) => set(s => { const b = cateringOf(s, id); if (!b || b.status !== 'disputed') return s; const refund = outcome === 'refund';
    return patchCat(s, id, x => { const y = { ...x, status: refund ? 'cancelled' : 'completed', dispute: { ...x.dispute, state: refund ? 'upheld' : 'rejected' }, escrow: { ...x.escrow, frozen: false, refunded: refund ? x.escrow.held : 0, held: 0, paid: x.escrow.paid + (refund ? 0 : x.escrow.held) } }; return C.addEvent(y, refund ? 'REFUND' : 'FUNDS_RELEASED', 'system', { amount: x.escrow.held }); }); }),
  catReview: (id, r) => set(s => patchCat(s, id, b => ({ ...b, review: r }))),

  /* ---- catering: caterer (Royal Taste) ---- */
  catAccept: (id, acks) => { const b = cateringOf(S, id); if (!b || !['requested', 'quoted'].includes(b.status)) return { error: 'This enquiry is no longer open.' };
    const missing = b.hardIds.filter(h => !acks.includes(h)); if (missing.length) return { error: `Tick all ${b.hardIds.length} "must follow" rules first.` };
    set(s => { let n = patchCat(s, id, x => acceptCat(x, acks)); const dep = Math.min(b.escrow.held, b.price.deposit); if (b.catererId === 'royal') n = { ...n, rest: { ...n.rest, balance: n.rest.balance + dep } };
      return b.mine ? pushN(n, 'customer', { title: 'Caterer accepted', body: `${catName(b)} signed the contract. ₦${dep.toLocaleString('en-NG')} deposit released. Next: they submit the final menu.`, icon: 'check', screen: 'cbooking', params: { catering: id } }) : n; }); return { ok: true }; },
  catDecline: (id, reason) => set(s => { const b = cateringOf(s, id); if (!b) return s; const n = patchCat(s, id, x => C.addEvent({ ...x, status: 'declined', declineReason: reason, escrow: { ...x.escrow, refunded: x.escrow.held, held: 0 } }, 'DECLINED', 'caterer', { reason }));
    return b.mine ? pushN(n, 'customer', { title: 'Caterer declined', body: `${catName(b)} can't take this one (${String(reason).toLowerCase()}). Your ₦${b.escrow.held.toLocaleString('en-NG')} is refunded in full.`, icon: 'alert', screen: 'cbooking', params: { catering: id } }) : n; }),
  catCounter: (id, total, acks) => { const b = cateringOf(S, id); const missing = b.hardIds.filter(h => !acks.includes(h)); if (missing.length) return { error: `Tick all ${b.hardIds.length} "must follow" rules first.` };
    set(s => { const n = patchCat(s, id, x => C.addEvent({ ...x, status: 'quoted', proposedTotal: total, pendingAck: acks }, 'CAT_COUNTER', 'caterer', { from: x.price.total, to: total }));
      return b.mine ? pushN(n, 'customer', { title: 'Caterer proposed a new price', body: `${catName(b)} suggests ₦${total.toLocaleString('en-NG')} instead of ₦${b.price.total.toLocaleString('en-NG')}.`, icon: 'tag', screen: 'cbooking', params: { catering: id } }) : n; }); return { ok: true }; },
  catSubmitMenu: (id, list) => { const b = cateringOf(S, id); const r = K.checkMenu(list, b.needs); if (!r.ok) return { error: r.conflicts[0]?.text || 'Add at least one dish.', result: r };
    set(s => { const n = patchCat(s, id, x => C.addEvent({ ...x, status: 'menu_sub', menu: { list, submittedAt: T(), approvedAt: null, note: '', warnings: r.warnings } }, 'MENU_SUBMITTED', 'caterer', { count: list.length, hash: sha256(JSON.stringify(list)).slice(0, 16) }));
      return b.mine ? pushN(n, 'customer', { title: 'Approve the final menu', body: `${catName(b)} submitted ${list.length} dishes with allergens declared. Review before the event.`, icon: 'alert', screen: 'cbooking', params: { catering: id } }) : n; }); return { ok: true }; },
  catStart: id => { const b = cateringOf(S, id); if (b.status !== 'ready') return { error: 'The customer must approve the menu first.' };
    if (!b.fast && K.eventTs(b) - T() > 3 * 36e5) return { error: 'Service can start within 3 hours of the event time.' };
    set(s => { const n = patchCat(s, id, x => C.addEvent({ ...x, status: 'serving', tServe: T() }, 'SERVICE_STARTED', 'caterer', {})); return b.mine ? pushN(n, 'customer', { title: 'Service has started', body: `${catName(b)} is serving your event.`, icon: 'utensils', screen: 'cbooking', params: { catering: id } }) : n; }); return { ok: true }; },
  catServed: (id, checks) => { const b = cateringOf(S, id); if (b.status !== 'serving') return { error: 'Service has not started.' };
    set(s => { const n = patchCat(s, id, x => C.addEvent({ ...x, status: 'served', tServed: T(), tDelivered: T() }, 'SERVICE_ENDED', 'caterer', { checks: checks || [] })); return b.mine ? pushN(n, 'customer', { title: 'Service finished', body: 'Please confirm everything matched your rules.', icon: 'check', screen: 'cbooking', params: { catering: id } }) : n; }); return { ok: true }; },

  /* ---- clock: expiry, auto-release and autopilot for the roles nobody is playing ---- */
  tick: () => {
    const now = T(); let s = S, changed = false; const up = fn => { s = fn(s); changed = true; };
    s.orders.forEach(o => { if (o.status === 'new' && !o.noExpire && now - o.t0 > 15 * MIN && !s.auto) up(x => pushN(patchOrder(x, o.id, y => ({ ...y, status: 'rejected' })), 'customer', { title: 'Order expired', body: `${o.id} was not accepted in time. Refunded.`, icon: 'alert', screen: 'orders' })); });
    s.bookings.forEach(b => { if (b.status === 'delivered' && now - (b.tDelivered || now) > C.AUTO_RELEASE_HOURS * 36e5) { S = s; A.confirmBooking(b.id, true); s = S; } });
    if (changed) { S = s; persist(); subs.forEach(f => f()); }

    (S.caterings || []).forEach(b => {
      if (b.status === 'requested' && !S.auto && now - b.createdAt > K.RESPOND_HOURS * 36e5) { S = (() => { const n = patchCat(S, b.id, x => C.addEvent({ ...x, status: 'declined', declineReason: 'No response', escrow: { ...x.escrow, refunded: x.escrow.held, held: 0 } }, 'DECLINED', 'system', { reason: 'No response in 24 hours' })); return b.mine ? pushN(n, 'customer', { title: 'No response from caterer', body: `${b.id} expired. Your money is refunded in full.`, icon: 'alert', screen: 'cbooking', params: { catering: b.id } }) : n; })(); changed = true; }
      if (b.status === 'served' && now - (b.tServed || now) > K.AUTO_HOURS * 36e5) { A.catConfirm(b.id, true); }
    });
    if (changed) { persist(); subs.forEach(f => f()); }
    const rest = [], me = S.session.role, auto = S.auto, sim = r => auto && me !== r;   // roles you are not playing answer for themselves
    const menuFor = b => { let list = catererOf(b.catererId).packages.find(p => p.id === b.packageId).dishes.filter(d => !d.al.some(a => b.needs.allergens.some(x => x.guests > 0 && x.name === a))).map(d => ({ name: d.name, allergens: d.al })); for (let i = 0; i < 4; i++) { const r = K.checkMenu(list, b.needs); if (!r.conflicts.length) break; list = list.filter(d => !r.conflicts.some(c => c.ing === d.name)); } return list; };
    (S.caterings || []).filter(b => b.mine).forEach(b => {
      const royal = b.catererId === 'royal', go = !royal || sim('restaurant'), age = now - (b.tAcc || b.createdAt);
      if (b.status === 'requested' && go && now - b.createdAt > 6000) rest.push(() => A.catAccept(b.id, b.hardIds));
      else if (b.status === 'confirmed' && go && age > 7000 && !b.menu.list.length) rest.push(() => A.catSubmitMenu(b.id, menuFor(b)));
      else if (b.status === 'menu_sub' && sim('customer') && now - b.menu.submittedAt > 7000) rest.push(() => A.catApproveMenu(b.id));
      else if (b.status === 'ready' && b.fast && go && now - (b.tFast || 0) > 3000) rest.push(() => A.catStart(b.id));
      else if (b.status === 'serving' && go && now - b.tServe > 6000) rest.push(() => A.catServed(b.id));
      else if (b.status === 'served' && sim('customer') && now - b.tServed > 6000) rest.push(() => A.catConfirm(b.id));
    });
    S.orders.filter(o => o.mine).forEach(o => {
      if (o.status === 'new' && sim('restaurant') && now - o.t0 > 5000) rest.push(() => A.acceptOrder(o.id, 1));
      else if (o.status === 'prep' && sim('restaurant') && now - o.tPrep > 6000) rest.push(() => A.markReady(o.id));
      else if (o.status === 'ready' && !o.courier && sim('courier') && now - o.tReady > 4000) rest.push(() => set(x => patchOrder(x, o.id, y => ({ ...y, courier: { name: 'David Musa' }, cstep: 1, auto: true }))));
      else if (o.status === 'ready' && o.auto && now - o.tReady > 8000) rest.push(() => A.courierStep(o.id));
      else if (o.status === 'pickedup' && o.auto && now - o.tPick > 9000) rest.push(() => A.completeDelivery(o.id, o.pin));
    });
    S.bookings.filter(b => b.mine).forEach(b => {
      const chefSim = sim('chef');
      if (b.status === 'requested' && chefSim && now - b.createdAt > 6000) rest.push(() => A.chefAccept(b.id, b.hardIds));
      else if (b.status === 'accepted' && chefSim && now - (b.tAcc || b.createdAt) > 7000 && !b.ingredients.list.length) rest.push(() => A.submitIngredients(b.id, [{ name: 'Chicken thighs', allergens: [] }, { name: 'Long-grain rice', allergens: [] }, { name: 'Tomatoes and peppers', allergens: [] }, { name: 'Onions and garlic', allergens: [] }, { name: 'Thyme and salt', allergens: [] }, { name: 'Palm oil (labelled, peanut-free)', allergens: [], packaged: true }]));
      else if (b.status === 'ing_sub' && sim('customer') && now - b.ingredients.submittedAt > 7000) rest.push(() => A.approveIngredients(b.id));
      else if (b.status === 'ing_ok' && chefSim && now - (b.tIng || now) > 6000) rest.push(() => A.startCooking(b.id));
      else if (b.status === 'cooking' && chefSim && now - (b.tAuto || 0) > 2200) {
        const next = C.checklistFor(b).find(i => !b.checks[i.id]);
        if (next) rest.push(() => { A.toggleCheck(b.id, next.id); set(x => patchBooking(x, b.id, y => ({ ...y, tAuto: T() }))); });
        else if (!C.labelsOk(b)) rest.push(() => { A.uploadLabel(b.id); set(x => patchBooking(x, b.id, y => ({ ...y, tAuto: T() }))); });
        else rest.push(() => (b.mode === 'online' ? A.dispatch(b.id) : A.finishOnsite(b.id)));
      }
      else if (b.status === 'delivered' && sim('customer') && now - (b.tDelivered || now) > 7000) rest.push(() => A.confirmBooking(b.id));
    });
    rest.slice(0, 3).forEach(f => f());
  },
};
