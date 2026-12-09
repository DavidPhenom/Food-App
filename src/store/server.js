import { chefOf } from './selectors';
import * as PL from '../engine/plan';
import { DISHES, RESTAURANTS, CHEFS, EXTRAS } from '../data/seed';
import { S, hooks, set, setSrv, sub } from './core';
import { configuredApis, adoptApi } from '../core/config';
import { SEED_IDS, admLog, by, cateringOf, enterRest, patchOrder, pushN, restId, restOf } from './selectors';
import { hrSync } from './hr';
import * as ED from '../data/events';
import { kitOf } from '../data/kitchen';
import { A } from './actions';
import { hours } from './seed';
import { DENY, allow } from './gov';
import { dayDrop } from './dayaddr';
import { BANK_CODE } from '../core/format';



/* ================= server mode =================
   When switched on (admin > Live server), chef and catering contracts live on the FoodVerse server: it prices them, holds the escrow,
   enforces every rule and keeps the hash-chained ledger. The phone apps still show the same screens; each action is sent to the server
   and the screen refreshes from the server's answer. Food orders, couriers and wallets stay in the browser demo. */
const srvHooks = { error: () => {}, info: () => {} };
/* A restaurant signed in to the server shows the server's balance (orders, deposits, kitchen and catering income, less withdrawals and payroll) instead of its own tally. */
async function restBalPull() { if (!SV || !tokenOf('restaurant')) return; try { const r = await req('GET', '/wallet', undefined, 'restaurant'); if (r && typeof r.available === 'number') setSrv(s => ({ ...s, rest: { ...s.rest, balance: r.available, balanceServer: true, ...(Array.isArray(r.history) ? { payouts: r.history.map(h => ({ id: h.id, ts: h.ts, amount: h.amount, status: h.status === 'paid' ? 'Paid' : ['failed', 'rejected', 'reversed'].includes(h.status) ? 'Failed' : 'Processing', ...(['failed', 'rejected', 'reversed'].includes(h.status) ? { returned: true } : null) })) } : {}) } })); } catch (e) { /* the next refresh tries again */ } }
/* A chef or courier signed in to the server shows the server's balance (pay released less withdrawals) instead of a local tally. */
const payStatus = h => (h.status === 'paid' ? 'Paid' : ['failed', 'rejected', 'reversed'].includes(h.status) ? 'Failed' : 'Processing');
const acctPull = (role, key) => async function () { if (!SV || !tokenOf(role)) return; try { const r = await req('GET', '/wallet', undefined, role); if (r && typeof r.available === 'number') setSrv(s => ({ ...s, [key]: { ...s[key], balance: r.available, balanceServer: true, ...(Array.isArray(r.history) ? { payouts: r.history.map(h => ({ id: h.id, ts: h.ts, amount: h.amount, status: payStatus(h) })) } : {}) } })); } catch (e) { /* the next refresh tries again (a fleet rider has no wallet: the fleet pays them) */ } };
const chefBalPull = acctPull('chef', 'chefAcct'), courierBalPull = acctPull('courier', 'courier');
/* Evidence files: each one picked on this device is sent to the server (which re-checks it and keeps it in its own table); once the server has it, this device drops its copy. A failed send stays queued and is retried on the next sync. */
let filesBusy = false;
async function filesSync() { if (filesBusy || !srvOn() || !tokenOf('admin')) return; const a0 = S.admin || {}, ids = Object.keys(a0.caseFiles || {}); if (!ids.length) return; filesBusy = true;
  try { for (const fid of ids) { const url = (S.admin.caseFiles || {})[fid], m = (S.admin.caseFileMeta || {})[fid] || {}; if (!url) continue;
    try { await req('POST', '/admin/files', { fid, name: m.name || 'file', type: m.type || (/^data:([^;,]*)/.exec(url) || [])[1] || 'application/octet-stream', url }, 'admin'); } catch (e) { if (e && /kind of file|8 MB|empty|could not be read|different file/i.test(String(e.message))) { /* the server will never take this one: keep it here, say so once */ } continue; }
    setSrv(s => { const c = { ...(s.admin.caseFiles || {}) }, cm = { ...(s.admin.caseFileMeta || {}) }; if (c[fid] === url) { delete c[fid]; delete cm[fid]; } return { ...s, admin: { ...s.admin, caseFiles: c, caseFileMeta: cm } }; }); } } finally { filesBusy = false; } }
const fileCache = new Map();
/* opens a file by id: this device's copy first, else the server's */
function fetchFile(fid) { const loc = (S.admin.caseFiles || {})[fid]; if (loc) return Promise.resolve(loc); if (fileCache.has(fid)) return Promise.resolve(fileCache.get(fid)); if (!srvOn() || !tokenOf('admin')) return Promise.resolve(null); return req('GET', '/admin/files/' + encodeURIComponent(fid), undefined, 'admin').then(r => { if (fileCache.size > 12) fileCache.delete(fileCache.keys().next().value); fileCache.set(fid, r.url); return r.url; }).catch(() => null); }
/* Last Call: the server's bags and reservations (the customer's own with their code), kept on this device only to draw the screens. */
async function lcPull() { if (!srvOn()) return; const role = S.session && S.session.role; if (!['customer', 'restaurant', 'admin'].includes(role) || !tokenOf(role)) return; try { const r = await req('GET', '/lastcall', undefined, role); set(s => ({ ...s, lastcall: { ...(s.lastcall || { bags: [], claims: [], log: [] }), bags: r.bags || [], claims: r.claims || [], feePct: r.feePct || 0 } })); } catch (e) { /* the next sync tries again */ } }
const extraSync = [role => ((role === 'customer' || role === 'restaurant' || role === 'admin') ? lcPull() : undefined), role => (role === 'admin' ? filesSync() : undefined), role => (role === 'restaurant' ? restBalPull() : role === 'chef' ? chefBalPull() : role === 'courier' ? courierBalPull() : undefined)];   // other areas (fleets) add their own refresh here
const SVK = 'fv.srv';
const svSave = v => { try { v ? sessionStorage.setItem(SVK, JSON.stringify(v)) : sessionStorage.removeItem(SVK); } catch (e) { /* private window */ } };
let SV = (() => { try { return JSON.parse(sessionStorage.getItem(SVK) || 'null'); } catch (e) { return null; } })(); const setSV = v => { SV = v; };
const srvOn = () => !!(SV && S.srv && S.srv.on);
const tokenOf = role => (SV && SV.tokens && SV.tokens[role === 'partner' ? 'fleet' : role]) || null;   // the partner app signs in to the server as a fleet
const isSrv = id => { const b = S.bookings.find(x => x.id === id) || cateringOf(S, id); return !!(b && b.server); };
import { payMem } from './paymem';
/* Free hosts put an idle server to sleep. Before talking to a remote server that has been quiet, ask /health (safe to repeat) until it answers,
   so a sleeping server shows "waking up" for up to a minute and a half instead of a failed order or sign-in. */
