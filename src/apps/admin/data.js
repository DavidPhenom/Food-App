import { partnerMoney } from '../../store';
export { partnerMoney };
import * as CP from '../../data/comp';
import { userId, txFull, txCode, norm } from '../../core/ids';
export { userId, norm };
import { RESTAURANTS } from '../../data/seed';
import { CATERERS } from '../../data/catering';
import * as C from '../../engine/contract';
import * as K from '../../engine/catering';
import { isSuspended } from '../../store';
import { sha256 } from '../../core/sha256';
import * as RL from '../../data/roles';
import { restPayOf } from '../../data/ledger';
import { CATERER_ME } from '../../store';
import { pl } from '../../core/format';
export { RL };

/* Pure selectors for the admin console. Nothing here writes state. */
export const CLOSED = ['completed', 'cancelled', 'declined', 'expired', 'delivered', 'rejected'];
export const H = 36e5, D = 864e5;
export const dt = ts => new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dd = ts => new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
/* minutes first, with days/hours in brackets so long waits read at a glance: "1530m (1d 1h)" */
export const span = m => { const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60; return d ? `${d}d${h ? ' ' + h + 'h' : ''}` : h ? `${h}h${mi ? ' ' + mi + 'm' : ''}` : `${mi}m`; };
export const age = ts => { const m = Math.max(0, Math.round((Date.now() - ts) / 60000)); return m < 1 ? 'now' : m < 60 ? m + 'm' : `${m}m (${span(m)})`; };
export const hoursSince = ts => (Date.now() - ts) / H;

export const ROLE_PERMS = Object.fromEntries(Object.entries(RL.ROLES).map(([k, r]) => [k, { label: r.label, blurb: r.blurb, can: r.can, seat: r.seat }]));
export const adminRoleOf = s => { const a = s.accounts.find(x => x.email === s.session.email); return (a && a.adminRole) || 'super'; };
export const mask = v => { if (!v) return v; const m = String(v); return m.includes('@') ? m.replace(/^(.).*(@.*)$/, '$1•••$2') : m.replace(/\d(?=\d{3})/g, '•'); };
export const can = (s, perm) => { const p = ROLE_PERMS[adminRoleOf(s)]; return !!p && (p.can.includes('*') || p.can.includes(perm)); };

export const restName = id => (RESTAURANTS.find(r => r.id === id) || {}).name || id;
export const providerName = (s, c) => (c.kind === 'catering' ? (CATERERS.find(x => x.id === c.catererId) || {}).name : (s.chefs.find(x => x.id === c.chefId) || {}).name) || '–';
export const providerKey = c => (c.kind === 'catering' ? 'cat:' + c.catererId : c.chefId === 'royalkit' ? 'rest:royal' : String(c.chefId).startsWith('kit:') ? 'rest:' + String(c.chefId).slice(4) : 'chef:' + c.chefId);
export const paidField = c => (c.kind === 'catering' ? 'paid' : 'chefPaid');
export const contractStatus = c => (c.kind === 'catering' ? (K.CSTATUS[c.status] || [c.status]) : (C.STATUS[c.status] || [c.status]))[0];
export const contracts = s => [...s.bookings.map(b => ({ ...b, kind: 'chef' })), ...(s.caterings || []).map(b => ({ ...b, kind: 'catering' }))];

