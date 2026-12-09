import * as TR from '../data/trace.js';
import * as ETA from '../data/eta.js';
import { srvOn, tokenOf, req } from './server';
import { uid } from '../core/format';
import { S, set } from './core';
import { A } from './actions';
import { allow, DENY } from './gov';
import { admLog, pushN } from './selectors';

/* Recall finder: every order that contained a dish in the last N days, so the people who ate it can be reached.
   Orders cancelled or declined before cooking are left out. Only orders this app knows about are found. */
export const recallFind = (s, text, days = 7, by = 'dish') => {
  const q = String(text || '').trim().toLowerCase(); if (q.length < (by === 'batch' ? 2 : 3)) return [];
  const since = Date.now() - Math.max(1, Math.min(90, days)) * 864e5;
  if (by === 'batch') return (pool => [...new Set([...TR.ordersWith(pool, { lot: text }), ...TR.ordersWith(pool, { ingredient: text })])])(s.orders.filter(o => (o.t0 || 0) >= since && !['cancelled', 'declined', 'rejected'].includes(o.status))).map(o => ({ id: o.id, cust: o.cust, rest: o.rest, status: o.status, t0: o.t0, area: o.dropArea || '', mine: !!o.mine, allergy: o.allergy || '', items: (o.trace || []).filter(t => TR.norm(t.lot) === q || TR.norm(t.ing) === q).map(t => t.ing + (t.lot ? ' lot ' + t.lot : '')) }));
  return s.orders.filter(o => (o.t0 || 0) >= since && !['cancelled', 'declined', 'rejected'].includes(o.status) && (o.items || []).some(i => String(i.name || i.id).toLowerCase().includes(q)))
    .map(o => ({ id: o.id, cust: o.cust, rest: o.rest, status: o.status, t0: o.t0, area: o.dropArea || '', mine: !!o.mine, allergy: o.allergy || '', items: (o.items || []).filter(i => String(i.name || i.id).toLowerCase().includes(q)).map(i => i.name || i.id) }));
};

/* Fraud signals. These are reasons to look, never proof: a family can share an address and a good customer can cancel. */
export const fraudSignals = s => {
  const now = Date.now(), out = [], orders = s.orders;
  const group = (list, key) => list.reduce((m, o) => { const k = key(o); if (k) (m[k] = m[k] || []).push(o); return m; }, {});
  const canc = group(orders.filter(o => ['cancelled', 'declined'].includes(o.status) && o.t0 > now - 14 * 864e5 && o.cust && o.cancelledBy !== 'restaurant' && o.status === 'cancelled'), o => o.cust);
  for (const [k, l] of Object.entries(canc)) if (l.length >= 3) out.push({ id: 'cancel:' + k, kind: 'Repeat cancellations', who: k, count: l.length, why: `${l.length} cancelled orders in 14 days`, orders: l.map(o => o.id) });
  const promo = group(orders.filter(o => o.promo && o.t0 > now - 7 * 864e5), o => o.promo);
  for (const [k, l] of Object.entries(promo)) if (l.length >= 5) out.push({ id: 'promo:' + k, kind: 'Heavy promo use', who: k, count: l.length, why: `Code ${k} used on ${l.length} orders in 7 days by ${new Set(l.map(o => o.cust)).size} name(s)`, orders: l.map(o => o.id) });
  const addr = group(orders.filter(o => o.drop && o.t0 > now - 30 * 864e5), o => String(o.drop).trim().toLowerCase());
  for (const [k, l] of Object.entries(addr)) { const names = new Set(l.map(o => o.cust)); if (names.size >= 3) out.push({ id: 'addr:' + k, kind: 'One address, many names', who: l[0].drop, count: names.size, why: `${names.size} different customer names ordered to the same address in 30 days`, orders: l.map(o => o.id) }); }
  /* many orders from one customer inside an hour */
  for (const [k, l] of Object.entries(group(orders.filter(o => o.t0 > now - 7 * 864e5 && o.cust && o.kind === 'food'), o => o.cust))) { const t = l.map(o => o.t0).sort((a, b) => a - b); let best = 0; for (let i = 0, j = 0; i < t.length; i++) { while (t[i] - t[j] > 36e5) j++; best = Math.max(best, i - j + 1); } if (best >= 4) out.push({ id: 'fast:' + k, kind: 'Many orders in an hour', who: k, count: best, why: best + ' orders within one hour', orders: l.map(o => o.id) }); }
  /* the same rider on the same customer again and again */
  for (const [k, l] of Object.entries(group(orders.filter(o => o.t0 > now - 30 * 864e5 && o.status === 'delivered' && o.courier && o.cust), o => o.cust + '|' + (o.courier.id || o.courier.name)))) if (l.length >= 4) out.push({ id: 'pair:' + k, kind: 'Same rider, same customer', who: k.split('|')[0], count: l.length, why: l.length + ' deliveries by ' + (l[0].courier.name || 'one rider') + ' in 30 days', orders: l.map(o => o.id) });
  const cases = (s.admin && s.admin.fraudCases) || {};
  return out.filter(f => !(cases[f.id] && cases[f.id].status === 'dismissed' && cases[f.id].until > now && f.count < cases[f.id].count + 2)).map(f => (cases[f.id] ? { ...f, case: cases[f.id] } : f)).sort((a, b) => b.count - a.count);
};