const wake = {}; // base -> { ok: time of last answer, p: promise in progress }
async function ensureAwake(base) {
  if (!/^https:\/\//.test(base) || typeof fetch === 'undefined') return;
  const w = wake[base] || (wake[base] = { ok: 0, p: null });
  if (Date.now() - w.ok < 4 * 60 * 1000) return;
  if (!w.p) w.p = (async () => {
    const t0 = Date.now(); let told = false;
    for (let i = 0; i < 24; i++) {
      try { const c = new AbortController(), tm = setTimeout(() => c.abort(), 8000); const r = await fetch(base + '/health', { signal: c.signal }); clearTimeout(tm); if (r.ok) { w.ok = Date.now(); return; } } catch (e) { /* still asleep */ }
      if (!told && Date.now() - t0 > 3000) { told = true; try { srvHooks.info('Waking the server. This can take up to a minute the first time.'); } catch (e) { /* */ } }
      await new Promise(r => setTimeout(r, 3000));
    }
  })().finally(() => { w.p = null; });
  await w.p;
}
/* If the copy of the server we are talking to is standing by or unreachable, try the other copies named in config.js. They share one database, and a sign-in token works on all of them.
   Only a standing-by answer (never processed) or a read is repeated elsewhere; a money action that may have reached a copy is not sent twice. */
async function rawReq(base, method, path, body, token) {
  const b0 = base.replace(/\/$/, '');
  try { return await rawReq1(base, method, path, body, token); }
  catch (e) {
    const gone = e && e.message === 'Cannot reach the server.', standby = e && e.standby; if (!gone && !standby) throw e;
    const alts = configuredApis().filter(a => a !== b0); if (!alts.length) throw e;
    for (const alt of alts) {
      if (method !== 'GET' && !standby) { try { const h = await fetch(alt + '/health').then(r => r.json()); if (h && h.ok && h.active !== false) { adopt(alt); } } catch (x) { /* try the next */ } continue; }
      try { const j = await rawReq1(alt, method, path, body, token); adopt(alt); return j; } catch (e2) { if (!(e2 && (e2.standby || e2.message === 'Cannot reach the server.'))) throw e2; }
    }
    throw e;
  }
}
function adopt(url) { adoptApi(url); if (SV && SV.url !== url) { SV = { ...SV, url }; svSave(SV); } }
/* The server asks for a fingerprint or face on a payment: the phone approves this exact request, then it is sent again once. */
const NEED_BIO = /fingerprint or face/i;
async function rawReq1(base, method, path, body, token, passkey) {
  await ensureAwake(base.replace(/\/$/, ''));
  let r; try { r = await fetch(base.replace(/\/$/, '') + path, { method, headers: { 'Content-Type': 'application/json', 'x-fv-device': deviceId(), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(passkey ? { 'x-pay-passkey': passkey } : {}), ...(/^\/(orders|groups\/[^/]+\/fund|me\/wallet\/topup|wallet\/withdraw|bookings)/.test(path) && payMem.get() ? { 'x-pay-pw': payMem.get() } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }); }
  catch (e) { throw new Error('Cannot reach the server.'); }
  const j = await r.json().catch(() => ({})); try { const b = base.replace(/\/$/, ''); if (wake[b]) wake[b].ok = Date.now(); } catch (e) { /* */ } if (!r.ok) { const er = new Error(j.error || 'Request failed (' + r.status + ')'); if (r.status === 503 && j.standby) er.standby = true; if (r.status === 403 && !passkey && NEED_BIO.test(er.message) && token && typeof srvHooks.bio === 'function') { let pk; try { pk = await srvHooks.bio(method, path, body, (p, b) => rawReq1(base, 'POST', p, b, token)); } catch (e2) { throw e2; } if (pk) return rawReq1(base, method, path, body, token, pk); } throw er; } return j;
}
/* A random id this phone or browser makes for itself so the server can notice many accounts on one device. Not secret, not a fingerprint. */
const deviceId = () => { try { let d = localStorage.getItem('fv.device'); if (!d) { d = 'd' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('fv.device', d); } return d; } catch (e) { return 'unknown-device'; } };
const req = (method, path, body, role) => { const t = tokenOf(role); if (!t) throw new Error('This role is not linked to the server.'); return rawReq(SV.url, method, path, body, t); };
const mergeServer = (s, list, role) => {
  const conv = (c, old) => ({ ...c, server: true, mine: role === 'customer', fast: old && old.fast, tFast: old && old.tFast, ...(old && old.courierJob ? { courierJob: old.courierJob } : {}), ...(c.menu && old && old.menu && old.menu.draft ? { menu: { ...c.menu, draft: old.menu.draft } } : {}) });
  const chefs = list.filter(c => c.kind === 'chef').map(c => conv(c, s.bookings.find(x => x.id === c.id))), cats = list.filter(c => c.kind === 'catering').map(c => conv(c, cateringOf(s, c.id)));
  return { ...s, bookings: [...chefs, ...s.bookings.filter(b => !b.server || b.srvPending)], caterings: [...cats, ...(s.caterings || []).filter(b => !b.server || b.srvPending)] };
};
let syncing = false;
/* Admin sessions end after a period with no activity (the server decides). The page tells the server it is in use, at most once a minute, and only when the person touched the screen; the automatic refresh does not count. */
let lastInput = 0, lastBeat = 0;
if (typeof window !== 'undefined' && window.addEventListener) ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => window.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
const adminBeat = role => { if (role !== 'admin' || !lastInput || lastInput <= lastBeat || Date.now() - lastBeat < 60000) return; lastBeat = Date.now(); req('POST', '/me/active', {}, 'admin').catch(() => { /* an older server has no such call; a signed-out session is handled by the next request */ }); };
async function srvSync() {
  if (!srvOn() || syncing) return; const role = S.session.role; if (!tokenOf(role)) return; adminBeat(role); syncing = true;
  try {
    try { await hrSync(role); } catch (e) { /* not every role has an HR record */ }
    for (const f of extraSync) { try { await f(role); } catch (e) { /* offline */ } }
    if (role === 'courier') { await myTicketsSync(role); await ordersSync(role); syncing = false; return; }
    const r = await req('GET', '/contracts', null, role);
    if (role === 'customer') for (const c of r.contracts) if (c.payment && c.payment.status === 'pending' && c.payment.reference) { try { await req('POST', '/payments/confirm', { reference: c.payment.reference }, role); } catch (e) { /* not paid yet */ } }
    set(s => mergeServer(s, r.contracts, role));
    if (role === 'chef') { await chefJobsSync(); startJobWatch(); }
    if (role === 'customer' || role === 'restaurant') await ordersSync(role);
    if (role === 'admin') { await deskSync(); await sharedSync(); await pricingSync('admin'); await otherRestSync(); await ordersSync('admin'); } else await myTicketsSync(role);
  } catch (e) { if (/Cannot reach/.test(e.message) && !srvSync.warned) { srvSync.warned = true; srvHooks.error('Lost the connection to the server. Showing the last known state.'); } else if (!/Cannot reach/.test(e.message)) srvSync.warned = false; }
  syncing = false;
}
/* conversations on a request are kept on the server too, so they reach the person on any device */
const srvTM = (role, id, text) => { if (srvOn() && tokenOf(role)) req('POST', `/tickets/${id}/message`, { text }, role).catch(() => {}); };
const mergeTm = (s, id, role, who, msgs, notify) => { let n = s, fresh = [];
  msgs.forEach(m => { const dir = m.dir; if ((n.admin.msgs || []).some(x => x.thread === 'T:' + id && x.dir === dir && x.text === m.text)) return; fresh.push(m);
    n = { ...n, admin: { ...n.admin, msgs: [...(n.admin.msgs || []), { id: 'S' + m.id, ts: m.ts, seen: dir === 'out' || !!notify, dir, thread: 'T:' + id, role, label: who, ref: id, by: dir === 'out' ? 'FoodVerse support' : who, kind: 'ticket', text: m.text }].slice(-500) } }; });
  if (notify) fresh.filter(m => m.dir === 'out').forEach(m => { n = pushN(n, role, { title: 'Reply to ' + id, body: m.text, icon: 'help', thread: 'T:' + id, from: 'FoodVerse support', alert: true }); });
  return n; };
async function myTicketsSync(role) {
  try { const r = await req('GET', '/tickets/mine', null, role);
    set(s => { let n = s; r.tickets.forEach(t => { const loc = (n.admin.tickets || []).find(x => x.id === t.id);
      if (!loc) n = { ...n, admin: { ...n.admin, tickets: [{ id: t.id, ts: t.ts, role: t.role, who: t.who, topic: t.topic, text: t.text, pri: t.pri, status: t.status, lastIn: t.ts, firstReply: null }, ...(n.admin.tickets || [])].slice(0, 400) } };
      else if (!(n.admin.owners || {})[t.id] && loc.status !== t.status) n = { ...n, admin: { ...n.admin, tickets: n.admin.tickets.map(x => x.id === t.id ? { ...x, status: t.status } : x) } };
      n = mergeTm(n, t.id, t.role, t.who, t.msgs, true); }); return n; });
  } catch (e) { /* offline */ } }
/* shared desk: the support desk and meetings are kept on the server too, so every admin sees the same copy and meetings can start on their own */
const deskSnap = s => ({ tickets: s.admin.tickets || [], meet: s.admin.meet, kb: s.admin.kb || [], sla: s.admin.sla || null, ptags: s.admin.ptags || [] });
let dRev = -1, dHash = '', dBusy = false;
const deskAdopt = (r, keepLocalTickets) => { set(s => { s = Object.entries(r.tmsgs || {}).reduce((n, [id, ms]) => { const t = ((r.desk || {}).tickets || []).find(x => x.id === id) || (n.admin.tickets || []).find(x => x.id === id); return t ? mergeTm(n, id, t.role, t.who, ms, false) : n; }, s); const d = r.desk || {}, loc = s.admin.tickets || [], srv = d.tickets || []; const tickets = keepLocalTickets ? [...srv, ...loc.filter(t => !srv.some(x => x.id === t.id))].sort((a, b) => b.ts - a.ts).slice(0, 400) : srv;
  return { ...s, admin: { ...s.admin, ...(d.meet ? { meet: d.meet } : {}), ...(d.kb ? { kb: d.kb } : {}), ...(d.sla !== undefined && d.sla ? { sla: d.sla } : {}), ...(d.ptags ? { ptags: d.ptags } : {}), tickets: d.tickets || keepLocalTickets ? tickets : s.admin.tickets } }; }); dRev = r.rev; dHash = JSON.stringify(deskSnap(S)); };
async function deskSync() {
  if (!srvOn() || dBusy || S.session.role !== 'admin' || !tokenOf('admin')) return; dBusy = true;
  try {
    const snap = JSON.stringify(deskSnap(S));
    if (dRev < 0) { const r = await req('GET', '/admin/desk', null, 'admin'); if (!r.desk || !r.desk.meet) { deskAdopt(r, true); const p = await req('POST', '/admin/desk', { base: r.rev, desk: deskSnap(S) }, 'admin'); dRev = p.rev; dHash = JSON.stringify(deskSnap(S)); } else deskAdopt(r, false); }
    else if (snap !== dHash) { try { const p = await req('POST', '/admin/desk', { base: dRev, desk: deskSnap(S) }, 'admin'); dRev = p.rev; dHash = snap; } catch (e) { const r = await req('GET', '/admin/desk', null, 'admin'); deskAdopt(r, true); srvHooks.info('Someone else changed the desk at the same time, so it was reloaded. Please check your last change.'); } }
    else { const r = await req('GET', '/admin/desk', null, 'admin'); if (r.rev !== dRev) deskAdopt(r, false); else if (Object.keys(r.tmsgs || {}).length) { set(s => Object.entries(r.tmsgs).reduce((n, [id, ms]) => { const t = (n.admin.tickets || []).find(x => x.id === id); return t ? mergeTm(n, id, t.role, t.who, ms, false) : n; }, s)); dHash = JSON.stringify(deskSnap(S)); } }
  } catch (e) { if (typeof console !== 'undefined') console.warn('desk sync', e.message); }
  dBusy = false;
}
async function srvAct(id, action, payload, role) {
  try {
    if (action === 'dispatch') { const b = S.bookings.find(x => x.id === id), ch = b && (S.chefs || []).find(c => c.id === b.chefId); payload = { ...payload, ...((S.ui.vehNeed || {})[id] ? { vehicle: S.ui.vehNeed[id] } : {}), where: ch && ch.kitchen ? ch.kitchen.where : '', name: ch ? ch.name + "'s kitchen" : '', ...(ch && ch.kitchen && Number.isFinite(Number(ch.kitchen.lat)) && Number.isFinite(Number(ch.kitchen.lng)) ? { lat: Number(ch.kitchen.lat), lng: Number(ch.kitchen.lng) } : {}) }; }
    const r = await req('POST', `/contracts/${id}/actions`, { action, payload }, role);
    if (r.pending) srvHooks.info('Sent to a second admin on the server for approval.');
    if (r.intent) { try { const c = await req('POST', '/payments/confirm', { reference: r.intent.reference }, role); if (c.status !== 'paid') srvHooks.info('Complete the extra payment to continue.'); } catch (e) { srvHooks.error(e.message); } }
  } catch (e) { srvHooks.error(e.message); }
  await srvSync();
}
const MAP = {
  chefAccept: ['accept', (acks) => ({ acks })], chefDecline: ['decline', (reason) => ({ reason })], chefCounter: ['counter', (fee, acks) => ({ fee, acks })], acceptCounter: ['acceptCounter'],
  customerCancel: ['cancel'], submitIngredients: ['submitIngredients', (list) => ({ list })], approveIngredients: ['approveIngredients'], rejectIngredients: ['rejectIngredients', (note) => ({ note })],
  startCooking: ['startCooking'], itemsReceived: ['itemsReceived'], itemsContest: ['itemsContest', (text) => ({ text })], proposeWindow: ['proposeWindow', (date, time) => ({ date, time })], answerWindow: ['answerWindow', (accept) => ({ accept })], noWindow: ['noWindow'], resolveContest: ['resolveContest', (outcome, at) => ({ outcome, at }), 'admin'], teamInvite: ['teamInvite', (h, share) => ({ id: h.id, name: h.name, share })], teamRemove: ['teamRemove', (id) => ({ id })], teamRespond: ['teamRespond', (id, accept) => ({ accept })], teamNoShow: ['teamNoShow', (id, r) => ({ id, replacementId: r && r.id, replacementName: r && r.name })], toggleCheck: ['toggleCheck', (key) => ({ key })], uploadLabel: ['uploadLabel'], dispatch: ['dispatch'], changeDrop: ['changeDrop', (a) => { return { dropLine: a.line, dropGeo: Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lng)) && a.lat !== '' ? { lat: Number(a.lat), lng: Number(a.lng) } : null, dropKm: a.km }; }], recallCourier: ['recallCourier'], finishOnsite: ['finishOnsite'], confirmBooking: ['confirm'],
  openDispute: ['dispute', (d) => ({ reason: d.reason, text: d.text })], reviewBooking: ['review', (r) => ({ stars: r.stars, text: r.text })], resolveDispute: ['resolve', (outcome) => ({ outcome }), 'admin'],
  catAcceptQuote: ['acceptQuote'], catCancel: ['cancel'], catApproveMenu: ['approveMenu'], catRejectMenu: ['rejectMenu', (note) => ({ note })], catConfirm: ['confirm'], catDispute: ['dispute', (d) => ({ reason: d.reason, text: d.text })],
  resolveCatDispute: ['resolve', (outcome) => ({ outcome }), 'admin'], catReview: ['review', (r) => ({ stars: r.stars, text: r.text })], catAccept: ['accept', (acks) => ({ acks })], catDecline: ['decline', (reason) => ({ reason })],
  catCounter: ['counter', (total, acks) => ({ total, acks })], catSubmitMenu: ['submitMenu', (list) => ({ list })], catStart: ['start'], catServed: ['served', (checks) => ({ checks })],
};
let origResolve;
const wrapSubmit = (name, kind, draftOf, idOf) => {
  const orig = A[name];
  A[name] = () => {
    if (!srvOn() || S.session.role !== 'customer' || !tokenOf('customer')) return orig();
    const d = draftOf(), r = orig(); if (r.error) return r;
    const id = r.id; const tag = f => set(s => ({ ...s, bookings: s.bookings.map(b => (b.id === id ? f(b) : b)), caterings: (s.caterings || []).map(b => (b.id === id ? f(b) : b)) }));
    tag(b => ({ ...b, server: true, srvPending: true }));
    req('POST', '/contracts', { kind, providerId: d.providerId, draft: d.draft, promo: d.draft.promo, id }, 'customer')
      .then(() => { tag(b => { const { srvPending, ...rest } = b; return rest; }); return srvSync(); })
      .catch(e => { set(s => ({ ...s, bookings: s.bookings.filter(b => b.id !== id), caterings: (s.caterings || []).filter(b => b.id !== id) })); srvHooks.error('The server refused the booking: ' + e.message); });
    return r;
  };
};
let lastRole = null, tm = null, deskT = null;
/* Nothing is fetched while the tab is hidden or the phone is asleep (a push alert reaches the person instead); coming back syncs at once. */
const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
/* The server tells every open app the moment anything is saved (one event stream, no data in it). While it is open, polling slows to a safety check every 30 s; if it drops, the 4 s poll carries on by itself. */
let es = null, esOk = false, nT = null, beat = 0;
const nudgeSync = () => { if (nT) return; nT = setTimeout(() => { nT = null; if (!srvOn() || hidden()) return; srvSync(); if (tokenOf('chef')) chefJobsSync(); }, 150); };
const openLive = async () => { if (es || typeof EventSource === 'undefined' || !srvOn()) return; const role = ['customer', 'chef', 'courier', 'restaurant', 'caterer', 'partner', 'admin'].find(r => tokenOf(r)); if (!role) return;
  try { const { ticket } = await req('POST', '/events/ticket', {}, role); es = new EventSource(SV.url + '/events?ticket=' + ticket); es.onmessage = () => { esOk = true; nudgeSync(); };
    es.onerror = () => { esOk = false; try { es.close(); } catch { /* already closed */ } es = null; setTimeout(openLive, 5000); }; } catch { es = null; setTimeout(openLive, 8000); } };
export const liveOn = () => esOk;
const startSync = () => { if (!tm && typeof window !== 'undefined') { openLive(); tm = setInterval(() => { if (hidden()) return; if (esOk && ++beat % 8) return; srvSync(); }, 4000); if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (!hidden() && srvOn()) { openLive(); srvSync(); if (tokenOf('chef')) chefJobsSync(); } }); } };
/* A sealed meal waiting for a courier is refreshed every 2 seconds so the chef sees who accepted without pulling to refresh. */
let jt = null, jb = 0; const startJobWatch = () => { if (!jt && typeof window !== 'undefined') jt = setInterval(() => { if (!hidden() && !(esOk && ++jb % 8) && S.bookings.some(b => b.server && b.courierJob && !['delivered', 'cancelled'].includes(b.courierJob.status)) && tokenOf('chef')) chefJobsSync(); }, 2000); };
/* shared admin records: registers and books live on the server too, so every admin sees the same copy */
const GOVK = ['refunds', 'trust', 'moderation', 'comp', 'zones', 'fleet', 'menumod', 'pricing', 'playbooks', 'cases', 'legal', 'privacy', 'docs', 'register', 'restOps', 'books'];
const govOf = s => { const g = {}; GOVK.forEach(k => { if (s[k]) g[k] = s[k]; }); return Object.keys(g).length ? g : null; };
const shSnap = s => ({ regs: s.admin.regs || null, books: s.admin.books || null, gov: govOf(s) });
let sRev = -1, sHash = '', sBusy = false, sT = null;
const shAdopt = r => { const v = r.v || {}; set(s => ({ ...s, ...(v.gov || {}), admin: { ...s.admin, ...(v.regs ? { regs: v.regs } : {}), ...(v.books ? { books: v.books } : {}) } })); sRev = r.rev; sHash = JSON.stringify(shSnap(S)); };
async function sharedSync() {
  if (!srvOn() || sBusy || S.session.role !== 'admin' || !tokenOf('admin')) return; sBusy = true;
  try {
    const snap = JSON.stringify(shSnap(S));
    if (sRev < 0) { const r = await req('GET', '/admin/shared', null, 'admin'); if (!r.v || (!r.v.regs && !r.v.books && !r.v.gov)) { if (S.admin.regs || S.admin.books || govOf(S)) { const p = await req('POST', '/admin/shared', { base: r.rev, v: shSnap(S) }, 'admin'); sRev = p.rev; sHash = snap; } else { sRev = r.rev; sHash = snap; } } else { shAdopt(r); srvHooks.info('Registers, stock and books now come from the server.'); } }
    else if (snap !== sHash) { try { const p = await req('POST', '/admin/shared', { base: sRev, v: shSnap(S) }, 'admin'); sRev = p.rev; sHash = snap; } catch (e) { const r = await req('GET', '/admin/shared', null, 'admin'); shAdopt(r); srvHooks.info(/changed on the server/.test(e.message) ? 'Another admin changed the shared records at the same time, so they were reloaded. Please check your last change.' : 'The server refused that change and restored the shared records: ' + e.message); } }
    else { const r = await req('GET', '/admin/shared', null, 'admin'); if (r.rev !== sRev) shAdopt(r); }
  } catch (e) { if (typeof console !== 'undefined') console.warn('shared sync', e.message); }
  sBusy = false;
}