/* ---------------- money: every movement of funds, derived from orders, contracts and payouts ---------------- */
export function transactions(s) {
  const out = [], com = (s.admin.cfg.commissionPct || 0) / 100;
  const add = t => out.push({ status: 'settled', ...t });
  s.orders.filter(o => o.kind !== 'chef').forEach(o => {
    const party = [{ role: 'customer', name: o.cust || 'Customer' }, { role: 'restaurant', name: restName(o.rest), key: 'rest:' + o.rest }];
    const t1 = o.tDone || o.t0 + 50 * 60000;
    add({ id: 'TX-' + o.id + '-P', ts: o.t0, kind: 'payment', label: 'Customer payment', from: o.cust || 'Customer', to: 'FoodVerse escrow', amount: o.total, ref: o.id, refKind: 'order', parties: party, status: ['cancelled', 'declined', 'rejected'].includes(o.status) ? 'refunded' : 'settled' });
    if (['cancelled', 'declined', 'rejected'].includes(o.status)) add({ id: 'TX-' + o.id + '-R', ts: t1, kind: 'refund', label: 'Refund to customer', from: 'FoodVerse escrow', to: o.cust || 'Customer', amount: o.total, ref: o.id, refKind: 'order', parties: party });
    else if (o.status === 'delivered') {
      (((s.refunds || {}).list) || []).filter(r => r.order === o.id && r.status === 'executed').forEach(r => add({ id: 'TX-' + o.id + '-RF-' + r.id, ts: r.executedAt, kind: 'refund', label: 'Refund to customer (' + r.id + ')', from: r.bearer === 'platform' ? 'FoodVerse' : 'Shared cost', to: o.cust || 'Customer', amount: r.amount, ref: o.id, refKind: 'order', parties: party }));
      const rest = restPayOf(s, o), plat = o.total - rest - (o.courierFee || 0);
      const par = [...party, { role: 'courier', name: (o.courier && o.courier.name) || 'Courier' }];
      add({ id: 'TX-' + o.id + '-S', ts: t1, kind: 'release', label: 'Restaurant payout', from: 'FoodVerse escrow', to: restName(o.rest), amount: rest, ref: o.id, refKind: 'order', parties: par });
      add({ id: 'TX-' + o.id + '-C', ts: t1, kind: 'release', label: 'Courier fee', from: 'FoodVerse escrow', to: (o.courier && o.courier.name) || 'Courier', amount: o.courierFee || 0, ref: o.id, refKind: 'order', parties: par });
      add({ id: 'TX-' + o.id + '-F', ts: t1, kind: 'fee', label: plat < 0 ? 'Platform cost (discount it funded)' : 'Platform revenue', from: 'FoodVerse escrow', to: 'FoodVerse', amount: plat, ref: o.id, refKind: 'order', parties: par });
    } else add({ id: 'TX-' + o.id + '-H', ts: o.t0, kind: 'hold', label: 'Held until delivery', from: 'FoodVerse escrow', to: '—', amount: o.total, ref: o.id, refKind: 'order', parties: party, status: 'held' });
  });
  contracts(s).forEach(c => {
    const pk = paidField(c), e = c.escrow, prov = providerName(s, c), kindLabel = c.kind === 'catering' ? 'catering' : 'chef';
    const parties = [{ role: 'customer', name: c.alias }, { role: kindLabel, name: prov, key: providerKey(c) }];
    const evs = c.ledger || [], at = (types, fallback) => { const x = [...evs].reverse().find(v => types.includes(v.type)); return x ? x.ts : fallback; };
    const t0 = at(['ESCROW_HELD'], c.createdAt), last = (evs[evs.length - 1] || {}).ts || c.createdAt;
    const done = at(['FUNDS_RELEASED', 'AUTO_RELEASE', 'CONFIRMED', 'DISPUTE_RESOLVED', 'REFUND'], c.tDone || last), refTs = at(['REFUND', 'CANCELLED', 'DECLINED', 'DISPUTE_RESOLVED'], last);
    const base = { ref: c.id, refKind: kindLabel, parties };
    add({ ...base, id: 'TX-' + c.id + '-P', ts: t0, kind: 'payment', label: 'Escrow deposit', from: c.alias, to: 'FoodVerse escrow', amount: c.price.total, status: ['declined'].includes(c.status) ? 'refunded' : 'settled' });
    let paid = e[pk] || 0;
    const adv = evs.find(v => v.type === 'GROCERIES_RELEASED' || v.type === 'DEPOSIT_RELEASED');
    if (adv && paid > 0) { const a = Math.min(paid, (adv.data && adv.data.amount) || 0); if (a > 0) { add({ ...base, id: 'TX-' + c.id + '-A', ts: adv.ts, kind: 'release', label: adv.type === 'DEPOSIT_RELEASED' ? 'Caterer deposit' : 'Groceries advance to chef', from: 'FoodVerse escrow', to: prov, amount: a }); paid -= a; } }
    if (paid > 0) add({ ...base, id: 'TX-' + c.id + '-S', ts: done, kind: 'release', label: c.kind === 'catering' ? 'Caterer payout' : 'Chef payout', from: 'FoodVerse escrow', to: prov, amount: paid });
    if ((e.refunded || 0) > 0) add({ ...base, id: 'TX-' + c.id + '-R', ts: refTs, kind: 'refund', label: 'Refund to customer', from: 'FoodVerse escrow', to: c.alias, amount: e.refunded });
    if ((e.platform || 0) > 0) add({ ...base, id: 'TX-' + c.id + '-F', ts: done, kind: 'fee', label: 'Platform fee', from: 'FoodVerse escrow', to: 'FoodVerse', amount: e.platform });
    const logistics = c.kind === 'chef' && c.status === 'completed' ? Math.max(0, c.price.total - (e[pk] || 0) - (e.platform || 0) - (e.refunded || 0) - (e.held || 0)) : 0;
    if (logistics > 0) add({ ...base, id: 'TX-' + c.id + '-L', ts: done, kind: 'release', label: 'Delivery and logistics', from: 'FoodVerse escrow', to: 'Courier network', amount: logistics });
    if ((e.held || 0) > 0) add({ ...base, id: 'TX-' + c.id + '-H', ts: last, kind: 'hold', label: e.frozen ? 'Frozen: dispute' : 'Held in escrow', from: 'FoodVerse escrow', to: '—', amount: e.held, status: e.frozen ? 'frozen' : 'held' });
  });
  (s.admin.chargebacks || []).forEach(cb => {
    const c = cb.kind === 'order' ? s.orders.find(o => o.id === cb.ref) : contracts(s).find(x => x.id === cb.ref); if (!c) return;
    const parties = cb.kind === 'order' ? [{ role: 'customer', name: c.cust || 'Customer' }, { role: 'restaurant', name: restName(c.rest), key: 'rest:' + c.rest }] : [{ role: 'customer', name: c.alias }, { role: c.kind === 'catering' ? 'catering' : 'chef', name: providerName(s, c), key: providerKey(c) }];
    add({ id: 'TX-' + cb.id, ts: cb.ts, kind: 'chargeback', label: { open: 'Chargeback opened', won: 'Chargeback won', lost: 'Chargeback lost' }[cb.state], from: 'Customer bank', to: 'FoodVerse', amount: cb.amount, ref: cb.ref, refKind: cb.kind === 'order' ? 'order' : cb.kind === 'cater' ? 'catering' : 'chef', parties, status: { open: 'frozen', won: 'settled', lost: 'failed' }[cb.state] });
  });
  const po = (owner, name, key, list) => (list || []).forEach(p => add({ id: 'TX-' + p.id, ts: p.ts, kind: 'payout', label: 'Bank withdrawal', from: 'FoodVerse', to: name, amount: p.amount, ref: p.id, refKind: 'payout', owner, parties: [{ role: owner === 'rest' ? 'restaurant' : owner, name, key }], status: p.status === 'Paid' ? 'settled' : p.status === 'Failed' ? 'failed' : p.status === 'Held' ? 'frozen' : 'pending', payoutStatus: p.status }));
  po('rest', s.rest.profile.name, 'rest:royal', s.rest.payouts); po('courier', s.courier.name, 'acct:chuks@foodverse.app', s.courier.payouts); po('chef', 'Chef Amaka Obi', 'chef:amaka', s.chefAcct.payouts); po('cater', (s.catAcct && s.catAcct.name) || 'Caterer', 'cat:' + CATERER_ME, (s.catAcct || {}).payouts);
  /* Unique, human-readable IDs: TXN-<date>-<time to the second>-<4-char fingerprint>. The fingerprint comes from the source reference,
     so two movements between the same people in the same second still get different IDs, and an ID never changes between renders. */
  const stamp = ts => { const d = new Date(ts), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  const pairOf = t => (t.parties || []).slice(0, 2).map(p => p.name).sort().join(' + ');
  const first = {}; out.forEach(t => { const k = pairOf(t); if (!k) return; const f = first[k] || (first[k] = {}); f[t.ref] = Math.min(f[t.ref] || Infinity, t.ts); });
  const rank = {}; Object.entries(first).forEach(([k, m]) => { rank[k] = Object.entries(m).sort((a, b) => a[1] - b[1]).map(x => x[0]); });
  const uidBy = {}; try { parties(s).forEach(p => { uidBy[p.key] = userId({ type: p.type, email: p.email, phone: p.phone, name: p.name, key: p.key }); }); } catch (e) { /* ids fall back to names */ }
  const uidOfP = p => (p && (uidBy[p.key] || userId({ type: p.role, name: p.name, key: p.key || p.name }))) || '-';
  const seq = {};
  [...out].sort((x, y) => x.ts - y.ts).forEach(t => { const a = uidOfP((t.parties || [])[0]), b = uidOfP((t.parties || [])[1] || (t.parties || [])[0]), k = a + '>' + b + t.kind; seq[k] = (seq[k] || 0) + 1; t.fullId = txFull({ ts: t.ts, kind: t.kind, a, b, n: seq[k], src: t.id }); t.code = txCode(t.fullId); t.uids = [a, b]; t.seqN = seq[k]; });
  out.forEach(t => { t.key = t.id; t.id = `TXN-${stamp(t.ts)}-${sha256(t.key).slice(0, 4).toUpperCase()}`; const k = pairOf(t); t.pair = k; t.relNo = k ? rank[k].indexOf(t.ref) + 1 : 0; t.relOf = k ? rank[k].length : 0; });
  return out.sort((a, b) => b.ts - a.ts);
}
export const dts = ts => new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
export const KIND = { payment: ['Payment in', 'blue'], release: ['Released', 'green'], refund: ['Refund', 'amber'], fee: ['Platform fee', 'indigo'], payout: ['Payout', 'teal'], hold: ['Held', 'slate'], chargeback: ['Chargeback', 'orange'] };
export const sumKind = (tx, kinds, status) => tx.filter(t => kinds.includes(t.kind) && (!status || t.status === status)).reduce((a, t) => a + t.amount, 0);

export function reconcile(s, tx) {
  const inflow = tx.filter(t => t.kind === 'payment').reduce((a, t) => a + t.amount, 0);
  const out = tx.filter(t => ['release', 'fee', 'refund'].includes(t.kind)).reduce((a, t) => a + t.amount, 0);
  const held = tx.filter(t => t.kind === 'hold').reduce((a, t) => a + t.amount, 0);
  const diff = inflow - out - held;
  const issues = contracts(s).filter(c => { const e = c.escrow, sum = e.held + (e[paidField(c)] || 0) + e.refunded + (e.platform || 0) + (e.courier || 0); const closed = ['completed', 'cancelled', 'declined', 'expired'].includes(c.status); return closed && c.price.total !== sum && !(c.kind === 'chef' && c.status === 'completed'); }).map(c => ({ id: c.id, text: 'Escrow buckets do not add up to the contract total.' }));
  return { inflow, out, held, diff, issues };
}

/* ---------------- people ---------------- */
export function parties(s) {
  const dis = contracts(s), disputes = k => dis.filter(c => providerKey(c) === k && (c.dispute || c.status === 'disputed')).length;
  const mk = (p) => { const sus = isSuspended(s, p.key) || (p.email && isSuspended(s, 'acct:' + p.email)); const hold = s.admin.payoutHold['payout:' + (p.owner || '')]; return { ...p, suspended: !!sus, susp: s.admin.suspended[p.key] || (p.email && s.admin.suspended['acct:' + p.email]) || null, hold: hold || null }; };
  const cust = s.accounts.filter(a => a.role === 'customer').map(a => mk({ id: 'acct:' + a.email, key: 'acct:' + a.email, type: 'customer', name: a.name, email: a.email, orders: s.orders.filter(o => o.mine).length + s.bookings.filter(b => b.mine).length, value: s.orders.filter(o => o.mine && o.status === 'delivered').reduce((t, o) => t + o.total, 0) + s.bookings.filter(b => b.mine).reduce((t, b) => t + b.price.total, 0), joined: s.seededAt - 40 * D }));
  const rest = RESTAURANTS.map(r => mk({ id: 'rest:' + r.id, key: 'rest:' + r.id, type: 'restaurant', name: r.name, email: r.id === 'royal' ? 'royal@foodverse.app' : null, area: r.area, rating: r.rating, owner: r.id === 'royal' ? 'rest' : '', orders: s.orders.filter(o => o.rest === r.id).length, value: s.orders.filter(o => o.rest === r.id && o.status === 'delivered').reduce((t, o) => t + o.total, 0), disputes: disputes('rest:' + r.id), docs: r.id === 'royal' ? s.rest.docs : null, joined: s.seededAt - (200 + r.id.length * 17) * D }));
  const chefs = s.chefs.filter(c => !c.hidden).map(c => mk({ id: 'chef:' + c.id, key: 'chef:' + c.id, type: 'chef', name: c.name, email: c.id === 'amaka' ? 'amaka@foodverse.app' : null, area: c.kitchen && c.kitchen.where, rating: c.rating, owner: c.id === 'amaka' ? 'chef' : '', orders: s.bookings.filter(b => b.chefId === c.id).length + c.jobs, value: s.bookings.filter(b => b.chefId === c.id).reduce((t, b) => t + (b.escrow.chefPaid || 0), 0), disputes: disputes('chef:' + c.id), docs: c.id === 'amaka' ? s.chefAcct.docs : null, joined: s.seededAt - c.years * 30 * D }));
  const cats = CATERERS.map(c => mk({ id: 'cat:' + c.id, key: 'cat:' + c.id, type: 'caterer', owner: c.id === CATERER_ME ? 'cater' : '', name: c.name, area: c.kitchen && c.kitchen.where, rating: c.rating, orders: (s.caterings || []).filter(b => b.catererId === c.id).length + (c.events || 0), value: (s.caterings || []).filter(b => b.catererId === c.id).reduce((t, b) => t + (b.escrow.paid || 0), 0), disputes: disputes('cat:' + c.id), joined: s.seededAt - 300 * D }));
  const cour = [mk({ id: 'acct:chuks@foodverse.app', key: 'acct:chuks@foodverse.app', type: 'courier', name: s.courier.name, email: 'chuks@foodverse.app', area: s.courier.vehicle.type + ' · ' + s.courier.vehicle.plate, owner: 'courier', orders: s.courier.base.deliveries, value: s.courier.base.week, docs: s.courier.docs, joined: s.seededAt - 120 * D })];
  return [...cust, ...rest, ...chefs, ...cats, ...cour].map(p => {
    const docs = p.docs || [], bad = docs.filter(d => d.status !== 'verified').length;
    const risk = (p.disputes || 0) * 2 + bad + (p.suspended ? 3 : 0);
    return { ...p, docIssues: bad, risk, riskLevel: risk >= 4 ? 'high' : risk >= 2 ? 'medium' : 'low' };
  });
}

/* ---------------- work that needs an admin ---------------- */
export function queues(s) {
  const now = Date.now();
  const apps = s.applications.filter(a => !['approved', 'rejected'].includes(a.status)).map(a => ({ ...a, id: a.ref }));
  const docs = [];
  const push = (owner, name, key, list) => (list || []).forEach(d => { if (d.status === 'review' || d.status === 'expiring' || d.status === 'rejected') docs.push({ id: owner + ':' + d.id, owner, docId: d.id, subject: name, key, name: d.name, status: d.status, exp: d.exp, prevExp: d.prevExp, file: d.file, reason: d.reason, ts: d.uploadedAt || s.seededAt }); });
  push('rest', s.rest.profile.name, 'rest:royal', s.rest.docs); push('courier', s.courier.name, 'acct:chuks@foodverse.app', s.courier.docs); push('chef', 'Chef Amaka Obi', 'chef:amaka', s.chefAcct.docs);
  const cons = contracts(s);
  const disputes = cons.filter(c => c.status === 'disputed').map(c => ({ ...c, openedAt: c.dispute && c.dispute.ts }));
  const big = cons.filter(c => !['completed', 'cancelled', 'declined', 'expired'].includes(c.status) && c.price.total >= s.admin.cfg.reviewAbove && !s.admin.reviewed[c.id]).map(c => ({ ...c }));
  const flagged = Object.keys(s.admin.flags).map(id => ({ id, order: s.orders.find(o => o.id === id), contract: cons.find(c => c.id === id) }));
  const payouts = [];
  const pp = (owner, name, list) => (list || []).forEach(p => { if (p.status === 'Processing') payouts.push({ ...p, owner, subject: name }); });
  pp('rest', s.rest.profile.name, s.rest.payouts); pp('courier', s.courier.name, s.courier.payouts); pp('chef', 'Chef Amaka Obi', s.chefAcct.payouts); pp('cater', (s.catAcct && s.catAcct.name) || 'Caterer', (s.catAcct || {}).payouts);
  return { apps, docs, disputes, big, flagged, payouts, total: apps.length + docs.filter(d => d.status !== 'rejected').length + disputes.length + big.length + payouts.length };
}

/* ---------------- live monitoring ---------------- */
export function monitor(s) {
  const now = Date.now(), live = s.orders.filter(o => o.kind !== 'chef' && !CLOSED.includes(o.status));
  const stage = { new: [], prep: [], ready: [], way: [], };
  live.forEach(o => { const k = o.status === 'new' ? 'new' : o.status === 'prep' ? 'prep' : o.status === 'ready' && !o.courier ? 'ready' : 'way'; stage[k].push(o); });
  const alerts = [];
  live.forEach(o => {
    const m = (now - (o.t0 || now)) / 60000;
    if (o.status === 'new' && m > 8) alerts.push({ id: 'late-new-' + o.id, ts: o.t0, sev: 'high', icon: 'clock', title: `${o.id} waiting ${Math.round(m)} min for restaurant acceptance`, sub: restName(o.rest), open: ['order', o.id] });
    if (o.failed && !o.failed.resolved) alerts.push({ id: 'failed-' + o.id, ts: o.failed.at, sev: 'high', icon: 'alert', title: `${o.id} could not be delivered: ${o.failed.label}`, sub: `${restName(o.rest)} · reported by ${o.failed.by}${o.failed.note ? ' · ' + o.failed.note : ''}`, open: ['order', o.id] });
    if (o.status === 'ready' && !o.courier && (now - (o.tReady || now)) / 60000 > 6) alerts.push({ id: 'nocourier-' + o.id, ts: o.tReady, sev: 'high', icon: 'bike', title: `${o.id} is ready but has no courier`, sub: restName(o.rest), open: ['order', o.id] });
    if (o.allergy) alerts.push({ id: 'allergy-' + o.id, sev: 'info', icon: 'shield', title: `Allergy order ${o.id}: ${o.allergy}`, sub: restName(o.rest) + ' · ' + o.status, open: ['order', o.id] });
  });
  contracts(s).forEach(c => {
    if (c.status === 'requested' && (now - c.createdAt) > (c.kind === 'catering' ? 18 : 8) * H) alerts.push({ id: 'noresp-' + c.id, ts: c.createdAt, sev: 'med', icon: 'clock', title: `${c.id} has had no response for ${age(c.createdAt)}`, sub: providerName(s, c) + ': refund at ' + (c.kind === 'catering' ? 24 : 12) + 'h', open: ['contract', c.id] });
    if (c.status === 'disputed') alerts.push({ id: 'disp-' + c.id, ts: c.dispute ? c.dispute.ts : null, sev: 'high', icon: 'alert', title: `Dispute on ${c.id}: ${c.dispute && c.dispute.reason}`, sub: `${naira0(c.escrow.held)} frozen · open ${age(c.dispute ? c.dispute.ts : now)}`, open: ['contract', c.id] });
    if (['delivered', 'served'].includes(c.status)) alerts.push({ id: 'auto-' + c.id, sev: 'info', icon: 'timer', title: `${c.id} auto-releases funds in ${Math.max(0, Math.round(24 - hoursSince(c.tDelivered || c.tServed || now)))}h`, sub: 'Customer has not confirmed yet', open: ['contract', c.id] });
  });
  s.courier.docs.filter(d => d.status === 'expiring').forEach(d => alerts.push({ id: 'doc-' + d.id, sev: 'med', icon: 'file', title: `${s.courier.name}: ${d.name} expires ${d.exp}`, sub: 'Courier will be paused on expiry', open: ['party', 'acct:chuks@foodverse.app'] }));
  const rank = { high: 0, med: 1, info: 2 };
  return { live, stage, alerts: alerts.sort((a, b) => rank[a.sev] - rank[b.sev]), couriersOnline: s.courier.online ? 1 : 0, restOpen: s.rest.open, restBusy: s.rest.busy };
}
const naira0 = n => '₦' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(n || 0).toFixed(2));

