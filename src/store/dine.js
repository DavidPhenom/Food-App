import * as DN from '../data/dine.js';
import * as SC from '../data/sched.js';
import { srvOn, tokenOf, req } from './server';
import { S, set, T } from './core';
import { A } from './actions';
import { pushN, creditRest } from './selectors';

/* Table bookings. Local demo keeps them in S.tables; with the server on, the server is the source of truth. */
const cfgFor = rid => DN.cfgOf(S.rest && (S.rest.id || 'royal') === rid ? S.rest.dine : null);
const live = role => srvOn() && !!tokenOf(role);
const adopt = list => set(s => ({ ...s, tables: list }));
const refresh = role => { if (!live(role)) return; try { Promise.resolve(req('GET', '/bookings', null, role)).then(r => adopt(r.bookings || [])).catch(() => {}); } catch (e) { /* not linked */ } };
export const slotsFor = (rid, party, now = T(), branch = '') => {
  const cfg = cfgFor(rid), hrs = S.rest && (S.rest.id || 'royal') === rid ? S.rest.hours : null, out = [];
  if (!cfg.on) return { on: false, slots: [] };
  for (let t = Math.ceil((now + SC.MIN_LEAD) / 900000) * 900000; t <= now + 3 * 864e5; t += 900000) { if (SC.schedProblem(t, now, hrs, null)) continue; if (DN.fits(S.tables, t, cfg, party, branch)) out.push({ at: t, free: DN.free(S.tables, t, cfg) }); }
  return { on: true, cfg, slots: out };
};
export function install_dine() {
  A.dine = {
    cfg: rid => cfgFor(rid),
    setCfg: v => { const bad = DN.checkCfg(v); if (bad) return { error: bad }; const c = DN.cfgOf(v); set(s => ({ ...s, rest: { ...s.rest, dine: c } })); return { ok: true }; },
    slots: slotsFor,
    mine: () => (S.tables || []).filter(b => b.mine).sort((a, b) => a.at - b.at),
    forRest: rid => (S.tables || []).filter(b => b.rest === rid).sort((a, b) => a.at - b.at),
    book: ({ rest, party, at, branch = '', payWith }) => {
      if (S.session.guest) return { error: 'Create a free account to book.', guest: true };
      if (live('customer')) return req('POST', '/bookings', { rest, party, at, branch, ...(payWith === 'wallet' ? { payWith } : {}) }, 'customer').then(r => { refresh('customer'); return { ok: true, booking: r.booking }; }).catch(e => ({ error: e.message }));
      const why = DN.problem(cfgFor(rest), S.tables, Number(party), Number(at), branch) || (at < T() + SC.MIN_LEAD ? 'Choose a later time.' : '') || (DN.blocked(S.tables, String(S.user.email || '').toLowerCase(), T()) ? 'Table bookings are paused after three missed bookings.' : '');
      if (why) return { error: why };
      const b = { id: 'TB-' + (4100 + S.counter), rest, custId: String(S.user.email || '').toLowerCase() || 'me', cust: S.user.name, party: Number(party), at: Number(at), status: 'booked', pin: String(1000 + Math.floor(Math.random() * 8999)), mine: true };
      const tb = DN.assign(S.tables, b.at, cfgFor(rest), b.party, branch), dep = DN.depositFor(cfgFor(rest), b.party); if (tb && tb.id) { b.table = tb.id; b.tableName = tb.name; b.branch = tb.branch; } if (dep) b.deposit = { amount: dep, state: 'held', at: T() };
      set(s => pushN({ ...s, counter: s.counter + 1, tables: [b, ...(s.tables || [])] }, 'customer', { title: 'Table booked', body: `${party} seat${party > 1 ? 's' : ''}${b.tableName ? ' · ' + b.tableName : ''} · ${SC.whenText(b.at, T())}${b.deposit ? ' · deposit ₦' + b.deposit.amount.toLocaleString('en-NG') + ' held by FoodVerse' : ''}`, icon: 'utensils' })); return { ok: true, booking: b };
    },
    /* A group bigger than the online limit asks the restaurant. It holds no seats until the restaurant says yes. */
    request: ({ rest, party, at, note = '' }) => {
      if (S.session.guest) return { error: 'Create a free account to book.', guest: true };
      const cfg = cfgFor(rest), why = DN.groupProblem(cfg, Number(party)); if (why) return { error: why };
      if (live('customer')) return req('POST', '/bookings', { rest, party, at, note: String(note).slice(0, 300), request: true }, 'customer').then(r => { refresh('customer'); return { ok: true, booking: r.booking }; }).catch(e => ({ error: e.message }));
      if (Number(at) < T() + SC.MIN_LEAD) return { error: 'Choose a later time.' };
      if ((S.tables || []).filter(b => b.mine && b.status === 'request').length >= 3) return { error: 'You already have 3 group requests waiting.' };
      const b = { id: 'TB-' + (4100 + S.counter), rest, custId: String(S.user.email || '').toLowerCase() || 'me', cust: S.user.name, party: Number(party), at: Number(at), status: 'request', note: String(note).slice(0, 300), mine: true, ts: T() };
      set(s => pushN({ ...s, counter: s.counter + 1, tables: [b, ...(s.tables || [])] }, 'restaurant:' + rest, { title: 'Group request', body: `${b.party} people · ${SC.whenText(b.at, T())}`, icon: 'utensils' })); return { ok: true, booking: b };
    },
    decide: (id, ok, reason = '') => {
      const b = (S.tables || []).find(x => x.id === id); if (!b || b.status !== 'request') return { error: 'This request has already been answered.' };
      if (live('restaurant')) return req('POST', `/bookings/${id}/decide`, { ok, reason }, 'restaurant').then(() => { refresh('restaurant'); return { ok: true }; }).catch(e => ({ error: e.message }));
      if (ok) { const cfg = cfgFor(b.rest), tb = DN.assign(S.tables, b.at, cfg, b.party, ''); if (!tb) return { error: 'No table or seats are free for that group then. Decline and say why, or free up space first.' };
        set(s => pushN({ ...s, tables: s.tables.map(x => (x.id === id ? { ...x, status: 'booked', pin: String(1000 + Math.floor(Math.random() * 8999)), ...(tb.id ? { table: tb.id, tableName: tb.name, branch: tb.branch } : {}) } : x)) }, 'customer', { title: 'Group booking confirmed', body: `${b.party} people · ${SC.whenText(b.at, T())}`, icon: 'utensils' })); return { ok: true }; }
      if (String(reason).trim().length < 3) return { error: 'Tell the guest why, in a few words.' };
      set(s => pushN({ ...s, tables: s.tables.map(x => (x.id === id ? { ...x, status: 'declined', reason: String(reason).trim().slice(0, 200) } : x)) }, 'customer', { title: 'Group request declined', body: String(reason).trim().slice(0, 120), icon: 'utensils' })); return { ok: true };
    },
    cancel: id => {
      const b = (S.tables || []).find(x => x.id === id); if (b && b.status === 'request') { set(s => ({ ...s, tables: s.tables.map(x => (x.id === id ? { ...x, status: 'cancelled' } : x)) })); return { ok: true }; } if (!b || b.status !== 'booked') return { error: 'This booking cannot be cancelled.' }; if (b.orderId) return { error: 'This booking has a food order. Cancel the order instead.' };
      if (live(S.session.role === 'restaurant' ? 'restaurant' : 'customer')) return req('POST', `/bookings/${id}/cancel`, {}, S.session.role === 'restaurant' ? 'restaurant' : 'customer').then(() => { refresh(S.session.role === 'restaurant' ? 'restaurant' : 'customer'); return { ok: true }; }).catch(e => ({ error: e.message }));
      const rf = S.session.role === 'restaurant' || DN.refundable(b, T()); set(s => ({ ...s, tables: s.tables.map(x => (x.id === id ? { ...x, status: 'cancelled', ...(x.deposit && x.deposit.state === 'held' ? { deposit: { ...x.deposit, state: rf ? 'refunded' : 'kept', at: T() } } : {}) } : x)) })); if (b.deposit && b.deposit.state === 'held' && !rf) set(s => creditRest(s, b.rest, b.deposit.amount, 'Kept deposit for late cancellation ' + id)); return { ok: true, deposit: b.deposit ? (rf ? 'refunded' : 'kept') : null };
    },
    seat: (id, pin) => {
      const b = (S.tables || []).find(x => x.id === id); if (!b || b.status !== 'booked') return { error: 'This booking is not waiting to be seated.' };
      if (live('restaurant')) return req('POST', `/bookings/${id}/seat`, { pin }, 'restaurant').then(() => { refresh('restaurant'); return { ok: true }; }).catch(e => ({ error: e.message }));
      if (String(pin || '').trim() !== String(b.pin)) return { error: 'That code is not right. Ask the guest to check their app.' };
      set(s => ({ ...s, tables: s.tables.map(x => (x.id === id ? { ...x, status: 'seated', ...(x.deposit && x.deposit.state === 'held' ? { deposit: { ...x.deposit, state: 'applied', at: T() } } : {}) } : x)) })); return { ok: true };
    },
    noShow: id => { const b = (S.tables || []).find(x => x.id === id); set(s => { let n = { ...s, tables: s.tables.map(x => (x.id === id && x.status === 'booked' ? { ...x, status: 'noshow', ...(x.deposit && x.deposit.state === 'held' ? { deposit: { ...x.deposit, state: 'kept', at: T() } } : {}) } : x)) }; if (b && b.status === 'booked' && b.deposit && b.deposit.state === 'held') n = creditRest(n, b.rest, b.deposit.amount, 'Kept deposit for no-show ' + id); return n; }); return { ok: true }; },
    sweep: () => { const cfg = cfgFor((S.rest && S.rest.id) || 'royal'); (S.tables || []).filter(b => b.status === 'booked' && !b.orderId && T() > b.at + cfg.hold * 60000).forEach(b => A.dine.noShow(b.id)); },
    refresh,
  };
}