/* ---- food orders held on the server (restaurant 'royal' while server mode is on) ---- */
const SRV_NOTE = { prep: ['customer', 'Order accepted', o => `${restOf(o.rest).short} is preparing ${o.id}`, false], ready: ['customer', 'Your order is ready', o => `${o.id} is waiting for the courier`, false], pickedup: ['customer', 'On the way', o => `${(o.courier || {}).name || 'Your courier'} picked up ${o.id}. Delivery code: ${o.pin}`, false], delivered: ['customer', 'Order delivered', o => `${o.id} was delivered. Enjoy!`, false], declined: ['customer', 'Order declined', o => `${restOf(o.rest).short} could not take ${o.id} (${String(o.declineReason || '').toLowerCase()}). You have been refunded.`, true] };
const stOf = so => (so.status === 'unpaid' ? 'new' : so.status === 'expired' ? 'cancelled' : so.status);
const menuSnap = (rid = restId(S)) => ({ meta: rid === restId(S) ? { name: (S.rest.profile || {}).name || '', area: String(((S.rest.profile || {}).addr || '').split(',').slice(-2, -1)[0] || (S.extraRests || []).find(e => e.id === rid)?.area || '').trim(), cuisine: (S.rest.profile || {}).cuisine || '' } : undefined, dishes: S.menu.filter(d => d.rest === rid).map(d => ({ id: d.id, name: d.name, price: Math.round(d.price), on: !!d.on, ...(Array.isArray(d.branches) && d.branches.length ? { branches: d.branches.slice(0, 30) } : {}) })), extras: EXTRAS.map(e => [e[0], e[1]]) });
/* A restaurant's own setup follows its server login. The first sync on a device takes the server copy if there is one, otherwise sends this device's copy. Bank details and balances are never sent. */
let rRev = {}, rHash = {}, rBusy = false;
const restSnap = s => { const r = s.rest, p = r.profile || {}; return { profile: { name: p.name || '', cuisine: p.cuisine || '', addr: p.addr || '', phone: p.phone || '', desc: p.desc || '' }, hours: r.hours, team: (r.team || []).map(t => ({ id: t.id, name: t.name, role: t.role, contact: t.contact, ...(t.remote ? { remote: true } : {}) })), ...(r.geo && r.geo.on !== undefined ? { geo: { on: !!r.geo.on, radius: r.geo.radius, lat: r.geo.lat, lng: r.geo.lng, ...(r.geo.siteCode ? { siteCode: true } : {}) } } : {}), lots: r.lots || [], recipes: r.recipes || {}, ...(r.dine ? { dine: r.dine } : {}), roster: r.roster || {}, open: !!r.open, busy: !!r.busy }; };
const restAdopt = (v, rev, rid) => { set(s => (restId(s) !== rid ? s : { ...s, rest: { ...s.rest, ...(v.profile ? { profile: { ...s.rest.profile, ...v.profile } } : {}), ...(v.hours ? { hours: { ...s.rest.hours, ...v.hours } } : {}), ...(v.team ? { team: v.team } : {}), ...(v.geo ? { geo: v.geo } : {}), ...(v.lots ? { lots: v.lots } : {}), ...(v.recipes ? { recipes: v.recipes } : {}), ...(v.dine ? { dine: v.dine } : {}), ...(v.roster ? { roster: v.roster } : {}), ...(v.open != null ? { open: v.open } : {}), ...(v.busy != null ? { busy: v.busy } : {}) } })); rRev[rid] = rev; rHash[rid] = JSON.stringify(restSnap(S)); };
async function restStateSync() {
  if (rBusy || S.session.role !== 'restaurant' || !tokenOf('restaurant')) return; rBusy = true; const rid = restId(S);
  try {
    const snap = JSON.stringify(restSnap(S));
    if (rRev[rid] == null) { const r = await req('GET', '/restaurant/state', null, 'restaurant'); if (r.v) { restAdopt(r.v, r.rev, rid); srvHooks.info('Your restaurant setup now comes from the server.'); } else { const p = await req('POST', '/restaurant/state', { base: r.rev, v: JSON.parse(snap) }, 'restaurant'); rRev[rid] = p.rev; rHash[rid] = snap; } }
    else if (snap !== rHash[rid]) { try { const p = await req('POST', '/restaurant/state', { base: rRev[rid], v: JSON.parse(snap) }, 'restaurant'); rRev[rid] = p.rev; rHash[rid] = snap; } catch (e) { const r = await req('GET', '/restaurant/state', null, 'restaurant'); if (r.v) restAdopt(r.v, r.rev, rid); srvHooks.info('This restaurant was changed on another device at the same time, so it was reloaded. Please check your last change.'); } }
    else { const r = await req('GET', '/restaurant/state', null, 'restaurant'); if (r.v && r.rev !== rRev[rid]) restAdopt(r.v, r.rev, rid); }
  } catch (e) { /* offline */ }
  rBusy = false;
}
let menuHash = '';
async function menuSync() { if (S.session.role !== 'restaurant' || !tokenOf('restaurant')) return; const m = menuSnap(restId(S)), h = JSON.stringify(m); if (h === menuHash) return; try { await req('POST', '/menu', m, 'restaurant'); menuHash = h; } catch (e) { /* offline */ } }
const pricingSnap = role => role === 'admin' ? { promos: (S.admin.promos || []).map(p => ({ code: p.code, type: p.type, value: Math.round(p.value || 0), cap: Math.round(p.cap || 0), min: Math.round(p.min || 0), maxUses: Math.round(p.maxUses || 0), perPerson: Math.round(p.perPerson || 0), unlimited: !!p.unlimited, newOnly: !!p.newOnly, on: !!p.on, scope: p.scope || 'food' })), offers: (S.offers || []).filter(o => (o.scope || 'food') === 'food' && o.by === 'admin') }
  : { offers: (S.offers || []).filter(o => o.scope === 'food' && o.by !== 'admin' && (!o.target || o.target === (role === 'restaurant' ? restId(S) : role))) };
