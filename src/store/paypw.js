import { S, set, pw as hash } from './core';
import { A } from './actions';
import { admLog } from './selectors';
import { req, srvOn, tokenOf } from './server';
import { payMem } from './paymem';

/* PAYMENT PASSWORD (optional, per account, separate from the login password).
   When it is set, payments, top-ups, table deposits, group-wallet funding and every withdrawal need it, so a manager or anyone who only has the login cannot move money.
   One correct entry covers the next two minutes. Five wrong tries lock payments for ten minutes. Setting or removing it needs the login password / the current payment password. */
const MAX = 5, LOCK = 10 * 60e3, GAP = 6;
const acct = () => S.accounts.find(a => a.email === (S.session && S.session.email));
const role = () => (S.session && S.session.role) || 'customer';
const live = () => { try { return !!(srvOn() && tokenOf(role())); } catch (e) { return false; } };
let liveSet = null;
const on = () => (live() ? !!liveSet : !!(acct() && acct().payPw));
const wait = a => (a && a.payLock && Date.now() < a.payLock ? Math.ceil((a.payLock - Date.now()) / 60000) : 0);
const patch = fn => set(s => ({ ...s, accounts: s.accounts.map(a => (a.email === s.session.email ? fn(a) : a)) }));

export function install_paypw() {
  const P = A.payPw = {
    on, refresh: async () => { if (!live()) return on(); try { liveSet = !!(await req('GET', '/me/paypw', undefined, role())).set; } catch (e) { /* keep last */ } return liveSet; },
    ask: () => set(s => ({ ...s, ui: { ...s.ui, payAsk: true } })), close: () => set(s => ({ ...s, ui: { ...s.ui, payAsk: false } })),
    lock: () => payMem.clear(),
    unlocked: () => !on() || !!payMem.get(),
    set: async ({ loginPassword, next, current }) => {
      if (typeof next !== 'string' || next.length < GAP) return { error: 'Use a payment password of at least ' + GAP + ' characters.' };
      if (live()) { try { await req('POST', '/me/paypw', { loginPassword, next, current }, role()); liveSet = true; payMem.set(next); return { ok: true }; } catch (e) { return { error: e.message }; } }
      const a = acct(); if (!a) return { error: 'Sign in first.' }; if (a.pw !== hash(loginPassword || '')) return { error: 'Your login password is not right.' };
      if (hash(next) === a.pw) return { error: 'The payment password must be different from your login password.' };
      if (a.payPw) { const r = P.check(current); if (r.error) return r; }
      patch(x => ({ ...x, payPw: hash(next), payFails: 0, payLock: 0 })); set(s => admLog(s, 'paypw.set', s.session.email, 'Payment password set or changed')); payMem.set(next); return { ok: true };
    },
    remove: async current => {
      if (live()) { try { await req('POST', '/me/paypw/remove', { current }, role()); liveSet = false; payMem.clear(); return { ok: true }; } catch (e) { return { error: e.message }; } }
      const a = acct(); if (!a || !a.payPw) return { error: 'No payment password is set.' }; const r = P.check(current); if (r.error) return r;
      patch(x => { const y = { ...x }; delete y.payPw; return y; }); set(s => admLog(s, 'paypw.removed', s.session.email, 'Payment password removed')); payMem.clear(); return { ok: true };
    },
    /* forgot it: prove the login password, then set a new payment password (blank = turn it off) */
    reset: async ({ loginPassword, next }) => {
      if (next && next.length < GAP) return { error: 'Use a payment password of at least ' + GAP + ' characters.' };
      if (live()) { try { await req('POST', '/me/paypw/reset', { loginPassword, next: next || '' }, role()); liveSet = !!next; payMem.clear(); return { ok: true }; } catch (e) { return { error: e.message }; } }
      const a = acct(); if (!a || !a.payPw) return { error: 'No payment password is set.' };
      if (a.pw !== hash(loginPassword || '')) { const f = (a.payFails || 0) + 1; patch(x => ({ ...x, payFails: f >= MAX ? 0 : f, payLock: f >= MAX ? Date.now() + LOCK : x.payLock })); return { error: f >= MAX ? 'Wrong login password. Resetting is locked for 10 minutes.' : 'Your login password is not right.' }; }
      if (next && hash(next) === a.pw) return { error: 'The payment password must be different from your login password.' };
      patch(x => { const y = { ...x, payFails: 0, payLock: 0 }; if (next) y.payPw = hash(next); else delete y.payPw; return y; }); set(s => admLog(s, 'paypw.reset', s.session.email, 'Payment password reset with the login password')); payMem.clear(); return { ok: true };
    },
    /* local check with lockout */
    check: p => { const a = acct(); if (!a || !a.payPw) return { ok: true }; const w = wait(a); if (w) return { error: 'Too many wrong payment passwords. Try again in ' + w + ' minutes.' };
      if (a.payPw !== hash(p || '')) { const f = (a.payFails || 0) + 1; patch(x => ({ ...x, payFails: f >= MAX ? 0 : f, payLock: f >= MAX ? Date.now() + LOCK : x.payLock })); return { error: f >= MAX ? 'Wrong payment password. Payments are locked for 10 minutes.' : 'Wrong payment password (' + (MAX - f) + ' tries left).' }; }
      patch(x => ({ ...x, payFails: 0 })); return { ok: true }; },
    verify: async p => { if (live()) { try { await req('POST', '/me/paypw/verify', { payPw: p }, role()); payMem.set(p); P.close(); return { ok: true }; } catch (e) { return { error: e.message }; } }
      const r = P.check(p); if (r.ok) { payMem.set(p); P.close(); } return r; },
  };
  { const lo = A.logout, li = A.login; A.logout = (...a) => { payMem.clear(); liveSet = null; return lo(...a); }; A.login = (...a) => { payMem.clear(); liveSet = null; return li(...a); }; }
  /* the gate: every money-moving action asks for the password first when one is set and it has not been entered in the last two minutes */
  const guard = () => { if (!on() || payMem.get()) return null; P.ask(); return { error: 'Enter your payment password to continue.', needPay: true }; };
  const gate = (o, k, only) => { const f = o && o[k]; if (!f) return; o[k] = (...a) => { if (only && !only(...a)) return f(...a); const g = guard(); return g || f(...a); }; };
  gate(A, 'placeOrder'); gate(A.group, 'fund'); gate(A.wallet, 'topUp'); gate(A.lastcall, 'reserve'); gate(A.dine, 'book', a => a && a.payWith);
  ['withdrawRest', 'withdrawCourier', 'withdrawCaterer', 'withdrawChef'].forEach(k => gate(A, k));
  if (A.wallet && A.wallet.withdraw) gate(A.wallet, 'withdraw');
}
