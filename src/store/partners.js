import { sha256 } from '../core/sha256';
import { mirror } from '../core/live';
import { uid, isoDay, addDays, DAYS, serviceTs, naira, setDisplay, VAT } from '../core/format';
import { MIN, S, T, nutOk, pw, set, sub } from './core';
import { LABEL, admLog, by, cartTotals, cateringOf, cur, ev, logMsg, patchBooking, patchCat, patchOrder, pushN } from './selectors';
import { req, srvHooks, srvOn, srvTM, tokenOf } from './server';
import { A } from './actions';
import { DENY, adminRole, allow, approversFor, gate, hasPerm, raw } from './gov';
import { hours, pdocs } from './seed';



/* ================= partners: suppliers, creators and franchises =================
   These run in the admin console. Partners do not have their own phone apps; the admin keeps their records, checks their documents,
   sets their terms, tracks what they earn and records what is paid to them. Payments here are records of transfers made elsewhere. */
const PDOCS = { supplier: ['CAC registration', 'Food-handling certificate', 'Cold-chain inspection'], creator: ['Photo ID', 'Channel proof', 'Tax ID'], franchise: ['Franchise agreement', 'CAC registration', 'Brand standards sign-off'], fleet: ['CAC registration', 'Fleet list and vehicle details', 'Company insurance'] };
const patchPart = (s, id, fn) => ({ ...s, partners: { ...s.partners, list: s.partners.list.map(p => (p.id === id ? fn(p) : p)) } });
const partnerSales = (s, p) => {
  if (p.type === 'creator') { const done = o => ['delivered'].includes(o.status), ords = s.orders.filter(o => o.promo === p.code && done(o)), cons = [...s.bookings, ...(s.caterings || [])].filter(c => c.discounts && c.discounts.code && c.discounts.code.code === p.code && c.status === 'completed'); const uses = ords.length + cons.length; return { uses, sales: ords.reduce((t, o) => t + o.sub - (o.restDisc || 0), 0) + cons.reduce((t, c) => t + c.price.total, 0), pct: p.terms.commissionPct || 0 }; }
  if (p.type === 'franchise') { const ids = p.outlets || [], ords = s.orders.filter(o => o.kind !== 'chef' && ids.includes(o.rest) && o.status === 'delivered'); return { uses: ords.length, sales: ords.reduce((t, o) => t + o.sub - (o.restDisc || 0), 0), pct: p.terms.royaltyPct || 0 }; }
  return { uses: 0, sales: 0, pct: 0 };
};
const myPartner = s => (s.partners.list.find(p => p.email.toLowerCase() === (s.session.email || '').toLowerCase()) || null);
const partnerMoney = (s, p) => { const x = partnerSales(s, p), accrued = Math.round(x.sales * x.pct / 100), mine = s.partners.payouts.filter(y => y.partner === p.id), paid = mine.filter(y => (y.status || 'settled') === 'settled').reduce((t, y) => t + y.amount, 0), inFlight = mine.filter(y => ['approved', 'submitted'].includes(y.status)).reduce((t, y) => t + y.amount, 0); return { ...x, accrued, paid, inFlight, due: accrued - paid - inFlight }; };
const partRaw = {
  terms: (id, terms) => { set(s => admLog(patchPart(s, id, p => ({ ...p, terms: { ...p.terms, ...terms }, ...(p.type === 'creator' ? {} : {}) })), 'Partner terms changed', id, JSON.stringify(terms))); set(s => { const p = s.partners.list.find(x => x.id === id); return p && p.type === 'creator' && terms.discountPct ? { ...s, admin: { ...s.admin, promos: s.admin.promos.map(x => (x.code === p.code ? { ...x, value: terms.discountPct, desc: `${terms.discountPct}% off, from ${p.name}` } : x)) } } : s; }); return { ok: true }; },
  payout: (id, amount, note) => { set(s => admLog({ ...s, partners: { ...s.partners, requests: (s.partners.requests || []).map(r => (r.partner === id && r.status === 'open' ? { ...r, status: 'paid' } : r)), payouts: [{ id: 'PP-' + Date.now().toString(36).toUpperCase(), partner: id, amount, ts: Date.now(), by: s.session.email, note: note || '', status: 'approved', log: [{ ts: Date.now(), s: 'approved', by: s.session.email }] }, ...s.partners.payouts] } }, 'Partner payout approved', id, naira(amount) + (note ? ' · ' + note : ''))); return { ok: true }; },
};

/* Exception centre: ownership, snoozing and notes on live problems. The problems themselves are computed from the data. */
const excSet = (key, fn, action, detail) => set(s => admLog({ ...s, admin: { ...s.admin, exc: { ...(s.admin.exc || {}), [key]: fn((s.admin.exc || {})[key] || { notes: [] }) } } }, action, key, detail));

/* ---- kitchen tools: prep time, out of stock, pause, quick meal info ---- */
const gcode = () => 'FV' + Math.random().toString(36).slice(2, 6).toUpperCase();

/* ---- group orders ---- */
/* Custom amounts: the host asks each friend for a share, a friend accepts or names their own amount, and the host is told. Friends join on the host's phone in this build, so a friend's reply is made from the same phone ("respond as"). */
const gLines = g => { const L = []; g.mem.forEach(m => m.lines.forEach(l => { const x = L.find(y => y.id === l.id); x ? (x.q += l.q) : L.push({ key: l.id + '||', id: l.id, q: l.q, extras: [], spice: 'Medium', note: '' }); })); return L; };
const gTotal = (s, g) => cartTotals({ ...s, cart: { rest: g.rest, promo: null, lines: gLines(g) } }).total;
const groupFigures = (g, total) => { const others = g.mem.filter(m => !m.host), sum = others.reduce((x, m) => x + ((m.pledge && m.pledge.amt) || 0), 0); return { sum, host: Math.max(0, total - sum), over: Math.max(0, sum - total), pending: others.filter(m => !m.pledge || m.pledge.state !== 'accepted') }; };
/* What each person owes on a bill of this size (tip excluded). Same rules the server uses. Returns { share:[{n,a}] } or { error }. */
const gShares = (s, g, total) => { const per = g.mem.map(m => ({ n: m.n, sub: m.lines.reduce((x, l) => x + ((s.menu.find(d => d.id === l.id) || {}).price || 0) * l.q, 0) })), all = per.reduce((x, p) => x + p.sub, 0) || 1;
  if (g.split === 'custom') { const f = groupFigures(g, total); if (f.pending.length) return { error: 'Waiting on ' + f.pending.map(m => m.n).join(', ') + ' to agree an amount.' }; if (f.over) return { error: 'Friends have pledged ' + naira(f.over) + ' more than the bill. Lower someone\'s amount.' }; return { share: g.mem.map(m => ({ n: m.n, a: m.host ? f.host : m.pledge.amt })) }; }
  const share = per.map((p, i) => ({ n: p.n, a: g.split === 'host' ? (i === 0 ? total : 0) : g.split === 'equal' ? Math.floor(total / per.length) : Math.floor(total * p.sub / all) })), left = total - share.reduce((x, y) => x + y.a, 0), hi = Math.max(0, g.mem.findIndex(m => m.host)); if (share[hi]) share[hi].a += left; return { share }; };
