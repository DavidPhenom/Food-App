import { DISHES, RESTAURANTS, CHEFS, EXTRAS } from '../data/seed';
import { sha256 } from '../core/sha256';
import { mirror } from '../core/live';
import * as C from '../engine/contract';
import * as SH from '../data/shifts';
import { CATERERS, catererOf, syncCaterers, syncIndependent } from '../data/catering';
import * as ZN from '../data/zones';
import * as OP from '../data/opsrec';
import * as GEO from '../data/geo';
import * as SC from '../data/sched';
import * as AD from '../data/autodispatch';
import * as VH from '../data/vehicle';
import { uid, isoDay, addDays, DAYS, serviceTs, naira, setDisplay, VAT } from '../core/format';
import { MIN, S, T, sub } from './core';
import { hours, notif, seed } from './seed';
import { reportComm } from './access';



/* ============================== selectors ============================== */
const isSuspended = (s, key) => { const e = s.admin.suspended[key]; return !!e && (!e.until || e.until > Date.now()); };
const dishOf = (s, id) => s.menu.find(d => d.id === id);
const restOf = id => RESTAURANTS.find(r => r.id === id);
const LOADED = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering'];
/* How many orders a chef takes in a day (they set it; chefs with helpers take more) and the dates that have reached it */
const chefOf = (s, id) => { const c0 = s.chefs.find(x => x.id === id); if (!c0) return c0; const ac = s.chefAcct && s.chefAcct.id === id ? s.chefAcct : (s.chefBank || {})[id], own = !!ac, c = own ? { ...c0, days: ac.days || c0.days, blocked: ac.blocked || [] } : c0;
  const cap = Math.max(1, Math.round(own && ac.maxPerDay != null ? ac.maxPerDay : c0.maxPerDay != null ? c0.maxPerDay : 3)), n = {};
  s.bookings.forEach(b => { if (b.chefId === id && LOADED.includes(b.status) && b.date) n[b.date] = (n[b.date] || 0) + 1; });
  return { ...c, maxPerDay: cap, full: Object.keys(n).filter(d => n[d] >= cap) }; };