const pHash = {};
async function pricingSync(role) { if (!tokenOf(role) || !['admin', 'restaurant'].includes(role)) return; const m = pricingSnap(role), h = JSON.stringify(m); if (pHash[role] === h) return; try { await req('POST', '/pricing', m, role); pHash[role] = h; } catch (e) { /* offline */ } }
const localOf = (so, role) => ({ id: so.id, rest: so.rest, kind: 'food', mine: role === 'customer', cust: so.snap.cust, items: so.items, sub: so.sub, fee: so.fee, tip: so.tip, disc: so.disc + so.promoDisc, promoDisc: so.promoDisc, restDisc: so.disc, promo: so.snap.promo, total: so.total, status: stOf(so), payPending: so.status === 'unpaid', t0: so.ts, when: so.snap.when || 'now', mode: so.mode || 'delivery', ...(so.party ? { party: so.party, at: so.at } : {}), ...(so.sched ? { sched: so.sched } : {}),
  allergy: so.snap.allergy, drop: so.snap.drop, dropArea: so.snap.dropArea, dropNote: so.snap.dropNote, dist: so.snap.dist, courierFee: so.courierFee, pin: so.pin, pay: 'Paid online', prepMins: so.prepMins || 20, readyAt: so.readyAt, tPrep: so.tPrep, tReady: so.tReady, tPick: so.tPick, tDone: so.tDone, courier: so.courier ? { name: so.courier.name, ...(so.courier.fleet ? { fleet: so.courier.fleet, riderId: so.courier.riderId } : {}) } : null, cstep: so.cstep, declineReason: so.declineReason, ...(so.offer ? { offer: so.offer } : {}), ...(so.cpin ? { cpin: so.cpin } : {}), cpinOk: so.cpinOk, tAssign: so.tAssign, failed: so.failed, releases: so.releases, ...(so.rating ? { rating: so.rating } : {}), server: true });
const mergeOrders = (list, role) => set(s => { let n = s; list.forEach(so => { const loc = n.orders.find(x => x.id === so.id);
  if (!loc) { n = { ...n, orders: [localOf(so, role), ...n.orders] }; if (role === 'restaurant' && so.status === 'new') n = pushN(n, 'restaurant', { title: `New order ${so.id}`, body: `${so.items.reduce((t, i) => t + i.q, 0)} items${so.snap.allergy ? ' · Customer allergy: ' + so.snap.allergy.toLowerCase() : ''}`, icon: 'bolt', screen: 'orders' }); if (role === 'courier' && ['prep', 'ready'].includes(so.status)) n = pushN(n, 'courier', { title: 'New delivery request', body: `${restOf(so.rest).short} · ₦${so.courierFee.toLocaleString('en-NG')}`, icon: 'bike', screen: 'kdash' }); return; }
  const was = loc.status, fresh = { status: stOf(so), payPending: so.status === 'unpaid', courier: so.courier ? { name: so.courier.name, ...(so.courier.phone ? { phone: so.courier.phone } : {}), ...(so.courier.plate ? { plate: so.courier.plate } : {}), ...(so.courier.sub ? { sub: so.courier.sub } : {}), ...(so.courier.fleet ? { fleet: so.courier.fleet, riderId: so.courier.riderId } : {}) } : loc.courier, tArrive: so.tArrive, ...(so.earn ? { earn: so.earn } : {}), offer: so.offer || null, cstep: so.cstep, declineReason: so.declineReason, prepMins: so.prepMins || loc.prepMins, readyAt: so.readyAt, tPrep: so.tPrep, tReady: so.tReady, tPick: so.tPick, tDone: so.tDone, server: true, mode: so.mode || 'delivery', ...(so.sched ? { sched: so.sched } : {}), ...(so.trace ? { trace: so.trace } : {}), tAssign: so.tAssign, cpinOk: so.cpinOk, failed: so.failed, releases: so.releases, ...(so.rating ? { rating: so.rating } : {}), ...(so.cpin ? { cpin: so.cpin } : {}), ...(so.pin ? { pin: so.pin } : {}), ...(role !== 'courier' ? { courierLoc: so.courierLoc || null } : {}), ...(so.pod && !loc.pod ? { pod: so.pod } : {}) };
  n = { ...n, orders: n.orders.map(x => x.id === so.id ? { ...x, ...fresh } : x) };
  if (loc.mine && was !== stOf(so) && SRV_NOTE[stOf(so)]) { const [r, title, body, alert] = SRV_NOTE[stOf(so)]; n = pushN(n, r, { title, body: body({ ...loc, ...fresh }), icon: 'receipt', screen: so.status === 'delivered' ? 'orderdetail' : 'tracking', params: { order: so.id }, ...(alert ? { alert: true } : {}) }); } });
  return n; });
const otherHash = {};
async function otherRestSync() { const list = ((S.srv || {}).rests || []).filter(x => x !== 'royal'); for (const id of list) { const m = menuSnap(id), p = { rest: id, offers: pricingSnap(id).offers }, h = JSON.stringify([m, p]); if (otherHash[id] === h) continue;
  try { await req('POST', '/menu', { rest: id, ...m }, 'admin'); await req('POST', '/pricing', p, 'admin'); otherHash[id] = h; } catch (e) { /* offline */ } } }
