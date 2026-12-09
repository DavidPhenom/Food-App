import { kobo, r2, addM, subM, sameM, ltM, parseMoney } from '../../src/data/money.js';
import { uid, isStr, bad, forbid, notFound, conflict } from './util.mjs';
import * as WL from './wallet.mjs';

/* Group orders held on the server so friends join from their own phones. The host asks each friend for an amount, a friend accepts or
   names the amount they can afford (higher or lower), and the host is told.
   GROUP WALLET: every group order has its own temporary wallet (the pot), named after the group, e.g. "Ada's group · FV3K9". Each member puts their own share
   into it from their own FoodVerse wallet. The order is paid from the pot, never from the host's account, and is only allowed once every share is in.
   Money in the pot is held by FoodVerse; it goes back to the member who paid it if the group is cancelled, expires, the order is refunded, or they take it out
   before the order is placed. Any amount above a member's real share is returned to them when the order is placed. "Host pays all" skips the pot. */
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
const MAX_MEMBERS = 12, KEEP_MS = 2 * 864e5;
const first = n => clip(String(n || 'Friend').trim().split(/\s+/)[0], 24) || 'Friend';
const lines = a => (Array.isArray(a) ? a : []).slice(0, 30).map(l => { if (!isStr(l.id, 1, 40) || !int(l.q, 1, 50)) throw bad('A dish in the group order is not valid.'); return { id: l.id, q: l.q }; });
const naira = n => '₦' + Number(n).toLocaleString('en-NG');
const amt = v => parseMoney(v);
const mine = (g, uidv) => g.members.find(m => m.uid === uidv);
const funded = (g, uidv) => ((g.pot && g.pot.funds) || {})[uidv] || 0;
const potSum = g => Object.values((g.pot && g.pot.funds) || {}).reduce((t, x) => addM(t, x), 0);
const potName = (g, hostName) => first(hostName) + "'s group · " + g.code;
/* give every member back what they put in (cancel, expiry): one wallet credit each, then the pot is empty */
function refundAll(d, g, now, why) { const notes = []; for (const [u, a] of Object.entries((g.pot && g.pot.funds) || {})) { if (a > 0) { WL.credit(d, u, 'refund', a, 'GP-' + g.code, 'Returned from ' + g.pot.name + ': ' + why, now); if (u !== g.host) notes.push({ userId: u, title: 'Group wallet', body: naira(a) + ' went back to your wallet. ' + why }); } g.pot.funds[u] = 0; } return notes; }
const note = (g, to, text, notes, title = 'Group order') => { g.feed.unshift({ ts: g.now, to, text }); g.feed.length = Math.min(g.feed.length, 40); if (to !== 'all') notes.push({ userId: to, title, body: text }); };

function open(d, code, actor, now) {
  const g = (d.groups || []).find(x => x.code === code); if (!g) throw notFound('That group order was not found. Check the code.'); g.now = now;
  if (g.status === 'open' && now - g.ts > KEEP_MS) { g.status = 'expired'; if (g.pot) refundAll(d, g, now, 'The group order expired.'); }
  return g;
}
const needOpen = g => { if (g.status !== 'open') throw conflict(g.status === 'placed' ? 'This group order was already placed.' : 'This group order is closed.'); };
const needHost = (g, actor) => { if (g.host !== actor.sub) throw forbid('Only the person who started the group order can do this.'); };
const needMember = (g, actor) => { const m = mine(g, actor.sub); if (!m) throw forbid('Join the group order first.'); return m; };
const capOk = (g, a) => { if (!(a >= 100)) throw bad('Enter an amount of at least ₦100.'); if (g.total && a > g.total) throw bad('That is more than the whole bill.'); };

