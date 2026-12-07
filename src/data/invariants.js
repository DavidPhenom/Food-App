/* Rules that must always hold in the app's saved data, whatever role did what. Used by the tests (see tests/invhook.mjs) to catch figures that disagree. */
const isNum = v => typeof v === 'number';
const walk = (v, path, out, depth = 0) => {
  if (depth > 8 || v == null) return;
  if (isNum(v)) { if (!Number.isFinite(v)) out.push(`${path} is ${v}`); return; }
  if (Array.isArray(v)) { v.slice(0, 400).forEach((x, i) => walk(x, `${path}[${i}]`, out, depth + 1)); return; }
  if (typeof v === 'object') for (const k of Object.keys(v)) { if (k === 'hash' || k === 'pw') continue; walk(v[k], `${path}.${k}`, out, depth + 1); }
};
const money = ['total', 'amount', 'balance', 'fee', 'price', 'sub', 'deposit', 'earn', 'held', 'paid'];
export const check = s => {
  const out = []; if (!s || typeof s !== 'object') return out;
  walk({ orders: s.orders, bookings: s.bookings, caterings: s.caterings, tables: s.tables, rest: s.rest, courier: s.courier, chefAcct: s.chefAcct, catAcct: s.catAcct, user: s.user }, 'state', out);
  for (const o of s.orders || []) {
    if (!o || !o.items || !o.items.length || o.kind === 'chef') continue; const sum = o.items.reduce((t, i) => t + i.q * i.price, 0);
    if (o.items.some(i => !(i.q > 0) || !(i.price >= 0))) out.push(`order ${o.id}: an item has a bad quantity or price`);
    if (o.sub != null && o.sub !== sum) out.push(`order ${o.id}: subtotal ${o.sub} is not the sum of its items ${sum}`);
    { const base = o.sub + (o.fee || 0) + (o.pack || 0) + (o.peak || 0) - (o.disc || 0); if (o.total != null && o.sub != null && o.fee != null && o.total !== base + (o.tip || 0) && o.total !== base) out.push(`order ${o.id}: total ${o.total} is not subtotal ${o.sub} + fee ${o.fee || 0} + packing ${o.pack || 0} + peak ${o.peak || 0} - discount ${o.disc || 0} + tip ${o.tip || 0}`); }
    if (o.total < 0 || o.sub < 0) out.push(`order ${o.id}: negative total`);
  }
  for (const c of s.caterings || []) { const p = c.price; if (!p || p.deposit == null || p.food == null) continue;
    if (!(p.deposit >= 0 && p.deposit <= p.total)) out.push(`catering ${c.id}: deposit ${p.deposit} is outside 0..total ${p.total}`);
    if (p.balance !== p.total - p.deposit) out.push(`catering ${c.id}: balance ${p.balance} is not total - deposit`);
    if (c.feeOverride == null && p.computed != null && p.total !== p.computed) out.push(`catering ${c.id}: total ${p.total} differs from its parts ${p.computed}`);
    if (c.feeOverride == null) { const parts = p.food + (p.addons || 0) - (p.offerDisc || 0) + p.delivery + p.platform; if (parts !== p.total) out.push(`catering ${c.id}: parts add to ${parts}, total says ${p.total}`); }
    const e = c.escrow; if (e) { for (const k of Object.keys(e)) if (isNum(e[k]) && e[k] < 0) out.push(`catering ${c.id}: escrow.${k} is negative (${e[k]})`); if ((e.held || 0) + (e.paid || 0) > p.total + 1) out.push(`catering ${c.id}: escrow held+paid ${(e.held || 0) + (e.paid || 0)} is more than the total ${p.total}`); }
  }
  for (const b of s.bookings || []) { const p = b.price, e = b.escrow; if (p && p.total < 0) out.push(`booking ${b.id}: negative total`);
    if (e) { for (const k of Object.keys(e)) if (isNum(e[k]) && e[k] < 0) out.push(`booking ${b.id}: escrow.${k} is negative (${e[k]})`); if (p) { const sum = (e.held || 0) + (e.chefPaid || 0) + (e.platform || 0) + (e.courier || 0); if (sum > p.total + 1) out.push(`booking ${b.id}: escrow pieces add to ${sum}, more than the total ${p.total} (${JSON.stringify(e)}; status ${b.status})`); } } }
  const bal = [['rest.balance', s.rest && s.rest.balance], ['courier.balance', s.courier && s.courier.balance], ['chefAcct.balance', s.chefAcct && s.chefAcct.balance], ['catAcct.balance', s.catAcct && s.catAcct.balance]];
  for (const [n, v] of bal) if (v != null && (!Number.isFinite(v) || v < 0)) out.push(`${n} is ${v}`);
  return out;
};