/* Dry run for a saved data file. Reads it and reports problems; it never changes anything. */
export const checkImport = text => {
  let j; try { j = JSON.parse(text); } catch (e) { return { ok: false, problems: ['This is not a valid data file (it could not be read as JSON).'], facts: [] }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, problems: ['The file does not hold a FoodVerse data object.'], facts: [] };
  const problems = [], facts = [], arr = k => (Array.isArray(j[k]) ? j[k] : null);
  for (const k of ['orders', 'accounts', 'menu']) if (!arr(k)) problems.push('Missing the "' + k + '" list.'); else facts.push(arr(k).length + ' ' + k);
  const dup = (list, key) => { const seen = new Set(), d = new Set(); for (const x of list || []) { const v = x && x[key]; if (v == null) continue; if (seen.has(v)) d.add(v); seen.add(v); } return [...d]; };
  const d1 = dup(arr('orders'), 'id'); if (d1.length) problems.push(d1.length + ' order number(s) appear twice, for example ' + d1.slice(0, 3).join(', ') + '.');
  const d2 = dup(arr('accounts'), 'email'); if (d2.length) problems.push(d2.length + ' email address(es) appear twice.');
  const bad = (arr('orders') || []).filter(o => !o || !o.id || !Array.isArray(o.items) || typeof o.status !== 'string'); if (bad.length) problems.push(bad.length + ' order(s) are missing a number, items or a status.');
  if ((arr('accounts') || []).some(a => a && a.email && a.pw === undefined && a.role === 'admin')) facts.push('Admin passwords are not in this file, so admins would need to be set up again.');
  if (j.admin && Array.isArray(j.admin.audit) && j.admin.audit.length === 0) facts.push('The audit log in this file is empty.');
  return { ok: problems.length === 0, problems, facts };
};

