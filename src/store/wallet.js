import { r2, addM, subM, ltM } from '../data/money.js';
import { S, set, setSrv } from './core';
import { A } from './actions';
import { pushN, cartTotals } from './selectors';
import * as DN from '../data/dine.js';
import { srvOn, tokenOf, req, extraSync } from './server';

/* Customer wallet. Money the customer adds is spent on food. Declined and cancelled wallet orders go back to it. Collecting
   an order yourself (pickup) credits the courier's share, because no courier is paid for it. With the live server on, the
   server holds the real balance and history; in the local demo, a top-up is simulated and no money moves. */
export const DEFAULT_PICKUP_CREDIT = 1800;
const live = () => srvOn() && !!tokenOf('customer');
const W = s => s.wallet || { balance: 0, tx: [] };
const n0 = v => '₦' + Number(v).toLocaleString('en-NG');
export const pickupCreditOf = s => (s.admin && s.admin.cfg && s.admin.cfg.pickupCredit != null ? Number(s.admin.cfg.pickupCredit) : DEFAULT_PICKUP_CREDIT);
const add = (s, kind, amount, ref, why) => { const w = W(s), balance = addM(w.balance, amount); return { ...s, wallet: { ...w, balance, tx: [{ id: 'WT-' + (w.tx.length + 1), ts: Date.now(), kind, amount, balance, ref: ref || null, why }, ...w.tx].slice(0, 200) } }; };
A.walletRefresh = () => pull('customer').catch(() => {});
const pull = async role => { if (role !== 'customer' || !live()) return; const r = await req('GET', '/me/wallet', null, 'customer'); if (r && typeof r.balance === 'number') setSrv(s => ({ ...s, wallet: { ...(s.wallet || {}), balance: r.balance, tx: r.tx || [], server: true, termsAt: r.termsAccepted ? ((s.wallet && s.wallet.termsAt) || Date.now()) : null, frozen: !!r.frozen, limits: r.limits || {} }, walletCredit: r.pickupCredit })); };
export const limitsOf = s => (s.wallet && s.wallet.server ? s.wallet.limits : null) || { maxBalance: (s.admin.cfg || {}).walletMaxBalance || null, maxTopup: (s.admin.cfg || {}).walletMaxTopup || null, dailyTopup: (s.admin.cfg || {}).walletDailyTopup || null };
export { add, pull as pullWallet };
export function install_wallet() {
  extraSync.push(pull);
  A.wallet = {
    me: () => W(S), pickupCredit: () => (S.walletCredit != null && live() ? S.walletCredit : pickupCreditOf(S)),
    topUp: async amount => {
      amount = r2(Number(amount)); if (!(amount >= 500 && amount <= 500000)) return { error: 'Add between ₦500 and ₦500,000.' };
      if (S.session.guest) return { error: 'Create a free account first.' };
      if (W(S).frozen) return { error: 'This wallet is frozen. Contact support.' };
      if (!W(S).termsAt) return { error: 'Please read and accept the wallet terms first.' };
      { const L = limitsOf(S); if (L.maxTopup && amount > L.maxTopup) return { error: 'One top-up can be at most ' + n0(L.maxTopup) + '.' }; if (L.maxBalance && ltM(L.maxBalance, addM(W(S).balance, amount))) return { error: 'A wallet can hold at most ' + n0(L.maxBalance) + '. You can add up to ' + n0(Math.max(0, subM(L.maxBalance, W(S).balance))) + ' now.' }; if (L.dailyTopup) { const day = W(S).tx.filter(x => x.kind === 'topup' && Date.now() - x.ts < 864e5).reduce((a, x) => a + x.amount, 0); if (day + amount > L.dailyTopup) return { error: 'Top-ups are limited to ' + n0(L.dailyTopup) + ' in 24 hours.' }; } }
      if (live()) { try { const r = await req('POST', '/me/wallet/topup', { amount, callbackUrl: typeof location !== 'undefined' ? location.href.split('#')[0] : undefined }, 'customer'); if (r.url && !r.paid) { try { window.open(r.url, '_blank', 'noopener'); } catch (e) { /* popup blocked */ } return { ok: true, pending: true, url: r.url, reference: r.reference }; } await pull('customer'); return { ok: true }; } catch (e) { return { error: e.message }; } }
      set(s => pushN(add(s, 'topup', amount, null, 'Added money (demo: no real money moved)'), 'customer', { title: 'Wallet topped up', body: '₦' + amount.toLocaleString('en-NG') + ' added to your wallet.', icon: 'wallet' })); return { ok: true, demo: true };
    },
    acceptTerms: async () => { if (live()) { try { await req('POST', '/me/wallet/terms', {}, 'customer'); } catch (e) { return { error: e.message }; } } set(s => ({ ...s, wallet: { ...W(s), termsAt: Date.now() } })); return { ok: true }; },
    limits: () => limitsOf(S),
    confirm: async ref => { if (!live()) return { error: 'Not on the live server.' }; try { await req('POST', '/payments/confirm', { reference: ref }, 'customer'); await pull('customer'); return { ok: true }; } catch (e) { return { error: e.message }; } },
  };
  /* Table deposits from the wallet: held at booking, then refunded, kept or applied as the booking ends. */
  { const D = A.dine, T = () => Date.now(), dep = a => { try { return DN.depositFor(D.cfg(a.rest), Number(a.party)) || 0; } catch (e) { return 0; } };
    const book = D.book; D.book = a => {
      if (!(a && a.payWith === 'wallet')) return book(a);
      const need = dep(a); if (!need) return book({ ...a, payWith: undefined });
      if (W(S).frozen) return { error: 'This wallet is frozen. Contact support.' };
      if (W(S).balance < need) return { error: 'Your wallet has ₦' + W(S).balance.toLocaleString('en-NG') + ' and the table deposit is ₦' + need.toLocaleString('en-NG') + '. Add money first.' };
      const r = book(a); if (live()) return Promise.resolve(r).then(x => { pull('customer'); return x; });
      if (r && r.ok && r.booking) { const id = r.booking.id; set(s => { let n = add(s, 'spend', -need, id, 'Table deposit'); return { ...n, tables: n.tables.map(x => (x.id === id && x.deposit ? { ...x, deposit: { ...x.deposit, paid: 'wallet' } } : x)) }; }); }
      return r; };
    const settle = id => set(s => { const b = (s.tables || []).find(x => x.id === id); if (!b || !b.deposit || b.deposit.paid !== 'wallet' || b.deposit.settled || b.deposit.state === 'held') return s;
      let n = { ...s, tables: s.tables.map(x => (x.id === id ? { ...x, deposit: { ...x.deposit, settled: T() } } : x)) }; if (b.deposit.state === 'refunded') n = add(n, 'refund', b.deposit.amount, id, 'Table deposit returned'); return n; });
    for (const k of ['cancel', 'noShow', 'seat']) { const f = D[k]; D[k] = (...a) => { const r = f(...a); if (r && typeof r.then === 'function') return r.then(x => { pull('customer'); return x; }); settle(a[0]); return r; }; } }
  { const po = A.placeOrder; A.placeOrder = a => {
    if (a && a.payId === 'wallet') {
      const pickup = a.mode === 'pickup' || a.mode === 'dinein', t = cartTotals(S, a.addressId, pickup), need = t.total + (pickup ? 0 : (a.tip || 0));
      if (W(S).balance < need) return { error: 'Your wallet has ₦' + W(S).balance.toLocaleString('en-NG') + ' and this needs ₦' + need.toLocaleString('en-NG') + '. Add money first.' };
      set(s => ({ ...s, ui: { ...s.ui, walletPaying: true } })); let r; try { r = po({ ...a, payId: (S.user.payments[0] || {}).id }); } finally { set(s => ({ ...s, ui: { ...s.ui, walletPaying: false } })); } if (r && r.ok && live()) set(s => ({ ...s, orders: s.orders.map(o => (o.id === r.id ? { ...o, payWallet: true, pay: 'Confirming with the server' } : o)) })); /* live: the balance only changes when the server says so */ else if (r && r.ok) set(s => { let n = add(s, 'spend', -need, r.id, 'Paid for ' + r.id); return { ...n, orders: n.orders.map(o => (o.id === r.id ? { ...o, payWallet: true, pay: 'Paid from wallet' } : o)) }; }); return r;
    }
    return po(a); }; }
  const back = (id, why) => { const o = S.orders.find(x => x.id === id); if (o && o.payWallet && o.mine && !o.walletRefunded && (o.status === 'cancelled' || o.status === 'declined')) set(s => ({ ...add(s, 'refund', o.total, id, 'Refund: ' + why), orders: s.orders.map(x => (x.id === id ? { ...x, walletRefunded: true } : x)) })); };
  { const f = A.cancelOrder; A.cancelOrder = id => { const r = f(id); back(id, 'order cancelled'); return r; }; }
  if (A.adm && A.adm.cancelOrder) { const f = A.adm.cancelOrder; A.adm.cancelOrder = id => { const r = f(id); back(id, 'cancelled by FoodVerse support'); return r; }; }
  if (A.refunds && A.refunds.execute) { const f = A.refunds.execute; A.refunds.execute = (id, ref) => { const r0 = ((S.refunds && S.refunds.list) || []).find(x => x.id === id), res = f(id, ref); if (res && res.ok && r0) { const o = S.orders.find(x => x.id === r0.order); if (o && o.mine && (r0.method === 'credit' || o.payWallet) && !(S.wallet.tx || []).some(x => x.ref === id)) set(s => add(s, 'refund', r0.amount, id, 'Refund on ' + r0.order)); } return res; }; }
  { const f = A.declineOrder; A.declineOrder = (id, reason) => { const r = f(id, reason); back(id, 'declined by the restaurant'); return r; }; }
  { const f = A.handover; A.handover = (id, pin) => { const o = S.orders.find(x => x.id === id), r = f(id, pin);
    if (!(r && r.error) && o && o.mode === 'pickup' && o.mine && !o.pickupCredit && !(live() && o.server)) { const pc = pickupCreditOf(S); if (pc > 0) set(s => pushN({ ...add(s, 'pickup_credit', pc, id, 'You collected ' + id + ' yourself: the courier share is yours'), orders: s.orders.map(x => (x.id === id ? { ...x, pickupCredit: pc } : x)) }, 'customer', { title: 'Wallet credit', body: '₦' + pc.toLocaleString('en-NG') + ' added to your wallet for collecting ' + id + ' yourself.', icon: 'wallet' })); }
    return r; }; }
  if (A.adm && A.adm.setCfg) { const f = A.adm.setCfg; A.adm.setCfg = (p, r) => { const x = f(p, r); if (p && p.pickupCredit != null && srvOn() && tokenOf('admin')) Promise.resolve(req('POST', '/admin/pickup-credit', { amount: Math.round(+p.pickupCredit) }, 'admin')).catch(() => {}); if (p && ('walletMaxBalance' in p || 'walletMaxTopup' in p || 'walletDailyTopup' in p) && srvOn() && tokenOf('admin')) Promise.resolve(req('POST', '/admin/wallet-limits', { maxBalance: p.walletMaxBalance || null, maxTopup: p.walletMaxTopup || null, dailyTopup: p.walletDailyTopup || null }, 'admin')).catch(() => {}); return x; }; }
}