/* Estimated share per member before an order exists, from the host's posted total and each person's own subtotal. The real shares are worked out from the real prices when the order is placed. */
/* A member's own subtotal: worked out here from the restaurant's published prices when there are any, so a member cannot understate it; the figure they sent is used only when no menu is published. */
const subOf = (d, g, m) => { const mn = d && d.menus && d.menus[g.rest]; if (!mn || !Array.isArray(mn.dishes) || !(m.lines || []).length) return m.sub || 0; const t = (m.lines || []).reduce((a, l) => { const x = mn.dishes.find(y => y.id === l.id); return a + (x ? x.price * (l.q || 1) : 0); }, 0); return t > 0 ? t : (m.sub || 0); };
/** @param {import('./types.d.ts').Group} g @param {import('./types.d.ts').DB} [d] */
export function estShares(g, d) {
  const total = g.total || 0, n = g.members.length, out = {}; if (!n) return out; const host = g.members.find(m => m.host);
  if (g.split === 'host') { g.members.forEach(m => { out[m.uid] = m.host ? total : 0; }); return out; }
  if (g.split === 'custom') { const sum = g.members.filter(m => !m.host).reduce((t, m) => t + ((m.pledge && m.pledge.state === 'accepted') ? m.pledge.amt : 0), 0); g.members.forEach(m => { out[m.uid] = m.host ? Math.max(0, total - sum) : ((m.pledge && m.pledge.state === 'accepted') ? m.pledge.amt : 0); }); return out; }
  const subs = g.members.map(m => subOf(d, g, m)), all = subs.reduce((t, x) => t + x, 0);
  g.members.forEach((m, i) => { out[m.uid] = g.split === 'own' && all > 0 ? Math.floor(total * subs[i] / all) : Math.floor(total / n); });
  const left = total - Object.values(out).reduce((t, x) => t + x, 0); if (host) out[host.uid] += left; return out;
}
export function view(g, actor, d) {
  const me = mine(g, actor.sub); if (!me) throw forbid('You are not in this group order.');
  const host = me.host;
  return { code: g.code, rest: g.rest, split: g.split, status: g.status, total: g.total || 0, host: g.host === actor.sub, orderId: g.orderId || null,
    pot: g.pot ? { name: g.pot.name, held: potSum(g), mine: funded(g, actor.sub), refunded: g.pot.refunded || [] } : null,
    myShare: estShares(g, d)[actor.sub] || 0,
    /* Everyone sees what they and the host need. A member who chose "keep my picks private" shows to other friends only as a name and whether they are ready: no dishes, no amounts. The host always sees every pick because they place the order. */
    members: (est => g.members.map(m => { const vis = host || m.uid === actor.sub || !m.priv; return { uid: m.uid, n: m.name, host: !!m.host, you: m.uid === actor.sub, priv: !!m.priv, pledge: vis ? (m.pledge || null) : null, ready: funded(g, m.uid) >= (est[m.uid] || 0) && (est[m.uid] || 0) > 0, ...(vis ? { lines: m.lines, sub: m.sub || 0, funded: funded(g, m.uid) } : { lines: [] }) }; }))(estShares(g, d)),
    feed: g.feed.filter(f => f.to === 'all' || f.to === actor.sub || (host && f.to === g.host)).slice(0, 15).map(f => ({ ts: f.ts, text: f.text, me: f.to === actor.sub })) };
}
export function create(d, actor, b, now) {
  if (!isStr(b.rest, 2, 40)) throw bad('Pick a restaurant first.');
  d.groups = d.groups || []; d.groups = d.groups.filter(x => now - x.ts < 7 * 864e5);
  if (d.groups.filter(x => x.host === actor.sub && x.status === 'open').length >= 3) throw conflict('You already have 3 open group orders. Cancel one first.');
  let code; do code = uid('FV', 2).slice(0, 6); while (d.groups.some(x => x.code === code));
  const g = { code, rest: b.rest, host: actor.sub, split: 'equal', status: 'open', total: int(b.total, 0, 5e7) ? b.total : 0, ts: now, now, feed: [], members: [{ uid: actor.sub, name: first(actor.name), host: true, lines: lines(b.lines), sub: int(b.sub, 0, 5e7) ? b.sub : 0 }] };
  g.pot = { name: potName(g, actor.name), funds: {} };
  d.groups.push(g); return { g, notes: [] };
}
export function listMine(d, actor, now) { return (d.groups || []).filter(g => g.status === 'open' && now - g.ts < KEEP_MS && mine(g, actor.sub)).map(g => ({ code: g.code, rest: g.rest, host: g.host === actor.sub, members: g.members.length })); }
export function get(d, actor, code, now) { return { g: open(d, code, actor, now), notes: [] }; }
export function join(d, actor, code, b, now) {
  const g = open(d, code, actor, now); needOpen(g); if (mine(g, actor.sub)) return { g, notes: [] }; if (g.members.length >= MAX_MEMBERS) throw conflict('This group order is full.');
  const notes = [], m = { uid: actor.sub, name: first(actor.name), lines: lines(b.lines), priv: !!b.priv, sub: int(b.sub, 0, 5e7) ? b.sub : 0 }; let nm = m.name, k = 2; while (g.members.some(x => x.name === nm)) nm = m.name + ' ' + k++; m.name = nm; g.members.push(m);
  if (b.offer !== undefined && b.offer !== '' && b.offer !== null) { const a = amt(b.offer); capOk(g, a); g.split = 'custom'; m.pledge = { amt: a, asked: null, state: 'countered' }; note(g, g.host, `${m.name} joined and can contribute ${naira(a)}. Accept it or ask for a different amount.`, notes); }
  else if (g.split === 'custom') { const each = Math.max(100, Math.round((g.total || 0) / g.members.length / 50) * 50); m.pledge = { amt: each, asked: each, state: 'asked' }; note(g, g.host, `${m.name} joined. They are asked for ${naira(each)}.`, notes); note(g, m.uid, `You are asked to chip in ${naira(each)}.`, notes); }
  else note(g, g.host, `${m.name} joined your group order.`, notes);
  return { g, notes };
}
export function setLines(d, actor, code, b, now) { const g = open(d, code, actor, now); needOpen(g); { const m = needMember(g, actor); m.lines = lines(b.lines); if (b.priv !== undefined) m.priv = !!b.priv; m.sub = int(b.sub, 0, 5e7) ? b.sub : 0; } if (int(b.total, 0, 5e7) && g.host === actor.sub) g.total = b.total; return { g, notes: [] }; }
export function setTotal(d, actor, code, b, now) { const g = open(d, code, actor, now); needHost(g, actor); if (!int(b.total, 0, 5e7)) throw bad('The total is not valid.'); g.total = b.total; return { g, notes: [] }; }
export function setSplit(d, actor, code, b, now) {
  const g = open(d, code, actor, now); needOpen(g); needHost(g, actor); if (!['equal', 'own', 'host', 'custom'].includes(b.split)) throw bad('That split is not valid.'); if (int(b.total, 0, 5e7)) g.total = b.total; g.split = b.split; const notes = [];
  if (b.split === 'custom') { const others = g.members.filter(m => !m.host), each = Math.max(100, Math.round((g.total || 0) / g.members.length / 50) * 50); for (const m of others) if (!m.pledge) { m.pledge = { amt: each, asked: each, state: 'asked' }; note(g, m.uid, `${first(mine(g, g.host).name)} asks you to chip in ${naira(each)} for the group order.`, notes); } }
  return { g, notes };
}
export function ask(d, actor, code, b, now) {
  const g = open(d, code, actor, now); needOpen(g); needHost(g, actor); const m = mine(g, b.uid); if (!m || m.host) throw bad('Pick a friend.'); const a = amt(b.amount); capOk(g, a);
  const notes = []; m.pledge = { amt: a, asked: a, state: 'asked' }; g.split = 'custom'; note(g, m.uid, `${first(mine(g, g.host).name)} asks you to chip in ${naira(a)} for the group order.`, notes); return { g, notes };
}
export function respond(d, actor, code, b, now) {
  const g = open(d, code, actor, now); needOpen(g); const m = needMember(g, actor); if (m.host || !m.pledge) throw conflict('Nothing has been asked of you yet.');
  const asked = m.pledge.asked, a = b.choice === 'accept' ? asked : amt(b.choice); if (b.choice === 'accept' && asked == null) throw conflict('Your offer is waiting for the host to accept it.'); if (a == null || Number.isNaN(a)) throw bad('Enter an amount.'); capOk(g, a); const notes = [];
  if (a === asked) { m.pledge = { ...m.pledge, amt: a, state: 'accepted' }; note(g, g.host, `${m.name} accepted ${naira(a)}.`, notes); }
  else { m.pledge = { ...m.pledge, amt: a, state: 'countered' }; note(g, g.host, `${m.name} can pay ${naira(a)} instead of ${asked == null ? 'the amount asked' : naira(asked)}${asked != null ? (a > asked ? ' (more)' : ' (less)') : ''}. Accept it or ask for a different amount.`, notes); }
  return { g, notes };
}
export function decide(d, actor, code, b, now) {
  const g = open(d, code, actor, now); needOpen(g); needHost(g, actor); const m = mine(g, b.uid); if (!m || !m.pledge) throw bad('Nothing to decide.');
  if (b.ok) { const notes = []; m.pledge = { ...m.pledge, state: 'accepted' }; note(g, m.uid, `${naira(m.pledge.amt)} is fine. You are all set.`, notes); return { g, notes }; }
  return ask(d, actor, code, { uid: b.uid, amount: b.amount }, now);
}
export function cancel(d, actor, code, now) { const g = open(d, code, actor, now); needHost(g, actor); needOpen(g); g.status = 'cancelled'; const notes = g.pot ? refundAll(d, g, now, 'The group order was cancelled.') : []; for (const m of g.members.filter(x => !x.host)) note(g, m.uid, 'The group order was cancelled.', notes); return { g, notes }; }