async function restListSync(role) { try { const r = await req('GET', '/food/restaurants', null, role), a = JSON.stringify(r.restaurants), b = JSON.stringify((S.srv || {}).rests || []); if (a !== b || JSON.stringify(r.rules || null) !== JSON.stringify((S.srv || {}).rules || null)) set(s => ({ ...s, srv: { ...s.srv, rests: r.restaurants, rules: r.rules || null } })); mergeServerRests(r); } catch (e) { /* offline */ } }
/* Restaurants that publish to the server show up on every device: their name, area and live dishes come from the server. A restaurant this device hosts keeps its own copy. */
function mergeServerRests(r) { const meta = r.meta || {}, menus = r.menus || {}, h = JSON.stringify([meta, menus]); if (h === mergeHash) return; mergeHash = h;
  set(s => { const hosted = id => id === restId(s) || !!(s.restBank || {})[id]; let extra = (s.extraRests || []).filter(e => !e.srv || (r.restaurants.includes(e.id) && !hosted(e.id))), menu = s.menu;
    r.restaurants.forEach(id => { if (SEED_IDS.has(id) || hosted(id) || !meta[id]) return; const m = meta[id], e = { id, name: m.name, short: m.name.split(/\s+/).slice(0, 2).join(' '), area: m.area || 'Lagos', addr: (m.area || 'Lagos') + ', Lagos', dist: '—', time: '30–45', rating: 'New', reviews: 0, cuisine: m.cuisine || 'New on FoodVerse', art: 'jollof', x: 1, srv: 1 }; extra = extra.some(x => x.id === id) ? extra.map(x => (x.id === id ? { ...x, ...e } : x)) : [...extra, e];
      const have = new Map(menu.filter(d => d.rest === id).map(d => [d.id, d])), ids = new Set((menus[id] || []).map(d => d.id));
      menu = [...menu.filter(d => d.rest !== id || ids.has(d.id)), ...(menus[id] || []).filter(d => !have.has(d.id)).map(d => ({ rest: id, on: true, tags: [], al: [], rating: 4.5, desc: '', cat: 'Mains', art: 'jollof', ready: false, ...d }))].map(d => (d.rest === id && ids.has(d.id) ? { ...d, ...(menus[id].find(x => x.id === d.id) || {}), on: true } : d)); });
    return { ...s, extraRests: extra, menu }; }); }
let mergeHash = '';
/* The chef sees only the state of the courier job (searching, who has it, picked up). The customer's address and delivery code never reach the chef. */
async function chefJobsSync() { try { const r = await req('GET', '/orders', null, 'chef'), jobs = r.orders.filter(o => o.kind === 'chef');
    set(s => ({ ...s, bookings: s.bookings.map(b => { const o = b.server && jobs.find(x => x.bookingId === b.id); return o ? { ...b, courierJob: { id: o.id, status: o.status, courier: o.courier ? { name: o.courier.name, ...(o.courier.phone ? { phone: o.courier.phone } : {}) } : null, offer: o.offer ? o.offer.state : null, cpin: o.cpin, cpinOk: !!o.cpinOk, tPick: o.tPick || null, tAssign: o.tAssign || null } } : b; }) })); } catch (e) { /* offline */ } }
async function ordersSync(role) { try { let r = await req('GET', '/orders', null, role);
    if (role === 'customer' || role === 'admin') await restListSync(role);
    if (role === 'customer') { let again = false; for (const o of r.orders) if (o.status === 'unpaid' && o.pay && o.pay.reference) { try { const c = await req('POST', '/payments/confirm', { reference: o.pay.reference }, role); if (c.status === 'paid') again = true; } catch (e) { /* not paid yet */ } } if (again) r = await req('GET', '/orders', null, role); }
    if (role === 'courier') { try { const x = await req('GET', '/courier/shifts', null, 'courier'); set(s => ({ ...s, courier: { ...s.courier, shifts: x.shifts } })); } catch (e) { /* offline */ } }
    if (role === 'customer') { try { const x = await req('GET', '/me/prefs', null, 'customer'); if (JSON.stringify(x.prefs) !== JSON.stringify(S.user.prefs || {})) set(s => ({ ...s, user: { ...s.user, prefs: x.prefs } })); } catch (e) { /* offline */ } }
    if (role === 'restaurant') { await menuSync(); await pricingSync('restaurant'); await restStateSync(); }
    if (r.orders.length) mergeOrders(r.orders, role); } catch (e) { /* offline */ } }
const srvOrd = (role, id, action, body) => req('POST', `/orders/${id}/${action}`, body || {}, role).then(r => mergeOrders([r.order], role)).catch(e => { srvHooks.error(e.message); ordersSync(role); });
const sendOrder = id => { const o = S.orders.find(x => x.id === id); if (!o || !srvOn() || !tokenOf('customer')) return false;
    {  set(s => patchOrder(s, id, x => ({ ...x, server: true, confirming: true, cpin: undefined })));
      const body = { id, rest: o.rest, items: o.items.map(i => ({ id: i.id, name: i.name, q: i.q, price: i.price, note: i.note, extras: (i.extras || []).map(e => (typeof e === 'string' ? e : e && e.name) || '') })), sub: o.sub, ...(o.group && o.group.server ? { groupCode: o.group.code } : {}), fee: o.fee, pack: o.pack || 0, peak: o.peak || 0, tip: o.tip || 0, disc: o.restDisc || 0, payWith: o.group && o.group.server && o.group.pot ? 'group' : o.payWallet || (S.ui && S.ui.walletPaying) ? 'wallet' : undefined, promoDisc: (o.disc || 0) - (o.restDisc || 0), courierFee: o.courierFee, cust: o.cust, allergy: o.allergy, drop: o.drop, dropArea: o.dropArea, dropNote: o.dropNote, dist: o.dist, promo: o.promo, when: o.when, mode: o.mode || 'delivery', ...((o.branch || (S.ui && S.ui.pendingBranch)) ? { branch: o.branch || S.ui.pendingBranch } : {}), ...(o.party ? { party: o.party, at: o.at } : {}), ...(o.sched ? { sched: o.sched } : {}) };
      req('POST', '/orders', { ...body, callbackUrl: typeof location !== 'undefined' ? location.href.split('#')[0] : undefined }, 'customer').then(x => { const so = x.order; if (so.pay && so.pay.url) { try { window.open(so.pay.url, '_blank', 'noopener'); } catch (e) { /* popup blocked */ } srvHooks.info('Complete the payment in the new tab. Your order goes to the kitchen once it clears.'); } set(s => { let n = patchOrder(s, id, y => ({ ...y, confirming: false, ...(y.payWallet ? { pay: so.status === 'unpaid' ? 'Waiting for the wallet' : 'Paid from wallet' } : {}), pin: so.pin, id: so.id, payPending: so.status === 'unpaid', payUrl: so.pay && so.pay.url })); if (so.id !== id) n = { ...n, ui: { ...n.ui, order: so.id } }; return n; }); })
        
        .then(() => { if (A.walletRefresh) A.walletRefresh(); })
        .catch(e => { set(s => patchOrder(s, id, y => ({ ...y, server: false, notSent: true, confirming: false, ...(y.payWallet ? { payWallet: false, pay: 'Not charged' } : {}) }))); srvHooks.error('The restaurant has not received this order and you were not charged: ' + e.message + ' Open the order and tap Try again.'); }); } return true; };