/* ---------------- reports ---------------- */
export function report(s, days) {
  const tx = transactions(s), since = days ? Date.now() - days * D : 0, inRange = t => t.ts >= since;
  const t2 = tx.filter(inRange), cons = contracts(s).filter(c => c.createdAt >= since), ord = s.orders.filter(o => o.kind !== 'chef' && o.t0 >= since);
  const gmv = (arr, f) => arr.filter(x => !['cancelled', 'declined', 'rejected', 'expired'].includes(x.status)).reduce((a, x) => a + f(x), 0);
  const food = gmv(ord, o => o.total), chef = gmv(cons.filter(c => c.kind === 'chef'), c => c.price.total), cat = gmv(cons.filter(c => c.kind === 'catering'), c => c.price.total);
  const fees = sumKind(t2, ['fee']), refunds = sumKind(t2, ['refund']);
  const buckets = Math.max(1, Math.min(days || 14, 14)), series = Array.from({ length: buckets }, (_, i) => { const d0 = new Date(Date.now() - (buckets - 1 - i) * D); d0.setHours(0, 0, 0, 0); return { l: d0.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), t0: d0.getTime(), gmv: 0, fees: 0 }; });
  t2.forEach(t => { const b = series.find(x => t.ts >= x.t0 && t.ts < x.t0 + D); if (b) { if (t.kind === 'payment' && t.status !== 'refunded') b.gmv += t.amount; if (t.kind === 'fee') b.fees += t.amount; } });
  const top = (arr, key, name, val) => { const m = {}; arr.forEach(x => { const k = key(x); m[k] = m[k] || { name: name(x), v: 0, n: 0 }; m[k].v += val(x); m[k].n++; }); return Object.values(m).sort((a, b) => b.v - a.v).slice(0, 5); };
  const topRest = top(ord.filter(o => o.status === 'delivered'), o => o.rest, o => restName(o.rest), o => o.total);
  const topProv = top(cons.filter(c => !['declined', 'cancelled'].includes(c.status)), c => providerKey(c), c => providerName(s, c), c => c.price.total);
  const dis = cons.filter(c => c.dispute).length, canc = cons.filter(c => c.status === 'cancelled').length;
  const orderCanc = ord.filter(o => ['cancelled', 'declined', 'rejected'].includes(o.status)).length;
  return { food, chef, cat, gmv: food + chef + cat, fees, refunds, series, topRest, topProv, disputeRate: cons.length ? dis / cons.length : 0, cancelRate: cons.length ? canc / cons.length : 0, orderCancelRate: ord.length ? orderCanc / ord.length : 0, counts: { orders: ord.length, contracts: cons.length, disputes: dis } };
}