/* What each member owes on this order. The tip is not shared: the host adds it from their own wallet. */
export function sharesOf(g, order) {
  const total = order.total - (order.tip || 0), n = g.members.length, hostName = (g.members.find(m => m.host) || {}).name;
  if (g.split === 'custom') {
    const others = g.members.filter(m => !m.host), wait = others.filter(m => !m.pledge || m.pledge.state !== 'accepted'); if (wait.length) throw conflict('Waiting on ' + wait.map(m => m.name).join(', ') + ' to agree an amount.');
    const sum = others.reduce((t, m) => t + m.pledge.amt, 0); if (sum > total) throw conflict(`Friends have pledged ${naira(sum - total)} more than the bill. Lower someone's amount.`);
    return g.members.map(m => ({ uid: m.uid, n: m.name, a: m.host ? total - sum : m.pledge.amt }));
  }
  if (g.split === 'host') return g.members.map(m => ({ uid: m.uid, n: m.name, a: m.host ? total : 0 }));
  if (g.split === 'equal') return g.members.map(m => ({ uid: m.uid, n: m.name, a: m.host ? total - Math.floor(total / n) * (n - 1) : Math.floor(total / n) }));
  /* own: each person pays for their dishes; delivery and fees follow the same proportions, the host takes any rounding left over */
  const price = id => ((order.items || []).find(i => i.id === id) || {}).price || 0, sub = m => m.lines.reduce((t, l) => t + price(l.id) * l.q, 0), all = g.members.reduce((t, m) => t + sub(m), 0);
  const share = g.members.map(m => ({ uid: m.uid, n: m.name, a: all ? Math.floor(total * sub(m) / all) : (m.host ? total : 0) })), left = total - share.reduce((t, x) => t + x.a, 0), h = share.find(x => x.n === hostName); if (h) h.a += left; return share;
}