export function install_server_0() {
/* Courier, chef and caterer payouts are still recorded on this device only. On a live server that would show a payout that never happened, so it is switched off there until it is wired to the server. */
/* Chef and courier payouts go through the server like the restaurant's: it checks the balance, holds the money and queues the bank transfer. */
const wireWithdraw = (name, role, key, bankOf, hold, pull) => { const f = A[name]; if (!f) return; A[name] = amount => { if (!(srvOn() && tokenOf(role))) return f(amount); if (S.admin.payoutHold[hold]) return { error: 'Payouts are on hold while we review your account. Contact support.' }; const b = bankOf(S[key] || {}) || {}, code = BANK_CODE[b.bank], acct = String(b.acct || ''); if (!(amount >= 1000)) return { error: 'Enter an amount of at least ₦1,000.' }; if (!/^\d{10}$/.test(acct) || !code) return { error: 'Add a 10-digit payout account from the list of banks first.' }; return req('POST', '/wallet/withdraw', { amount: Math.round(amount * 100) / 100, accountNumber: acct, bankCode: code, accountName: b.name }, role).then(() => pull().then(() => ({ ok: true }))).catch(e => ({ error: e.message })); }; };
wireWithdraw('withdrawChef', 'chef', 'chefAcct', c => c.bank, 'payout:chef', chefBalPull);
wireWithdraw('withdrawCourier', 'courier', 'courier', c => c.payout, 'payout:courier', courierBalPull);
for (const [name, role] of [['withdrawCaterer', 'caterer']]) { const f = A[name]; if (!f) continue; A[name] = (...a) => (srvOn() && tokenOf(role) ? { error: 'Withdrawals are paid out by the FoodVerse team while the app is in live testing. Nothing is recorded here, so no pretend payout appears.' } : f(...a)); }
/* Things that would move money or settle a contract only on this device. On a server contract the server does them (its own timers settle a no-deal and release payments); on a live server a deduction cannot be taken from a balance the server holds. */
{ const f = A.settleNoDeal; if (f) A.settleNoDeal = (id, ...r) => (isSrv(id) ? { error: 'The server settles this by itself when the time is up.' } : f(id, ...r)); }
{ const f = A.catFast; if (f) A.catFast = (id, ...r) => (isSrv(id) ? { error: 'Not available on a server contract.' } : f(id, ...r)); }
Object.entries(MAP).forEach(([name, [action, pf, role]]) => {
  const orig = A[name];
  A[name] = (id, ...rest) => {
    if (!isSrv(id)) return orig(id, ...rest);
    if (!srvOn()) return { error: 'This contract lives on the server. Reconnect under Admin > Live server to continue.' };
    const who = role || S.session.role; if (!tokenOf(who)) return { error: 'Your role is not linked to the server.' };
    srvAct(id, action, pf ? pf(...rest) : {}, who); return { ok: true };
  };
});
origResolve = A.adm.resolve;
A.adm.resolve = (kind, id, opts) => {
  if (!isSrv(id)) return origResolve(kind, id, opts);
  if (!allow('resolve')) return DENY;
  if (!srvOn() || !tokenOf('admin')) return { error: 'Reconnect to the server first.' };
  srvAct(id, 'resolve', { outcome: opts.outcome, amount: Math.round(opts.amount || 0), note: opts.note }, 'admin'); set(s => admLog(s, 'Dispute decision sent to server', id, opts.outcome)); return { ok: true };
};
/* Chargebacks on server contracts: the server freezes, refunds and records the loss; this screen only asks and mirrors the answer. */
{
  const co = A.gov.chargeback.open, cd = A.gov.chargeback.decide;
  const mirror = (kind, ref) => { const c = kind === 'chef' ? S.bookings.find(x => x.id === ref) : cateringOf(S, ref); const cb = c && c.chargeback; if (!cb) return;
    set(s => ({ ...s, admin: { ...s.admin, chargebacks: [{ id: cb.id, kind, ref, amount: cb.amount, reason: cb.reason, ts: cb.ts, state: cb.state, by: cb.by, frozen: cb.frozen, ts2: cb.at, by2: cb.by2, note: cb.note || '', loss: cb.loss, recovered: cb.recovered }, ...s.admin.chargebacks.filter(x => x.ref !== ref || x.id !== cb.id)] } })); };
  const call = async (ref, kind, action, payload) => { try { const r = await req('POST', `/contracts/${ref}/actions`, { action, payload }, 'admin'); await srvSync(); mirror(kind, ref); return r.pending ? { ok: true, pending: true, note: 'Sent to a second admin for approval.' } : { ok: true }; } catch (e) { return { error: e.message }; } };
  A.gov.chargeback.open = x => { if (!isSrv(x.ref)) return co(x); if (!String(x.reason || '').trim()) return { error: 'Record the reason the bank gave.' }; return call(x.ref, x.kind, 'chargebackOpen', { reason: x.reason }); };
  A.gov.chargeback.decide = (id, outcome, note) => { const cb = S.admin.chargebacks.find(x => x.id === id); if (!cb || !isSrv(cb.ref)) return cd(id, outcome, note);
    if (!['won', 'lost'].includes(outcome) || !String(note || '').trim()) return { error: 'A decision needs an outcome and a note.' };
    return call(cb.ref, cb.kind, outcome === 'won' ? 'chargebackWon' : 'chargebackLost', { note }); };
}
{ const orig = A.submitPlan;
  A.submitPlan = () => {
    if (!srvOn() || S.session.role !== 'customer' || !tokenOf('customer')) return orig();
    const h = S.ui.hire, p = h && h.plan; if (!p || p.kind === 'one') return orig();
    const addr = S.user.addresses.find(a => a.id === h.addressId) || S.user.addresses[0], area = addr.line.split(',')[1]?.trim() || 'Lagos', r = orig(); if (r.error) return r;
    const plan = (S.plans || []).find(x => x.id === r.plan), list = S.bookings.filter(b => plan.bookingIds.includes(b.id)).sort((a, b) => plan.bookingIds.indexOf(a.id) - plan.bookingIds.indexOf(b.id));
    const ids = new Set(plan.bookingIds), tag = f => set(s => ({ ...s, bookings: s.bookings.map(b => (ids.has(b.id) ? f(b) : b)) }));
    tag(b => ({ ...b, server: true, srvPending: true }));
    req('POST', '/plans', { providerId: h.chefId, planId: plan.id, planKind: plan.kind, promo: h.promo, items: list.map(b => { const dd = PL.dayDraft(h, p, b.date); return { id: b.id, draft: { ...dd, time: b.time || h.time, area, ...dayDrop(S, chefOf(S, h.chefId), h, dd), plan: undefined } }; }) }, 'customer')
      .then(() => { tag(b => { const { srvPending, ...rest } = b; return rest; }); return srvSync(); })
      .catch(e => { set(s => ({ ...s, bookings: s.bookings.filter(b => !ids.has(b.id)), plans: (s.plans || []).filter(x => x.id !== plan.id) })); srvHooks.error('The server refused the plan: ' + e.message); });
    return r;
  }; }
/* Later phases of a plan are added to the same plan on the server, and booked days change through the contract itself (the customer pays any extra through the payment provider). */
{ const orig = A.planPhaseBook;
  A.planPhaseBook = (planId, phaseId) => {
    if (!srvOn() || S.session.role !== 'customer' || !tokenOf('customer')) return orig(planId, phaseId);
    const p0 = (S.plans || []).find(x => x.id === planId), first = p0 && S.bookings.find(b => b.planId === planId); if (p0 && first && !first.server) return orig(planId, phaseId);
    const r = orig(planId, phaseId); if (r.error) return r;
    const plan = (S.plans || []).find(x => x.id === planId), ph = plan.phases.find(x => x.id === phaseId), ids = new Set(ph.bookingIds), list = S.bookings.filter(b => ids.has(b.id)).sort((a, b) => a.date.localeCompare(b.date));
    const addr = S.user.addresses.find(a => a.id === plan.base.addressId) || S.user.addresses[0], area = addr.line.split(',')[1]?.trim() || 'Lagos', tag = f => set(s => ({ ...s, bookings: s.bookings.map(b => (ids.has(b.id) ? f(b) : b)) }));
    tag(b => ({ ...b, server: true, srvPending: true }));
    req('POST', '/plans', { providerId: plan.chefId, planId, planKind: plan.kind, append: true, items: list.map(b => { const dd = PL.dayDraft(plan.base, plan, b.date); return { id: b.id, draft: { ...dd, time: b.time, area, ...dayDrop(S, chefOf(S, plan.chefId), plan.base, dd), plan: undefined } }; }) }, 'customer')
      .then(() => { tag(b => { const { srvPending, ...rest } = b; return rest; }); return srvSync(); })
      .catch(e => { set(s => ({ ...s, bookings: s.bookings.filter(b => !ids.has(b.id)), plans: s.plans.map(x => (x.id === planId ? { ...x, bookingIds: x.bookingIds.filter(i => !ids.has(i)), phases: x.phases.map(y => (y.id === phaseId ? { ...y, state: 'scheduled', bookingIds: [] } : y)) } : x)) })); srvHooks.error('The server refused the phase: ' + e.message); });
    return r;
  }; }
{ const orig = A.bookingChange;
  A.bookingChange = (id, patch) => {
    const b = S.bookings.find(x => x.id === id); if (!b || !b.server) return orig(id, patch);
    if (!srvOn() || !tokenOf('customer')) return { error: 'Reconnect under Admin > Live server to change this order.' };
    const chef = (S.chefs || []).find(c => c.id === (b.chefId || b.providerId)) || CHEFS.find(c => c.id === (b.chefId || b.providerId)), lock = PL.changeLock(b); if (lock) return { error: lock };
    const delta = chef ? PL.applyPatch(chef, b, patch || {}).delta : 0;
    return (async () => {
      try { const r = await req('POST', `/contracts/${id}/actions`, { action: 'changeSession', payload: { patch } }, 'customer');
        if (r.intent) { const c = await req('POST', '/payments/confirm', { reference: r.intent.reference }, 'customer'); if (c.status !== 'paid') { await srvSync(); return { pending: `Pay ${'₦' + Number(r.intent.amount).toLocaleString('en-NG')} to finish adding these dishes.` }; } }
      } catch (err) { await srvSync(); return { error: err.message }; }
      await srvSync(); const th = 'booking:' + id; set(s => ({ ...s, msgs: { ...s.msgs, [th]: [...(s.msgs[th] || []), { from: 'system', text: `Dishes updated. Order total changed by ${delta >= 0 ? '+' : '-'}₦${Math.abs(delta).toLocaleString('en-NG')}.`, ts: Date.now() }] } }));
      return { ok: true, delta };
    })();
  }; }
{ const orig = A.planChange;
  A.planChange = (planId, edits) => {
    const live = (edits || []).map(e => S.bookings.find(b => b.id === e.id)).filter(Boolean);
    if (!live.length || !live.every(b => b.server)) return orig(planId, edits);
    if (!srvOn() || !tokenOf('customer')) return { error: 'Reconnect under Admin > Live server to change this plan.' };
    return (async () => {
    const p = (S.plans || []).find(x => x.id === planId), chef = (S.chefs || []).find(c => c.id === (p && p.chefId)) || CHEFS.find(c => c.id === (p && p.chefId)); let delta = 0, done = 0;
    for (const e of edits) {
      const b = S.bookings.find(x => x.id === e.id), lock = PL.changeLock(b); if (lock) return { error: `${b.date}: ${lock}` };
      if (!e.patch.skip && chef) delta += PL.applyPatch(chef, b, e.patch).delta;
    }
    try {
      for (const e of edits) {
        const r = await req('POST', `/contracts/${e.id}/actions`, { action: 'changeSession', payload: { patch: e.patch } }, 'customer');
        if (r.intent) { const c = await req('POST', '/payments/confirm', { reference: r.intent.reference }, 'customer'); if (c.status !== 'paid') { await srvSync(); return { pending: `Pay ${'₦' + Number(r.intent.amount).toLocaleString('en-NG')} to finish the change for ${S.bookings.find(x => x.id === e.id).date}. ${done} of ${edits.length} days are changed so far.` }; } }
        done++;
      }
    } catch (err) { await srvSync(); return { error: `${err.message}${done ? ` ${done} of ${edits.length} days were changed before this.` : ''}` }; }
    await srvSync(); return { ok: true, n: done, delta };
    })();
  }; }
wrapSubmit('submitHire', 'chef', () => { const h = S.ui.hire, addr = S.user.addresses.find(a => a.id === h.addressId) || S.user.addresses[0]; return { providerId: h.chefId, draft: { ...h, area: addr.line.split(',')[1]?.trim() || 'Lagos', dropLine: addr.line, dropKm: h.dropKm, dropGeo: h.dropGeo || (addr && addr.lat !== '' && addr.lat != null && Number.isFinite(Number(addr.lat)) && Number.isFinite(Number(addr.lng)) ? { lat: Number(addr.lat), lng: Number(addr.lng) } : undefined) } }; });
wrapSubmit('submitCater', 'catering', () => { const e = S.ui.cater, addr = S.user.addresses.find(a => a.id === e.addressId); return { providerId: e.catererId, draft: { ...e, venueLabel: addr ? addr.line : e.venue, area: addr ? (addr.line.split(',')[1] || '').trim() || 'Lagos' : e.venue } }; });
hooks.live = srvOn; hooks.files = filesSync; hooks.srv = () => { if (srvOn()) { startSync(); if (S.session.role === 'admin' && dRev >= 0 && !dBusy && JSON.stringify(deskSnap(S)) !== dHash) { clearTimeout(deskT); deskT = setTimeout(deskSync, 700); } if (S.session.role === 'admin' && sRev >= 0 && !sBusy && JSON.stringify(shSnap(S)) !== sHash) { clearTimeout(sT); sT = setTimeout(sharedSync, 700); } if (S.session.role !== lastRole) { lastRole = S.session.role; srvSync(); } } };
A.srv = {
  fetchFile,
  on: srvOn,
  url: () => (SV && SV.url) || '',
  /* Create (or reuse) a demo customer, chef and restaurant on the server, then switch server mode on. */
  async link(url, adminToken) {
    const base = url.replace(/\/$/, ''), pwd = 'foodverse-demo1', tokens = { admin: adminToken };
    const staff = async (role, email, name, providerId) => { try { await rawReq(base, 'POST', '/admin/users', { role, name, email, password: pwd, providerId }, adminToken); } catch (e) { if (!/already/i.test(e.message)) throw e; } tokens[role] = (await rawReq(base, 'POST', '/auth/login', { email, password: pwd })).token; };
    try { tokens.customer = (await rawReq(base, 'POST', '/auth/register', { name: S.user.name, email: S.user.email, password: pwd })).token; } catch (e) { if (!/already|exists/i.test(e.message)) throw e; tokens.customer = (await rawReq(base, 'POST', '/auth/login', { email: S.user.email, password: pwd })).token; }
    await staff('chef', 'amaka@foodverse.app', 'Chef Amaka Obi', 'amaka'); await staff('restaurant', 'royal@foodverse.app', 'Royal Taste Restaurant', 'royal'); await staff('courier', 'david@foodverse.app', 'David Musa'); await staff('caterer', 'events@foodverse.app', 'Bellfield Events Catering', 'bellfield'); await staff('fleet', 'swift@foodverse.app', 'Swift Riders Ltd', 'SWF'); try { const m = menuSnap(); await rawReq(base, 'POST', '/menu', m, tokens.restaurant); menuHash = JSON.stringify(m); } catch (e) { /* published later from the restaurant app */ } try { const pa = pricingSnap('admin'), pr = pricingSnap('restaurant'); await rawReq(base, 'POST', '/pricing', pa, adminToken); pHash.admin = JSON.stringify(pa); await rawReq(base, 'POST', '/pricing', pr, tokens.restaurant); pHash.restaurant = JSON.stringify(pr); } catch (e) { /* published later */ }
    let adminEmail = null; try { adminEmail = (await rawReq(base, 'GET', '/me', undefined, adminToken)).email || null; } catch (e) { /* older servers: actions are then signed with the sign-in on this device */ }
    SV = { url: base, tokens }; sRev = -1; svSave(SV); set(s => ({ ...s, srv: { on: true, url: base, at: Date.now(), rests: ['royal'], ...(adminEmail ? { admin: adminEmail } : {}) } })); lastRole = null; startSync(); await srvSync(); return { ok: true };
  },
  off() { SV = null; sRev = -1; rRev = {}; rHash = {}; svSave(null); clearInterval(tm); tm = null; set(s => ({ ...s, srv: { on: false }, bookings: s.bookings.filter(b => !b.server), caterings: (s.caterings || []).filter(b => !b.server) })); return { ok: true }; },
  sync: srvSync,
};
if (srvOn()) hooks.srv();
}

