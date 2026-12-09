import { S, set } from './core';
import { A } from './actions';
import { pushN, cartTotals } from './selectors';
import { naira } from '../core/format';
import { add as walletAdd, pullWallet } from './wallet';
import { gShares, gTotal, gAmt, sgOn, gPost } from './partners';

/* GROUP WALLET (escrow pot). Every group order has a temporary wallet named after the group ("Ada's group · FV3K9").
   Each member puts their own share into it. The order is paid from the pot, never from the host's own money, and it can only be placed once every share is in.
   Money in the pot goes back to whoever paid it if the group is cancelled, a member is removed, the order is cancelled or declined, or they take it out before ordering.
   Anything a member put in above their real share is returned when the order is placed. "Host pays all" skips the pot.
   In the demo only the host's money is real (the shared demo wallet); a friend's share stands in for them paying from their own account. */
const fundOf = (g, name) => (g.server ? ((g.mem.find(m => m.n === name) || {}).funded || 0) : ((g.pot && g.pot.funds[name]) || 0));
const DEMO_GW = 30000, gwOf = (g, n) => (g.gw && g.gw[n] != null ? g.gw[n] : DEMO_GW);
const W = s => s.wallet || { balance: 0, tx: [] };
const log = (pot, kind, n, amount, text) => ({ ...pot, tx: [{ ts: Date.now(), kind, n, amount, text }, ...(pot.tx || [])].slice(0, 40) });
/* give one member's money back (local pot only); the host's goes to the wallet, a demo friend's has nowhere to go */
const giveBack = (s, name, why) => { const g = s.group, have = (g.pot.funds[name] || 0); if (!(have > 0)) return s; const m = g.mem.find(x => x.n === name); let n = s;
  if (m && m.host) n = walletAdd(n, 'refund', have, 'GP-' + g.code, 'Returned from ' + g.pot.name + ': ' + why);
  else n = { ...n, group: { ...n.group, gw: { ...(n.group.gw || {}), [name]: gwOf(n.group, name) + have } } };
  return { ...n, group: { ...n.group, pot: log({ ...n.group.pot, funds: { ...n.group.pot.funds, [name]: 0 } }, 'out', name, have, why) } }; };

