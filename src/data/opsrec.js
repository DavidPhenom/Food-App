import * as GEO from './geo.js';
/* Restaurant operating records kept by FoodVerse staff: profile, branches, kitchen and commercial terms, plus extra menu detail per dish.
   Everything starts blank. Nothing is invented: staff or the restaurant supply the values. Commercial terms are records, not enforced rules. */
export const PROFILE = [['trading', 'Trading name'], ['category', 'Restaurant category'], ['cuisines', 'Cuisine specialisations'], ['branchesN', 'Number of branches'], ['years', 'Years of operation (if supplied)'], ['ownership', 'Ownership and management structure', 'area'], ['model', 'Operating model (for example cloud kitchen, restaurant, caterer)'], ['svcContact', 'Customer service contact'], ['escalation', 'Escalation contact']];
export const KITCHEN = [['opens', 'Kitchen opening time', 'time'], ['closes', 'Kitchen closing time', 'time'], ['maxDaily', 'Maximum daily order capacity', 'number'], ['maxNow', 'Maximum simultaneous orders', 'number'], ['avgPrep', 'Average preparation time (minutes)', 'number'], ['workflow', 'Food preparation workflow', 'area'], ['equipment', 'Kitchen equipment capacity', 'area'], ['sourcing', 'Ingredient sourcing arrangements', 'area'], ['storage', 'Food storage arrangements', 'area'], ['packaging', 'Packaging procedures', 'area']];
export const COMMERCIAL = [['packFee', 'Packaging charge per order (₦, charged to the customer)', 'number'], ['plan', 'Subscription plan'], ['svcCharge', 'Service charges (percent)', 'number'], ['settleEvery', 'Settlement frequency'], ['refundBy', 'Refund responsibility arrangement', 'area'], ['promoShare', 'Promotional contribution arrangement', 'area'], ['contractStart', 'Contract start date', 'date'], ['contractRenew', 'Contract renewal date', 'date']];
export const BRANCH = [['name', 'Branch name'], ['addr', 'Exact physical address'], ['lat', 'GPS latitude', 'number'], ['lng', 'GPS longitude', 'number'], ['hours', 'Operating hours'], ['holidays', 'Holiday schedule', 'area'], ['coverage', 'Delivery coverage (areas served)'], ['pickup', 'Pickup available', 'yn'], ['dinein', 'Dine-in available', 'yn'], ['manager', 'Branch manager'], ['phone', 'Branch contact phone']];
export const MENUX = [['cuisine', 'Cuisine and food type'], ['meal', 'Meal category (breakfast, lunch, dinner, snack)'], ['sizes', 'Portion sizes with extra price, one per line, like Large=500 (customers can pick one)', 'area'], ['portions', 'Serving quantity notes'], ['subs', 'Allowed substitutions', 'area'], ['cross', 'Cross-contact warnings', 'area'], ['photos', 'Additional photograph links (one per line)', 'area'], ['prep', 'Preparation time (minutes)', 'number'], ['kitchen', 'Kitchen instructions', 'area'], ['pack', 'Packaging type and special handling'], ['store', 'Storage and temperature requirements'], ['supplier', 'Ingredient suppliers and batch details', 'area'], ['season', 'Seasonal availability (for example Dec to Jan)'], ['restricted', 'Restricted product (age or licence limits)', 'yn'], ['recall', 'Recall status', 'recall'], ['nutsrc', 'Where the nutrition figures come from', 'nut'], ['dietchk', 'Dietary claims (vegan, halal, gluten-free) checked by someone other than the kitchen', 'yn']];
export const NUTSRC = { lab: 'Lab report', label: 'Supplier or packaging label', estimate: 'Estimate by the restaurant' };
export const RECALL = { none: 'No recall', watch: 'Under investigation', recalled: 'Recalled: do not sell' };
export const opsOf = s => s.restOps || { n: 0, rest: {}, dish: {} };
export const restRec = (s, id) => (opsOf(s).rest[id]) || { profile: {}, kitchen: {}, commercial: {}, branches: [] };
export const dishRec = (s, id) => (opsOf(s).dish[id]) || { x: {}, hist: [] };
export const filled = (rec, defs) => defs.filter(d => rec && rec[d[0]] !== undefined && String(rec[d[0]]).trim() !== '').length;
export const branchId = (restId, n) => String(restId).toUpperCase().slice(0, 4) + '-B' + String(n).padStart(2, '0');
export const recalled = (s, dishId) => dishRec(s, dishId).x.recall === 'recalled';