export function install_server_1() {
{ const po = A.placeOrder; A.placeOrder = a => { const rest = S.cart.rest, r = po(a); if (r && r.ok && srvOn() && tokenOf('customer') && ((S.srv || {}).rests || ['royal']).includes(rest)) sendOrder(r.id); return r; }; }
A.resendOrder = id => { const o = S.orders.find(x => x.id === id && x.mine); if (!o || !o.notSent) return { error: 'This order was already sent.' }; if (!srvOn() || !tokenOf('customer')) return { error: 'Not connected to the server. Check your connection and try again.' }; set(s => patchOrder(s, id, y => ({ ...y, notSent: false }))); return { ok: sendOrder(id) }; };
[['acceptOrder', 'restaurant', 'accept', (id, mins) => ({ mins })], ['declineOrder', 'restaurant', 'decline', (id, reason) => ({ reason })], ['markReady', 'restaurant', 'ready'], ['cancelOrder', 'customer', 'cancel'], ['acceptJob', 'courier', 'claim'], ['setOrderVehicle', 'restaurant', 'vehicle', (id, need) => ({ need })], ['setChefOrderVehicle', 'chef', 'vehicle', (id, need) => ({ need })], ['courierStep', 'courier', 'step']].forEach(([name, role, action, bodyFn]) => {
  const f = A[name]; A[name] = (...a) => { const o = S.orders.find(x => x.id === a[0]); const r = f(...a); if (o && o.server && !(r && r.error) && srvOn() && tokenOf(role)) { const go = b => srvOrd(role, a[0], action, b || (bodyFn ? bodyFn(...a) : {}));
      /* a rider taking a chef's meal shares where they are, so the trip to the kitchen is paid too */
      if (action === 'claim' && o.kind === 'chef' && typeof navigator !== 'undefined' && navigator.geolocation) navigator.geolocation.getCurrentPosition(p => go({ here: { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) } }), () => go(), { timeout: 4000, maximumAge: 60000 }); else go(); } return r; }; });
/* What the rider rides is also told to the server, which prices the vehicle line when they take a job. */
{ const sv = A.setVehicle; if (sv) A.setVehicle = (v, ...r) => { const x = sv(v, ...r); if (srvOn() && tokenOf('courier') && v && ['Bicycle', 'Motorbike', 'Tricycle', 'Car'].includes(v.type)) req('POST', '/courier/vehicle', { vehicle: v.type }, 'courier').catch(() => {}); return x; }; }
/* The kitchen's map point also goes to the server, which measures every booking's distance from it. */
{ const pushAvail = () => { if (srvOn() && tokenOf('chef')) { const c = S.chefAcct || {}; const cf = (S.chefs || []).find(x => x.id === c.id) || {}; req('POST', '/chef/availability', { days: c.days || [], blocked: c.blocked || [], maxPerDay: c.maxPerDay || 3, hours: cf.hours || null }, 'chef').catch(() => {}); } };
  const pushListing = () => { if (srvOn() && tokenOf('chef')) { const c = (S.chefs || []).find(x => x.id === (S.chefAcct || {}).id); if (c && c.rate && c.rate.portion > 0) req('POST', '/chef/listing', { name: c.name, tagline: c.tagline, area: c.area, cuisine: c.cuisine, modes: c.modes, days: (S.chefAcct || {}).days || c.days, portion: c.rate.portion, hour: c.rate.hour, travel: c.travel }, 'chef').catch(() => {}); } };
  { const f = A.setCover; if (f) A.setCover = (id, on) => { const r = f(id, on); if (srvOn() && tokenOf('chef') && id === (S.chefAcct || {}).id) req('POST', '/chef/cover', { on: !!on }, tokenOf('chef')).catch(() => {}); return r; }; }
  ['setChefRates', 'chefProfile'].forEach(k => { const f = A[k]; if (f) A[k] = (...a) => { const r = f(...a); pushListing(); pushAvail(); return r; }; }); { const f = A.setChefHours; if (f) A.setChefHours = (...a) => { const r = f(...a); pushAvail(); return r; }; }
  ['chefDay', 'chefBlock', 'chefCapacity'].forEach(k => { const f = A[k]; if (f) A[k] = (...a) => { const r = f(...a); pushAvail(); return r; }; }); }
{ const cd = A.chefDishRates; if (cd) A.chefDishRates = (...a) => { const r = cd(...a); if (r && r.ok && srvOn() && tokenOf('chef')) req('POST', '/chef/dish-rates', { rates: r.rates }, 'chef').catch(() => {}); return r; }; }
{ const ck = A.chefKitchen; if (ck) A.chefKitchen = (...a) => { const r = ck(...a), k = a[0] || {}; if (srvOn() && tokenOf('chef') && Number.isFinite(Number(k.lat)) && Number.isFinite(Number(k.lng))) { const me = (S.chefs || []).find(c => c.id === S.chefId || c.mine); req('POST', '/chef/kitchen-location', { lat: Number(k.lat), lng: Number(k.lng), where: me && me.kitchen && me.kitchen.where, name: me && me.name }, 'chef').catch(() => {}); } return r; }; }
/* A rider who turns down the job they were offered: the server hands it to the next rider in merit at once. */
{ const dj = A.declineJob; A.declineJob = id => { const o = S.orders.find(x => x.id === id); if (o && o.server && o.offer && o.offer.mine && srvOn() && tokenOf('courier')) { srvOrd('courier', id, 'refuse', {}); return { ok: true }; } return dj(id); }; }
{ const ho = A.handover; A.handover = (id, pin) => { const o = S.orders.find(x => x.id === id); if (!(o && o.server && srvOn() && tokenOf('restaurant'))) return ho(id, pin);
  return req('POST', `/orders/${id}/handover`, { pin }, 'restaurant').then(r => { mergeOrders([r.order], 'restaurant'); return { ok: true }; }).catch(e => ({ error: e.message })); }; }
{ const cd = A.completeDelivery; A.completeDelivery = (id, pin) => { const o = S.orders.find(x => x.id === id); if (!(o && o.server && srvOn() && tokenOf('courier'))) return cd(id, pin);
  /* the server checks the code (the courier's phone never holds it); only then does the courier's screen move on */
  return req('POST', `/orders/${id}/deliver`, { pin }, 'courier').then(r => { set(s => patchOrder(s, id, x => ({ ...x, pin: String(pin) }))); mergeOrders([r.order], 'courier'); const res = cd(id, pin); return res; }).catch(e => ({ error: e.message })); }; }
