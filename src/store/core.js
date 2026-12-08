import { useSyncExternalStore } from 'react';
import * as INV from '../data/invariants';
import * as IDB from './idb';
import { DISHES, RESTAURANTS, CHEFS, EXTRAS } from '../data/seed';
import { sha256 } from '../core/sha256';
import * as C from '../engine/contract';
import { stockSync, defBooks, booksOf } from '../data/books';
import * as MM from '../data/menumod';
import { uid, isoDay, addDays, DAYS, serviceTs, naira, setDisplay, VAT } from '../core/format';
import { raw } from './gov';
import { ADMIN_ACCOUNTS, restDocs, seed, seedAdmin, seedApplications, seedCaterings, seedDispute, seedOffers, seedPartners } from './seed';
import { by, syncCat, syncRests } from './selectors';
import { detectUrgent } from './partners';



const KEY = 'fv.state.v3';
const pw = p => sha256('fv:' + p);
const T = () => Date.now();
const MIN = 60000;

/* ============================== storage ============================== */
function fromRaw(raw) {
  try { if (raw) { const s = JSON.parse(raw); if (s && s.v === 3) { { const sa = seedAdmin(Date.now()); s.admin = { ...sa, ...(s.admin || {}), cfg: { ...sa.cfg, ...((s.admin || {}).cfg || {}) } }; ADMIN_ACCOUNTS.forEach(a => { if (!s.accounts.some(x => x.email === a.email)) s.accounts.push({ ...a, pw: pw('foodverse') }); }); if (!s.rest.docs) s.rest.docs = restDocs(Date.now()); if (!s.partners) s.partners = seedPartners(Date.now()); if (!s.applications.length && !s.appSeeded) { s.applications = seedApplications(Date.now()); s.appSeeded = true; } if (!s.bookings.some(b => b.id === 'HC-20344')) s.bookings.push(seedDispute(Date.now())); } s.rest.services = s.rest.services || { catering: true, chef: false, chefOnsite: false }; if (!s.chefs.some(c => c.id === 'royalkit')) s.chefs.push(JSON.parse(JSON.stringify(CHEFS.find(c => c.id === 'royalkit')))); if (s.autoV !== 2) { s.auto = true; s.autoV = 2; } if (!s.caterings) s.caterings = seedCaterings(Date.now()); else s.caterings = s.caterings.map(b => { const p = b.price; if (!p || !(p.deposit > p.total)) return b; /* repairs bookings saved while the deposit was wrongly 30 times the total */ const pct = (s.admin && s.admin.cfg && s.admin.cfg.depositPct != null ? s.admin.cfg.depositPct : 30), dep = Math.round(p.total * pct / 10000) * 100, e = b.escrow || {}, extra = Math.max(0, (e.paid || 0) - dep); return { ...b, price: { ...p, deposit: dep, balance: p.total - dep }, ...(b.escrow ? { escrow: { ...e, held: (e.held || 0) + extra, paid: (e.paid || 0) - extra } } : {}) }; }); { const demo = seed().accounts.filter(x => /@foodverse\.app$/.test(x.email)); const have = new Map((s.accounts || []).map(x => [x.email, x])); s.accounts = [...(s.accounts || []).map(x => { const d = demo.find(y => y.email === x.email); return d && x.pw !== d.pw && !x.pwSet && !x.setup ? { ...x, pw: d.pw } : x; }), ...demo.filter(x => !have.has(x.email))]; } if (!s.crewDemo) { s.crewDemo = true; const c4 = seedCaterings(Date.now()).find(x => x.id === 'CT-30318'); if (c4 && !s.caterings.some(x => x.id === 'CT-30318')) { s.caterings.push(c4); s.eventDesk = { ...(s.eventDesk || {}), 'CT-30318': { staff: [{ id: 'CT-1001', name: 'Kemi Adeyemi', role: 'Head chef' }] } }; } } if (!s.offers) s.offers = seedOffers(Date.now()); s.ui = { caterer: 'royal', catering: null, cater: null, ...s.ui }; return s; } } } catch (e) { /* storage unavailable */ }
  return null;
}
function load() { let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { /* no localStorage */ } return fromRaw(raw) || seed(); }
const hooks = { tidy: () => {}, srv: null, live: null, files: null };
let S = load(); const setS = v => { S = v; };
const syncCfg = () => { const c = S.admin && S.admin.cfg; setDisplay(S.session && S.session.role === 'customer' && S.user ? S.user.currency || 'NGN' : 'NGN', c && c.rates); if (c && c.vatPct != null) VAT.pct = c.vatPct; if (c) { C.CFG.chefFeePct = c.chefFeePct; C.CFG.caterFeePct = c.caterFeePct; C.CFG.depositPct = c.depositPct; for (const k of ['cancelFreeHrs', 'cancelMidHrs', 'cancelMidPct', 'cancelLatePct', 'lateStepMin', 'lateStepPct', 'lateMaxPct', 'custCutMin', 'noDealChefPct', 'windowAnswerHrs']) if (Number.isFinite(c[k])) C.CFG[k] = c[k]; } };
syncCfg();
const subs = new Set();
let timer = null;
/* Saved data goes to IndexedDB (hundreds of MB). Where that is not available it stays in localStorage, which holds about 5 million characters.
   We measure what we save, tidy old bulky data before the room runs out, and warn early. */