/* "Small=0" and "Large=+500" lines become choices the customer can pick */
export const sizesOf = (s, dishId) => String((dishRec(s, dishId).x.sizes) || '').split(/\n|;/).map(l => l.trim()).filter(Boolean).map(l => { const [n, a] = l.split('='); const add = Number(String(a == null ? 0 : a).replace(/[^0-9.\-]/g, '')); return n && n.trim() && isFinite(add) && add >= 0 ? { n: n.trim().slice(0, 24), add: Math.round(add) } : null; }).filter(Boolean).slice(0, 5);
export const packFeeOf = (s, restId) => { const n = Number(restRec(s, restId).commercial.packFee); return n > 0 && isFinite(n) ? Math.round(n) : 0; };

/* The order's recorded moments in order, from the time stamps the app already keeps. Nothing is invented: a step with no stamp is left out. */
export const orderTimeline = o => {
  if (!o) return [];
  const rows = [['Placed', o.t0 || o.createdAt], ['Accepted by kitchen', o.tPrep], ['Ready', o.tReady], ['Courier assigned', o.tAssign], ['Picked up', o.tPick], ['Delivered', o.tDone], ['Delivery failed', o.failed && o.failed.at]];
  (o.releases || []).forEach(r => rows.push(['Courier released: ' + r.reason, r.at]));
  return rows.filter(r => r[1]).map(([what, at]) => ({ what, at })).sort((a, b) => a.at - b.at);
};

/* Platform operating hours (Lagos clock) and a scheduled maintenance window. Returns the message to show, or '' when ordering is allowed. */
export const lagosMinutes = (now = Date.now()) => { try { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(now)); const h = +p.find(x => x.type === 'hour').value % 24, m = +p.find(x => x.type === 'minute').value; return h * 60 + m; } catch (e) { const d = new Date(now + 3600000); return d.getUTCHours() * 60 + d.getUTCMinutes(); } };
const hm = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export const validHM = t => hm(t) != null;
export const orderingBlock = (cfg, now = Date.now()) => {
  const c = cfg || {}, w = c.maintWindow;
  if (w && w.from && w.to && now >= w.from && now < w.to) return w.msg || 'Ordering is paused for scheduled maintenance. Please try again later.';
  const h = c.operatingHours; if (h && h.on) { const a = hm(h.open), b = hm(h.close), n = lagosMinutes(now); if (a != null && b != null && a !== b) { const open = a < b ? n >= a && n < b : n >= a || n < b; if (!open) return h.msg || `We take orders from ${h.open} to ${h.close} (Lagos time).`; } }
  return '';
};
export const AI_CAPS = [['recommend', 'Dish and restaurant recommendations'], ['search', 'Search and ranking'], ['chat', 'Customer chat assistant'], ['support', 'Support reply drafts'], ['allergy', 'Allergy risk hints'], ['fraud', 'Fraud and abuse signals'], ['moderation', 'Review moderation hints']];

/* Possible duplicate dishes: the same restaurant listing what is almost the same name twice. Names are compared without case, spacing, punctuation or a trailing s. */
const norm = n => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(w => w.length > 3 ? w.replace(/s$/, '') : w).join(' ');
export const duplicateDishes = menu => { const g = {}; (menu || []).forEach(d => { const k = (d.rest || '') + '|' + norm(d.name); if (norm(d.name)) (g[k] = g[k] || []).push(d); }); return Object.values(g).filter(a => a.length > 1); };