const gSub = ls => (ls || []).reduce((x, l) => x + (((S.menu.find(d => d.id === l.id) || {}).price || 0) * l.q), 0);
const gAmt = v => { const n = Math.round(Number(String(v).replace(/[^0-9.]/g, ''))); return Number.isFinite(n) ? n : NaN; };
const gSay = (s, text, to) => { const g = s.group; return { ...s, group: { ...g, feed: [{ ts: Date.now(), to: to || 'host', text }, ...(g.feed || [])].slice(0, 20) } }; };
const gHostNote = (s, text) => pushN(gSay(s, text), 'customer', { title: 'Group order', body: text, icon: 'users', screen: 'group' });
const gMem = (n, f) => set(s => ({ ...s, group: { ...s.group, mem: s.group.mem.map(m => (m.n === n ? f(m) : m)) } }));
/* Server-backed group orders: friends join from their own phones with the code. The host's phone keeps the same screen; the server holds the truth. */
const sgOn = () => !!(srvOn() && tokenOf('customer'));
const gMap = v => ({ code: v.code, rest: v.rest, split: v.split, server: true, amHost: v.host, status: v.status, total: v.total, orderId: v.orderId,
  pot: v.pot || null, myShare: v.myShare || 0, mem: v.members.map(m => ({ priv: !!m.priv, ready: !!m.ready,  n: m.host && m.you ? m.n + ' (you)' : m.n, uid: m.uid, host: m.host, you: m.you, lines: m.lines, pledge: m.pledge, funded: m.funded || 0 })),
  feed: v.feed.map(f => ({ ts: f.ts, to: f.me ? 'me' : 'host', text: f.text })) });
const gSet = v => set(s => (s.group && s.group.code !== v.code && s.group.server ? s : { ...s, group: gMap(v) }));
const gPost = (path, body) => req('POST', '/groups/' + S.group.code + path, body, 'customer').then(gSet).catch(e => { srvHooks.error(e.message); A.group.sync(); });
const gUid = name => ((S.group.mem.find(m => m.n === name) || {}).uid);


/* ---------- admin: messaging a user, replies, urgent alerts ---------- */
const DM_CATS = ['Help with an order or booking', 'Documents or account', 'Safety', 'Payment question'];


const defaultPref = email => ({ push: true, email: true, sms: false, mail: email, phone: '', quiet: false });
const alertPref = (s, email) => ({ ...defaultPref(email), ...((s.admin.alertPrefs || {})[email] || {}) });
const outbox = (s, kind, text) => {
  const rows = []; (s.admin.team || []).forEach(m => { const p = alertPref(s, m.email), at = Date.now();
    if (p.push) rows.push({ id: uid('AL'), ts: at, to: m.name, channel: 'Phone push', kind, text });
    if (p.email && p.mail) rows.push({ id: uid('AL'), ts: at, to: p.mail, channel: 'Email', kind, text });
    if (p.sms && p.phone) rows.push({ id: uid('AL'), ts: at, to: p.phone, channel: 'SMS', kind, text }); });
  return { ...s, admin: { ...s.admin, outbox: [...rows, ...(s.admin.outbox || [])].slice(0, 100) } };
};
function browserNotify(kind, text) { try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) new Notification('FoodVerse: ' + kind, { body: text }); } catch (e) { /* not available */ } }
/* what counts as urgent: a new open dispute, a chargeback, a food-safety incident, an emergency-access session */
const urgentKeys = s => { const o = {}; [...(s.bookings || []), ...(s.caterings || [])].forEach(c => { if (c.dispute && !c.dispute.state) o['d:' + c.id] = ['New dispute', c.id + ': ' + (c.dispute.reason || 'opened')]; }); (s.admin.chargebacks || []).forEach(c => { if (c.state === 'open') o['c:' + c.id] = ['Chargeback opened', c.id + ' · ' + c.ref]; }); (s.admin.incidents || []).forEach(i => { if (i.status === 'open' && i.severity !== 'low') o['i:' + i.id] = ['Food-safety incident', i.id + ' · ' + i.kind]; }); if (s.admin.glass && s.admin.glass.until > Date.now()) o['g:' + s.admin.glass.until] = ['Emergency access opened', s.admin.glass.by]; return o; };
function detectUrgent(prev, next) { if (!next.admin || !prev.admin) return next; const a = urgentKeys(prev), b = urgentKeys(next); let n = next; Object.keys(b).forEach(k => { if (!a[k]) { n = outbox(n, b[k][0], b[k][1]); browserNotify(b[k][0], b[k][1]); } }); return n; }


/* ---------- team chat, calls and push between admins ---------- */
const teamNameOf = (s, email) => ((s.admin.team || []).find(m => m.email === email) || {}).name || email;
const chatAllowed = s => { if (s.session.role !== 'admin') return false; const a = s.accounts.find(x => x.email === s.session.email); return hasPerm(a && a.adminRole, '*') || !!(s.admin.chatAccess || {})[s.session.email]; };
const chRecipients = (s, ch, from) => { const all = (s.admin.team || []).map(m => m.email); if (ch === 'all') return all.filter(e => e !== from); if (ch.startsWith('dm:')) return ch.slice(3).split('|').filter(e => e !== from); const g = (s.admin.chatGroups || []).find(x => 'g:' + x.id === ch); return g ? g.members.filter(e => e !== from) : []; };
const chatChannels = (s, me) => [{ id: 'all', name: 'Everyone', sub: 'All admins' }, ...(s.admin.team || []).filter(m => m.email !== me).map(m => ({ id: 'dm:' + [me, m.email].sort().join('|'), name: m.name, sub: 'Direct message' })), ...(s.admin.chatGroups || []).filter(g => g.members.includes(me)).map(g => ({ id: 'g:' + g.id, name: g.name, sub: g.members.length + ' admins' }))];
function pushRows(s, emails, kind, text) { const at = Date.now(), rows = []; emails.forEach(e => { const p = alertPref(s, e), m = (s.admin.team || []).find(x => x.email === e); if (p.push) rows.push({ id: uid('AL'), ts: at, to: m ? m.name : e, channel: 'Phone push', kind, text }); if (p.email && p.mail) rows.push({ id: uid('AL'), ts: at, to: p.mail, channel: 'Email', kind, text }); if (p.sms && p.phone) rows.push({ id: uid('AL'), ts: at, to: p.phone, channel: 'SMS', kind, text }); }); return { ...s, admin: { ...s.admin, outbox: [...rows, ...(s.admin.outbox || [])].slice(0, 100) } }; }
function chatSystem(email, text, push) { set(s => { let n = { ...s, admin: { ...s.admin, chat: [...(s.admin.chat || []), { id: uid('CH'), ts: Date.now(), ch: 'dm:' + ['system', email].sort().join('|'), to: email, by: 'FoodVerse', text, sys: true }].slice(-800) } }; if (push) n = pushRows(n, [email], 'Team notice', text); return n; }); }
/* a call is a link to a Jitsi Meet room. FoodVerse does not record, and the link hides the recording and livestream buttons. */
const CALL_BTNS = ['microphone', 'camera', 'desktop', 'chat', 'raisehand', 'tileview', 'participants-pane', 'hangup'];
const callUrl = room => `https://meet.jit.si/${room}#config.prejoinConfig.enabled=true&config.disableDeepLinking=true&config.toolbarButtons=${encodeURIComponent(JSON.stringify(CALL_BTNS))}`;

/* ---------- judgement log: other admins rate how a decision was handled ---------- */
const JUDGE_VERDICTS = { good: 'Handled well', mixed: 'Mixed', bad: 'Handled poorly', follow: 'Needs follow-up' };