/* ---------------- search across everything ---------------- */
export function search(s, q) {
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  const out = [];
  parties(s).forEach(p => { if ((p.name + ' ' + (p.email || '')).toLowerCase().includes(q)) out.push({ type: 'party', id: p.id, title: p.name, sub: p.type + (p.email ? ' · ' + p.email : '') }); });
  contracts(s).forEach(c => { if ((c.id + ' ' + c.alias + ' ' + providerName(s, c)).toLowerCase().includes(q)) out.push({ type: 'contract', id: c.id, title: c.id, sub: `${c.kind === 'catering' ? 'Catering' : 'Chef job'} · ${c.alias} · ${providerName(s, c)}` }); });
  ((s.partners || {}).list || []).forEach(p => { if ((p.name + ' ' + p.email + ' ' + (p.code || '')).toLowerCase().includes(q)) out.push({ type: 'partner', id: p.id, title: p.name, sub: p.type + ' · ' + p.status }); });
  s.orders.forEach(o => { if ((o.id + ' ' + (o.cust || '') + ' ' + restName(o.rest)).toLowerCase().includes(q)) out.push({ type: 'order', id: o.id, title: o.id, sub: `Food order · ${o.cust || 'Customer'} · ${restName(o.rest)}` }); });
  transactions(s).forEach(t => { if ((t.id + ' ' + t.ref).toLowerCase().includes(q)) out.push({ type: 'tx', id: t.id, title: t.id, sub: `${t.label} · ${t.from} → ${t.to}` }); });
  s.applications.forEach(a => { if ((a.ref + ' ' + (a.business || '') + ' ' + a.name + ' ' + a.email).toLowerCase().includes(q)) out.push({ type: 'app', id: a.ref, title: a.ref, sub: `Application · ${a.business || a.name}` }); });
  return out.slice(0, 9);
}