/* ---------- branches: status, routing and monitoring ----------
   A branch is pending until an admin approves it, active while it trades, paused by its restaurant or an admin,
   and suspended only by an admin. Branches recorded before statuses existed count as active. */
export const BSTATUS = { pending: ['Waiting for approval', 'amber'], active: ['Open for orders', 'green'], paused: ['Paused', 'amber'], suspended: ['Suspended by admin', 'red'] };
export const bstat = b => (b && BSTATUS[b.status] ? b.status : 'active');
export const branchesOf = (s, restId) => restRec(s, restId).branches;
/* Which branch takes this order: only active branches that offer the way of getting food; the nearest by GPS, else the first.
   Returns { branch } (null when the restaurant has no branches recorded, the old behaviour) or { error }. */
/* A dish with no branch list is sold at every branch. Otherwise only at the branches listed. */
export const dishAt = (dish, branchId) => !dish || !Array.isArray(dish.branches) || !dish.branches.length || !branchId || dish.branches.includes(branchId);
export const branchLabel = (s, o) => { if (!o || !o.rest) return ''; const all = branchesOf(s, o.rest); if (!all.length) return ''; if (!o.branch) return 'Before branches were set up'; const b = all.find(x => x.id === o.branch); return b ? b.name : o.branch; };
export const pickBranch = (s, restId, mode, addr, wanted, need) => {
  const all = branchesOf(s, restId); if (!all.length) return { branch: null };
  const flag = mode === 'pickup' ? 'pickup' : mode === 'dinein' ? 'dinein' : '';
  let ok = all.filter(b => bstat(b) === 'active' && (!flag || String(b[flag] || '').toLowerCase() !== 'no'));
  if (need && need.length) { const has = ok.filter(b => need.every(d => dishAt(d, b.id))); if (!has.length && ok.length) return { error: 'No single branch sells everything in your cart. Order those dishes separately: ' + need.filter(d => !ok.some(b => dishAt(d, b.id))).map(d => d.name).join(', ') + '.' }; ok = has; }
  if (wanted) { const w = ok.find(b => b.id === wanted); return w ? { branch: w } : { error: 'That branch is not taking orders right now.' }; }
  if (!ok.length) return { error: all.some(b => bstat(b) === 'paused') ? 'This restaurant has paused its branches for now. Please try again later.' : 'No branch of this restaurant can take this order right now.' };
  if (mode !== 'pickup' && mode !== 'dinein' && addr && addr.lat != null) { const d = b => GEO.gpsOk(Number(b.lat), Number(b.lng)) ? GEO.km({ lat: b.lat, lng: b.lng }, { lat: addr.lat, lng: addr.lng }) : 1e9; return { branch: [...ok].sort((a, b) => d(a) - d(b))[0] }; }
  return { branch: ok[0] };
};
/* Live figures for the admin monitor. Today means since midnight local time. */
/* Orders taken before branches were set up are kept apart, not counted under the first branch. */
export const beforeBranches = (s, restId) => (s.orders || []).filter(o => o.rest === restId && o.kind !== 'chef' && !o.branch).length;
export const branchStats = (s, restId, id, now = Date.now()) => {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0); const all = branchesOf(s, restId), first = all[0] && all[0].id;
  const mine = (s.orders || []).filter(o => o.rest === restId && o.kind !== 'chef' && o.branch === id), today = mine.filter(o => (o.t0 || 0) >= d0.getTime());
  const bad = today.filter(o => o.status === 'declined' || o.status === 'cancelled'), done = today.filter(o => o.status === 'delivered'), openN = mine.filter(o => ['new', 'prep', 'ready', 'pickup', 'transit'].includes(o.status)).length;
  const preps = done.map(o => (o.tReady && o.tPrep ? (o.tReady - o.tPrep) / 60000 : null)).filter(x => x != null && x >= 0 && x < 300);
  return { today: today.length, open: openN, lost: bad.length, lostPct: today.length ? Math.round(100 * bad.length / today.length) : 0, prep: preps.length ? Math.round(preps.reduce((a, b) => a + b, 0) / preps.length) : null };
};
