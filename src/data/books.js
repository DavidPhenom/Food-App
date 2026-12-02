/* Restaurant books: ingredients, recipes, stock, expenses, tax settings. Pure helpers; the store applies them.
   Starter recipes and prices are rough examples. Replace them with your own before trusting any margin. */
const I = (n, u, q, ro, c) => ({ n, u, q, ro, c });
export const defBooks = () => ({
  ing: { rice: I('Parboiled rice', 'kg', 40, 15, 1800), chicken: I('Chicken', 'kg', 25, 10, 4200), tomato: I('Tomato and pepper mix', 'kg', 20, 8, 1500), oil: I('Vegetable / palm oil', 'L', 18, 6, 2600), egusi: I('Egusi (ground melon)', 'kg', 9, 4, 5200), yam: I('Yam flour', 'kg', 18, 8, 1700), beef: I('Beef', 'kg', 14, 6, 6500), fish: I('Fish (catfish, tilapia)', 'kg', 16, 6, 5200), plantain: I('Plantain', 'kg', 20, 8, 1100), egg: I('Eggs', 'pcs', 120, 40, 120), beans: I('Beans', 'kg', 15, 6, 2200), veg: I('Vegetables and leaves', 'kg', 8, 4, 1400), drink: I('Drink base (zobo, chapman mix)', 'L', 12, 5, 1300) },
  rec: { jollof: { rice: .22, chicken: .25, tomato: .1, oil: .03 }, egusi: { egusi: .08, yam: .2, fish: .1, oil: .05, veg: .1 }, suya: { beef: .25, oil: .02, veg: .05 }, tilapia: { fish: .4, plantain: .2, oil: .03 }, ofada: { rice: .2, tomato: .12, beef: .1, oil: .05 }, pepper: { fish: .3, veg: .05 }, efo: { veg: .25, fish: .1, oil: .05 }, plantain: { plantain: .3, egg: 2, tomato: .05, oil: .03 }, moimoi: { beans: .15, egg: 1, oil: .02 }, chapman: { drink: .6 }, akara: { beans: .2, oil: .15 } },
  mv: [], ded: {}, rcv: {}, bs: [], drawer: [], exp: [], since: Date.now(),
  tax: { name: 'VAT', rate: null, eff: '', ver: false }, svc: 0, fee: 0,
  obl: ['VAT or sales tax return', 'Withholding / PAYE remittance', 'Pension and statutory contributions', 'Annual tax return and accounts', 'Business permit or licence renewal', 'Food safety certificate or inspection'].map((n, i) => ({ id: 'OB-' + (i + 1), n, due: '', st: 'Not filed', ref: '' })),
});
export const booksOf = s => (s.admin && s.admin.books) || null;
export const dishCost = (b, id) => Object.entries((b.rec || {})[id] || {}).reduce((a, [k, q]) => a + q * ((b.ing[k] || {}).c || 0), 0);
export const hasRecipe = (b, id) => !!(b.rec || {})[id];
const DONE = o => o.status === 'delivered';
/* Stock per branch. An ingredient with a branch count list (bq) keeps one count per branch; '' is stock not yet given to a branch.
   The total (q) is always the sum. An ingredient with no list is counted for the whole restaurant, as before. */
