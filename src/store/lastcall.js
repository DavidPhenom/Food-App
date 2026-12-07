import { S, set } from './core';
import { admLog, pushN, creditRest, restId, restOf } from './selectors';
import { A } from './actions';
import { srvOn, req, lcPull } from './server';
import { addM, subM, r2 } from '../data/money.js';
import * as LC from '../data/lastcall';
import { uid } from '../core/format';

/* Last Call on this device's store. With the live server on, the wallet lives on the server, so reserving is not offered
   there yet: it says so instead of moving a balance that the server would not know about. */
const st = () => S.lastcall || LC.empty();
const put = (fn, action, target, detail) => set(s => { const n = { ...s, lastcall: fn(s.lastcall || LC.empty()) }; return action ? admLog(n, action, target, detail) : n; });
const logE = (h, text) => ({ ...h, log: [{ ts: Date.now(), text }, ...(h.log || [])].slice(0, 300) });
const n0 = v => '₦' + Number(v).toLocaleString('en-NG');
const role = () => S.session && S.session.role;
const wallet = s => s.wallet || { balance: 0, tx: [] };
const pay = (s, amount, ref, why, kind) => { const w = wallet(s), balance = kind === 'refund' ? addM(w.balance, amount) : subM(w.balance, amount); return { ...s, wallet: { ...w, balance, tx: [{ id: 'WT-' + (w.tx.length + 1), ts: Date.now(), kind, amount: kind === 'refund' ? amount : -amount, balance, ref, why }, ...w.tx].slice(0, 200) } }; };
/* With the live server on, the server holds the money and decides everything: it re-checks every rule, moves the wallet and pays the restaurant. This device only asks, waits for the answer, and re-reads the result. */
const askSrv = async (method, path, body) => { try { const out = await req(method, path, body, role()); await lcPull(); return out; } catch (e) { return { error: e.message }; } };

