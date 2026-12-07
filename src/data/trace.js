/* Ingredient and batch tracing. A restaurant records each batch (lot) it receives and which ingredients go into each dish.
   When an order is accepted, the batches it used are written on the order, oldest expiry first. If a batch is recalled,
   the orders that used it are found, and so are the people to tell. The record is only as good as what the kitchen enters:
   the app picks a batch by the "use first what expires first" rule and cannot see what was really taken off the shelf. */
export const norm = x => String(x == null ? '' : x).trim().toLowerCase();
export const lotState = (l, now = Date.now()) => {
  if (!l) return 'ok'; if (l.status === 'recalled') return 'recalled';
  const e = l.expiry ? Date.parse(l.expiry + 'T23:59:59') : NaN; if (isFinite(e)) { if (e < now) return 'expired'; if (e - now <= 3 * 864e5) return 'soon'; }
  return 'ok';
};
export const LOT_TEXT = { ok: 'In date', soon: 'Expires within 3 days', expired: 'Out of date', recalled: 'Recalled' };
export const recipeFor = (recipes, it) => (recipes && (recipes[it.id] || recipes[norm(it.name)])) || [];
/* For every ingredient the ordered dishes need, pick the usable batch that expires first. A missing batch is written down as missing. */
export const pickLots = (lots, items, recipes, now = Date.now()) => {
  const need = new Map(); for (const it of items || []) for (const g of recipeFor(recipes, it)) if (norm(g)) need.set(norm(g), String(g).trim());
  const out = [];
  for (const [k, label] of need) {
    const c = (lots || []).filter(l => norm(l.ingredient) === k && !['recalled', 'expired'].includes(lotState(l, now)) && (l.qty == null || Number(l.qty) > 0)).sort((a, b) => String(a.expiry || '9999').localeCompare(String(b.expiry || '9999')) || String(a.received || '').localeCompare(String(b.received || '')));
    out.push(c[0] ? { ing: label, lotId: c[0].id, lot: c[0].lot, supplier: c[0].supplier || '' } : { ing: label, lotId: null, lot: null, missing: true });
  }
  return out;
};
/* Orders whose record names this batch (by id or lot number), or, with no batch given, this ingredient. */
export const ordersWith = (orders, m = {}) => (orders || []).filter(o => (o.trace || []).some(t => (m.lotId && t.lotId === m.lotId) || (m.lot && t.lot && norm(t.lot) === norm(m.lot)) || (!m.lotId && !m.lot && m.ingredient && norm(t.ing) === norm(m.ingredient))));
/* Gaps worth fixing: dishes with no ingredient list, batches nearly out of date, orders with an ingredient and no batch. */
export const gaps = (menu, recipes, lots, orders, now = Date.now()) => ({
  noRecipe: (menu || []).filter(d => !(recipes && recipes[d.id] && recipes[d.id].length)).map(d => d.name),
  expiring: (lots || []).filter(l => ['soon', 'expired'].includes(lotState(l, now))).map(l => ({ id: l.id, ingredient: l.ingredient, lot: l.lot, state: lotState(l, now) })),
  untraced: (orders || []).filter(o => (o.trace || []).some(t => t.missing)).length,
});