export const qtyAt = (g, branch) => (g && g.bq ? +(g.bq[branch || ''] || 0) : g ? g.q : 0);
export const withBranchQty = (g, branch, qty) => { const bq = { ...(g.bq || { '': g.q }), [branch || '']: +Number(qty).toFixed(3) }; return { ...g, bq, q: +Object.values(bq).reduce((t, x) => t + x, 0).toFixed(3) }; };
/* Use stock for one order: from that order's branch when counted per branch, taking what is left from unassigned stock, never below zero. */
export function useStock(g, branch, use) {
  if (!g.bq) return { ...g, q: Math.max(0, +(g.q - use).toFixed(3)) };
  const bq = { ...g.bq }, key = branch && branch in bq ? branch : ''; let left = use;
  for (const k of [key, ...(key ? [''] : [])]) { const take = Math.min(left, bq[k] || 0); if (take > 0) { bq[k] = +((bq[k] || 0) - take).toFixed(3); left = +(left - take).toFixed(3); } }
  return { ...g, bq, q: +Object.values(bq).reduce((t, x) => t + x, 0).toFixed(3) };
}
/* Called after every state change. Creates the books on first use and deducts stock once for each newly delivered order. */
export function stockSync(s) {
  let b = booksOf(s);
  if (!b) { b = defBooks(); (s.orders || []).forEach(o => { if (DONE(o)) b.ded[o.id] = 1; }); return { ...s, admin: { ...s.admin, books: b } }; }
  const fresh = (s.orders || []).filter(o => DONE(o) && !b.ded[o.id] && Array.isArray(o.items)); if (!fresh.length) return s;
  const ing = { ...b.ing }, mv = [...b.mv], ded = { ...b.ded };
  fresh.forEach(o => { ded[o.id] = 1; o.items.forEach(it => Object.entries((b.rec || {})[it.id] || {}).forEach(([k, q]) => { if (!ing[k]) return; const use = +(q * it.q).toFixed(3); ing[k] = useStock(ing[k], o.branch, use); mv.unshift({ k, d: -use, r: 'Order ' + o.id + (o.branch ? ' · ' + o.branch : ''), ts: Date.now() }); })); });
  return { ...s, admin: { ...s.admin, books: { ...b, ing, mv: mv.slice(0, 300), ded } } };
}

/* Balance sheet (management view). Only stock, escrow and restaurant balances come from the app; cash, equipment, loans and the rest are lines the owner enters. */
export function balanceSheet(s, b) {
  const stock = Object.values(b.ing || {}).reduce((t, i) => t + Math.max(0, i.q || 0) * (i.c || 0), 0);
  const esc = [...(s.bookings || []), ...(s.caterings || [])].reduce((t, x) => t + Math.max(0, (x.escrow && x.escrow.held) || 0), 0);
  const owed = Math.max(0, (s.rest && s.rest.balance) || 0) + Object.values(s.restBank || {}).reduce((t, x) => t + Math.max(0, (x.rest && x.rest.balance) || 0), 0);
  const man = b.bs || [], mA = man.filter(x => x.kind === 'asset'), mL = man.filter(x => x.kind === 'liab');
  const assets = [['Stock on hand, at cost', Math.round(stock), 'app'], ['Customer money held in escrow', Math.round(esc), 'app'], ...mA.map(x => [x.name, Math.round(x.amount), x.id])];
  const liabs = [['Owed to providers and customers (escrow)', Math.round(esc), 'app'], ['Restaurant balances not yet paid out', Math.round(owed), 'app'], ...mL.map(x => [x.name, Math.round(x.amount), x.id])];
  const A = assets.reduce((t, x) => t + x[1], 0), L = liabs.reduce((t, x) => t + x[1], 0);
  return { assets, liabs, A, L, eq: A - L };
}

/* Food and labour cost as a share of net sales for one restaurant over the last n days (delivered orders only). */
export function costShares(s, rid, days = 30, now = Date.now()) {
  const b = booksOf(s); if (!b) return null; const from = now - days * 864e5, key = d => new Date(d).toISOString().slice(0, 10);
  const ord = (s.orders || []).filter(o => o.kind !== 'chef' && o.rest === rid && o.status === 'delivered' && o.t0 >= from);
  const net = ord.reduce((t, o) => t + (o.sub || 0) - (o.restDisc || 0) - (o.promoDisc || 0), 0);
  let cogs = 0, units = 0, costed = 0; ord.forEach(o => (o.items || []).forEach(i => { units += i.q; if (hasRecipe(b, i.id)) { costed += i.q; cogs += dishCost(b, i.id) * i.q; } }));
  const labour = (b.exp || []).filter(e => e.rest === rid && e.cat === 'Labour' && e.date >= key(from)).reduce((t, e) => t + e.amount, 0);
  return { net, cogs, labour, units, costed, orders: ord.length };
}