const lineDish = (s, l) => dishOf(s, l.id);
const linePrice = (s, l) => { const d = dishOf(s, l.id); return d ? (d.price + (l.size ? ((OP.sizesOf(s, l.id).find(z => z.n === l.size) || {}).add || 0) : 0) + l.extras.reduce((t, e) => t + (EXTRAS.find(x => x[0] === e)?.[1] || 0), 0)) * l.q : 0; };
/* ---------- offers: platform campaigns (by 'admin') and provider discounts (by 'rest:royal' | 'chef:amaka' | 'cat:royal') ---------- */
const offerActive = (o, now = Date.now()) => !!o.on && (!o.startsAt || o.startsAt <= now) && (!o.endsAt || o.endsAt > now);
const isNewCustomer = s => !s.orders.some(o => o.mine) && !s.bookings.some(b => b.mine) && !(s.caterings || []).some(b => b.mine);
const offerState = (o, now = Date.now()) => !o.on ? 'paused' : o.endsAt && o.endsAt <= now ? 'ended' : o.startsAt && o.startsAt > now ? 'scheduled' : 'live';
/* Live offers for a scope ('food' | 'chef' | 'catering') and a target id (restaurant, chef or caterer). */
const offersFor = (s, scope, target) => (s.offers || []).filter(o => o.scope === scope && offerActive(o) && (!o.target || o.target === target) && (!o.newOnly || isNewCustomer(s)));
/* Discount block that priceFor() understands: providerPct is paid by the provider, feePct waives part of FoodVerse's own fee. */
const bumpPromo = (s, d) => (d && d.code ? { ...s, admin: { ...s.admin, promos: s.admin.promos.map(p => (p.code === d.code.code ? { ...p, used: (p.used || 0) + 1 } : p)) } } : s);
/* A code works once per person unless the admin says otherwise: a higher number, or "no limit". */
const promoLimit = p => (p.unlimited ? 0 : Math.max(1, Math.round(p.perPerson) || 1));
const DEAD = ['declined', 'cancelled', 'rejected', 'expired'];
const promoUses = (s, code) => s.orders.filter(o => o.mine && o.promo === code && !DEAD.includes(o.status)).length + [...(s.bookings || []), ...(s.caterings || [])].filter(b => b.mine && b.discounts && b.discounts.code && b.discounts.code.code === code && !DEAD.includes(b.status)).length;
/* Why a code cannot be used on a chef or catering booking, or null. */
const promoCheck = (s, scope, code) => { const c = String(code || '').trim().toUpperCase(); if (!c) return null; const p = promoFor(s, scope, c); if (!p) return 'This code is not valid for this booking.'; if (p.newOnly && !isNewCustomer(s)) return `${c} is for a first order only.`; if (p.maxUses && (p.used || 0) >= p.maxUses) return `${c} has reached its limit.`; const l = promoLimit(p); if (l && promoUses(s, c) >= l) return l === 1 ? `You have already used ${c}. It works once per person.` : `You have already used ${c} ${l} times, the most it allows.`; return null; };
const promoFor = (s, scope, code) => { const c = String(code || '').trim().toUpperCase(); return c ? (s.admin.promos || []).find(x => x.on && x.code === c && ((x.scope || 'food') === scope || x.scope === 'all')) : null; };
function discountsFor(s, scope, target, code) {
  const list = offersFor(s, scope, target), prov = list.filter(o => o.by !== 'admin'), plat = list.filter(o => o.by === 'admin');
  const providerPct = Math.min(90, prov.reduce((t, o) => t + o.pct, 0)), feePct = Math.min(100, plat.reduce((t, o) => t + o.pct, 0));
  const pr = scope === 'food' || promoCheck(s, scope, code) ? null : promoFor(s, scope, code);
  return { providerPct, feePct, ids: list.map(o => o.id), names: list.map(o => o.name), ...(pr ? { code: { code: pr.code, type: pr.type, value: pr.value, cap: pr.cap || 0 } } : {}) };
}
const addrZone = (s, addrId) => { const a = (s.user.addresses || []).find(x => x.id === addrId) || (s.user.addresses || []).find(x => x.def) || (s.user.addresses || [])[0]; return { a, z: a ? ZN.zoneFor(s, a.line) : null }; };
/* distance for an order: straight line when both the address and a branch have GPS, otherwise the old fixed 4.2 km estimate (marked) */
const distFor = (s, restId, addr) => { const br = OP.restRec(s, restId).branches.find(b => GEO.gpsOk(Number(b.lat), Number(b.lng))), d = br && addr && addr.lat != null ? GEO.km({ lat: br.lat, lng: br.lng }, { lat: addr.lat, lng: addr.lng }) : null; return d != null ? { dist: d, distKind: 'straight-line from branch GPS', fromBranch: br.id } : { dist: 4.2, distKind: 'estimate' }; };
function cartTotals(s, addrId, pickup = false) {
  const sub = s.cart.lines.reduce((t, l) => t + linePrice(s, l), 0), fee = s.cart.lines.length && !pickup ? s.admin.cfg.deliveryFee : 0;
  const pr = (s.admin.promos || []).find(x => x.code === s.cart.promo && x.on && ['food', 'all'].includes(x.scope || 'food')); let disc = 0;
  if (pr && sub >= (pr.min || 0)) disc = pr.type === 'pct' ? Math.min(pr.cap || Infinity, Math.round(sub * pr.value / 100)) : pr.value;
  const perRest = {}; s.cart.lines.forEach(l => { const d = dishOf(s, l.id); if (d) perRest[d.rest] = (perRest[d.rest] || 0) + linePrice(s, l); });
  const offers = []; let restDisc = 0;
  offersFor(s, 'food', s.cart.rest).forEach(o => {
    const base = o.target ? (perRest[o.target] || 0) : sub; if (!base || base < (o.min || 0)) return;
    const amount = Math.min(o.cap || Infinity, Math.round(base * o.pct / 100)); if (amount <= 0) return;
    offers.push({ id: o.id, name: o.name, by: o.by, amount }); if (o.by !== 'admin') restDisc += amount;
  });
  const offerDisc = Math.min(sub, offers.reduce((t, o) => t + o.amount, 0)), promoDisc = Math.min(disc, Math.max(0, sub - offerDisc));
  const pack = s.cart.lines.length ? OP.packFeeOf(s, s.cart.rest) : 0, zr = s.cart.lines.length ? addrZone(s, addrId).z : null, rl = (zr && zr.rules) || {}, peak = !pickup && zr && Number(rl.peakFee) > 0 && GEO.inWindow(rl.peakFrom, rl.peakTo) ? Math.round(Number(rl.peakFee)) : 0;
  return { sub, fee, pack, peak, disc: promoDisc + offerDisc, promoDisc, offerDisc, offers, restDisc: Math.min(restDisc, offerDisc), total: Math.max(0, sub + fee + pack + peak - promoDisc - offerDisc), count: s.cart.lines.reduce((t, l) => t + l.q, 0) };
}
const myOrders = s => s.session.guest ? [] : s.orders.filter(o => o.mine && o.kind !== 'chef').sort((a, b) => b.t0 - a.t0);
const activeOrder = s => myOrders(s).find(o => !['delivered', 'declined', 'cancelled', 'rejected'].includes(o.status));
const restId = s => (s.rest && s.rest.id) || 'royal';
/* Restaurants approved by an admin join the customer list once they are open and have at least one dish switched on. */
const extraRest = (a, rid) => { const name = a.business || a.name; return { id: rid, name, short: name.split(/\s+/).slice(0, 2).join(' '), area: a.area || 'Lagos', addr: a.addr || (a.area || 'Lagos') + ', Lagos', dist: '—', time: '30–45', rating: 'New', reviews: 0, cuisine: a.cuisine || 'New on FoodVerse', art: 'jollof', x: 1, seed: { name, cuisine: a.cuisine || '', addr: a.addr || '', phone: a.phone || '', cac: a.cac || '' } }; };
function syncRests(s) { (s.extraRests || []).forEach(e => { const open = restId(s) === e.id ? s.rest.open : ((s.restBank || {})[e.id] ? s.restBank[e.id].rest.open : true), live = !!open && (s.menu || []).some(d => d.rest === e.id && d.on), i = RESTAURANTS.findIndex(r => r.id === e.id); if (i < 0) RESTAURANTS.push({ ...e, live }); else Object.assign(RESTAURANTS[i], e, { live }); }); }
const caterList = s => (s.extraRests || []).filter(e => (svcOf(s, e.id) || {}).catering).map(e => { const pr = (e.id === restId(s) ? s.rest : (bankOf(s, e.id) || {}).rest || {}).profile || {}; return { setup: svcOf(s, e.id).catSetup, rid: e.id, name: pr.name || e.name, area: e.area, cuisine: pr.cuisine, dishes: (s.menu || []).filter(d => d.rest === e.id && d.on) }; }).filter(x => x.dishes.length >= 2);
const syncCat = s => { syncCaterers(caterList(s)); syncIndependent(s.extraCaterers || []); };
const listed = (s, r) => !r.x || !!r.live;
try { syncRests(S); syncCat(S); } catch (e) { /* listing must never break loading */ }
/* A one-time password for an account an admin approves. Letters and digits that are easy to read aloud. */
const tempPassword = () => { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', v = new Uint32Array(12); (globalThis.crypto || { getRandomValues: x => x.forEach((_, i) => { x[i] = Math.floor(Math.random() * 4e9); }) }).getRandomValues(v); return [...v].map(x => a[x % a.length]).join(''); };
const SEED_IDS = new Set(RESTAURANTS.map(r => r.id));
/* One check for a promo code, used when it is applied and again when the order is placed. */
const promoProblem = (s, c) => { const p = s.admin.promos.find(x => x.code === c); if (!p || !p.on) return 'That code is not valid.'; if (p.min && cartTotals(s).sub < p.min) return `${c} needs ${naira(p.min)} or more in your cart.`; if (p.newOnly && !isNewCustomer(s)) return `${c} is for a first order only.`; if (p.maxUses && (p.used || 0) >= p.maxUses) return `${c} has reached its limit.`; { const l = promoLimit(p); if (l && promoUses(s, c) >= l) return l === 1 ? `You have already used ${c}. It works once per person.` : `You have already used ${c} ${l} times, the most it allows.`; } return null; };
/* Each restaurant keeps its own profile, balance, team, hours and notifications. Only the active one lives in s.rest; the others wait in s.restBank. */
const blankRest = (id, name, seed) => ({ id, docs: [{ id: 'cac', name: 'CAC registration', status: 'missing', exp: null }, { id: 'food', name: 'Food safety certificate', status: 'missing', exp: null }, { id: 'tax', name: 'Tax ID (TIN)', status: 'missing', exp: null }, { id: 'insp', name: 'Kitchen hygiene inspection', status: 'missing', exp: null }], open: true, busy: false, services: { catering: false, chef: false, chefOnsite: false }, profile: { name: name || 'New restaurant', cuisine: (seed && seed.cuisine) || '', addr: (seed && seed.addr) || '', phone: (seed && seed.phone) || '', desc: '' }, hours: Object.fromEntries(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => [d, { on: true, open: '10:00', close: '22:30' }])), payout: { bank: '', acct: '', name: '' }, balance: 0, payouts: [], team: [], base: { orders: 0, revenue: 0, completed: 0 } });
/* Each chef account keeps its own balance, bank, days and documents. Only the signed-in one lives in s.chefAcct; the others wait in s.chefBank. */
const blankChefAcct = (id, name) => ({ id, name, accepting: true, balance: 0, bank: { bank: '', acct: '', name: '' }, payouts: [], blocked: [], days: [1, 2, 3, 4, 5, 6], maxPerDay: 3, docs: [{ id: 'id', name: 'National ID', status: 'missing', exp: null }, { id: 'food', name: 'Food handler certificate', status: 'missing', exp: null }, { id: 'allergen', name: 'Allergen safety certificate', status: 'missing', exp: null }, { id: 'kitchen', name: 'Kitchen inspection', status: 'missing', exp: null }] });
const enterChef = (s, id, name) => { const cur = s.chefAcct && s.chefAcct.id; if (!id || id === cur) return s; const bank = { ...(s.chefBank || {}) }; if (cur) bank[cur] = s.chefAcct; const nx = bank[id]; delete bank[id]; return { ...s, chefBank: bank, chefAcct: nx || blankChefAcct(id, name) }; };
const enterRest = (s, id, name) => {
  const cur = restId(s); if (!id || id === cur) return s;
  const bank = { ...(s.restBank || {}), [cur]: { rest: { ...s.rest, id: cur }, notif: s.notifs.restaurant || [] } }, nx = bank[id]; delete bank[id];
  return { ...s, restBank: bank, rest: nx ? nx.rest : blankRest(id, name, ((s.extraRests || []).find(e => e.id === id) || {}).seed), notifs: { ...s.notifs, restaurant: nx ? nx.notif : [] } };
};
const accRest = a => a.staffOf || a.rid || 'royal';
/* A notification for a restaurant that is not the one signed in goes to that restaurant's own saved list. */
const pushRest = (s, rid, n) => {
  if (rid === restId(s)) return pushN(s, 'restaurant', n);
  const b = (s.restBank || {})[rid]; if (!b) return s;
  const t = pushN({ ...s, notifs: { ...s.notifs, restaurant: b.notif } }, 'restaurant', n);
  return { ...s, restBank: { ...s.restBank, [rid]: { ...b, notif: t.notifs.restaurant } } };
};
const kitId = rid => (rid === 'royal' ? 'royalkit' : 'kit:' + rid);
const restOfKit = id => (id === 'royalkit' ? 'royal' : String(id || '').startsWith('kit:') ? String(id).slice(4) : null);
const restOfCat = id => (id === 'royal' ? 'royal' : String(id || '').startsWith('rc:') ? String(id).slice(3) : null);
const bankOf = (s, rid) => (s.restBank || {})[rid];
/* Money or a service flag for a restaurant that may not be the one signed in. */
const creditRest = (s, rid, amt) => (rid === restId(s) ? { ...s, rest: { ...s.rest, balance: s.rest.balance + amt } } : bankOf(s, rid) ? { ...s, restBank: { ...s.restBank, [rid]: { ...bankOf(s, rid), rest: { ...bankOf(s, rid).rest, balance: (bankOf(s, rid).rest.balance || 0) + amt } } } } : s);
const svcOf = (s, rid) => (rid === restId(s) ? s.rest.services : (bankOf(s, rid) && bankOf(s, rid).rest.services) || {}) || {};
const royalOrders = s => s.orders.filter(o => o.rest === restId(s));
/* A job is shown to a rider only when it is theirs to answer or open to everyone. */
const SHjob = (s, o) => SH.jobOk(s, o, 'me', Date.now());
const offerOk = (s, o) => { const on = AD.cfgOf(s.admin && s.admin.dispatch).on; if (o.server) return o.offer ? (o.offer.state === 'pool' || !!o.offer.mine) : true; return AD.visibleTo(o, 'me', Date.now(), on); };
const courierJobs = s => s.orders.filter(o => VH.canCarry((s.courier.vehicle || {}).type, VH.needOf(o)) && offerOk(s, o) && SHjob(s, o) && (!o.mode || o.mode === 'delivery') && !(o.sched && Date.now() < o.sched - SC.COURIER_WINDOW) && ['prep', 'ready'].includes(o.status) && !o.courier && !s.courier.declined.includes(o.id)).sort((a, b) => (a.dist || 0) - (b.dist || 0));
const custBookings = s => s.session.guest ? [] : s.bookings.filter(b => b.mine).sort((a, b) => b.createdAt - a.createdAt);
const chefBookings = (s, id = 'amaka') => s.bookings.filter(b => b.chefId === id).sort((a, b) => b.createdAt - a.createdAt);
const custCaterings = s => s.session.guest ? [] : (s.caterings || []).filter(b => b.mine).sort((a, b) => b.createdAt - a.createdAt);
const CATERER_ME = 'bellfield';   // the demo caterer
/* which independent caterer the signed-in caterer account is: set when FoodVerse approves the application, else the demo caterer */
const catIdOf = s => ((s.accounts || []).find(a => a.role === 'caterer' && a.email === s.session.email) || {}).cid || CATERER_ME;
const myCaterings = (s, id = catIdOf(s)) => (s.caterings || []).filter(b => b.catererId === id).sort((a, b) => b.createdAt - a.createdAt);
const catTo = id => { if (restOfCat(id)) return 'restaurant:' + restOfCat(id); const c = catererOf(id); return c && !c.rest ? 'caterer' : null; };
const royalCaterings = s => (s.caterings || []).filter(b => restOfCat(b.catererId) === restId(s)).sort((a, b) => b.createdAt - a.createdAt);
const cateringOf = (s, id) => (s.caterings || []).find(b => b.id === id);
const unread = (s, role) => (s.notifs[role] || []).filter(n => !n.read).length;
const stageOf = o => ({ new: 0, prep: 1, ready: 1, pickedup: 3, delivered: 4 }[o.status] ?? 0);
const etaOf = o => o.status === 'new' ? 32 : o.status === 'prep' ? Math.max(5, Math.ceil(((o.readyAt || T()) - T()) / MIN)) + 14 : o.status === 'ready' ? 16 : o.status === 'pickedup' ? 9 : 0;
const courierEarnedWeek = s => s.courier.base.week + s.courier.history.filter(h => h.live).reduce((t, h) => t + h.payout, 0);
const todayRest = s => {
  const live = royalOrders(s).filter(o => !o.seed && o.t0 > s.seededAt);
  const rev = live.filter(o => !['declined', 'cancelled', 'rejected', 'new'].includes(o.status)).reduce((t, o) => t + o.sub - (o.restDisc || 0), 0);
  return { orders: s.rest.base.orders + live.filter(o => o.status !== 'new').length, revenue: s.rest.base.revenue + rev, completed: s.rest.base.completed + live.filter(o => o.status === 'delivered').length };
};