const feeOf = amt => r2(amt * ((S.lastcall && S.lastcall.feePct) || 0) / 100);
export function install_lastcall() {
  A.lastcall = {
    state: () => st(),
    cfg: () => ({ cancelBeforeMin: LC.CANCEL_BEFORE_MIN, minWindowMin: LC.MIN_WINDOW_MIN, maxBags: LC.MAX_BAGS, maxPerClaim: LC.MAX_PER_CLAIM }),
    /* ---- restaurant ---- */
    post: v => {
      if (role() !== 'restaurant') return { error: 'Only a restaurant can post a bag.' };
      const r = LC.checkBag(v, Date.now()); if (r.error) return r;
      if (srvOn()) return askSrv('POST', '/lastcall/bags', { ...r.bag }).then(o => (o.error ? o : { ok: true, bag: o.bag }));
      const rid = restId(S), rest = restOf(rid), bag = { id: uid('LC'), rest: rid, restName: (S.rest && S.rest.profile && S.rest.profile.name) || (rest && rest.name) || 'Restaurant', ...r.bag, status: 'open', createdTs: Date.now() };
      put(h => logE({ ...h, bags: [bag, ...h.bags] }, bag.restName + ' posted ' + bag.qty + ' x ' + bag.title), 'lastcall.post', bag.id, bag.qty + ' bags at ' + n0(bag.price));
      return { ok: true, bag };
    },
    /* the restaurant stops selling; everyone holding a reservation is refunded in full */
    close: id => {
      if (role() !== 'restaurant') return { error: 'Only the restaurant can close its bag.' };
      if (srvOn()) return askSrv('POST', '/lastcall/bags/' + encodeURIComponent(id) + '/close', {}).then(o => (o.error ? o : { ok: true }));
      const b = st().bags.find(x => x.id === id && x.rest === restId(S)); if (!b) return { error: 'Bag not found.' }; if (b.status === 'closed') return { error: 'Already closed.' };
      set(s => { let n = { ...s, lastcall: logE({ ...st(), bags: st().bags.map(x => x.id === id ? { ...x, status: 'closed', closedTs: Date.now() } : x), claims: st().claims.map(c => c.bag === id && c.status === 'reserved' ? { ...c, status: 'refunded', why: 'The restaurant closed this bag', endTs: Date.now() } : c) }, b.restName + ' closed ' + b.title) };
        st().claims.filter(c => c.bag === id && c.status === 'reserved').forEach(c => { n = pay(n, c.total, c.id, 'Refund: ' + b.title + ' was closed by the restaurant', 'refund'); n = pushN(n, 'customer', { title: 'Your bag was cancelled', body: b.restName + ' closed "' + b.title + '". ' + n0(c.total) + ' is back in your wallet.', icon: 'wallet', screen: 'lastcall' }); });
        return admLog(n, 'lastcall.close', id, 'closed by the restaurant'); });
      return { ok: true };
    },
    /* the customer shows a 4-digit code; the restaurant types it in. Money reaches the restaurant only now. */
    handOver: code => {
      if (role() !== 'restaurant') return { error: 'Only the restaurant hands a bag over.' };
      if (srvOn()) return askSrv('POST', '/lastcall/handover', { code: String(code || '').trim() }).then(o => (o.error ? o : { ok: true, claim: o.claim, bag: o.bag }));
      const c = st().claims.find(x => x.status === 'reserved' && x.code === String(code || '').trim() && st().bags.some(b => b.id === x.bag && b.rest === restId(S)));
      if (!c) return { error: 'No waiting reservation has that code.' };
      const b = st().bags.find(x => x.id === c.bag), now = Date.now(); if (now < b.from) return { error: 'Pickup opens at ' + LC.hhmm(b.from) + '.' }; if (now > b.to) return { error: 'The pickup window has ended.' };
      const fee = feeOf(c.total);
      set(s => { let n = { ...s, lastcall: logE({ ...st(), claims: st().claims.map(x => x.id === c.id ? { ...x, status: 'collected', endTs: now, fee } : x) }, c.name + ' collected ' + c.qty + ' x ' + b.title) };
        n = creditRest(n, b.rest, subM(c.total, fee)); n = pushN(n, 'customer', { title: 'Enjoy your bag', body: 'Collected: ' + b.title + ' from ' + b.restName + '.', icon: 'check', screen: 'lastcall' });
        return admLog(n, 'lastcall.collect', c.id, n0(c.total) + ' paid, ' + n0(fee) + ' FoodVerse fee, ' + n0(subM(c.total, fee)) + ' to ' + b.restName); });
      return { ok: true, claim: { ...c, fee }, bag: b };
    },
    /* ---- customer ---- */
    reserve: (bagId, qty) => {
      if (role() !== 'customer' || (S.session && S.session.guest)) return { error: 'Sign in as a customer to reserve a bag.' };
      const b = st().bags.find(x => x.id === bagId), w = wallet(S); const r = LC.checkClaim(b, qty, S.user, w.balance, Date.now()); if (r.error) return r;
      if (srvOn()) return askSrv('POST', '/lastcall/bags/' + encodeURIComponent(bagId) + '/reserve', { qty: r.qty, allergens: (S.user && S.user.allergens) || [] }).then(o => { if (o.error) return o; if (A.walletRefresh) A.walletRefresh(); return { ok: true, claim: o.claim }; });
      const mine = st().claims.filter(c => c.bag === bagId && c.cust === S.user.email && c.status === 'reserved').reduce((t, c) => t + c.qty, 0); if (mine + r.qty > LC.MAX_PER_CLAIM) return { error: 'You already hold ' + mine + ' of these. The most is ' + LC.MAX_PER_CLAIM + '.' };
      if (w.frozen) return { error: 'This wallet is frozen. Contact support.' };
      const c = { id: uid('LB'), bag: bagId, cust: S.user.email, name: (S.user.name || 'Customer').split(' ')[0], qty: r.qty, total: r.total, code: LC.newCode(st().claims.filter(x => x.status === 'reserved').map(x => x.code)), status: 'reserved', ts: Date.now() };
      set(s => { let n = pay(s, r.total, c.id, 'Last Call: ' + b.title, 'spend'); n = { ...n, lastcall: logE({ ...st(), bags: st().bags.map(x => x.id === bagId ? { ...x, left: x.left - r.qty } : x), claims: [c, ...st().claims] }, c.name + ' reserved ' + r.qty + ' x ' + b.title) };
        return pushN(n, 'restaurant', { title: 'Last Call reservation', body: c.name + ' reserved ' + r.qty + ' x ' + b.title + '. Collect between ' + LC.hhmm(b.from) + ' and ' + LC.hhmm(b.to) + '.', icon: 'bag', screen: 'rlastcall' }); });
      return { ok: true, claim: c };
    },
    cancel: id => {
      if (srvOn()) return askSrv('POST', '/lastcall/claims/' + encodeURIComponent(id) + '/cancel', {}).then(o => { if (o.error) return o; if (A.walletRefresh) A.walletRefresh(); return { ok: true, refunded: o.refunded }; });
      const c = st().claims.find(x => x.id === id && x.cust === (S.user && S.user.email)); if (!c) return { error: 'Reservation not found.' }; const b = st().bags.find(x => x.id === c.bag);
      if (c.status !== 'reserved') return { error: 'This reservation is already ' + c.status + '.' };
      if (!LC.canCancel(c, b, Date.now())) return { error: 'Free cancelling ended ' + LC.CANCEL_BEFORE_MIN + ' minutes before pickup opens (' + LC.hhmm(b.from - LC.CANCEL_BEFORE_MIN * 60000) + '). The food has been set aside for you.' };
      set(s => { let n = pay(s, c.total, c.id, 'Refund: you cancelled ' + b.title, 'refund'); n = { ...n, lastcall: logE({ ...st(), bags: st().bags.map(x => x.id === b.id ? { ...x, left: x.left + c.qty } : x), claims: st().claims.map(x => x.id === id ? { ...x, status: 'cancelled', endTs: Date.now() } : x) }, c.name + ' cancelled ' + c.qty + ' x ' + b.title) };
        return n; });
      return { ok: true, refunded: c.total };
    },
    /* when the window has ended: food that was not collected stays paid for (the restaurant made it and held it) */
    tick: (nowArg) => {
      if (srvOn()) return { ok: true, changed: 0 }; /* the server ends the window and settles it itself */
      const now = nowArg || Date.now(), late = st().claims.filter(c => c.status === 'reserved' && (st().bags.find(b => b.id === c.bag) || { to: Infinity }).to < now); if (!late.length) return { ok: true, changed: 0 };
      set(s => { let n = { ...s, lastcall: st() }; const cur = n.lastcall;
        n = { ...n, lastcall: { ...cur, claims: cur.claims.map(c => late.some(l => l.id === c.id) ? { ...c, status: 'noshow', endTs: now, fee: feeOf(c.total) } : c) } };
        late.forEach(c => { const b = cur.bags.find(x => x.id === c.bag); n = creditRest(n, b.rest, subM(c.total, feeOf(c.total))); n = pushN(n, 'customer', { title: 'Bag not collected', body: 'The pickup window for "' + b.title + '" ended. The food was set aside for you, so ' + n0(c.total) + ' is kept by the restaurant.', icon: 'alert', screen: 'lastcall' }); });
        return admLog(n, 'lastcall.noshow', late.map(c => c.id).join(','), late.length + ' not collected'); });
      return { ok: true, changed: late.length };
    },
    /* FoodVerse's cut of each bag sold, as a percent. Starts at 0 (no fee). Only an admin can change it, with a reason, and only bags collected or missed after the change are affected. */
    fee: () => st().feePct || 0,
    setFee: (pct, why) => { if (role() !== 'admin') return { error: 'Only an admin can do this.' }; const p = Number(pct), r = String(why || '').trim(); if (!(p >= 0 && p <= 30) || Math.round(p * 10) !== p * 10) return { error: 'Enter a percent from 0 to 30 (one decimal place at most).' }; if (r.length < 10) return { error: 'Say why (at least 10 characters). It is recorded.' };
      if (srvOn()) return askSrv('POST', '/lastcall/fee', { pct: p, why: r }).then(o => (o.error ? o : { ok: true }));
      const old = st().feePct || 0; set(s => admLog({ ...s, lastcall: logE({ ...st(), feePct: p }, 'FoodVerse fee changed from ' + old + '% to ' + p + '%: ' + r) }, 'lastcall.fee', 'fee', old + '% to ' + p + '% · ' + r)); return { ok: true }; },
    /* ---- FoodVerse admin: see everything, close a bag or refund one reservation, with a reason that is written to the audit log ---- */
    all: () => ({ bags: st().bags, claims: st().claims }),
    admClose: (id, why) => {
      if (role() !== 'admin') return { error: 'Only an admin can do this.' }; const r = String(why || '').trim(); if (r.length < 10) return { error: 'Say why (at least 10 characters). It is recorded.' };
      if (srvOn()) return askSrv('POST', '/lastcall/bags/' + encodeURIComponent(id) + '/close', { why: r }).then(o => (o.error ? o : { ok: true, refunded: o.refunded }));
      const b = st().bags.find(x => x.id === id); if (!b) return { error: 'Bag not found.' }; if (b.status === 'closed') return { error: 'Already closed.' };
      const held = st().claims.filter(c => c.bag === id && c.status === 'reserved');
      set(s => { let n = { ...s, lastcall: logE({ ...st(), bags: st().bags.map(x => x.id === id ? { ...x, status: 'closed', closedTs: Date.now(), closedBy: 'admin' } : x), claims: st().claims.map(c => c.bag === id && c.status === 'reserved' ? { ...c, status: 'refunded', why: 'Closed by FoodVerse support', endTs: Date.now() } : c) }, 'FoodVerse support closed ' + b.title + ': ' + r) };
        held.forEach(c => { if (c.cust === (s.user && s.user.email)) n = pay(n, c.total, c.id, 'Refund: ' + b.title + ' was closed by FoodVerse support', 'refund'); n = pushN(n, 'customer', { title: 'Your bag was cancelled', body: b.restName + ': ' + b.title + ' was closed by FoodVerse support. ' + n0(c.total) + ' is refunded.', icon: 'wallet', screen: 'lastcall' }); });
        return admLog(n, 'lastcall.admin_close', id, held.length + ' refunded (' + n0(held.reduce((t, c) => t + c.total, 0)) + ') · ' + r); });
      return { ok: true, refunded: held.length };
    },
    admRefund: (claimId, why) => {
      if (role() !== 'admin') return { error: 'Only an admin can do this.' }; const r = String(why || '').trim(); if (r.length < 10) return { error: 'Say why (at least 10 characters). It is recorded.' };
      if (srvOn()) return askSrv('POST', '/lastcall/claims/' + encodeURIComponent(claimId) + '/refund', { why: r }).then(o => (o.error ? o : { ok: true, refunded: o.refunded }));
      const c = st().claims.find(x => x.id === claimId); if (!c) return { error: 'Reservation not found.' }; if (c.status !== 'reserved') return { error: 'This reservation is already ' + c.status + '.' }; const b = st().bags.find(x => x.id === c.bag);
      set(s => { let n = { ...s, lastcall: logE({ ...st(), bags: st().bags.map(x => x.id === b.id ? { ...x, left: x.left + c.qty } : x), claims: st().claims.map(x => x.id === claimId ? { ...x, status: 'refunded', why: 'Refunded by FoodVerse support', endTs: Date.now() } : x) }, 'FoodVerse support refunded ' + c.name + ': ' + r) };
        if (c.cust === (s.user && s.user.email)) n = pay(n, c.total, c.id, 'Refund: FoodVerse support (' + b.title + ')', 'refund'); n = pushN(n, 'customer', { title: 'Reservation refunded', body: b.title + ': ' + n0(c.total) + ' refunded by FoodVerse support.', icon: 'wallet', screen: 'lastcall' });
        return admLog(n, 'lastcall.admin_refund', claimId, n0(c.total) + ' · ' + r); });
      return { ok: true, refunded: c.total };
    },
    mine: () => st().claims.filter(c => c.cust === (S.user && S.user.email)),
    forRest: () => st().bags.filter(b => b.rest === restId(S)),
  };
}