export function install_checks() {
  /* how long a courier would take to reach this restaurant. Live: the server's online couriers. Demo: the one demo courier, if online, with no position. */
  A.courierEta = async () => {
    if (srvOn() && tokenOf('restaurant')) { try { return await req('GET', '/restaurant/courier-eta', null, 'restaurant'); } catch (e) { return null; } }
    const g = S.rest && S.rest.geo, busy = S.orders.some(o => o.courier && !['delivered', 'cancelled', 'declined', 'rejected'].includes(o.status) && o.mine);
    return ETA.courierEta(g && g.lat != null ? g : null, S.courier && S.courier.online ? [{ busy }] : []);
  };
  /* ingredient and batch tracing (restaurant side) */
  A.trace = {
    addLot: l => { const ing = String(l.ingredient || '').trim(), lot = String(l.lot || '').trim(); if (!ing || !lot) return { error: 'Type the ingredient and the lot number.' };
      for (const k of ['received', 'expiry']) if (l[k] && !/^\d{4}-\d{2}-\d{2}$/.test(l[k])) return { error: 'Dates look like 2026-11-30.' };
      if ((S.rest.lots || []).some(x => TR.norm(x.lot) === TR.norm(lot) && TR.norm(x.ingredient) === TR.norm(ing))) return { error: 'That lot is already recorded.' };
      set(s => ({ ...s, rest: { ...s.rest, lots: [{ id: uid('LOT', 4), ingredient: ing, supplier: String(l.supplier || '').trim(), lot, received: l.received || '', expiry: l.expiry || '', qty: l.qty === '' || l.qty == null ? null : Number(l.qty), unit: l.unit || '', status: 'ok', note: '' }, ...(s.rest.lots || [])] } })); return { ok: true }; },
    removeLot: id => set(s => ({ ...s, rest: { ...s.rest, lots: (s.rest.lots || []).filter(x => x.id !== id) } })),
    setRecipe: (dishId, text) => set(s => ({ ...s, rest: { ...s.rest, recipes: { ...(s.rest.recipes || {}), [dishId]: String(text || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean).slice(0, 40) } } })),
    ordersFor: m => TR.ordersWith(S.orders.filter(o => o.rest === ((S.rest && S.rest.id) || 'royal')), m),
    recall: (lotId, text) => { if (String(text || '').trim().length < 10) return { error: 'Write the notice (at least 10 characters).' }; const lot = (S.rest.lots || []).find(x => x.id === lotId); if (!lot) return { error: 'That batch is not recorded.' };
      const list = A.trace.ordersFor({ lotId, lot: lot.lot }).filter(o => !['cancelled', 'declined'].includes(o.status));
      set(s => { let n = { ...s, rest: { ...s.rest, lots: s.rest.lots.map(x => x.id === lotId ? { ...x, status: 'recalled', recalledAt: Date.now() } : x) } }; for (const o of list) if (o.mine) n = pushN(n, 'customer', { title: 'Food safety notice', body: text, icon: 'alert', screen: 'tracking', params: { order: o.id } }); return n; }); return { ok: true, orders: list.length, customers: new Set(list.map(o => o.cust)).size }; },
  };
  A.adm.fraudCase = (id, status, reason, count) => {
    if (!allow('support') && !allow('*') && !allow('foodsafety')) return DENY; const why = String(reason || '').trim(); if (why.length < 8) return { error: 'Give a reason of at least 8 characters.' };
    set(s => { const cases = { ...((s.admin && s.admin.fraudCases) || {}) }; if (status === 'reopen') delete cases[id]; else cases[id] = { status, reason: why, by: S.session.email, at: Date.now(), count: count || 0, ...(status === 'dismissed' ? { until: Date.now() + 30 * 864e5 } : {}) }; return admLog({ ...s, admin: { ...s.admin, fraudCases: cases } }, 'fraud:' + status, id, why.slice(0, 160)); });
    return { ok: true };
  };
  A.adm.recallNotice = (orderIds, text, dish) => {
    if (!allow('foodsafety') && !allow('*')) return DENY; const t = String(text || '').trim(); if (t.length < 10) return { error: 'Write the notice (at least 10 characters).' };
    const ids = new Set(orderIds); const hit = S.orders.filter(o => ids.has(o.id) && o.mine);
    set(s => { let n = s; for (const o of hit) n = pushN(n, 'customer', { title: 'Food safety notice', body: t, icon: 'alert', screen: 'track', params: { order: o.id }, alert: true }); return admLog(n, 'recall:notice', dish || 'dish', `${ids.size} order(s) found, ${hit.length} reached in the app. ${t.slice(0, 160)}`); });
    return { ok: true, reached: hit.length, found: ids.size };
  };
}