export function install_grouppot() {
  const G = A.group, Lstart = G.start, Lremove = G.remove, Lcancel = G.cancel;
  const held = g => Object.values((g && g.pot && g.pot.funds) || {}).reduce((x, y) => x + y, 0);
  G.start = rest => { if (S.group && !S.group.server && held(S.group) > 0) return { error: 'Your group wallet still holds money. Cancel that group order first to get it back.' }; return Lstart(rest); };
  G.remove = n => { const g = S.group; if (g && !g.server && g.pot && (g.pot.funds[n] || 0) > 0) set(s => giveBack(s, n, 'removed from the group')); return Lremove(n); };
  G.cancel = () => { const g = S.group; if (g && !g.server && g.pot && held(g) > 0) set(s => g.mem.reduce((x, m) => giveBack(x, m.n, 'The group order was cancelled.'), s)); const srv = g && g.server; const r = Lcancel(); if (srv) setTimeout(() => pullWallet('customer'), 1200); return r; };
  G.held = () => held(S.group);
  G.shareOf = name => { const g = S.group; if (!g) return 0; if (g.server) { const me = g.mem.find(m => m.you); if (me && me.n === name) return g.myShare || 0; if (g.amHost || g.mem.find(m => m.you && m.host)) { const r = gShares(S, g, g.total || gTotal(S, g)); return r.error ? 0 : ((r.share.find(x => x.n === name) || {}).a || 0); } return 0; } const r = gShares(S, g, g.server && g.total ? g.total : gTotal(S, g)); return r.error ? 0 : ((r.share.find(x => x.n === name) || {}).a || 0); };
  G.fund = (name, amount) => {
    if (S.group && !S.group.server && !S.group.pot) { const h = (S.group.mem.find(m => m.host) || { n: 'Host' }).n.replace(' (you)', ''), nm = h + "'s group · " + S.group.code; set(s => ({ ...s, group: { ...s.group, pot: { name: nm, funds: {}, tx: [] } } })); }
    const g = S.group; if (!g) return { error: 'No group order.' }; if (g.split === 'host') return { error: 'The host is paying all of this one, so nothing needs to be added.' };
    const total = g.server && g.total ? g.total : gTotal(S, g), sh = g.server ? { share: [] } : gShares(S, g, total); if (sh.error) return sh;
    const who = g.server ? (g.mem.find(m => m.you) || {}).n : name, m = g.mem.find(x => x.n === who); if (!m) return { error: 'Pick someone in the group.' };
    const need = g.server ? (g.myShare || 0) : (sh.share.find(x => x.n === who) || { a: 0 }).a, have = fundOf(g, who), a = amount == null || amount === '' ? need - have : gAmt(amount);
    if (!(a > 0)) return { error: need ? who.replace(' (you)', '') + ' has already added a full share.' : 'Nothing to add: this share is ₦0.' }; if (!(a >= 100)) return { error: 'Enter an amount of at least ₦100.' }; if (have + a > total) return { error: 'That is more than the whole bill.' };
    if (g.server) { if (!sgOn()) return { error: 'Connect to the live server to use the group wallet.' }; return gPost('/fund', { amount: a }).then(() => pullWallet('customer')).then(() => ({ ok: true, amount: a })); }
    if (m.host) { const w = W(S); if (w.frozen) return { error: 'This wallet is frozen. Contact support.' }; if (w.balance < a) return { error: 'Your wallet has ' + naira(w.balance) + ' and ' + naira(a) + ' is needed. Pay the rest from your bank account, or add money first.', short: a - w.balance }; }
    else if (gwOf(g, who) < a) return { error: who.split(' ')[0] + "'s demo wallet has " + naira(gwOf(g, who)) + ' and ' + naira(a) + ' is needed. They can pay the rest from their bank account.', short: a - gwOf(g, who) };
    set(s => { const n = m.host ? walletAdd(s, 'spend', -a, 'GP-' + g.code, 'Added to ' + g.pot.name) : { ...s, group: { ...s.group, gw: { ...(s.group.gw || {}), [who]: gwOf(s.group, who) - a } } }, pot = n.group.pot; return { ...n, group: { ...n.group, pot: log({ ...pot, funds: { ...pot.funds, [who]: have + a } }, 'in', who, a, m.host ? 'from your wallet' : 'from their demo wallet') } }; });
    return { ok: true, amount: a };
  };
  /* Pay the part the wallet cannot cover from a bank account (card or bank transfer through the payment provider), then add the share. Wallet money is used first. */
  G.fundBank = async name => {
    const g = S.group; if (!g) return { error: 'No group order.' }; const who = g.server ? (g.mem.find(m => m.you) || {}).n : name, m = g.mem.find(x => x.n === who); if (!m) return { error: 'Pick someone in the group.' };
    const a0 = (g.server ? (g.myShare || 0) : G.shareOf(who)) - fundOf(g, who); if (!(a0 > 0)) return G.fund(who);
    const real = m.host || g.server, bal = real ? W(S).balance : gwOf(g, who), short = a0 - bal;
    if (short > 0) { const amt = Math.max(500, Math.ceil(short / 100) * 100);
      if (real) { const t = await A.wallet.topUp(amt); if (t.error) return t; if (t.pending) return { ok: true, pending: true, note: 'Finish the bank payment in the new tab, then tap Add my share.' }; }
      else set(s => ({ ...s, group: { ...s.group, gw: { ...(s.group.gw || {}), [who]: gwOf(s.group, who) + amt } } })); }
    let r = G.fund(who); if (r && r.then) r = await r; return r && r.ok && short > 0 ? { ...r, bank: Math.max(500, Math.ceil(short / 100) * 100) } : r;
  };
  G.unfund = name => {
    const g = S.group; if (!g) return { error: 'No group order.' };
    if (g.server) { const me = g.mem.find(m => m.you); if (!(me && me.funded > 0)) return { error: 'You have nothing in the group wallet.' }; return req2('/unfund', {}).then(() => pullWallet('customer')).then(() => ({ ok: true })); }
    if (!(fundOf(g, name) > 0)) return { error: 'Nothing to take back.' }; set(s => giveBack(s, name, 'taken back before ordering')); return { ok: true };
  };
  const req2 = (path, body) => gPost(path, body);

  /* placing the order */
  const prev = A.placeOrder;
  A.placeOrder = a => {
    const gp = S.ui && S.ui.groupPending, g = S.group;
    if (!(gp && g && g.code === gp.code)) return prev(a);
    if (!gp.pot) { const r = prev(a); if (r && r.ok) set(s => ({ ...s, group: null })); return r; }          // host pays all: the old way
    const pickup = a.mode === 'pickup' || a.mode === 'dinein', t = cartTotals(S, a.addressId, pickup), tip = pickup ? 0 : (a.tip || 0), sh = gShares(S, g, t.total); if (sh.error) return sh;
    const short = sh.share.filter(x => x.a > 0 && fundOf(g, x.n) < x.a); if (short.length) return { error: 'The bill is now ' + naira(t.total) + '. ' + short.map(x => x.n.replace(' (you)', '') + ' still needs to add ' + naira(x.a - fundOf(g, x.n))).join('. ') + '. Open the group order to top up the group wallet.' };
    if (g.server) { const r = prev({ ...a, tip, payId: (S.user.payments[0] || {}).id }); if (r && r.ok) { set(s => ({ ...s, group: null })); pullWallet('customer'); } return r; }
    if (tip > 0 && W(S).balance < tip) return { error: 'Your wallet has ' + naira(W(S).balance) + ' and the tip is ' + naira(tip) + '. The tip is paid by the host, not from the group wallet.' };
    const r = prev({ ...a, tip, payId: (S.user.payments[0] || {}).id }); if (!(r && r.ok)) return r;
    const name = g.pot.name, parts = [], back = [];
    set(s => { let n = s;
      for (const x of sh.share) { const put = fundOf(g, x.n), use = Math.min(put, x.a), extra = put - use, m = g.mem.find(y => y.n === x.n);
        if (use > 0) parts.push({ n: x.n, amt: use, host: !!(m && m.host) }); if (extra > 0) { back.push({ n: x.n, amt: extra }); if (m && m.host) n = walletAdd(n, 'refund', extra, r.id, 'Extra returned from ' + name); } }
      if (tip > 0) n = walletAdd(n, 'spend', -tip, r.id, 'Tip on ' + r.id + ' (paid by you)');
      return { ...n, orders: n.orders.map(o => (o.id === r.id ? { ...o, pay: 'Group wallet · ' + name, payGroup: { name, parts, back, tip } } : o)), group: null, ui: { ...n.ui, groupPending: null } }; });
    return r;
  };

  /* a cancelled or declined group order goes back to the people who paid */
  const back = (id, why) => { const o = S.orders.find(x => x.id === id); if (!o || !o.payGroup || o.groupRefunded || !['cancelled', 'declined'].includes(o.status)) return;
    set(s => { let n = s; for (const p of o.payGroup.parts) if (p.host) n = walletAdd(n, 'refund', p.amt, id, 'Refund: ' + why); if (o.payGroup.tip) n = walletAdd(n, 'refund', o.payGroup.tip, id, 'Refund: ' + why);
      n = { ...n, orders: n.orders.map(x => (x.id === id ? { ...x, groupRefunded: true } : x)) }; return pushN(n, 'customer', { title: 'Group wallet refunded', body: `${id} · everyone's share was returned (${why}).`, icon: 'wallet' }); }); };
  { const f = A.cancelOrder; A.cancelOrder = id => { const r = f(id); back(id, 'order cancelled'); return r; }; }
  { const f = A.declineOrder; A.declineOrder = (id, reason) => { const r = f(id, reason); back(id, 'declined by the restaurant'); return r; }; }
  if (A.adm && A.adm.cancelOrder) { const f = A.adm.cancelOrder; A.adm.cancelOrder = id => { const r = f(id); back(id, 'cancelled by FoodVerse support'); return r; }; }
}