export const verifyOK = c => C.verifyLedger(c.ledger).ok;

/* ---------------- exception centre ----------------
   Every problem that needs a person, from every module, in one list. Items are computed from the data, so they
   clear on their own when the cause is fixed. Ownership, snoozes and notes are kept in s.admin.exc. */
const SLA_H = { high: 2, med: 24, low: 72 };
export function exceptions(s) {
  const now = Date.now(), out = [], push = x => out.push({ ...x, deadline: x.deadline || (x.since ? x.since + SLA_H[x.sev] * H : null) });
  const mon = monitor(s);
  mon.alerts.filter(a => a.sev !== 'info').forEach(a => push({ key: a.id, sev: a.sev === 'high' ? 'high' : 'med', cat: 'Operations', title: a.title, sub: a.sub, open: a.open, since: a.ts || now, next: 'Open it and contact the restaurant, courier or customer.' }));
  s.admin.approvals.filter(x => x.status === 'pending').forEach(x => push({ key: 'ap-' + x.id, sev: now - x.ts > 24 * H ? 'high' : 'med', cat: 'Governance', title: `Approval waiting: ${x.summary}`, sub: `Requested by ${x.by} ${age(x.ts)} ago`, go: 'gov', since: x.ts, next: 'A different admin should approve or decline it.' }));
  (s.admin.reviews || []).filter(x => x.status === 'open').forEach(x => push({ key: 'bg-' + x.id, sev: 'high', cat: 'Governance', title: `Emergency-access action needs review: ${x.summary}`, sub: `By ${x.by} · reason: ${x.reason}`, go: 'gov', since: x.ts, next: 'A different admin reviews what was done and why.' }));
  if (s.admin.glass && s.admin.glass.until > now) push({ key: 'glass-open', sev: 'high', cat: 'Governance', title: 'Emergency access is open', sub: `Opened by ${s.admin.glass.by} · ${s.admin.glass.reason}`, go: 'gov', since: s.admin.glass.ts, next: 'Close it as soon as the emergency is over.' });
  if (s.accounts.filter(a => a.role === 'admin').length < 2) push({ key: 'one-admin', sev: 'high', cat: 'Governance', title: 'Only one admin exists', sub: 'Sensitive actions are blocked because nobody can approve them independently', go: 'team', since: now, next: 'Add a second admin.' });
  s.admin.incidents.filter(x => x.status !== 'closed').forEach(x => push({ key: 'in-' + x.id, sev: x.severity === 'high' || x.severity === 'serious' ? 'high' : 'med', cat: 'Food safety', title: `Food-safety incident ${x.id}`, sub: `${x.partyLabel || x.party || 'Unknown'} · ${x.status}`, go: 'gov', since: x.ts, next: 'Investigate, hold the item or location if justified, then close with a finding.' }));
  s.admin.appeals.filter(x => x.status === 'open').forEach(x => push({ key: 'apl-' + x.id, sev: 'med', cat: 'Governance', title: `Appeal from ${x.label}`, sub: x.text.slice(0, 80), go: 'gov', since: x.ts, next: 'A different admin than the one who suspended should decide.' }));
  s.admin.chargebacks.filter(x => x.state === 'open').forEach(x => push({ key: 'cb-' + x.id, sev: 'high', cat: 'Money', title: `Chargeback open on ${x.ref}`, sub: `${naira0(x.amount)} · ${x.reason}`, go: 'gov', since: x.ts, next: 'Gather evidence and record the outcome.' }));
  s.partners.payouts.forEach(y => {
    const st = y.status || 'settled', t0 = (y.log && y.log[y.log.length - 1] ? y.log[y.log.length - 1].ts : y.ts), pt = s.partners.list.find(p => p.id === y.partner);
    if (st === 'approved' && now - t0 > 2 * 24 * H) push({ key: 'po-' + y.id, sev: 'med', cat: 'Money', title: `Payout ${y.id} approved ${age(t0)} ago and not sent`, sub: `${naira0(y.amount)} to ${pt ? pt.name : y.partner}`, open: ['partner', y.partner], since: t0, next: 'Send it, then record the bank reference.' });
    if (st === 'submitted' && now - t0 > 3 * 24 * H) push({ key: 'ps-' + y.id, sev: 'high', cat: 'Money', title: `Payout ${y.id} sent ${age(t0)} ago with no confirmation`, sub: `${naira0(y.amount)} to ${pt ? pt.name : y.partner} · ref ${y.ref}`, open: ['partner', y.partner], since: t0, next: 'Check the bank or provider. Confirm it settled, or mark it failed.' });
    if (st === 'failed') push({ key: 'pf-' + y.id, sev: 'high', cat: 'Money', title: `Payout ${y.id} failed`, sub: `${naira0(y.amount)} to ${pt ? pt.name : y.partner} · ${y.failReason}`, open: ['partner', y.partner], since: t0, next: 'Fix the cause, then retry it or record a new payout.' });
  });
  (s.partners.requests || []).filter(r => r.status === 'open').forEach(r => { const pt = s.partners.list.find(p => p.id === r.partner); push({ key: 'pr-' + r.id, sev: now - r.ts > 48 * H ? 'high' : 'low', cat: 'Money', title: `Payout requested by ${pt ? pt.name : r.partner}`, sub: `${naira0(r.amount)} · ${age(r.ts)} ago`, open: ['partner', r.partner], since: r.ts, next: 'Approve a payout for the amount due, or reply to the partner.' }); });
  s.partners.list.filter(p => p.status === 'pending').forEach(p => push({ key: 'pp-' + p.id, sev: now - p.createdAt > 3 * 24 * H ? 'med' : 'low', cat: 'Partners', title: `${p.name} is waiting for approval`, sub: `${p.docs.filter(d => d.status !== 'verified').length} ${pl(p.docs.filter(d => d.status !== 'verified').length, 'document', 'documents')} still to verify`, open: ['partner', p.id], since: p.createdAt, next: 'Verify the documents, then approve or reject.' }));
  s.partners.pos.filter(o => o.status === 'delivered' && now - o.ts > 7 * 24 * H).forEach(o => push({ key: 'pod-' + o.id, sev: 'med', cat: 'Partners', title: `${o.id} delivered and still unpaid`, sub: `${naira0(o.amount)} · ${age(o.ts)} old`, open: ['partner', o.supplier], since: o.ts, next: 'Pay it, or dispute it with a reason.' }));
  s.applications.filter(a => !['approved', 'rejected'].includes(a.status) && now - a.ts > 24 * H).forEach(a => push({ key: 'app-' + a.ref, sev: 'med', cat: 'Approvals', title: `Application ${a.ref} waiting ${age(a.ts)}`, sub: `${a.role} · ${a.business || a.name}`, open: ['app', a.ref], since: a.ts, next: 'Check the documents and decide.' }));
  queues(s).docs.filter(d => d.status === 'review').forEach(d => push({ key: 'doc-' + d.id, sev: 'low', cat: 'Approvals', title: `${d.subject}: ${d.name} waiting for review`, sub: d.file ? 'A file was uploaded. Open it and verify or reject.' : 'Check the document, then verify or reject.', go: 'approvals', since: d.ts || now, next: 'Open Approvals, then Documents. View the file before you verify it.' }));
  const tx = transactions(s), rec = reconcile(s, tx);
  rec.issues.forEach(c => push({ key: 'rec-' + c.id, sev: 'high', cat: 'Money', title: `Escrow does not add up on ${c.id}`, sub: 'Closed contract whose money buckets differ from its total', open: ['contract', c.id], since: now, next: 'Compare the contract ledger with the escrow entries. Do not write the difference off.' }));
  /* work from the newer desks, so one list shows everything that needs a person */
  { const R = s.refunds || { list: [], cfg: {} }, lim = (R.cfg.slaHours || 0) * H;
    R.list.filter(r => r.status === 'requested' || r.status === 'approved').forEach(r => { const t0 = r.status === 'approved' ? r.approvedAt : r.requestedAt; push({ key: 'rf-' + r.id, sev: lim && now - t0 >= lim ? 'high' : 'low', cat: 'Money', title: `Refund ${r.id} ${r.status === 'approved' ? 'approved, waiting to be paid' : 'waiting for approval'}`, sub: `${naira0(r.amount)} on ${r.order}`, go: 'refunds', since: t0, next: r.status === 'approved' ? 'Someone who did not ask for or approve it pays it out.' : 'A different person from the requester approves or declines.' }); });
    (s.trust ? s.trust.flags : []).filter(f => f.status === 'open' || f.status === 'recommended').forEach(f => push({ key: 'fl-' + f.id, sev: f.sev === 'high' ? 'high' : 'med', cat: 'Trust and safety', title: `${f.status === 'recommended' ? 'Restriction waiting for a decision' : 'Open flag'}: ${f.name}`, sub: f.what.slice(0, 80), go: 'trustdesk', since: f.at, next: f.status === 'recommended' ? 'A different admin who may suspend decides.' : 'Look into it, then recommend a restriction or clear it.' }));
    ((s.fleet || {}).reports || []).filter(r => r.status !== 'closed' && (r.sev === 'high' || r.kind === 'accident' || r.kind === 'harassment') && !r.checkin).forEach(r => push({ key: 'cw-' + r.id, sev: 'high', cat: 'Courier welfare', title: `Courier ${r.name}: ${r.kind} reported, no check-in yet`, sub: r.what.slice(0, 80), go: 'welfare', since: r.at, next: 'Contact the courier and record the check-in.' }));
    ((s.moderation || {}).items || []).filter(i => i.status === 'reported' || i.status === 'appealed').forEach(i => push({ key: 'rv-' + i.id, sev: 'low', cat: 'Reviews', title: `Review ${i.id} ${i.status === 'appealed' ? 'appealed' : 'reported'}`, sub: i.text.slice(0, 80), go: 'moderation', since: i.at, next: 'Someone who did not report or hide it decides.' }));
    ((s.menumod || {}).items || []).filter(i => i.status === 'open').forEach(i => push({ key: 'mm-' + i.id, sev: i.reason === 'allergen' ? 'high' : 'med', cat: 'Menu', title: `Dish flagged: ${i.name}`, sub: i.note.slice(0, 80), go: 'menumod', since: i.at, next: 'Take it off sale if it could harm someone, or dismiss it with a reason.' }));
    ((s.zones || {}).list || []).filter(z => z.status === 'paused').forEach(z => push({ key: 'zn-' + z.id, sev: 'med', cat: 'Operations', title: `Zone ${z.name} is paused`, sub: z.pauseReason || '', go: 'zones', since: z.pausedAt || now, next: 'Resume it when it is safe.' })); }
  try { CP.breaches(s).forEach(c => push({ key: 'cs-' + c.id, sev: 'med', cat: 'Cases', title: `Case ${c.id} is past its target`, sub: c.summary, go: 'cases', since: c.opened, next: 'Chase the open step or close the case.' })); } catch (e) { /* targets are optional */ }
  const rank = { high: 0, med: 1, low: 2 };
  return out.map(x => {
    const m = (s.admin.exc || {})[x.key] || {}, overdue = !!(x.deadline && now > x.deadline), asleep = !!(m.until && m.until > now);
    /* a snoozed item that becomes more urgent, or runs past its deadline, wakes by itself */
    const worse = asleep && (rank[x.sev] < rank[m.sevAtSnooze || 'med'] || (overdue && !m.overdueAtSnooze)), snoozed = asleep && !worse;
    return { ...x, owner: m.owner || null, ownerSince: m.ownerSince, assignedBy: m.assignedBy, until: m.until || null, snoozed, escalated: worse || !!(m.escalatedAt && m.escalatedAt > (m.snoozedAt || 0)), needsEscalate: worse, snoozedBy: m.snoozedBy, snoozedAt: m.snoozedAt, snoozeReason: m.snoozeReason, notes: m.notes || [], history: m.history || [], overdue };
  })
    .sort((a, b) => (b.escalated - a.escalated) || rank[a.sev] - rank[b.sev] || (b.overdue - a.overdue) || (a.since || 0) - (b.since || 0));
}