let STORE_CAP = 4.8e6, storeChars = 0, storeWarned = 0, useIdb = false, idbBusy = false, idbNext = null, backupCache = null;
const chan = (() => { try { return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('fv-state') : null; } catch (e) { return null; } })();
const flushIdb = () => { if (idbBusy || idbNext == null) return; idbBusy = true; const j = idbNext; idbNext = null; IDB.idbSet(KEY, j).then(() => { try { localStorage.removeItem(KEY); } catch (e) { /* */ } }).catch(() => { useIdb = false; STORE_CAP = 4.8e6; try { localStorage.setItem(KEY, j); } catch (x) { try { window.dispatchEvent(new CustomEvent('fv-quota')); } catch (y) { /* */ } } }).finally(() => { idbBusy = false; flushIdb(); }); };
const save = () => { const j = JSON.stringify(S); storeChars = j.length; if (useIdb) { idbNext = j; flushIdb(); try { chan && chan.postMessage(j); } catch (e) { /* too large to broadcast: the other window picks it up on its next load */ } return j.length; } localStorage.setItem(KEY, j); return j.length; };
function persist() { clearTimeout(timer); timer = setTimeout(() => {
  try { save(); } catch (e) { try { hooks.tidy(); save(); } catch (x) { try { window.dispatchEvent(new CustomEvent('fv-quota')); } catch (y) { /* no window */ } return; } }
  if (storeChars / STORE_CAP >= 0.8 && Date.now() - storeWarned > 120000) { storeWarned = Date.now(); try { window.dispatchEvent(new CustomEvent('fv-storage', { detail: storeChars / STORE_CAP })); } catch (y) { /* no window */ } } }, 250); }
/* two windows of the same browser (an admin in one, a restaurant in the other) share the saved state; each keeps its own sign-in */
const adoptOther = raw => { try { const n = JSON.parse(raw); clearTimeout(timer); S = { ...n, session: S.session, ui: S.ui || n.ui }; subs.forEach(f => f()); } catch (x) { /* ignore a half-written copy */ } };
try { window.addEventListener('storage', e => { if (e.key !== KEY || !e.newValue || useIdb) return; adoptOther(e.newValue); }); } catch (e) { /* no window */ }
if (chan) chan.onmessage = e => { if (typeof e.data === 'string') adoptOther(e.data); };
try { window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); timer = null; try { save(); } catch (e) { /* */ } } }); } catch (e) { /* no window */ }
/* Called once before the first screen: moves to IndexedDB (copying what the old localStorage version saved), and reads the saved copy. */
const ready = (async () => {
  if (!IDB.available()) return false;
  try {
    const raw = await IDB.idbGet(KEY), q = await IDB.quota();
    useIdb = true; STORE_CAP = Math.max(4.8e6, Math.min(400e6, q ? q.quota * 0.4 : 100e6));
    if (raw) { const n = fromRaw(raw); if (n) { S = n; syncCfg(); subs.forEach(f => f()); try { hooks.srv && hooks.srv(); } catch (e) { /* */ } } }
    else { try { const old = localStorage.getItem(KEY); if (old) { idbNext = old; flushIdb(); } else { idbNext = JSON.stringify(S); flushIdb(); } } catch (e) { /* */ } }
    try { backupCache = await IDB.idbGet('fv.backup') || null; if (!backupCache) { const b = localStorage.getItem('fv.backup'); if (b) { backupCache = JSON.parse(b); IDB.idbSet('fv.backup', backupCache).then(() => localStorage.removeItem('fv.backup')).catch(() => {}); } } } catch (e) { /* */ }
    return true;
  } catch (e) { useIdb = false; return false; }
})();
const storeInfo = () => ({ idb: useIdb, cap: STORE_CAP });
const getBackup = () => backupCache; const putBackup = b => { backupCache = b; if (useIdb) return IDB.idbSet('fv.backup', b).then(() => true).catch(() => { try { localStorage.setItem('fv.backup', JSON.stringify(b)); return true; } catch (e) { return false; } }); try { localStorage.setItem('fv.backup', JSON.stringify(b)); return Promise.resolve(true); } catch (e) { return Promise.resolve(false); } };
const forgetState = () => { try { localStorage.removeItem(KEY); } catch (e) { /* */ } if (useIdb) IDB.idbDel(KEY).catch(() => {}); };
const priceWatch = (prev, s) => { if (prev.menu === s.menu) return s; const hist = { ...(s.priceHist || {}) }; let ch = false, flags = [], n = (s.menumod || { n: 0 }).n;
  const lim = s.menumod && s.menumod.cfg ? s.menumod.cfg.priceStepPct : 50, open = d => ((s.menumod || {}).items || []).some(i => i.dish === d && i.status === 'open');
  const by = new Map(prev.menu.map(d => [d.id, d]));
  s.menu.forEach(d => { const o = by.get(d.id); if (o && o.price !== d.price && Number.isFinite(d.price) && Number.isFinite(o.price)) { ch = true; hist[d.id] = [{ at: Date.now(), from: o.price, to: d.price, by: s.session.email || s.session.role }, ...(hist[d.id] || [])].slice(0, 20); const pct = o.price ? Math.abs(d.price - o.price) / o.price * 100 : 100; if (lim > 0 && pct >= lim && !open(d.id) && !flags.some(f => f.dish === d.id)) { n++; flags.push({ id: 'MM-' + String(n).padStart(4, '0'), dish: d.id, name: d.name, rest: d.rest, reason: 'price', note: 'Price changed from ' + o.price + ' to ' + d.price + ' (' + Math.round(pct) + '%). Check it is intended.', status: 'open', by: 'system', auto: true, at: Date.now() }); } } });
  if (!ch) return s; const mm = s.menumod || MM.defMenuMod(); return { ...s, priceHist: hist, ...(flags.length ? { menumod: { ...mm, n, items: [...flags, ...mm.items] } } : {}) }; };