/* ---- support desk: tickets from the Help screens, worked by support agents, overseen by leads and super admins ---- */
const DESK_TEMPLATES = [
  ['Asking for details', 'Thanks for getting in touch. To look into this I need a little more detail: the order or booking number, and a photo if you have one. Please reply here and I will pick it up straight away.'],
  ['Looking into it', 'I have your request and I am checking it now. I will update you here as soon as I know more, and no later than tomorrow.'],
  ['Refund on its way', 'I have approved a refund for this. It goes back to your original payment method, usually within a few working days depending on your bank.'],
  ['Safety: first steps', 'Your safety comes first. If you feel unwell, please contact a doctor or call 112 now. Please keep the packaging and any leftover food, and do not eat it. We have opened a safety case and a senior team member will contact you.'],
  ['Sorry, fixed', 'I am sorry for the trouble. This is now fixed on our side. If you still see the problem, reply here and I will look again.'],
];
const tkSet = (id, fn) => set(s => ({ ...s, admin: { ...s.admin, tickets: (s.admin.tickets || []).map(t => t.id === id ? fn(t) : t) } }));
export function install_partners_0() {
A.part = {
  uploadDoc: (id, docId, file) => set(s => patchPart(s, id, p => ({ ...p, docs: p.docs.map(d => (d.id === docId ? { ...d, file, status: 'review', reason: undefined, uploadedAt: Date.now() } : d)) }))),
  add: ({ type, name, email, contact, categories, code, outlets, terms }) => {
    if (!allow('approve')) return DENY; if (!PDOCS[type]) return { error: 'Choose a partner type.' };
    if (String(name || '').trim().length < 3) return { error: 'Enter the partner\'s name.' }; if (!/^\S+@\S+\.\S+$/.test(email || '')) return { error: 'Enter a valid email.' };
    if (S.partners.list.some(p => p.email.toLowerCase() === email.trim().toLowerCase())) return { error: 'A partner with that email already exists.' };
    let cd = null; if (type === 'creator') { cd = String(code || '').trim().toUpperCase(); if (!/^[A-Z0-9]{4,14}$/.test(cd)) return { error: 'Referral code: 4 to 14 letters or numbers.' }; if (S.admin.promos.some(p => p.code === cd) || S.partners.list.some(p => p.code === cd)) return { error: 'That code is already in use.' }; }
    if (type === 'fleet' && !/^[A-Z]{3,4}$/.test(String(code || '').trim().toUpperCase())) return { error: 'Fleet code: 3 or 4 letters. It starts every rider ID.' };
    if (type === 'fleet' && S.partners.list.some(p => p.type === 'fleet' && p.code === String(code).trim().toUpperCase())) return { error: 'That fleet code is already used.' };
    if (type === 'fleet') cd = String(code).trim().toUpperCase();
    if (type === 'franchise' && !(outlets || []).length) return { error: 'Pick at least one outlet.' };
    const id = 'PT-' + type[0].toUpperCase() + Date.now().toString(36).toUpperCase().slice(-4);
    set(s => admLog({ ...s, partners: { ...s.partners, list: [{ id, type, name: name.trim(), email: email.trim(), contact: contact || '', categories: categories || [], code: cd, ...(type === 'fleet' ? { riders: [] } : {}), outlets: outlets || [], terms: { commissionPct: 3, discountPct: 10, royaltyPct: 4, payDays: 7, ...(terms || {}) }, status: 'pending', createdAt: Date.now(), docs: pdocs(PDOCS[type]) }, ...s.partners.list] } }, 'Partner added', name.trim(), type));
    return { ok: true, id };
  },
  verifyDoc: (id, docId, status, reason) => { if (!allow('verify')) return DENY; if (status === 'rejected' && !String(reason || '').trim()) return { error: 'Say why it is rejected.' }; set(s => admLog(patchPart(s, id, p => ({ ...p, docs: p.docs.map(d => (d.id === docId ? { ...d, status, reason: status === 'rejected' ? reason : undefined, checkedAt: Date.now() } : d)) })), status === 'verified' ? 'Partner document verified' : 'Partner document rejected', id, docId)); return { ok: true }; },
  decide: (id, action, reason) => {
    const p = S.partners.list.find(x => x.id === id); if (!p) return { error: 'Not found.' };
    if (action === 'approve' || action === 'reject') { if (!allow('approve')) return DENY; if (p.status !== 'pending') return { error: 'Already decided.' }; }
    else if (!allow('suspend')) return DENY;
    if (['reject', 'suspend'].includes(action) && !String(reason || '').trim()) return { error: 'A reason is required.' };
    if (action === 'approve' && p.docs.some(d => d.status !== 'verified')) return { error: 'Verify every document first.' };
    if (action === 'suspend' && p.status !== 'active') return { error: 'Only an active partner can be suspended.' }; if (action === 'restore' && p.status !== 'suspended') return { error: 'This partner is not suspended.' };
    const status = { approve: 'active', reject: 'rejected', suspend: 'suspended', restore: 'active' }[action];
    set(s => { let n = patchPart(s, id, x => ({ ...x, status, reason: reason || undefined, decidedAt: Date.now(), decidedBy: s.session.email }));
      if (action === 'approve' && !n.accounts.some(a => a.email === p.email.toLowerCase())) n = { ...n, accounts: [...n.accounts, { email: p.email.toLowerCase(), role: 'partner', name: p.name, pw: pw(uid('x', 12)), setup: true }] };
      if (p.type === 'creator') { const has = n.admin.promos.some(x => x.code === p.code); n = { ...n, admin: { ...n.admin, promos: action === 'approve' && !has ? [...n.admin.promos, { code: p.code, desc: `${p.terms.discountPct || 10}% off, from ${p.name}`, type: 'pct', value: p.terms.discountPct || 10, cap: 2000, min: 0, on: true, used: 0, scope: 'all' }] : n.admin.promos.map(x => (x.code === p.code ? { ...x, on: status === 'active' } : x)) } }; }
      return admLog(n, 'Partner ' + (action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : action === 'suspend' ? 'suspended' : 'restored'), p.name, reason || p.type); });
    if (p.type === 'franchise' && ['suspend', 'restore'].includes(action)) (p.outlets || []).forEach(rid => (action === 'suspend' ? raw.suspend('rest:' + rid, 'Franchise: ' + p.name, 'Franchise group suspended: ' + reason, 0) : raw.restore('rest:' + rid, 'Franchise: ' + p.name)));
    return { ok: true };
  },
  setTerms: (id, terms) => { if (!allow('*')) return DENY; const p = S.partners.list.find(x => x.id === id); if (!p) return { error: 'Not found.' }; for (const [k, v] of Object.entries(terms)) if (!(+v >= 0 && +v <= (k === 'payDays' ? 90 : 50))) return { error: 'That value is out of range.' }; return gate('partnerTerms', `Change ${p.name}: ${Object.entries(terms).map(([k, v]) => `${k} ${(p.terms || {})[k]} → ${v}`).join(', ')}`, { id, terms: Object.fromEntries(Object.entries(terms).map(([k, v]) => [k, +v])) }, 'fees'); },
  payout: (id, amount, note) => { if (!allow('payouts')) return DENY; const p = S.partners.list.find(x => x.id === id); if (!p || !['creator', 'franchise'].includes(p.type)) return { error: 'Only creators and franchises are paid this way.' }; const m = partnerMoney(S, p), amt = Math.round(+amount);
    if (p.status !== 'active') return { error: 'The partner is not active.' }; if (!(amt >= 1)) return { error: 'Enter an amount.' }; if (amt > m.due) return { error: `Only ${naira(m.due)} is due.` };
    const lim = S.admin.cfg.dualAbove == null ? 100000 : S.admin.cfg.dualAbove; if (lim > 0 && amt >= lim) return gate('partnerPayout', `Pay ${naira(amt)} to ${p.name}`, { id, amount: amt, note }, 'payouts'); return partRaw.payout(id, amt, note); },
  /* approved -> submitted (a provider or bank reference) -> settled (confirmed) or failed (with a reason). Only 'settled' counts as paid. */
  payoutStep: (pid, step, info) => {
    if (!allow('payouts')) return DENY; const y = S.partners.payouts.find(x => x.id === pid); if (!y) return { error: 'Not found.' };
    const cur = y.status || 'settled', next = { approved: ['submitted', 'failed'], submitted: ['settled', 'failed'], failed: ['approved'] }[cur] || [];
    if (!next.includes(step)) return { error: `A ${cur} payout cannot become ${step}.` };
    if (step === 'submitted' && String(info || '').trim().length < 4) return { error: 'Enter the bank or provider reference you sent it under.' };
    if (step === 'settled' && String(info || '').trim().length < 4) return { error: 'Enter the reference from the bank or provider confirmation.' };
    if (step === 'failed' && String(info || '').trim().length < 4) return { error: 'Say why it failed.' };
    if (step === 'settled' && y.submittedBy && y.submittedBy === S.session.email && approversFor(S, 'payouts').length) return { error: 'You submitted this. A different admin must confirm it settled.' };
    if (step === 'approved') { const p = S.partners.list.find(x => x.id === y.partner), m = p && partnerMoney(S, p); if (!p || y.amount > m.due) return { error: 'The amount is no longer due. Record a new payout instead.' }; }
    set(s => admLog({ ...s, partners: { ...s.partners, payouts: s.partners.payouts.map(x => (x.id === pid ? { ...x, status: step, ...(step === 'submitted' ? { ref: info.trim(), submittedBy: s.session.email } : step === 'settled' ? { settledRef: info.trim(), settledBy: s.session.email, settledAt: Date.now() } : step === 'failed' ? { failReason: info.trim() } : {}), log: [...(x.log || []), { ts: Date.now(), s: step, by: s.session.email, note: info || '' }] } : x)) } }, 'Payout ' + step, pid, String(info || '')));
    return { ok: true };
  },
  po: {
    create: ({ supplier, buyer, items, amount, lines }) => { if (!allow('approve')) return DENY; const p = S.partners.list.find(x => x.id === supplier); if (!p || p.type !== 'supplier' || p.status !== 'active') return { error: 'Pick an active supplier.' }; if (!/^(rest|chef):/.test(buyer || '')) return { error: 'Pick who is buying.' }; if (!String(items || '').trim()) return { error: 'List what is being ordered.' }; if (!(+amount >= 1000)) return { error: 'Enter the order value (₦1,000 or more).' };
      const id = 'PO-' + (1000 + S.partners.pos.length + 1 + Math.floor(Math.random() * 9)); set(s => admLog({ ...s, partners: { ...s.partners, pos: [{ id, supplier, buyer, items: items.trim(), amount: Math.round(+amount), status: 'requested', ts: Date.now(), ...(Array.isArray(lines) && lines.length ? { lines: lines.slice(0, 30).map(l => ({ k: String(l.k), q: +l.q })) } : {}), log: [{ ts: Date.now(), s: 'requested' }] }, ...s.partners.pos] } }, 'Purchase order recorded', id, naira(+amount))); return { ok: true, id }; },
    advance: (id, status, note) => { if (!allow('approve')) return DENY; const po = S.partners.pos.find(x => x.id === id); if (!po) return { error: 'Not found.' }; const next = { requested: ['confirmed', 'cancelled'], confirmed: ['delivered', 'cancelled'], delivered: ['paid', 'disputed'], disputed: ['paid', 'cancelled'] }[po.status] || []; if (!next.includes(status)) return { error: `A ${po.status} order cannot become ${status}.` }; if (['cancelled', 'disputed'].includes(status) && !String(note || '').trim()) return { error: 'A reason is required.' };
      set(s => admLog({ ...s, partners: { ...s.partners, pos: s.partners.pos.map(x => (x.id === id ? { ...x, status, log: [...x.log, { ts: Date.now(), s: status, note: note || '' }] } : x)) } }, 'Purchase order ' + status, id, note || '')); return { ok: true }; },
  },
};

/* Partner self-service. These act only on the signed-in partner's own records. */
A.partner = {
  requestPayout: amount => {
    const p = myPartner(S); if (!p || !['creator', 'franchise'].includes(p.type)) return { error: 'Not available.' }; if (p.status !== 'active') return { error: 'Your account is not active.' };
    const m = partnerMoney(S, p), amt = Math.round(+amount); if (!(amt >= 1)) return { error: 'Enter an amount.' }; if (amt > m.due) return { error: `Only ${naira(m.due)} is due.` };
    if ((S.partners.requests || []).some(r => r.partner === p.id && r.status === 'open')) return { error: 'You already have an open request.' };
    set(s => admLog({ ...s, partners: { ...s.partners, requests: [{ id: 'PR-' + Date.now().toString(36).toUpperCase(), partner: p.id, amount: amt, ts: Date.now(), status: 'open' }, ...(s.partners.requests || [])] } }, 'Payout requested by partner', p.name, naira(amt)));
    return { ok: true };
  },
  poStep: (id, status, note) => {
    const p = myPartner(S); if (!p || p.type !== 'supplier' || p.status !== 'active') return { error: 'Not available.' };
    const po = S.partners.pos.find(x => x.id === id && x.supplier === p.id); if (!po) return { error: 'Not found.' };
    const next = { requested: ['confirmed', 'cancelled'], confirmed: ['delivered', 'cancelled'] }[po.status] || []; if (!next.includes(status)) return { error: `A ${po.status} order cannot become ${status}.` };
    if (status === 'cancelled' && !String(note || '').trim()) return { error: 'Say why you are declining.' };
    set(s => admLog({ ...s, partners: { ...s.partners, pos: s.partners.pos.map(x => (x.id === id ? { ...x, status, log: [...x.log, { ts: Date.now(), s: status, note: note || '', by: 'supplier' }] } : x)) } }, 'Purchase order ' + status + ' by supplier', id, note || ''));
    return { ok: true };
  },
};
A.exc = {
  claim: (key, email) => {
    if (S.session.role !== 'admin') return DENY; if (email === null) return { error: 'To let go of a task, add a hand-over note.' };
    const me = S.session.email, to = email === undefined ? me : email; if (to !== me && !allow('*') && !allow('assign')) return { error: 'Only a super admin or support lead can assign work to someone else.' };
    excSet(key, x => ({ ...x, owner: to, ownerSince: Date.now(), assignedBy: to !== me ? me : null, history: [...(x.history || []), { ts: Date.now(), by: me, action: to === me ? 'Claimed' : 'Assigned to ' + to, text: '' }] }), to === me ? 'Exception claimed' : 'Exception assigned', to);
    if (to !== me) chatSystem(to, `${teamNameOf(S, me)} assigned you a task: ${key}. Open the Exception centre to see it.`, true); return { ok: true }; },
  release: (key, note) => {
    if (S.session.role !== 'admin') return DENY; const n = String(note || '').trim(), me = S.session.email;
    if (n.length < 15) return { error: 'Write a hand-over note (at least a sentence): what you did, what is left, and what the next person should avoid repeating.' };
    excSet(key, x => ({ ...x, owner: null, history: [...(x.history || []), { ts: Date.now(), by: me, action: 'Released', text: n }], notes: [...(x.notes || []), { ts: Date.now(), by: me, text: 'Hand-over: ' + n, handover: true }] }), 'Exception released with hand-over note', key, n);
    set(s => ({ ...s, admin: { ...s.admin, handoffs: [{ id: uid('HO'), ts: Date.now(), by: me, key, text: n }, ...(s.admin.handoffs || [])].slice(0, 300) } })); return { ok: true }; },
  escalate: key => { const x = ((S.admin.exc || {})[key]) || {}; if (x.escalatedAt && x.escalatedAt > (x.snoozedAt || 0)) return; const by = x.snoozedBy; excSet(key, y => ({ ...y, until: null, escalatedAt: Date.now(), history: [...(y.history || []), { ts: Date.now(), by: 'system', action: 'Woke up: it became more urgent while snoozed', text: '' }] }), 'Snoozed item escalated', key, by || ''); A.adm.urgent('Snoozed item became urgent', key + (by ? ' (snoozed by ' + by + ')' : '')); if (by) chatSystem(by, `A task you snoozed became urgent: ${key}.`, true); },
  snooze: (key, hours, reason, sev, overdue) => { if (S.session.role !== 'admin') return DENY; if (String(reason || '').trim().length < 5) return { error: 'Say why you are snoozing it.' }; if (!(hours > 0 && hours <= 168)) return { error: 'Snooze for up to 7 days.' }; excSet(key, x => ({ ...x, until: Date.now() + hours * 36e5, snoozeReason: reason.trim(), snoozedBy: S.session.email, snoozedAt: Date.now(), sevAtSnooze: sev || 'med', overdueAtSnooze: !!overdue, history: [...(x.history || []), { ts: Date.now(), by: S.session.email, action: 'Snoozed ' + hours + 'h', text: reason.trim() }], notes: [...(x.notes || []), { ts: Date.now(), by: S.session.email, text: `Snoozed ${hours}h: ${reason.trim()}` }] }), 'Exception snoozed', key, reason.trim()); return { ok: true }; },
  wake: key => { if (S.session.role !== 'admin') return DENY; excSet(key, x => ({ ...x, until: null }), 'Exception woken', key, ''); return { ok: true }; },
  note: (key, text) => { if (S.session.role !== 'admin') return DENY; if (!String(text || '').trim()) return { error: 'Write a note.' }; excSet(key, x => ({ ...x, notes: [...(x.notes || []), { ts: Date.now(), by: S.session.email, text: text.trim() }] }), 'Exception note', key, text.trim()); return { ok: true }; },
};
Object.assign(A, {
  updatePrep: (id, mins) => set(s => { const o = s.orders.find(x => x.id === id); if (!o || o.status !== 'prep' || !(mins > 0 && mins <= 180)) return s; let n = patchOrder(s, id, x => ({ ...x, readyAt: T() + mins * MIN, prepMins: mins, prepChanged: (x.prepChanged || 0) + 1 })); if (o.mine) n = pushN(n, 'customer', { title: 'Prep time updated', body: `${id} will be ready in about ${mins} min`, icon: 'clock', screen: 'tracking', params: { order: id } }); return n; }),
  itemOut: (id, idx) => { const o = S.orders.find(x => x.id === id); if (!o || !['new', 'prep'].includes(o.status) || !o.items[idx]) return { error: 'This order can no longer be changed.' }; const it = o.items[idx], amt = it.price * it.q, left = o.items.filter((_, i) => i !== idx);
    if (!left.length) { A.declineOrder(id, 'Out of stock'); set(s => ({ ...s, menu: s.menu.map(d => d.id === it.id ? { ...d, on: false } : d) })); return { ok: true, declined: true }; }
    set(s => { let n = patchOrder(s, id, x => ({ ...x, items: left, sub: Math.max(0, x.sub - amt), total: Math.max(0, x.total - amt), refund: (x.refund || 0) + amt, changes: [...(x.changes || []), { ts: T(), text: `${it.q}× ${it.name} removed: out of stock` }] })); n = { ...n, menu: n.menu.map(d => d.id === it.id ? { ...d, on: false } : d) };
      if (o.mine) n = pushN(n, 'customer', { title: 'An item is out of stock', body: `${it.q}× ${it.name} was removed from ${id}. ₦${amt.toLocaleString('en-NG')} is refunded.`, icon: 'alert', screen: 'tracking', params: { order: id } }); return n; });
    return { ok: true, refund: amt }; },
  pauseOrders: mins => set(s => ({ ...s, rest: { ...s.rest, pausedUntil: mins ? T() + mins * MIN : null } })),
  quickInfo: (id, v) => set(s => ({ ...s, menu: s.menu.map(d => d.id !== id ? d : (x => ({ ...x, ready: nutOk(x), nutConfirmedAt: Date.now() }))({ ...d, ...v })) })),
});
A.group = {
  start: rest => set(s => ({ ...s, group: (c => ({ code: c, name: s.user.name.split(' ')[0] + "'s group · " + c, pot: { name: s.user.name.split(' ')[0] + "'s group · " + c, funds: {}, tx: [] }, rest: rest || s.cart.rest || 'royal', split: 'equal', mem: [{ n: s.user.name.split(' ')[0] + ' (you)', host: true, lines: s.cart.lines.filter(l => !rest || s.cart.rest === rest).map(l => ({ id: l.id, q: l.q })) }] }))(gcode()) })),
  add: (name, dishId, offerAmt, isNew, qty = 1) => { qty = Math.floor(Number(qty)); if (!(qty >= 1 && qty <= 20)) return { error: 'Choose between 1 and 20 portions.' }; let nm = String(name || '').trim(); if (nm.length < 2) return { error: 'Enter your friend\'s name.' }; const d = S.menu.find(x => x.id === dishId && x.on); if (!d) return { error: 'Pick an available dish.' }; if (d.rest !== S.group.rest) return { error: 'Everyone orders from the same restaurant.' };
    if (isNew) { const base = nm; let k = 2; while (S.group.mem.some(x => x.n.replace(/ \(you\)$/, '').toLowerCase() === nm.toLowerCase())) nm = base + ' ' + k++; }
    set(s => { const g = s.group; const m = g.mem.find(x => x.n.toLowerCase() === nm.toLowerCase()); const mem = m ? g.mem.map(x => x === m ? { ...x, lines: x.lines.some(l => l.id === dishId) ? x.lines.map(l => l.id === dishId ? { ...l, q: Math.min(20, l.q + qty) } : l) : [...x.lines, { id: dishId, q: qty }] } : x) : [...g.mem, { n: nm, lines: [{ id: dishId, q: qty }] }]; return { ...s, group: { ...g, mem } }; }); if (offerAmt !== undefined && offerAmt !== '') { const r = A.group.offer(nm, offerAmt); if (r.error) return r; } else if (S.group.split === 'custom') { const t = gTotal(S, S.group), each = Math.max(100, Math.round(t / S.group.mem.length / 50) * 50); if (!(S.group.mem.find(x => x.n.toLowerCase() === nm.toLowerCase()) || {}).pledge) A.group.ask(S.group.mem.find(x => x.n.toLowerCase() === nm.toLowerCase()).n, each); } return { ok: true }; },
  /* change how many portions of a dish one person has; 0 removes it */
  setQty: (n, dishId, q) => { q = Math.floor(Number(q)); if (!(q >= 0 && q <= 20)) return { error: 'Choose between 0 and 20 portions.' }; const g = S.group; const m = g && g.mem.find(x => x.n === n); if (!m) return { error: 'Pick someone in the group.' };
    set(s => ({ ...s, group: { ...s.group, mem: s.group.mem.map(x => (x.n !== n ? x : { ...x, lines: q ? (x.lines.some(l => l.id === dishId) ? x.lines.map(l => (l.id === dishId ? { ...l, q } : l)) : [...x.lines, { id: dishId, q }]) : x.lines.filter(l => l.id !== dishId) })) } })); return { ok: true }; },
  /* a person can hide what they picked from the other friends. The host always sees it, because the host places the order. */
  setPrivate: (n, v) => { const g = S.group; if (!g || !g.mem.some(x => x.n === n)) return { error: 'Pick someone in the group.' }; set(s => ({ ...s, group: { ...s.group, mem: s.group.mem.map(x => (x.n === n ? { ...x, priv: !!v } : x)) } })); return { ok: true }; },
  remove: n => set(s => ({ ...s, group: { ...s.group, mem: s.group.mem.filter(m => m.host || m.n !== n) } })),
  setSplit: v => set(s => { const g = s.group; if (v !== 'custom') return { ...s, group: { ...g, split: v } }; const total = gTotal(s, g), others = g.mem.filter(m => !m.host), each = others.length ? Math.max(100, Math.round(total / g.mem.length / 50) * 50) : 0;
    let n = { ...s, group: { ...g, split: 'custom', mem: g.mem.map(m => (m.host || m.pledge ? m : { ...m, pledge: { amt: each, asked: each, state: 'asked' } })) } }; others.filter(m => !m.pledge).forEach(m => { n = gSay(n, `${g.mem.find(x => x.host).n.replace(' (you)', '')} asks you to chip in ${naira(each)} for the group order.`, m.n); }); return n; }),
  ask: (name, amount) => { const a = gAmt(amount); if (!(a >= 100)) return { error: 'Enter an amount of at least ₦100.' }; const g = S.group, m = g.mem.find(x => x.n === name); if (!m || m.host) return { error: 'Pick a friend.' }; if (a > gTotal(S, g)) return { error: 'That is more than the whole bill.' };
    set(s => gSay(s, `You are asked to chip in ${naira(a)} for the group order.`, name)), gMem(name, x => ({ ...x, pledge: { amt: a, asked: a, state: 'asked' } })); return { ok: true }; },
  respond: (name, choice) => { const g = S.group, m = g.mem.find(x => x.n === name); if (!m || !m.pledge) return { error: 'Nothing was asked of ' + name + ' yet.' }; const asked = m.pledge.asked, a = choice === 'accept' ? asked : gAmt(choice);
    if (!(a >= 100)) return { error: 'Enter an amount of at least ₦100.' }; if (a > gTotal(S, g)) return { error: 'That is more than the whole bill.' };
    if (a === asked) { set(s => gHostNote(s, `${name} accepted ${naira(a)}.`)); gMem(name, x => ({ ...x, pledge: { ...x.pledge, amt: a, state: 'accepted' } })); return { ok: true, same: true }; }
    set(s => gHostNote(s, `${name} can pay ${naira(a)} instead of ${naira(asked)}${a > asked ? ' (more)' : ' (less)'}. Accept it or ask for a different amount.`)); gMem(name, x => ({ ...x, pledge: { ...x.pledge, amt: a, state: 'countered' } })); return { ok: true }; },
  decide: (name, ok, amount) => { const g = S.group, m = g.mem.find(x => x.n === name); if (!m || !m.pledge) return { error: 'Nothing to decide.' };
    if (ok) { gMem(name, x => ({ ...x, pledge: { ...x.pledge, state: 'accepted' } })); set(s => gSay(s, `${naira(m.pledge.amt)} is fine. You are all set.`, name)); return { ok: true }; }
    return A.group.ask(name, amount); },
  offer: (name, amount) => { const a = gAmt(amount); if (!(a >= 100)) return { error: 'Enter an amount of at least ₦100.' }; const g = S.group, m = g.mem.find(x => x.n === name); if (!m) return { error: 'Pick a friend.' }; if (a > gTotal(S, g)) return { error: 'That is more than the whole bill.' };
    set(s => gHostNote({ ...s, group: { ...s.group, split: 'custom' } }, `${name} can contribute ${naira(a)}. Accept it or ask for a different amount.`)); gMem(name, x => ({ ...x, pledge: { amt: a, asked: null, state: 'countered' } })); return { ok: true }; },
  cancel: () => set(s => ({ ...s, group: null })),
  checkout: () => { const g = S.group; if (!g) return { error: 'No group order.' }; const all = {}; g.mem.forEach(m => m.lines.forEach(l => { all[l.id] = (all[l.id] || 0) + l.q; })); const ids = Object.keys(all).filter(id => S.menu.find(d => d.id === id && d.on)); if (!ids.length) return { error: 'Add at least one dish.' };
    const lines = ids.map(id => ({ key: id + '||', id, q: all[id], extras: [], spice: 'Medium', note: '' }));
    const t = cartTotals({ ...S, cart: { rest: g.rest, promo: null, lines } });
    const sh = gShares(S, g, t.total); if (sh.error) return sh; const share = sh.share, pot = g.split !== 'host' && !g.server;
    if (pot) { const short = share.filter(x => x.a > 0 && ((g.pot && g.pot.funds[x.n]) || 0) < x.a); if (short.length) return { error: short.map(x => x.n.replace(' (you)', '') + ' still needs to add ' + naira(x.a - ((g.pot && g.pot.funds[x.n]) || 0))).join('. ') + ' to ' + ((g.pot && g.pot.name) || 'the group wallet') + '.' }; }
    set(s => ({ ...s, cart: { rest: g.rest, promo: null, lines }, ui: { ...s.ui, groupPending: { split: g.split, code: g.code, share, ...(g.server ? { server: true, ...(g.split !== 'host' ? { pot: g.pot ? g.pot.name : true } : {}) } : (pot ? { pot: g.pot.name } : {})) } } })); return { ok: true }; },
};
{ const L = { ...A.group }, srvG = () => S.group && S.group.server;
  A.group.start = rest => { const r = L.start(rest); if (sgOn()) { const g = S.group; req('POST', '/groups', { rest: g.rest, lines: g.mem[0].lines.map(l => ({ id: l.id, q: l.q })), sub: gSub(g.mem[0].lines), total: gTotal(S, g) }, 'customer').then(v => set(s => (s.group && !s.group.server ? { ...s, group: gMap(v) } : s))).catch(e => srvHooks.error(e.message)); } return r; };
  A.group.join = (code, offer) => { if (!sgOn()) return Promise.resolve({ error: 'Connect to the live server to join a group order from your own phone.' }); const c = String(code || '').trim().toUpperCase(); if (!/^FV[A-Z0-9]{3,6}$/.test(c)) return Promise.resolve({ error: 'That code does not look right. It starts with FV.' });
    const a = String(offer == null ? '' : offer).trim(); return req('POST', '/groups/' + c + '/join', { lines: [], sub: 0, ...(a ? { offer: a } : {}) }, 'customer').then(v => { set(s => ({ ...s, group: gMap(v) })); return { ok: true }; }).catch(e => ({ error: e.message })); };
  A.group.sync = async () => { const g = S.group; if (!g || !g.server || !sgOn()) return; try { gSet(await req('GET', '/groups/' + g.code, null, 'customer')); } catch (e) { if (/not found|not in this/i.test(e.message)) set(s => ({ ...s, group: null })); } };
  A.group.setLines = lines => (srvG() ? (gPost('/lines', { lines: lines.filter(l => l.q > 0).map(l => ({ id: l.id, q: l.q })), sub: gSub(lines.filter(l => l.q > 0)) }), { ok: true }) : { error: 'Not a shared group order.' });
  { const lp = A.group.setPrivate; A.group.setPrivate = (n, v) => { if (!srvG()) return lp(n, v); const me = S.group.mem.find(m => m.you); gPost('/lines', { lines: (me ? me.lines : []).map(l => ({ id: l.id, q: l.q })), sub: gSub(me ? me.lines : []), priv: !!v }); return { ok: true }; }; }
  A.group.setSplit = v => (srvG() ? (gPost('/split', { split: v, total: gTotal(S, S.group) }), { ok: true }) : L.setSplit(v));
  A.group.ask = (name, amount) => { if (!srvG()) return L.ask(name, amount); const a = gAmt(amount); if (!(a >= 100)) return { error: 'Enter an amount of at least ₦100.' }; const u = gUid(name); if (!u) return { error: 'Pick a friend.' }; gPost('/ask', { uid: u, amount: a }); return { ok: true }; };
  A.group.decide = (name, ok, amount) => { if (!srvG()) return L.decide(name, ok, amount); const u = gUid(name); if (!u) return { error: 'Nothing to decide.' }; if (!ok && !(gAmt(amount) >= 100)) return { error: 'Enter an amount of at least ₦100.' }; gPost('/decide', { uid: u, ok: !!ok, amount: gAmt(amount) }); return { ok: true }; };
  A.group.respond = (name, choice) => { if (!srvG()) return L.respond(name, choice); if (choice !== 'accept' && !(gAmt(choice) >= 100)) return { error: 'Enter an amount of at least ₦100.' }; gPost('/respond', { choice: choice === 'accept' ? 'accept' : gAmt(choice) }); return { ok: true }; };
  A.group.cancel = () => { const g = S.group; if (g && g.server && sgOn()) req('POST', '/groups/' + g.code + (g.amHost ? '/cancel' : '/leave'), {}, 'customer').catch(() => {}); return L.cancel(); }; }

/* ---- evidence photos for chef and caterer jobs (kept in the contract's tamper-evident log) ---- */
A.evidence = {
  add: (kind, id, { stage, note = '', photo, video, by }) => {
    const b = kind === 'catering' ? cateringOf(S, id) : S.bookings.find(x => x.id === id);
    if (!b) return { error: 'Job not found.' };
    if (['completed', 'cancelled', 'declined', 'expired'].includes(b.status)) return { error: 'This job is closed. Evidence can no longer be added.' };
    if (video) { if (!/^data:video\//.test(video)) return { error: 'That is not a video.' }; if (video.length > 8 * 1024 * 1024) return { error: 'That clip is too big. Keep it to about 20 seconds.' }; if ((b.evidence || []).filter(x => x.video).length >= 4) return { error: 'The limit is 4 video clips per job in this demo.' }; }
    else if (!photo || !/^data:image\//.test(photo)) return { error: 'Choose a photo first.' };
    if ((b.evidence || []).length >= 14) return { error: 'The limit is 14 photos per job in this demo.' };
    const sha = sha256(video || photo), e = { id: 'EV-' + sha.slice(0, 6), stage, note: String(note).trim().slice(0, 200), ...(video ? { video, kind: 'video' } : { photo }), by, ts: Date.now(), sha };
    const patch = kind === 'catering' ? patchCat : patchBooking;
    set(s => { let n = patch(s, id, x => ({ ...ev(x, 'EVIDENCE', by, { stage, sha: sha.slice(0, 16), note: e.note, ...(video ? { video: true } : {}) }), evidence: [...(x.evidence || []), e] }));
      if (by === 'customer') { const who = kind === 'catering' ? b.catererId : b.chefId; n = pushN(n, kind === 'catering' ? 'restaurant' : 'chef', { title: video ? 'Customer added a video' : 'Customer added a photo', body: `${id} · ${stage}`, icon: 'camera' }); }
      return n; });
    return { ok: true, id: e.id };
  },
};

A.alertPrefs = (role, patch) => set(s => ({ ...s, alertPrefs: { ...(s.alertPrefs || {}), [role]: { ...((s.alertPrefs || {})[role] || {}), ...patch } } }));
A.adm.messageUser = ({ role, label, category, text, reply = true }) => {
  if (!allow('warn')) return DENY;
  if (!DM_CATS.includes(category)) return { error: 'Pick why you are writing.' };
  if (String(text || '').trim().length < 10) return { error: 'Write at least a sentence.' };
  const recent = (S.admin.msgs || []).filter(m => m.dir === 'out' && m.role === role && m.kind === 'direct' && Date.now() - m.ts < 864e5).length;
  if (recent >= 3) return { error: 'This person has already had 3 direct messages today. Wait, or use a case note.' };
  set(s => admLog(logMsg(pushN(s, role, { title: 'Message from FoodVerse support', body: text.trim(), icon: 'msg', thread: reply ? 'D:' + role : undefined, noReply: !reply }), { dir: 'out', thread: 'D:' + role + (reply ? '' : ':n'), role, label, ref: '', by: s.session.email, kind: 'direct', category, text: text.trim(), noReply: !reply }), 'Direct message sent', label, category + ': ' + text.trim()));
  return { ok: true };
};
A.adm.reply = (thread, role, label, text) => { if (!allow('warn')) return DENY; if (/:n$/.test(thread)) return { error: 'This was a notice-only message. Send a new message that allows replies.' }; if (!String(text || '').trim()) return { error: 'Write a reply.' }; set(s => admLog(logMsg(pushN(s, role, { title: 'Reply from FoodVerse support', body: text.trim(), icon: 'msg', thread }), { dir: 'out', thread, role, label, ref: '', by: s.session.email, kind: 'reply', text: text.trim() }), 'Reply sent', label, text.trim())); return { ok: true }; };
A.adm.msgSeen = thread => set(s => ({ ...s, admin: { ...s.admin, msgs: (s.admin.msgs || []).map(m => m.thread === thread && m.dir === 'in' ? { ...m, seen: true } : m) } }));
/* a person replies to a message from FoodVerse */
A.replySupport = (role, thread, text, label) => { if (/^T:/.test(thread)) tkSet(thread.slice(2), t => ({ ...t, status: 'open', lastIn: Date.now(), solvedAt: null })); const t = String(text || '').trim(); if (!t) return { error: 'Write a reply.' }; if (/:n$/.test(thread) || (S.admin.msgs || []).some(m => m.thread === thread && m.noReply)) return { error: 'This message was sent as a notice, so it does not take replies.' }; set(s => { const first = (s.admin.msgs || []).find(m => m.thread === thread); return logMsg(s, { dir: 'in', thread, role, label: label || LABEL[role] || role, ref: first ? first.ref : '', by: LABEL[role] || role, kind: 'reply', text: t, seen: false }); }); if (/safety|allerg|unsafe|sick|ill\b/i.test(t)) A.adm.urgent('Safety wording in a reply', t); return { ok: true }; };
A.adm.urgent = (kind, text) => { set(s => outbox(s, kind, text)); browserNotify(kind, text); mirror('/admin/alerts', { kind, text }); };
A.adm.testAlert = () => { if (S.session.role !== 'admin') return DENY; A.adm.urgent('Test alert', 'This is a test of urgent alerts. Nothing is wrong.'); return { ok: true }; };
A.adm.setAlertPref = (email, patch) => set(s => ({ ...s, admin: { ...s.admin, alertPrefs: { ...(s.admin.alertPrefs || {}), [email]: { ...alertPref(s, email), ...patch } } } }));
A.adm.notifyPermission = () => { try { return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission; } catch (e) { return 'unsupported'; } };
A.adm.askNotify = () => { try { return Notification.requestPermission(); } catch (e) { return Promise.resolve('unsupported'); } };

/* a document the applicant uploaded, kept with the application so an admin can open it */
A.adm.docFile = (ref, docId) => { const a = S.applications.find(x => x.ref === ref); const d = a && (a.docs || []).find(x => x.id === docId); return d && d.file ? d.file : null; };
A.adm.setChatAccess = (email, on) => { if (!allow('*')) return DENY; set(s => admLog({ ...s, admin: { ...s.admin, chatAccess: { ...(s.admin.chatAccess || {}), [email]: !!on } } }, on ? 'Chat access granted' : 'Chat access removed', email, '')); return { ok: true }; };
A.adm.chatPost = (ch, text, notify) => {
  if (!chatAllowed(S)) return { error: 'Team chat has not been turned on for you. Ask a super admin.' }; const t = String(text || '').trim(); if (!t) return { error: 'Write a message.' };
  const me = S.session.email, to = (notify && notify.length ? notify : []).filter(e => chRecipients(S, ch, me).includes(e));
  set(s => { let n = { ...s, admin: { ...s.admin, chat: [...(s.admin.chat || []), { id: uid('CH'), ts: Date.now(), ch, by: me, text: t, pushed: to } ].slice(-800) } }; if (to.length) n = pushRows(n, to, 'Chat from ' + teamNameOf(s, me), t); return n; }); return { ok: true };
};
A.adm.chatGroup = (name, members) => { if (!chatAllowed(S)) return { error: 'Team chat has not been turned on for you.' }; if (String(name || '').trim().length < 2 || !members.length) return { error: 'Name the group and pick at least one other admin.' }; const me = S.session.email, id = uid('G').toLowerCase(); set(s => ({ ...s, admin: { ...s.admin, chatGroups: [...(s.admin.chatGroups || []), { id, name: name.trim(), members: [...new Set([me, ...members])], by: me }] } })); return { ok: true, id: 'g:' + id }; };
A.adm.startCall = (ch, title, notify) => {
  if (!chatAllowed(S)) return { error: 'Team calls have not been turned on for you.' }; const me = S.session.email, room = 'FoodVerse-' + uid('', 10).replace(/[^A-Za-z0-9]/g, '') + Math.floor(Math.random() * 1e4), url = callUrl(room), to = (notify || chRecipients(S, ch, me));
  set(s => { let n = { ...s, admin: { ...s.admin, chat: [...(s.admin.chat || []), { id: uid('CH'), ts: Date.now(), ch, by: me, call: { room, url, title: title || 'Team call' }, text: (title || 'Team call') + ' started', pushed: to }].slice(-800) } }; n = pushRows(n, to, 'Call from ' + teamNameOf(s, me), (title || 'Team call') + ': open Team chat to join'); return admLog(n, 'Team call started', ch, title || ''); }); return { ok: true, url };
};
A.adm.judge = (auditId, verdict, note) => { if (S.session.role !== 'admin') return DENY; const e = S.admin.audit.find(x => x.id === auditId); if (!e) return { error: 'Entry not found.' }; if (e.who === S.session.email && !allow('*')) return { error: 'You cannot rate your own decision.' }; if (!JUDGE_VERDICTS[verdict]) return { error: 'Pick a verdict.' }; if (verdict !== 'good' && String(note || '').trim().length < 8) return { error: 'Say why, so the admin can learn from it.' };
  set(s => admLog({ ...s, admin: { ...s.admin, verdicts: { ...(s.admin.verdicts || {}), [auditId]: { verdict, note: String(note || '').trim(), by: s.session.email, ts: Date.now() } } } }, 'Decision reviewed: ' + JUDGE_VERDICTS[verdict], auditId, note || '')); return { ok: true }; };
A.desk = {
  reply: (id, text, solve) => {
    if (!allow('resolve')) return DENY; const tk = (S.admin.tickets || []).find(t => t.id === id); if (!tk) return { error: 'Ticket not found.' }; const t = String(text || '').trim(); if (t.length < 5) return { error: 'Write a reply of at least a sentence.' };
    const ow = S.admin.owners[id], me = S.session.email; if (ow && ow.email !== me && !allow('*') && !allow('assign')) return { error: `${ow.name || ow.email} owns this ticket. Ask to take it over first.` };
    set(s => { let n = pushN(s, tk.role, { title: 'Reply to ' + id, body: t, icon: 'help', thread: 'T:' + id, from: 'FoodVerse support', alert: true, ...(solve ? { csat: id } : {}) });
      n = logMsg(n, { dir: 'out', thread: 'T:' + id, role: tk.role, label: tk.who, ref: id, by: s.session.email, kind: 'ticket', text: t });
      n = { ...n, admin: { ...n.admin, owners: ow ? n.admin.owners : { ...n.admin.owners, [id]: { email: me, name: teamNameOf(s, me), ts: Date.now() } } } };
      srvTM('admin', id, t);
      return admLog({ ...n, admin: { ...n.admin, tickets: n.admin.tickets.map(x => x.id === id ? { ...x, status: solve ? 'solved' : 'waiting', firstReply: x.firstReply || Date.now(), lastOut: Date.now(), by: me, solvedAt: solve ? Date.now() : x.solvedAt } : x) } }, solve ? 'Ticket answered and solved' : 'Ticket answered', id, t); });
    return { ok: true }; },
  solve: (id, note) => {
    if (!allow('resolve')) return DENY; const tk = (S.admin.tickets || []).find(t => t.id === id); if (!tk) return { error: 'Ticket not found.' }; if (String(note || '').trim().length < 10) return { error: 'Write a short note on how it was resolved.' };
    set(s => { const me = s.session.email; let n = pushN(s, tk.role, { title: id + ' is solved', body: 'We marked your request as solved. How did we do? If it is not solved, open Help and tell us.', icon: 'check', noReply: true, csat: id });
      return admLog({ ...n, admin: { ...n.admin, tickets: n.admin.tickets.map(x => x.id === id ? { ...x, status: 'solved', solvedAt: Date.now(), by: me, note: String(note).trim(), firstReply: x.firstReply || Date.now() } : x) } }, 'Ticket solved', id, String(note).trim()); });
    return { ok: true }; },
  reopen: id => { if (!allow('resolve')) return DENY; tkSet(id, t => ({ ...t, status: 'open', lastIn: Date.now(), solvedAt: null })); return { ok: true }; },
};
}

export { gShares, PDOCS, patchPart, partnerSales, myPartner, partnerMoney, partRaw, excSet, gcode, gLines, gTotal, groupFigures, gAmt, gSay, gHostNote, gMem, sgOn, gMap, gSet, gPost, gUid, DM_CATS, defaultPref, alertPref, outbox, browserNotify, urgentKeys, detectUrgent, teamNameOf, chatAllowed, chRecipients, chatChannels, pushRows, chatSystem, CALL_BTNS, callUrl, JUDGE_VERDICTS, DESK_TEMPLATES, tkSet };