/* Look up a short code (or any part of a full ID) and return the full record. */
export function decodeTx(s, q) {
  const n = norm(q); if (n.length < 4) return [];
  return transactions(s).filter(t => norm(t.code).includes(n) || norm(t.fullId).includes(n) || norm(t.id).includes(n) || t.uids.some(u => norm(u).includes(n)));
}

/* the short code a customer sees for the payment on one of their orders */
export const payCode = (s, orderId) => { const t = transactions(s).find(x => x.key === 'TX-' + orderId + '-P'); return t ? t.code : ''; };


/* ---------------- how each admin is doing: workload, hand-overs, snoozes and decisions ---------------- */
const DECISION = /dispute|approval|approve|reject|suspend|restor|appeal|chargeback|document|payout|hold|application|refund|resolved/i;
export const decisions = s => (s.admin.audit || []).filter(a => DECISION.test(a.action) && !/^Decision reviewed/.test(a.action) && a.who && a.who !== 'system').map(a => ({ ...a, verdict: (s.admin.verdicts || {})[a.id] || null }));
export function adminStats(s) {
  const exc = s.admin.exc || {}, ds = decisions(s), now = Date.now();
  return (s.admin.team || []).map(m => {
    const hist = Object.entries(exc).flatMap(([k, x]) => (x.history || []).map(h => ({ ...h, key: k }))).filter(h => h.by === m.email);
    const claimed = hist.filter(h => h.action === 'Claimed').length, released = hist.filter(h => h.action === 'Released').length, snoozes = hist.filter(h => /^Snoozed/.test(h.action)).length;
    const woke = Object.values(exc).filter(x => x.snoozedBy === m.email && x.escalatedAt && x.escalatedAt > (x.snoozedAt || 0)).length;
    const holding = Object.entries(exc).filter(([, x]) => x.owner === m.email).length, assigned = Object.values(exc).filter(x => x.assignedBy && x.owner === m.email).length;
    const mine = ds.filter(d => d.who === m.email), good = mine.filter(d => d.verdict && d.verdict.verdict === 'good').length, bad = mine.filter(d => d.verdict && d.verdict.verdict === 'bad').length;
    const signals = []; if (snoozes >= 3 && snoozes > claimed) signals.push('Snoozes more than they claim'); if (woke) signals.push(woke + ' snoozed item' + (woke > 1 ? 's' : '') + ' became urgent'); if (released >= 2 && released >= claimed) signals.push('Releases as often as they claim'); if (!claimed && !mine.length && now - (m.since || 0) > 0 && (s.admin.audit || []).length > 20) signals.push('No tasks or decisions yet');
    return { m, claimed, released, snoozes, woke, holding, assigned, decided: mine.length, good, bad, signals };
  });
}