/* Live-money tripwire: while linked to a server, no balance may change on this device except by a read-back from the server (setSrv). Anything else is logged so tests (and admins) can see it. */
const moneyKey = s => [s.wallet && s.wallet.balance, s.rest && s.rest.balance, s.chefAcct && s.chefAcct.balance, s.courier && s.courier.balance, s.catAcct && s.catAcct.balance].concat(Object.values(s.restBank || {}).map(r => r && r.rest && r.rest.balance), Object.values(s.chefBank || {}).map(c => c && c.balance)).join('|');
let srvCtx = 0;
function setSrv(fn) { srvCtx++; try { set(fn); } finally { srvCtx--; } }
function set(fn) { const prev = S; S = fn(S); try { if (!srvCtx && hooks.live && hooks.live() && moneyKey(prev) !== moneyKey(S)) { const L = (globalThis.__fvMoneyLocal = globalThis.__fvMoneyLocal || []); try { console.warn('FV-MONEY-LOCAL ' + moneyKey(prev) + ' -> ' + moneyKey(S) + ' @ ' + String(new Error().stack || '').split('\n').slice(2, 7).map(x => x.trim().slice(0, 100)).join(' < ')); } catch (e) { /* ignore */ } if (L.length < 50) L.push({ at: Date.now(), from: moneyKey(prev), to: moneyKey(S), where: String(new Error().stack || '').split('\n').slice(2, 6).map(x => x.trim().slice(0, 90)).join(' < ') }); } } catch (e) { /* the tripwire must never break an action */ } if (globalThis.__FV_INV__) { try { for (const v of INV.check(S)) globalThis.__FV_INV__.add(v); } catch (e) { globalThis.__FV_INV__.add('checker crashed: ' + e.message); } } try { S = priceWatch(prev, S); } catch (e) { /* history must never break an action */ } try { S = detectUrgent(prev, S); } catch (e) { /* alerts must never break an action */ } try { S = stockSync(S); } catch (e) { /* books must never break an action */ } try { syncRests(S); syncCat(S); } catch (e) { /* listing must never break an action */ } syncCfg(); persist(); subs.forEach(f => f()); if (hooks.srv) hooks.srv(); }
const sub = f => { subs.add(f); return () => subs.delete(f); };
/* a dish is searchable by nutrition once all five numbers are real numbers; 0 g is a valid answer (a drink has no protein) */
const nutOk = d => ['kcal', 'protein', 'carbs', 'fat', 'fiber'].every(k => d[k] !== '' && d[k] != null && Number.isFinite(+d[k]) && +d[k] >= 0) && +d.kcal > 0;
const getState = () => S;
const subscribe = f => sub(f);
const useStore = () => useSyncExternalStore(sub, () => S);
export { setSrv, ready, storeInfo, getBackup, putBackup, forgetState, KEY, pw, T, MIN, load, hooks, S, setS, syncCfg, subs, timer, STORE_CAP, storeChars, storeWarned, save, persist, priceWatch, set, sub, nutOk, getState, subscribe, useStore };