/* ============================== helpers ============================== */
const by = (arr, id, fn, key = 'id') => arr.map(x => x[key] === id ? fn(x) : x);
const pushN0 = (s, role, n) => ({ ...s, notifs: { ...s.notifs, [role]: [{ ...notif(n.title, n.body, n.icon || 'bell', n.screen, n.params), ...(n.thread ? { thread: n.thread, from: n.from || 'FoodVerse support' } : {}), ...(n.alert ? { alert: true } : {}), ...(n.noReply ? { noReply: true } : {}), ...(n.url ? { url: n.url } : {}), ...(n.csat ? { csat: n.csat } : {}) }, ...(s.notifs[role] || [])].slice(0, 50) } });
/* role 'restaurant:<id>' delivers to that restaurant's own list, signed in or not */
const ASPECTS = [['food', 'Taste and freshness'], ['packaging', 'Packaging'], ['value', 'Value for money'], ['speed', 'Speed']];
const cleanAspects = a => { const o = {}; ASPECTS.forEach(([k]) => { const n = Math.round(Number(a && a[k])); if (n >= 1 && n <= 5) o[k] = n; }); return o; };
const pushN = (s, role, n) => commLog(String(role).startsWith('restaurant:') ? pushRest(s, role.slice(11), n) : pushN0(s, role, n), role, n);
/* communication log: every in-app notice the platform sends, with who it went to (a role, not a person), why, and its kind */
const commCat = n => { const t = (n.title || '') + ' ' + (n.screen || ''); return /refund|payment|paid/i.test(t) ? 'payment' : /courier|deliver|on the way|picked/i.test(t) ? 'delivery' : /order|ready|accepted|declin/i.test(t) ? 'order' : /warn|suspend|verify|document|licen/i.test(t) ? 'account' : /offer|promo|discount|deal/i.test(t) ? 'marketing' : 'other'; };
const commLog = (s, role, n) => { const cat = commCat(n), list = s.commLog || []; reportComm(String(role).startsWith('restaurant:') ? 'restaurant' : String(role), cat, n.title); return { ...s, commLog: [{ id: 'CM-' + String((s.commN || 0) + 1).padStart(5, '0'), at: Date.now(), to: String(role).startsWith('restaurant:') ? 'restaurant' : String(role), channel: 'in-app', category: cat, kind: cat === 'marketing' ? 'marketing' : 'transactional', trigger: String(n.title || '').slice(0, 80), status: 'sent' }, ...list].slice(0, 500), commN: (s.commN || 0) + 1 }; };
/* every message an admin sends, and every reply, is kept here for the admin console */
const LABEL = { customer: 'Customer', restaurant: 'Restaurant', courier: 'Courier', chef: 'Chef', caterer: 'Caterer' };
const logMsg = (s, m) => { if (m.dir === 'out') mirror('/admin/messages', { thread: m.thread, role: m.role, label: m.label, ref: m.ref, kind: m.kind, text: m.text, noReply: !!m.noReply }); return ({ ...s, admin: { ...s.admin, msgs: [...(s.admin.msgs || []), { id: uid('M'), ts: Date.now(), seen: m.dir === 'out', ...m }].slice(-500) } }); };
const cur = (s, id) => s.bookings.find(x => x.id === id) || {};
const patchBooking = (s, id, fn) => ({ ...s, bookings: by(s.bookings, id, fn) });
const patchOrder = (s, id, fn) => ({ ...s, orders: by(s.orders, id, fn) });
const ev = (b, type, actor, data) => C.addEvent(b, type, actor, data);
const patchCat = (s, id, fn) => ({ ...s, caterings: by(s.caterings, id, fn) });
const catName = b => catererOf(b.catererId).name;
const auditHash = e => sha256([e.prev, e.id, e.ts, e.who, e.action, e.target, e.detail].concat(e.chg ? [JSON.stringify(e.chg)] : []).join('|'));
const admLog = (s, action, target, detail, chg) => { const a = s.admin.audit, e = { ...(chg && chg.length ? { chg: chg.slice(0, 20).map(c => ({ k: String(c.k).slice(0, 40), from: String(c.from == null ? '' : typeof c.from === 'object' ? JSON.stringify(c.from) : c.from).slice(0, 120), to: String(c.to == null ? '' : typeof c.to === 'object' ? JSON.stringify(c.to) : c.to).slice(0, 120) })) } : {}), id: 'AU-' + (a.length + 1 + Math.floor(Math.random() * 90)), ts: Date.now(), who: s.session.email || 'admin', action, target, detail: detail == null ? '' : String(detail), prev: (a[0] && a[0].hash) || 'GENESIS' }; e.hash = auditHash(e); return { ...s, admin: { ...s.admin, audit: [e, ...a].slice(0, 300) } }; };
/* Walks the log oldest to newest. Each entry must carry the previous entry's hash and match its own. */
const verifyAudit = audit => { const list = [...audit].reverse(); let prev = null, checked = 0, legacy = 0; for (const e of list) { if (!e.hash) { legacy++; continue; } if (prev !== null && e.prev !== prev) return { ok: false, at: e, checked, legacy, why: 'The link to the previous entry is broken.' }; if (auditHash(e) !== e.hash) return { ok: false, at: e, checked, legacy, why: 'This entry was changed after it was written.' }; prev = e.hash; checked++; } return { ok: true, checked, legacy }; };
const cRole = b => (restOfKit(b.chefId) ? 'restaurant:' + restOfKit(b.chefId) : 'chef');
const chefName = (s, b) => chefOf(s, b.chefId).name;
export { enterChef, blankChefAcct, offerOk, CATERER_ME, catIdOf, myCaterings, catTo, isSuspended, dishOf, restOf, chefOf, lineDish, linePrice, offerActive, isNewCustomer, offerState, offersFor, bumpPromo, promoLimit, DEAD, promoUses, promoCheck, promoFor, discountsFor, addrZone, distFor, cartTotals, myOrders, activeOrder, restId, extraRest, syncRests, caterList, syncCat, listed, tempPassword, SEED_IDS, promoProblem, blankRest, enterRest, accRest, pushRest, kitId, restOfKit, restOfCat, bankOf, creditRest, svcOf, royalOrders, courierJobs, custBookings, chefBookings, custCaterings, royalCaterings, cateringOf, unread, stageOf, etaOf, courierEarnedWeek, todayRest, by, pushN0, ASPECTS, cleanAspects, pushN, commCat, commLog, LABEL, logMsg, cur, patchBooking, patchOrder, ev, patchCat, catName, auditHash, admLog, verifyAudit, cRole, chefName };