/* an admin acting for a restaurant that has no app of its own, and cancelling any open server order with a refund; always signed with the admin's name */
A.adm.orderAct = (id, action, body) => { if (!allow('resolve')) return Promise.resolve(DENY); const o = S.orders.find(x => x.id === id); if (!(o && o.server && srvOn() && tokenOf('admin'))) return Promise.resolve({ error: 'This order is not held on the server.' });
  return req('POST', `/orders/${id}/${action}`, body || {}, 'admin').then(r => { mergeOrders([r.order], 'admin'); return { ok: true }; }).catch(e => ({ error: e.message })); };
{ const co = A.adm.cancelOrder; A.adm.cancelOrder = id => { const o = S.orders.find(x => x.id === id); if (o && o.server && !allow('resolve')) return DENY; if (o && o.server && srvOn() && tokenOf('admin')) { A.adm.orderAct(id, 'cancel').then(r => { if (r.error) srvHooks.error(r.error); }); return; } return co(id); }; }
A.srv.enableRest = async (id, on) => { if (!allow('*')) return DENY; if (!srvOn() || !tokenOf('admin') || id === 'royal') return { error: 'Not available.' };
  try { if (on) { const m = menuSnap(id); await req('POST', '/menu', { rest: id, ...m }, 'admin'); await req('POST', '/pricing', { rest: id, offers: pricingSnap(id).offers }, 'admin'); } else { await req('POST', '/menu', { rest: id, dishes: null }, 'admin'); delete otherHash[id]; }
    await restListSync('admin'); return { ok: true }; } catch (e) { return { error: e.message }; } };
/* A restaurant, courier or customer device signs in with its own account on the server. A restaurant account carries the restaurant it belongs to, and the phone app then shows that restaurant's menu and orders. */
A.srv.connect = async (url, email, password) => {
  const base = String(url || '').trim().replace(/\/$/, ''); if (!/^https?:\/\//.test(base)) return { error: 'Enter the server address, starting with https://' };
  try { const j = await rawReq(base, 'POST', '/auth/login', { email, password }), role = j.user && j.user.role; if (!role || role === 'admin') return { error: 'Use the Live server page in the admin console for an admin account.' };
    SV = { url: (SV && SV.url === base ? SV.url : base), tokens: { ...((SV && SV.url === base && SV.tokens) || {}), [role]: j.token } }; svSave(SV);
    set(s => { const n = { ...s, ...(role === 'courier' ? { fleetMe: j.user.fleet ? { fleet: j.user.fleet, riderId: j.user.riderId, status: j.user.fleetStatus || 'active', email: j.user.email } : null } : {}), srv: { on: true, url: base, at: Date.now(), rests: (s.srv && s.srv.rests) || ['royal'], ...(s.srv && s.srv.admin ? { admin: s.srv.admin } : {}) } }; return role === 'restaurant' && j.user.providerId ? enterRest(n, j.user.providerId, (restOf(j.user.providerId) || {}).name) : n; });
    lastRole = null; startSync(); await srvSync(); return { ok: true, role, rest: j.user.providerId || null };
  } catch (e) { return { error: e.message }; } };
}

export { lcPull, filesSync, fetchFile, restBalPull, chefBalPull, courierBalPull, extraSync, srvHooks, SVK, svSave, SV, setSV, srvOn, tokenOf, isSrv, rawReq, req, mergeServer, syncing, srvSync, srvTM, mergeTm, myTicketsSync, deskSnap, dRev, dHash, dBusy, deskAdopt, deskSync, srvAct, MAP, origResolve, wrapSubmit, lastRole, tm, deskT, startSync, GOVK, govOf, shSnap, sRev, sHash, sBusy, sT, shAdopt, sharedSync, SRV_NOTE, stOf, menuSnap, rRev, rHash, rBusy, restSnap, restAdopt, restStateSync, menuHash, menuSync, pricingSnap, pHash, pricingSync, localOf, mergeOrders, otherHash, otherRestSync, restListSync, mergeServerRests, mergeHash, ordersSync, srvOrd, sendOrder };

/* Assign a waiting order to a named rider: a person's decision, recorded on the order. On the server the order records who assigned it. */
A.adm.assignRider = (id, name) => {
  if (!allow('resolve') && !allow('orders')) return Promise.resolve(DENY); const o = S.orders.find(x => x.id === id); if (!o) return Promise.resolve({ error: 'Order not found.' }); if (o.courier) return Promise.resolve({ error: 'A rider already has this order.' });
  if (o.server) return A.adm.orderAct(id, 'assign', { name });
  const now = Date.now(); set(s => admLog({ ...s, orders: s.orders.map(x => (x.id === id ? { ...x, courier: { name, pid: 'c-' + name, assignedBy: s.session.email }, cstep: 0, tAssign: now } : x)) }, 'order.assign', id, name)); return Promise.resolve({ ok: true });
};

/* client status links: when a server is connected, the plain statuses are published so the client can open a real page */
export function install_server_2() {
  const pushLinks = id => {
    const role = S.session.role; if (!srvOn() || !tokenOf(role)) return; const b = (S.caterings || []).find(x => x.id === id); if (!b) return;
    const d = ED.deskOf(S, id), st = ED.statusOf(b, d, kitOf(S, b.catererId), S.catTeam || []);
    d.links.filter(l => ED.linkState(l) === 'ok').forEach(l => req('POST', '/status/link', { token: l.token, expires: l.expires, type: b.type || 'Event', when: b.date + ' ' + b.time, statuses: ['diet', 'safety', 'delivery'].map(k => ({ k, text: ED.STATUS_TEXT[k][st[k]] })) }, role).catch(() => {}));
  };
  if (A.events) {
    const mk = (k, after) => { const f = A.events[k]; if (f) A.events[k] = (...a) => { const r = f(...a); after(a, r); return r; }; };
    mk('linkCreate', a => { A.events.scan(a[0]); pushLinks(a[0]); });
    mk('scan', a => pushLinks(a[0]));
    mk('linkRevoke', a => { const role = S.session.role; if (srvOn() && tokenOf(role)) req('POST', '/status/revoke', { token: a[1] }, role).catch(() => {}); });
    A.events.publicUrl = token => (srvOn() && SV && SV.url ? SV.url.replace(/\/$/, '') + '/s/' + token : null);
    A.events.refreshLinks = () => { (S.caterings || []).forEach(b => { if (ED.deskOf(S, b.id).links.some(l => ED.linkState(l) === 'ok')) { A.events.scan(b.id); } }); };
  }
}

/* Chat on orders and bookings. A message is kept on this device first, then sent to the server so the other side reads it on their own phone. Nothing is lost if the server is off: the message stays here and goes out with the next one. */
export function install_server_3() {
  { const h = A.hr, f = h && h.recoverFromWallet; if (f) h.recoverFromWallet = (...a) => (srvOn() ? { error: 'Balances are held by the server, so a deduction cannot be taken here. Take it from the next pay run instead.' } : f(...a)); }
  const kinds = /^(order|booking|catering):/, last = {}, queue = {};
  const live = () => { const role = S.session && S.session.role; return srvOn() && role && role !== 'admin' && !!tokenOf(role) ? role : null; };
  const send = async (thread, m, role) => { try { await req('POST', '/chat/' + thread, { id: m.id, text: m.voice ? '' : m.text, ...(m.voice ? { voice: m.voice } : {}), ...(m.reply ? { reply: m.reply.id } : {}) }, role); set(s => ({ ...s, msgs: { ...s.msgs, [thread]: (s.msgs[thread] || []).map(x => x.id === m.id ? { ...x, sent: true } : x) } })); return true; } catch (e) { return /not found|unknown|closed/i.test(e.message || '') ? 'skip' : false; } };
  const flush = async thread => {
    if (queue[thread]) { queue[thread] = 'again'; return; } queue[thread] = true;
    try { const role = live(); if (!role) return; for (const m of (S.msgs[thread] || [])) { if (!m.id || m.sent || m.from === 'system' || m.srv) continue; const r = await send(thread, m, role); if (r === false) break; if (r === 'skip') set(s => ({ ...s, msgs: { ...s.msgs, [thread]: (s.msgs[thread] || []).map(x => x.id === m.id ? { ...x, sent: true } : x) } })); } } finally { const again = queue[thread] === 'again'; queue[thread] = false; if (again && live()) setTimeout(() => flush(thread), 0); }
  };
  const threads = () => {
    const out = [];
    (S.orders || []).forEach(o => { if (o.id && !['delivered', 'cancelled', 'declined', 'failed'].includes(o.status) || (o.id && S.msgs['order:' + o.id])) out.push('order:' + o.id); });
    (S.bookings || []).filter(b => b.server).forEach(b => out.push('booking:' + b.id));
    (S.caterings || []).filter(b => b.server).forEach(b => out.push('catering:' + b.id));
    return [...new Set(out)].filter(t => kinds.test(t)).slice(0, 24);
  };
  A.chat = {
    out: (thread, m) => { if (kinds.test(thread) && m && m.id && live()) flush(thread); },
    async pull() {
      const role = live(); if (!role || hidden()) return;
      for (const th of threads()) {
        let r; try { r = await req('GET', '/chat/' + th + '?after=' + (last[th] || 0), null, role); } catch (e) { continue; }
        const have = new Set((S.msgs[th] || []).map(x => x.id)), fresh = (r.msgs || []).filter(x => !have.has(x.id));
        if (r.msgs && r.msgs.length) last[th] = Math.max(last[th] || 0, ...r.msgs.map(x => x.ts));
        if (fresh.length) set(s => ({ ...s, msgs: { ...s.msgs, [th]: [...(s.msgs[th] || []), ...fresh.map(x => ({ id: x.id, from: x.from, text: x.voice ? '' : x.text, ts: x.ts, srv: true, sent: true, ...(x.voice ? { voice: x.voice } : {}), ...(x.reply ? { reply: x.reply } : {}) }))].sort((a, b) => (a.ts || 0) - (b.ts || 0)) } }));
        await flush(th);
      }
    },
    reset: () => { Object.keys(last).forEach(k => delete last[k]); },
  };
}