/* Members put their own share into the group wallet. They can add more than once and take money back until the order is placed. */
/** @param {import('./types.d.ts').DB} d @param {import('./types.d.ts').Actor} actor */
export function fund(d, actor, code, b, now) {
  const g = open(d, code, actor, now); needOpen(g); const m = needMember(g, actor); if (g.split === 'host') throw conflict('The host is paying all of this one, so there is nothing to add.');
  const a = amt(b.amount); if (!(a >= 100)) throw bad('Enter an amount of at least ₦100.'); if (g.total && addM(funded(g, m.uid), a) > g.total) throw bad('That is more than the whole bill.');
  WL.debit(d, actor.sub, a, 'GP-' + g.code, 'Added to ' + g.pot.name, now); g.pot.funds[m.uid] = addM(funded(g, m.uid), a);
  const notes = []; if (!m.host) note(g, g.host, `${m.name} added ${naira(a)} to ${g.pot.name}. It holds ${naira(potSum(g))}.`, notes, 'Group wallet'); else note(g, m.uid, `You added ${naira(a)} to ${g.pot.name}.`, notes);
  return { g, notes };
}
/** @param {import('./types.d.ts').DB} d @param {import('./types.d.ts').Actor} actor */
export function unfund(d, actor, code, b, now) {
  const g = open(d, code, actor, now); needOpen(g); const m = needMember(g, actor), have = funded(g, m.uid); if (!(have > 0)) throw conflict('You have nothing in the group wallet.');
  const a = b && b.amount !== undefined && b.amount !== null && b.amount !== '' ? amt(b.amount) : have; if (!(a > 0) || a > have) throw bad('You can take back at most ' + naira(have) + '.');
  WL.credit(d, actor.sub, 'refund', a, 'GP-' + g.code, 'Taken back from ' + g.pot.name, now); g.pot.funds[m.uid] = subM(have, a);
  const notes = []; if (!m.host) note(g, g.host, `${m.name} took ${naira(a)} back out of ${g.pot.name}.`, notes, 'Group wallet'); return { g, notes };
}
/* A friend leaves: their money goes back to their wallet and they are taken off the order. The host cannot leave (they cancel instead). */
/** @param {import('./types.d.ts').DB} d @param {import('./types.d.ts').Actor} actor */
export function leave(d, actor, code, now) {
  const g = open(d, code, actor, now); needOpen(g); const m = needMember(g, actor); if (m.host) throw conflict('The host cancels the group order instead of leaving it.');
  const have = funded(g, m.uid), notes = []; if (have > 0) { WL.credit(d, actor.sub, 'refund', have, 'GP-' + g.code, 'Returned from ' + g.pot.name + ': you left the group', now); g.pot.funds[m.uid] = 0; }
  g.members = g.members.filter(x => x.uid !== m.uid); note(g, g.host, `${m.name} left the group order.` + (have > 0 ? ` Their ${naira(have)} went back to them.` : ''), notes, 'Group wallet'); return { g, notes, left: true };
}
/* Called when the order is placed. Every member's share must already be in the pot. The pot then pays the order; anything a member put in above their share goes back to them. */
export function settle(d, actor, code, order, now, via) {
  const g = open(d, code, actor, now); needOpen(g); needHost(g, actor); const notes = [], share = sharesOf(g, order), tipPart = order.tip || 0;
  if (g.split !== 'host') {
    if (via !== 'group') throw conflict('Pay this group order from the group wallet: each person adds their share, then place the order.');
    const short = share.filter(x => x.a > 0 && funded(g, x.uid) < x.a); if (short.length) throw conflict(short.map(x => `${x.n} still needs to add ${naira(subM(x.a, funded(g, x.uid)))}`).join('. ') + ' to ' + g.pot.name + '.');
    const parts = [], back = [];
    for (const x of share) { const put = funded(g, x.uid), use = Math.min(put, x.a), extra = subM(put, use); if (use > 0) parts.push({ uid: x.uid, n: x.n, amt: use }); if (extra > 0) { WL.credit(d, x.uid, 'refund', extra, 'GP-' + g.code, 'Extra returned from ' + g.pot.name, now); back.push({ n: x.n, amt: extra }); if (x.uid !== g.host) notes.push({ userId: x.uid, title: 'Group wallet', body: naira(extra) + ' extra went back to your wallet.' }); } g.pot.funds[x.uid] = 0; }
    g.pot.refunded = back; order.payGroup = { code, name: g.pot.name, parts }; order.pay = { ...order.pay, via: 'group' };
    if (tipPart > 0) { WL.debit(d, actor.sub, tipPart, order.id, 'Tip on ' + order.id + ' (paid by the host)', now); order.payGroup.tip = tipPart; order.payGroup.tipBy = g.host; }
  }
  order.group = { code, split: g.split, share: share.map(x => ({ n: x.n, a: x.a })), ...(g.split !== 'host' ? { pot: g.pot.name } : {}) };
  g.status = 'placed'; g.orderId = order.id; for (const m of g.members.filter(x => !x.host)) note(g, m.uid, `The order was placed. Your share is ${naira((order.group.share.find(s => s.n === m.name) || {}).a || 0)}.`, notes);
  return { notes };
}
/* Groups left open past their time give every member their money back. Run from the periodic sweep. */
/** @param {import('./types.d.ts').DB} d */
export function sweep(d, now) { let n = 0; for (const g of d.groups || []) if (g.status === 'open' && now - g.ts > KEEP_MS) { g.status = 'expired'; if (g.pot) refundAll(d, g, now, 'The group order expired.'); n++; } return n; }
/* Money still held in group wallets, so the books can show it. */
export const heldTotal = d => (d.groups || []).filter(g => g.status === 'open').reduce((t, g) => addM(t, potSum(g)), 0);
