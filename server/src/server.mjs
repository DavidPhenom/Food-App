import { kobo, r2, addM, subM, sameM, ltM, parseMoney } from '../../src/data/money.js';
import { makeRouter } from './routing.mjs';
import { REGS, regCheck } from './regs.mjs';
import { noopNotifier, notifierFromEnv } from './notify.mjs';
import { makeVapid, sendPush } from './webpush.mjs';
/* Re-runs the register rules on the server. The app already checks them; this makes the server refuse a save the rules would not have allowed
   (wrong starting status, an action not valid from the current status, a short reason, a missing second person, a record removed or edited without a recorded action). */
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]])) : x));
/* Server-side rules for the governance records (refunds, trust flags, review and menu moderation, offers, zones, welfare, pricing).
   The app enforces these already; the server refuses a save that breaks them, so a modified browser cannot skip a key.
   The first save of a collection is accepted as the starting set. Lists only grow; settings need the Super admin. */
const LISTS = { refunds: 'list', trust: 'flags', moderation: 'items', comp: 'offers', zones: 'list', fleet: 'reports', menumod: 'items', pricing: 'proposals' };
const CFGS = { refunds: ['cfg'], trust: ['cfg'], comp: ['items', 'cfg', 'sla'], fleet: ['cfg'], menumod: ['cfg'], pricing: ['guard'] };
export function verifyGov(stored, next, can, me, eligible, bad) {
  const st = stored || {};
  for (const [name, col] of Object.entries(next)) {
    if (['cases', 'legal', 'privacy', 'docs', 'register', 'restOps', 'books'].includes(name)) { verifyOther(name, st[name], col, can, me, eligible, bad); continue; }
    if (!(name in LISTS)) { if (name === 'playbooks') continue; throw bad('Unknown record set: ' + name + '.'); }
    const old = st[name]; if (!old) continue;
    const key = LISTS[name], ol = old[key] || [], nl = (col && col[key]) || [], byId = new Map(ol.map(r => [r.id, r])), seen = new Set();
    if (!Array.isArray(nl)) throw bad(name + ' is malformed.');
    nl.forEach(r => { if (!r || typeof r.id !== 'string' || seen.has(r.id)) throw bad('Duplicate or missing id in ' + name + '.'); seen.add(r.id); });
    ol.forEach(r => { if (!seen.has(r.id)) throw bad('Record ' + r.id + ' cannot be removed. Records are never deleted.'); });
    for (const k of CFGS[name] || []) if (canon(col[k]) !== canon(old[k]) && !can('*')) throw bad('Only the Super admin can change the settings of ' + name + '.');
    const sepOk = (perm, taken, flagged) => { if (!taken.includes(me)) return true; return !!flagged && eligible(perm, taken).length === 0; };
    for (const r of nl) {
      const o = byId.get(r.id);
      if (!o) {
        if (name === 'refunds') { if (r.status !== 'requested' || r.requestedBy !== me || !can('refunds.request')) throw bad('A new refund must start as requested, by you, with the request power.'); }
        else if (name === 'trust') { if (r.status !== 'open' || r.by !== me || !(can('risk') || can('suspend') || can('resolve'))) throw bad('A new flag must start open, by you.'); }
        else if (name === 'moderation') { if (r.status !== 'reported' || r.by !== me) throw bad('A new reported review must start as reported, by you.'); }
        else if (name === 'menumod') { if (r.status !== 'open' || !(r.by === me || (r.auto === true && r.by === 'system'))) throw bad('A new menu flag must start open, by you.'); }
        else if (name === 'comp') { if (r.by !== me) throw bad('An offer must be recorded under your own name.'); const it = (old.items || []).find(x => x.id === r.item); if (!it || !it.on || (it.type === 'credit' && r.amount > it.max)) throw bad('An offer is over its limit or not in the catalogue.'); }
        else if (name === 'zones') { if (!can('zones')) throw bad('Your role cannot add zones.'); }
        else if (name === 'fleet') { if (r.status !== 'open' || r.by !== me) throw bad('A new welfare report must start open, by you.'); }
        continue;
      }
      if (canon(o) === canon(r)) continue;
      if (name === 'refunds') {
        if (o.order !== r.order || o.amount !== r.amount || o.requestedBy !== r.requestedBy) throw bad('Refund ' + r.id + ': order, amount and requester cannot change.');
        if (o.status === r.status) throw bad('Refund ' + r.id + ' changed without a status change.');
        const to = r.status, from = o.status;
        if (from === 'requested' && to === 'approved') { if (!can('refunds.approve') || r.approvedBy !== me) throw bad('Refund ' + r.id + ' must be approved by you, with the approval power.'); if (!sepOk('refunds.approve', [r.requestedBy], r.soloApprove)) throw bad('Refund ' + r.id + ': a different admin must approve it.'); }
        else if (from === 'requested' && to === 'declined') { if (!can('refunds.approve')) throw bad('Refund ' + r.id + ': you cannot decline.'); }
        else if (from === 'approved' && to === 'executed') { if (!can('refunds.execute') || r.executedBy !== me) throw bad('Refund ' + r.id + ' must be paid out by you, with the payout power.'); if (!sepOk('refunds.execute', [r.requestedBy, o.approvedBy], r.soloExecute)) throw bad('Refund ' + r.id + ': someone who neither asked for nor approved it must pay it out.'); const ref = String(r.ref || ''); if (ref && nl.some(x => x.id !== r.id && x.status === 'executed' && x.ref === ref)) throw bad('Payment reference ' + ref + ' is already used.'); }
        else if (from === 'executed' && to === 'reversed') { if (!can('refunds.execute')) throw bad('Refund ' + r.id + ': you cannot reverse.'); }
        else throw bad('Refund ' + r.id + ': that status change is not allowed.');
      } else if (name === 'trust') {
        if (o.status === 'open' && r.status === 'recommended') { if (!can('risk')) throw bad('Only trust staff can recommend a restriction.'); }
        else if (o.status === 'recommended' && (r.status === 'restricted' || r.status === 'declined')) { if (!can('suspend') || !r.decision || r.decision.by !== me) throw bad('Flag ' + r.id + ' must be decided by you, with the suspension power.'); if (!sepOk('suspend', [o.rec && o.rec.by], r.decision.solo)) throw bad('Flag ' + r.id + ': a different admin must decide.'); }
      } else if (name === 'moderation') {
        const last = (r.log || [])[(r.log || []).length - 1];
        if (o.status === 'reported' && (r.status === 'hidden' || r.status === 'kept')) { if (!last || last.by !== me || !sepOk('resolve', [o.by], last.solo)) throw bad('Review ' + r.id + ': someone other than the reporter must decide.'); }
        else if (o.status === 'appealed' && (r.status === 'restored' || r.status === 'upheld')) { const ex = [o.by, ...(o.log || []).filter(l => l.what === 'hidden').map(l => l.by)]; if (!last || last.by !== me || !sepOk('resolve', ex, last.solo)) throw bad('Review ' + r.id + ': someone who neither reported nor hid it must decide the appeal.'); }
      } else if (name === 'menumod') {
        if (o.status === 'down' && r.status === 'restored') { if (!r.restored || r.restored.by !== me || !sepOk('merchant', [o.down && o.down.by], r.restored.solo)) throw bad('Menu flag ' + r.id + ': someone else must put it back on sale.'); }
      }
    }
  }
}
/* cases, agreements, data-protection records and verification documents: they only grow, closed cases stay closed,
   each kind of change needs its power, and a document cannot be verified by the person who recorded it while someone else could. */
const growOnly = (old, next, key, bad, label) => { const a = (old && old[key]) || [], b = (next && next[key]) || []; if (!Array.isArray(b)) throw bad(label + ' is malformed.'); const seen = new Set(b.map(x => x && x.id)); a.forEach(x => { if (!seen.has(x.id)) throw bad(label + ': ' + x.id + ' cannot be removed.'); }); return { a, b }; };
function verifyOther(name, old, col, can, me, eligible, bad) {
  if (!old) return; const same = canon(old) === canon(col); if (same) return;
  if (name === 'cases') {
    const { a, b } = growOnly(old, col, 'list', bad, 'Cases'); const by = new Map(a.map(x => [x.id, x]));
    for (const c of b) { const o = by.get(c.id); if (!o) { if (!(can('cases') || can('resolve')) || c.by !== me) throw bad('A new case must be opened by you, with the cases power.'); continue; }
      if (canon(o) === canon(c)) continue; if (!(can('cases') || can('resolve'))) throw bad('Your role cannot change cases.');
      if (o.status === 'closed' && c.status === 'closed') throw bad('Case ' + c.id + ' is closed and cannot be edited.'); if (o.status !== 'closed' && c.status === 'closed' && (!c.closed || c.closed.by !== me)) throw bad('Case ' + c.id + ' must be closed under your own name.'); }
    return;
  }
  if (name === 'register') {
    if (!can('register')) throw bad('Only compliance or the Super admin can change the information register.');
    const oe = old.edits || {}, ne = (col && col.edits) || {};
    for (const id of Object.keys(oe)) { if (!ne[id]) throw bad('Register edit ' + id + ' cannot be removed.'); const oh = oe[id].hist || [], nh = ne[id].hist || []; if (nh.length < oh.length || canon(nh.slice(0, oh.length)) !== canon(oh)) throw bad('The change history of ' + id + ' cannot be rewritten.'); }
    for (const id of Object.keys(ne)) { const h = ne[id].hist || [], o = (oe[id] && oe[id].hist || []).length; for (const x of h.slice(o)) if (x.by !== me) throw bad('A register change must be recorded under your own name.'); } return;
  }
  if (name === 'books') {
    const PERM = { inspections: 'foodsafety', fsrecords: 'foodsafety', compliance: 'legal', settlements: 'payouts', chargebacks: 'payouts', vehicles: 'fleet', equipment: 'hr', raci: 'hr', sharing: 'privacy', partnerperf: 'analytics', secincidents: 'sys' };
    const orows = old.rows || {}, nrows = (col && col.rows) || {};
    for (const bk of new Set([...Object.keys(orows), ...Object.keys(nrows)])) {
      if (!PERM[bk]) throw bad('Unknown record book ' + bk + '.'); const o = orows[bk] || [], n = nrows[bk] || [];
      if (canon(o) === canon(n)) continue; if (!can(PERM[bk])) throw bad('You cannot change the ' + bk + ' book.');
      if (n.length < o.length) throw bad('Rows in ' + bk + ' cannot be removed.');
      o.forEach((r, i) => { const x = n[i]; if (!x || x.id !== r.id || x.at !== r.at || x.by !== r.by) throw bad('Row ' + r.id + ' cannot be replaced.'); const oh = r.hist || [], nh = x.hist || []; if (nh.length < oh.length || canon(nh.slice(0, oh.length)) !== canon(oh)) throw bad('The history of ' + r.id + ' cannot be rewritten.'); if (nh.length === oh.length && (canon(x.v) !== canon(r.v) || x.status !== r.status)) throw bad('A change to ' + r.id + ' needs a history entry.'); for (const h of nh.slice(oh.length)) if (h.by !== me) throw bad('A change must be recorded under your own name.'); });
      for (const x of n.slice(o.length)) if (x.by !== me || (x.hist || []).length) throw bad('A new row must be recorded under your own name.');
    }
    return;
  }
  if (name === 'restOps') {
    if (!can('restprofile')) throw bad('Only onboarding, merchant success or the Super admin can change restaurant records.');
    const or = old.rest || {}, nr = (col && col.rest) || {}, od = old.dish || {}, nd = (col && col.dish) || {};
    for (const id of Object.keys(or)) { if (!nr[id]) throw bad('Restaurant record ' + id + ' cannot be removed.'); const ol = or[id].log || [], nl = nr[id].log || []; if (nl.length < ol.length || canon(nl.slice(0, ol.length)) !== canon(ol)) throw bad('The change log of ' + id + ' cannot be rewritten.'); const ob = or[id].branches || [], nb = nr[id].branches || []; ob.forEach(b => { if (!nb.some(x => x.id === b.id)) throw bad('Branch ' + b.id + ' cannot be removed.'); }); }
    for (const id of Object.keys(nr)) { const ol = (or[id] && or[id].log) || []; for (const x of (nr[id].log || []).slice(ol.length)) if (x.by !== me) throw bad('A change must be recorded under your own name.'); }
    for (const id of Object.keys(od)) { if (!nd[id]) throw bad('Menu detail for ' + id + ' cannot be removed.'); const oh = od[id].hist || [], nh = nd[id].hist || []; if (nh.length < oh.length || canon(nh.slice(0, oh.length)) !== canon(oh)) throw bad('The version history of ' + id + ' cannot be rewritten.'); }
    for (const id of Object.keys(nd)) { const oh = (od[id] && od[id].hist) || []; for (const x of (nd[id].hist || []).slice(oh.length)) if (x.by !== me) throw bad('A version must be recorded under your own name.'); }
    return;
  }
  if (name === 'legal') {
    if (!can('legal')) throw bad('Only a role with the agreements power can change legal records.');
    for (const k of ['accepts', 'policies', 'obligations', 'agreements']) growOnly(old, col, k, bad, 'Legal ' + k); return;
  }
  if (name === 'privacy') {
    if (!(can('privacy') || can('privacy.requests'))) throw bad('Only a role with the data-protection power can change those records.');
    for (const k of ['consents', 'requests', 'breaches', 'vendors', 'activities']) growOnly(old, col, k, bad, 'Privacy ' + k);
    if ((canon(old.cfg) !== canon(col.cfg) || canon(old.retention) !== canon(col.retention)) && !can('privacy')) throw bad('Retention and deadlines need the data-protection power.'); return;
  }
  if (name === 'docs') {
    if (!can('docs')) throw bad('Only a role with the document power can change verification records.');
    const oe = old.events || [], ne = col.events || []; if (ne.length < oe.length || canon(ne.slice(0, oe.length)) !== canon(oe)) throw bad('The document event history was altered.');
    if (canon(old.cfg) !== canon(col.cfg) && !(can('docs.config') || can('*'))) throw bad('Changing verification rules needs the rules power.');
    const keep = old.recs || {}, now = col.recs || {};
    Object.keys(keep).forEach(k => { if (!(k in now)) throw bad('A document record cannot be removed.'); });
    for (const [k, r] of Object.entries(now)) { const o = keep[k]; if (!o || canon(o) === canon(r)) continue;
      if (r.status === 'verified' && o.status !== 'verified') { if (r.reviewer !== me) throw bad('A document must be verified under your own name.'); if (!r.method) throw bad('Say how it was checked.'); if (o.by === me && !o.legacy && eligible('docs', [me]).length) throw bad('You recorded this document, so a different person must verify it.'); } }
  }
}
export function verifyRegs(stored, next, can, me, bad) {
  Object.keys(stored || {}).forEach(id => { if (!(id in next)) throw bad('Register ' + id + ' is missing from the save. Registers are never deleted.'); });
  for (const [rid, rows] of Object.entries(next)) {
    const g = REGS.find(x => x.id === rid); if (!g) throw bad('Unknown register: ' + rid + '.');
    const old = stored && stored[rid]; if (!old) continue; /* the first save of a register is the starting set */
    const ids = new Set(); rows.forEach(r => { if (ids.has(r.id)) throw bad('Duplicate record ' + r.id + '.'); ids.add(r.id); });
    old.forEach(r => { if (!ids.has(r.id)) throw bad('Record ' + r.id + ' cannot be removed. Records are never deleted.'); });
    const byId = new Map(old.map(r => [r.id, r]));
    for (const r of rows) {
      const o = byId.get(r.id);
      if (!o) { if (r.st !== g.start || (r.hist && r.hist.length)) throw bad('New record ' + r.id + ' must start as "' + g.start + '".'); if (!can(g.perm)) throw bad('Your role cannot add to ' + g.nav.toLowerCase() + '.'); continue; }
      const oh = o.hist || [], nh = r.hist || [];
      if (nh.length < oh.length || canon(nh.slice(0, oh.length)) !== canon(oh)) throw bad('The history of ' + r.id + ' was altered.');
      const add = nh.slice(oh.length);
      if (!add.length) { if (canon(r) !== canon(o)) throw bad('Record ' + r.id + ' changed without a recorded action.'); continue; }
      if (add.length > 4) throw bad('Too many actions on ' + r.id + ' in one save.');
      let cur = o; const ctx = { me, can, high: can('registers') };
      for (const h of add) {
        const i = g.acts.findIndex(a => a[0] === h.act); if (i < 0) throw bad('Unknown action on ' + r.id + '.');
        if (h.who !== me) throw bad('An action on ' + r.id + ' is recorded under a different administrator.');
        if (String(h.why || '').trim().length < 10) throw bad('A reason of at least 10 characters is needed on ' + r.id + '.');
        if (h.from !== cur.st || h.to !== g.acts[i][2]) throw bad('The status change on ' + r.id + ' does not match its rules.');
        const why = regCheck(g, cur, i, ctx); if (why) throw bad(r.id + ': ' + why);
        cur = { ...cur, ...(g.acts[i][4] ? g.acts[i][4](cur, ctx) : {}), st: g.acts[i][2], hist: [...(cur.hist || []), h] };
      }
      const dateish = /^\d{4}-\d{2}-\d{2}$/; if (dateish.test(String(cur.test)) && dateish.test(String(r.test))) cur = { ...cur, test: r.test };
      if (canon(cur) !== canon(r)) throw bad('Record ' + r.id + ' does not match the actions recorded on it.');
    }
  }
}

export { decrypt, verifyVapid } from './webpush.mjs';
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { openDb, emptyData } from './db.mjs';
import { openPgDb, resetPg, rawPg } from './pgdb.mjs';
import { openPgPair } from './pgpair.mjs';
import { startKeepAlive } from './keepalive.mjs';
import { copyDb, writeChecked } from './dbcopy.mjs';
import { faceFromEnv } from './faceid.mjs';
import { smsFromEnv } from './sms.mjs';
import { SERVICES, GROUPS, seal, validate, synthEnv } from './svcaccounts.mjs';
import { idFromEnv } from './idcheck.mjs';
import { fcmFromEnv } from './fcm.mjs';
import { makeAiGateway, aiFromEnv, mockModel, anthropicModel, TOOLS as AI_TOOLS } from './aihelper.mjs';
import { offsiteFromEnv, pushOffsite, encryptBackup, decryptBackup, clean as cleanErr } from './offsite.mjs';
export { startKeepAlive, openPgPair, openPgDb, resetPg, rawPg, emptyData, copyDb, openDb, encryptBackup, decryptBackup, pushOffsite, offsiteFromEnv };
import * as T from './totp.mjs';
import { makeAuth, hashPassword, checkPassword, limiter } from './auth.mjs';
import { mockProvider, paystackProvider } from './providers.mjs';
import { HttpError, bad, forbid, notFound, conflict, uid, isStr, isInt, isMoney, safeEq } from './util.mjs';
import * as K from './contracts.mjs';
import * as E from './escrow.mjs';
import * as C from '../../src/engine/contract.js';
import * as HR from '../../src/data/hr.js';
import * as GEO from '../../src/data/geo.js';
import * as AR from '../../src/data/attreg.js';
import * as TR from '../../src/data/trace.js';
import * as ETA from '../../src/data/eta.js';
import * as LY from '../../src/data/loyalty.js';
import * as DP from '../../src/data/dupes.js';
import * as DN from '../../src/data/dine.js';
import * as SCH from '../../src/data/sched.js';
import * as GRP from './groups.mjs';
import * as PP from './paypw.mjs';
import * as PK from './passkey.mjs';
import * as RL from '../../src/data/roles.js';
import * as PF from '../../src/data/profiles.js';
import { CHEFS } from '../../src/data/seed.js';
import { CATERERS } from '../../src/data/catering.js';

/* FoodVerse API. Zero runtime dependencies. The contract engine is the same code the browser app uses
   (src/engine), but here it is the only place where contracts are created, advanced and paid. */

import { emailNotifier as _en, chainNotifier as _cn, notifierFromEnv as _nfe } from './notify.mjs';
export * as KE from '../../src/engine/catering.js';
export { CATERERS, C, CHEFS, paystackProvider, mockProvider, _en as emailNotifier, _cn as chainNotifier, _nfe as notifierFromEnv, faceFromEnv, aiFromEnv, mockModel, anthropicModel, AI_TOOLS, smsFromEnv, idFromEnv, fcmFromEnv };
const pub = u => ({ id: u.id, email: u.email, name: u.name, role: u.role, adminRole: u.adminRole || null, providerId: u.providerId || null, ...(u.fleet ? { fleet: u.fleet, riderId: u.riderId, fleetStatus: u.fleetStatus || 'active' } : {}), ...(u.role === 'admin' ? { mfa: !!(u.mfa && u.mfa.on) } : {}) });
import * as AD from '../../src/data/autodispatch.js';
import * as ORD from './orders.mjs';
import * as WL from './wallet.mjs';
import * as LCS from './lastcall.mjs';
import * as RS from './rshifts.mjs';
import * as RC from '../../src/data/ratecard.js';
import * as VH from '../../src/data/vehicle.js';
import * as CP from '../../src/data/courierpay.js';
import * as RT from './route.mjs';
import * as OPS from './ops.mjs';
import fs from 'node:fs';
const ROLES = ['customer', 'chef', 'restaurant', 'courier', 'caterer', 'fleet', 'admin'];

const VERSION = process.env.FV_VERSION || process.env.RENDER_GIT_COMMIT?.slice(0, 7) || '1.0.0';
export function createApp({ failover = false, leaseSec = +process.env.FV_LEASE_SEC || 120, instance = process.env.FV_INSTANCE || '', db: injectedDb, dir = './data', copyDir = process.env.FV_BACKUP_COPY_DIR || '', secret = process.env.FV_SECRET, provider = mockProvider(), notifier = noopNotifier(), clock = () => Date.now(), corsOrigin = process.env.FV_CORS || '', quiet = false, pushFetch = fetch, routeFetch = fetch, offsite = offsiteFromEnv(), face = faceFromEnv(), sms = smsFromEnv(), ai = aiFromEnv(), aiOfferAll = false, idc = idFromEnv(), fcm = fcmFromEnv(), rateLimit = +process.env.FV_RATE_LIMIT || 0, trustProxy = +process.env.FV_TRUST_PROXY || 0 } = {}) {
  const router = makeRouter({ fetchImpl: routeFetch });
  if (!secret || secret.length < 16) throw new Error('Set FV_SECRET to a random string of at least 16 characters.'); if (/^(change[-_ ]?me|your[-_ ]?secret|secret|password|default|example)$/i.test(secret)) throw new Error('FV_SECRET is a placeholder. Set it to a long random string.');
  const db = injectedDb || openDb(dir);
  /* ---- one active copy at a time ----
     With `failover`, several copies of this server may share one database. Only the holder of the database lease answers; the others reply "standing by" until the
     holder stops (or its lease runs out), then the first request to a standby takes over, after loading what the old holder saved. The lease is renewed by real requests
     only, so an idle server does not keep the database awake. The version check on every save is a second guard against two copies writing. */
  const LEASE_MS = Math.max(1, leaseSec) * 1000, ME = instance || (os.hostname() + '-' + process.pid + '-' + crypto.randomBytes(3).toString('hex')), leaseOn = !!(failover && db.lease);
  let leader = !leaseOn, lastOk = 0, lastTry = 0, epochSeen = 0, inflight = null;
  const fresh = () => !leaseOn || (leader && Date.now() - lastOk < LEASE_MS - Math.min(5000, LEASE_MS / 4));
  const ensureLeader = async () => {
    if (!leaseOn) return true; const now = Date.now(); if (leader && now - lastOk < LEASE_MS / 2) return true; if (!leader && now - lastTry < 1000) return false;
    if (inflight) return inflight;
    inflight = (async () => { lastTry = Date.now();
      try { if (!leader && db.reselect) await db.reselect();   // a standby first finds out which database the active copy is using
        const ep = await db.lease.acquire(ME, LEASE_MS); if (!ep) { if (leader) log('lease', 'another copy took over; standing by'); leader = false; return false; }
        if (!leader || ep !== epochSeen) { await db.reload(); log('lease', 'this copy is now active'); epochSeen = ep; leader = true; setImmediate(() => { sweep().catch(() => {}); }); } lastOk = Date.now(); return true;
      } catch (e) { if (leader && Date.now() - lastOk < LEASE_MS - Math.min(5000, LEASE_MS / 4)) return true; leader = false; return false; }
      finally { inflight = null; } })();
    return inflight;
  };
  const auth = makeAuth(secret), loginLimit = limiter(8, 60e3), REQUIRE_MFA = process.env.FV_REQUIRE_2FA === '1', mfaReq = () => REQUIRE_MFA || !!((db.read().policy || {}).requireMfa), roleOn = d => process.env.FV_ROLE_LOGIN === 'on' || !!((d.policy || {}).roleLogin), mfaFor = (d, a) => mfaReq() || (a && a.role === 'admin' && roleOn(d) && RL.LOGIN(((d.users.find(x => x.id === a.sub) || {}).adminRole) || 'super').mfa);
  K.applyConfig(db.read().config); K.setChefRates(db.read().dishRates || {}); K.setChefListings(db.read().chefListings || {});
  const log = (...a) => { if (!quiet) console.log(new Date().toISOString(), ...a); };

  /* ---------- shared helpers ---------- */
  const sealOf = e => crypto.createHash('sha256').update([e.prev, e.id, e.ts, e.who, e.action, e.target, e.detail].join('|')).digest('hex');
  /* Each entry carries the hash of the one before it, so an edited or removed entry breaks the chain from that point on. */
  const audit = (d, who, action, target, detail) => { const last = d.audit[d.audit.length - 1], e = { id: uid('A'), ts: clock(), who, action, target, detail: detail || '', prev: (last && last.hash) || 'GENESIS' }; e.hash = sealOf(e); d.audit.push(e); if (d.audit.length > 2000) d.audit.splice(0, d.audit.length - 2000); return e; };
  /* A random id each phone or browser makes for itself. Accounts that share one are worth a look; it is not proof, since families share phones. */
  const seeDevice = async (userId, req) => { const dev = String((req && req.headers && req.headers['x-fv-device']) || ''); if (!/^[A-Za-z0-9\-]{8,40}$/.test(dev)) return; await db.tx(d => { d.devices = d.devices || {}; const l = d.devices[dev] = d.devices[dev] || []; if (!l.includes(userId)) { l.push(userId); if (l.length > 20) l.shift(); } const keys = Object.keys(d.devices); if (keys.length > 5000) delete d.devices[keys[0]]; }); };
  const verifyChain = list => { let prev = null, checked = 0, legacy = 0; for (const e of list) { if (!e.hash) { legacy++; continue; } if (prev !== null && e.prev !== prev) return { ok: false, at: e.id, checked, legacy, why: 'The link to the previous entry is broken.' }; if (sealOf(e) !== e.hash) return { ok: false, at: e.id, checked, legacy, why: 'This entry was changed after it was written.' }; prev = e.hash; checked++; } return { ok: true, checked, legacy }; };
  /* ---------- admin roles, two-person approval, offers ---------- */
  const PERMS = RL.PERMS;   // shared with the browser: src/data/roles.js
  const adminRoleOfUser = (d, a) => { const u = d.users.find(x => x.id === a.sub); return (u && u.adminRole) || 'super'; };
  const hasPerm = (d, a, perm) => a.role === 'admin' && ((PERMS[adminRoleOfUser(d, a)] || []).includes('*') || (PERMS[adminRoleOfUser(d, a)] || []).includes(perm));
  const needPerm = (d, a, perm) => { if (!hasPerm(d, a, perm)) throw forbid('Your admin role is not allowed to do this.'); };
  const dualOn = d => d.users.filter(u => u.role === 'admin' && !u.disabled).length > 1;
  /* Is there another admin, besides the one asking, who may approve this? */
  const approvers = (d, actor, perm) => d.users.filter(u => u.role === 'admin' && !u.disabled && u.id !== actor.sub && (PERMS[u.adminRole || 'super'] || []).some(x => x === '*' || x === perm));
  const bindOf = (type, payload) => crypto.createHash('sha256').update(JSON.stringify([type, payload])).digest('hex');
  /* With nobody to approve it, a sensitive change is blocked. Emergency access (super admin, 15 minutes, reviewed later) is the only way through, and never for money. */
  const emergency = (d, actor, type, summary, money) => {
    if (money) throw conflict('No other admin can approve this, and money movements cannot use emergency access. Add a second admin first.');
    const g = d.glass; if (!g || g.until <= clock() || g.by !== actor.email) throw conflict('No independent admin can approve this, so it is blocked. Add a second admin, or open emergency access (super admin only).');
    (d.reviews = d.reviews || []).push({ id: 'BG-' + uid('', 6), ts: clock(), by: actor.email, type, summary, reason: g.reason, status: 'open' }); audit(d, actor.email, 'emergency:action', type, summary);
  };
  const request = (d, actor, type, summary, payload, perm) => { const id = 'AP-' + uid('', 6); d.approvals.push({ id, type, summary, by: actor.email, byId: actor.sub, ts: clock(), status: 'pending', payload, perm, bound: bindOf(type, payload) }); audit(d, actor.email, 'approval:request', id, summary); return { pending: true, approvalId: id }; };
  const isNewCust = (d, id) => !d.contracts.some(c => c.customerId === id);
  const offerLive = (o, now) => !!o.on && (!o.startsAt || o.startsAt <= now) && (!o.endsAt || o.endsAt > now);
  const promoOf = (d, scope, code) => { const c = String(code || '').trim().toUpperCase(); return c ? (d.promos || []).find(p => p.on && p.code === c && (p.scope === scope || p.scope === 'all')) : null; };
  const discountsFor = (d, scope, target, custId, now, code) => {
    const list = (d.offers || []).filter(o => o.scope === scope && offerLive(o, now) && (!o.target || o.target === target) && (!o.newOnly || (custId && isNewCust(d, custId))));
    const prov = list.filter(o => o.by !== 'admin'), plat = list.filter(o => o.by === 'admin');
    const pr = promoOf(d, scope, code);
    return { providerPct: Math.min(90, prov.reduce((t, o) => t + o.pct, 0)), feePct: Math.min(100, plat.reduce((t, o) => t + o.pct, 0)), ids: list.map(o => o.id), names: list.map(o => o.name), ...(pr ? { code: { code: pr.code, type: pr.type, value: pr.value, cap: pr.cap || 0 } } : {}) };
  };
  const clean = s => String(s || '').trim().slice(0, 600);
  const offerOwner = a => (a.role === 'admin' ? 'admin' : a.role === 'chef' ? 'chef:' + a.pid : a.role === 'restaurant' || a.role === 'caterer' ? 'cat:' + a.pid : null);
  /* The caller's address. Behind a host's proxy every request seems to come from the proxy, so FV_TRUST_PROXY=<number of proxies in front> reads the address
     the nearest trusted proxy recorded (counting from the right, which a caller cannot forge). With 0 the socket address is used. */
  const clientIp = req => { const sock = req.socket.remoteAddress || ''; if (!trustProxy) return sock; const parts = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean); return parts[parts.length - trustProxy] || sock; };
  /* Web Push is sent to an address the caller supplies, so only the real browser push services are allowed (otherwise the server could be aimed at internal addresses). */
  const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com', ...String(process.env.FV_PUSH_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean)];
  const pushUrlOk = u => { try { const x = new URL(u); if (x.protocol !== 'https:' || x.username || x.password || (x.port && x.port !== '443')) return false; const h = x.hostname.toLowerCase(); if (/^[\d.]+$/.test(h) || h.includes(':') || h === 'localhost') return false; return PUSH_HOSTS.some(a => h === a || h.endsWith('.' + a)); } catch { return false; } };
  const rl = rateLimit ? limiter(rateLimit, 60e3) : null, rlPost = rateLimit ? limiter(Math.max(20, Math.floor(rateLimit / 3)), 60e3) : null;
  const actorOf = req => { const h = req.headers.authorization || ''; if (!h.startsWith('Bearer ')) throw new HttpError(401, 'Sign in first.'); const t = auth.verify(h.slice(7)); if (t.kind) throw new HttpError(401, 'Sign in again.'); if (t.role === 'guest') return { sub: 'GUEST', role: 'guest', pid: null, email: 'guest', name: 'Guest', mfa: false }; const u = db.read().users.find(x => x.id === t.sub); if (!u || u.disabled) throw new HttpError(401, 'This account is not active.'); if (u.tokensFrom && !(t.iat >= u.tokensFrom)) throw new HttpError(401, 'Sign in again.'); return { sub: u.id, role: u.role, pid: u.providerId || null, email: u.email, name: u.name, mfa: !!t.mfa }; };
  /* ---- admin sessions: signed out after a period with no activity (FV_ADMIN_IDLE_MIN, default 30, 0 = off). Only actions count (anything but a plain read, and the page's own "I am here" call), not the automatic background refresh, so a tab left open on a shared screen does not keep the session alive. The token cannot be reused afterwards. ---- */
  const ADMIN_IDLE = (process.env.FV_ADMIN_IDLE_MIN === undefined ? 30 : Math.max(0, +process.env.FV_ADMIN_IDLE_MIN || 0)) * 60e3;
  const adminIdle = async (actor, active) => {
    const now = clock(), u = db.read().users.find(x => x.id === actor.sub); if (!u) return;
    if (u.lastSeen && now - u.lastSeen > ADMIN_IDLE) { await db.tx(d => { const x = d.users.find(y => y.id === actor.sub); if (x) { x.lastSeen = 0; x.tokensFrom = Date.now(); audit(d, x.email, 'auth:idle-signout', x.id, ''); } }); throw new HttpError(401, 'You were signed out after a period of inactivity. Sign in again.'); }
    if ((active || !u.lastSeen) && now - (u.lastSeen || 0) > 60e3) await db.tx(d => { const x = d.users.find(y => y.id === actor.sub); if (x) x.lastSeen = now; });
  };
  /* ---- a refused request from someone who is signed in is written to the audit trail (at most one line a minute for the same person and place, and 20 an hour), so a wrongly refused person can be traced and probing shows up ---- */
  const denySeen = new Map(), denyHour = new Map();
  const auditDenied = async (actor, method, pathname, why) => {
    const now = clock(), k = actor.sub + '|' + method + ' ' + pathname; if (now - (denySeen.get(k) || 0) < 60e3) return; const h = (denyHour.get(actor.sub) || []).filter(t => now - t < 3600e3); if (h.length >= 20) return;
    denySeen.set(k, now); h.push(now); denyHour.set(actor.sub, h); if (denySeen.size > 5000) denySeen.delete(denySeen.keys().next().value); if (denyHour.size > 5000) denyHour.delete(denyHour.keys().next().value);
    await db.tx(d => { audit(d, actor.email, 'auth:denied', method + ' ' + pathname.slice(0, 120), String(why || '').slice(0, 120)); });
  };
  /* ---- reading personal data in bulk: opening documents is limited per person (30 in 10 minutes is flagged, 60 is refused); lists only flag (120 in 10 minutes). The flag is one audit line per 10 minutes. ---- */
  const readHits = new Map();
  const sensitiveRead = async (actor, what, { flag, stop }) => {
    const now = clock(), k = actor.email + '|' + what, h = (readHits.get(k) || { t: [], flagged: 0 }); h.t = h.t.filter(t => now - t < 600e3); h.t.push(now); readHits.set(k, h); if (readHits.size > 2000) readHits.delete(readHits.keys().next().value);
    if (h.t.length >= flag && now - h.flagged > 600e3) { h.flagged = now; await db.tx(d => { audit(d, actor.email, 'anomaly:bulk-read', what, h.t.length + ' reads in 10 minutes'); }); }
    if (stop && h.t.length > stop) throw new HttpError(429, 'You have opened a lot of documents in a short time. Wait a few minutes. This was recorded.');
  };
  const canSee = (c, a) => a.role === 'admin' || (a.role === 'customer' && c.customerId === a.sub) || ((a.role === 'chef' || a.role === 'restaurant' || a.role === 'caterer') && a.pid === K.providerIdOf(c)) || (a.role === 'chef' && ((c.team || {}).helpers || []).some(h => h.id === a.pid && ['invited', 'accepted'].includes(h.status)));
  const view = (c, a) => { const { payment, ...rest } = c; if (a.role !== 'admin') delete rest.chargeback; if (a.role === 'chef' && a.pid !== K.providerIdOf(c)) { delete rest.escrow; delete rest.price; delete rest.disputeNote; if (rest.team) rest.team = { ...rest.team, helpers: (rest.team.helpers || []).filter(h => h.id === a.pid) }; } if (a.role !== 'customer' && a.role !== 'admin' && a.role !== 'courier') { delete rest.drop; delete rest.dropGeo; } return { ...rest, payment: { status: payment.status, reference: payment.reference, ...(a.role === 'customer' || a.role === 'admin' ? { url: payment.url } : {}) } }; };

  /* Runs one action on a stored contract inside a transaction (the caller holds the tx). */
  /* A chef's own days off, blocked dates and most orders per day. Checked when a booking is placed. */
  const LIVE = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering'];
  const inHours = (av, t) => !av.hours || !t || (t >= av.hours.from && t <= av.hours.to);
  const availErr = (d, list) => { const seen = {}; for (const c of list) { if (c.kind !== 'chef' || !c.date) continue; const av = (d.chefAvail || {})[c.providerId]; if (!av) continue;
    if (!inHours(av, c.time)) return 'The chef takes orders between ' + av.hours.from + ' and ' + av.hours.to + '.';
    if ((av.blocked || []).includes(c.date)) return 'The chef is not available on ' + c.date + '.';
    if (Array.isArray(av.days) && av.days.length && !av.days.includes(new Date(c.date + 'T00:00:00').getDay())) return 'The chef does not work on ' + c.date + '.';
    const k = c.providerId + c.date, live = d.contracts.filter(x => x.kind === 'chef' && x.providerId === c.providerId && x.date === c.date && LIVE.includes(x.status)).length + (seen[k] || 0); seen[k] = (seen[k] || 0) + 1;
    if (live >= (av.maxPerDay || 3)) return 'The chef has reached the most orders for ' + c.date + '. Pick another day.'; } return null; };
  function apply(d, c, action, payload, actor, now) {
    const before = { ...c, escrow: { ...c.escrow }, ledger: c.ledger };
    let pl = payload; if (action === 'changeDrop') pl = { ...(payload || {}), _card: RC.cardOf((d.config || {}).rateCards, c.createdAt || now), _kitchen: c.pickup && Number.isFinite(c.pickup.lat) ? c.pickup : ((d.kitchens || {})[c.providerId] || null), _lock: (d.orders || []).some(o => o.kind === 'chef' && o.bookingId === c.id && ['pickedup', 'delivered'].includes(o.status)) };
    const res = K.act(c, action, pl, actor, now);
    /* A chef who drops an order they had already accepted gets an automatic strike on record. */
    if (!res.intent && c.kind === 'chef' && actor && actor.role === 'chef' && ['decline', 'cancel'].includes(action) && ['accepted', 'ing_sub', 'ing_ok'].includes(before.status)) {
      d.chefPenalties = d.chefPenalties || []; d.chefPenalties.unshift({ id: 'PEN-' + uid('', 5), chefId: c.providerId, contractId: c.id, date: c.date || null, at: now, reason: 'Dropped an accepted order' }); if (d.chefPenalties.length > 2000) d.chefPenalties.length = 2000;
    }
    if (res.intent) {
      const reference = 'T-' + uid('', 6); d.intents = d.intents || {};
      d.intents[reference] = { contractId: c.id, action, payload: payload || {}, actor, amount: res.intent.amount, status: 'pending' };
      Object.assign(c, res.c); c.topup = { ...c.topup, reference }; return { intent: { reference, amount: res.intent.amount, purpose: 'topup' } };
    }
    /* A change that costs more is paid from the customer's wallet (refused when the wallet cannot cover it); one that costs less goes back to the wallet. */
    const mv = Number(res.c.walletMove) || 0; delete res.c.walletMove;
    if (mv > 0) { const bal = WL.walletOf(d, c.customerId).balance; if (ltM(bal, mv)) throw conflict(`This change costs ${'₦' + mv.toLocaleString('en-NG')} more and your wallet has ${'₦' + bal.toLocaleString('en-NG')}. Add at least ${'₦' + subM(mv, bal).toLocaleString('en-NG')} to your wallet, then try again.`); WL.debit(d, c.customerId, mv, c.id, 'Extra for ' + c.id + ' (' + action + ')', now); }
    Object.assign(c, res.c); E.post(d, before, c, now, action, { walletRefund: mv < 0 }); E.postTeam(d, before, c, now, action);
    if (mv < 0) WL.credit(d, c.customerId, 'refund', r2(-mv), c.id, 'Lower price for ' + c.id + ' (' + action + ')', now);
    audit(d, actor.email || actor.role, 'contract:' + action, c.id, c.status);
    /* A chef's sealed meal becomes a real courier job. Calling again (when no rider took it) re-opens the same job. */
    if (action === 'dispatch' || action === 'recallCourier') {
      if (action === 'dispatch' && payload && VH.isNeed(payload.vehicle)) c.vehicleNeed = payload.vehicle;
      const o = ORD.chefDelivery(d, c, now, c.pickup || {});
      if (action === 'recallCourier') { if (o.courier) throw conflict('A courier already has this meal.'); o.offer = { state: 'idle', tried: [], n: 0 }; o.noCourierTold = null; o.ts = now; o.log.push({ ts: now, what: 'courier called again by the chef', by: 'chef' }); }
      ORD.dispatchTick(d, now);
    }
    if (action === 'changeDrop') ORD.requoteChef(d, c, now);
    if (action === 'markDelivered') for (const o of d.orders || []) if (o.kind === 'chef' && o.bookingId === c.id && !['delivered', 'cancelled'].includes(o.status)) { o.status = 'cancelled'; o.courier = o.courier; o.log.push({ ts: now, what: 'closed by the chef marking the meal delivered', by: actor.role }); }
    return {};
  }
  const markPaid = (d, c, now) => { if (c.payment.status === 'paid') return false; c.payment = { ...c.payment, status: 'paid', paidAt: now }; E.post(d, null, c, now, 'deposit'); audit(d, 'system', 'payment:received', c.id, String(c.price.total)); return true; };
  const offsiteStatus = () => { const log = (db.read().backupLog || []).filter(x => x.kind === 'offsite'), last = log[log.length - 1]; return { keySet: !!offsite.key, destinations: offsite.dests.map(x => x.name), serverDiskCopy: !!copyDir, pullEnabled: !!(offsite.pullToken && offsite.key), last: last ? { ts: last.ts, ok: last.ok, results: last.results } : null, files: (() => { const f = db.read().fileBackupState; return f ? { total: f.total, pending: f.pending, failed: f.failed, lastError: f.lastError || '', at: f.ts } : null; })(),
    note: !offsite.dests.length ? 'No off-site copies are set up. Add GitHub or Google Drive in the server settings.' : !offsite.key ? 'Set FV_BACKUP_KEY. Nothing is sent off the server without encryption.' : last ? (last.ok ? 'Last off-site copy worked.' : 'The last off-site copy failed for: ' + last.results.filter(x => !x.ok).map(x => x.dest).join(', ') + '.') : 'Set up. The first copy is sent with the next backup.' }; };
  /* Every evidence file leaves the server as its own encrypted object (fvfile-<id>.fvf), once, because a file never changes. The main backup carries a manifest (id, size, fingerprint) so a restore knows exactly what must be there
     and can prove nothing is missing. Nothing is skipped for size; a busy run sends a batch and the rest follow within minutes, and the status says how many are still waiting. */
  const FILE_BATCH = Math.max(5, Number(process.env.FV_BACKUP_FILES_BATCH) || 40); let fileTimer = null, filePush = Promise.resolve({ pending: 0 });
  const manifestOf = async () => { const out = []; if (!db.blobs) return out; for (const id of await db.blobs.ids()) { const f = await db.blobs.get(id); if (f) out.push({ id, size: f.meta.size, sha: f.meta.sha }); } return out; };
  const pushFilesOffsite = () => (filePush = filePush.catch(() => {}).then(async () => {
    if (!db.blobs || !offsite.dests.length || !offsite.key) return { total: 0, sent: 0, pending: 0, failed: [] };
    const ids = await db.blobs.ids(), done = db.read().fileBackups || {}, failed = []; let sent = 0, pending = 0;
    for (const dst of offsite.dests) { if (!dst.putFile) continue; const have = done[dst.name] || {}, todo = ids.filter(id => !have[id]), newly = {}; let bad = 0;
      for (const id of todo.slice(0, FILE_BATCH)) { if (bad >= 3) break; try { const f = await db.blobs.get(id); if (!f) continue; await dst.putFile('fvfile-' + id + '.fvf', encryptBackup(JSON.stringify({ id, meta: f.meta, b64: f.buf.toString('base64') }), offsite.key)); newly[id] = f.meta.sha; sent++; } catch (e) { bad++; failed.push({ dest: dst.name, id, error: cleanErr(e, dst.secrets) }); } }
      if (Object.keys(newly).length) await db.tx(d => { d.fileBackups = d.fileBackups || {}; d.fileBackups[dst.name] = { ...(d.fileBackups[dst.name] || {}), ...newly }; });
      pending = Math.max(pending, todo.length - Object.keys(newly).length); }
    await db.tx(d => { d.fileBackupState = { ts: clock(), total: ids.length, pending, failed: failed.length, lastError: failed[0] ? failed[0].dest + ': ' + failed[0].error : '' }; if (failed.length) audit(d, 'system', 'backup:files-failed', String(failed.length), failed[0].dest + ': ' + failed[0].error.slice(0, 200)); });
    if (pending > 0 && !failed.length && !fileTimer) { fileTimer = setTimeout(() => { fileTimer = null; pushFilesOffsite().catch(() => {}); }, Number(process.env.FV_BACKUP_FILES_GAP_MS) || 30000); fileTimer.unref && fileTimer.unref(); }
    return { total: ids.length, sent, pending, failed }; }));
  const takeBackupNow = async who => { const b = db.backups ? await db.backups.take(clock(), OPS.backupCfg(db.read()).keep) : OPS.takeBackup(dir, clock(), OPS.backupCfg(db.read()).keep, copyDir); await db.tx(d => { d.backupLog = (d.backupLog || []).concat({ ts: clock(), kind: 'backup', name: b.name, ok: true, by: who }).slice(-200); audit(d, who, 'backup:taken', b.name, b.bytes + ' bytes' + (copyDir ? (b.copied ? ', second copy saved' : ', second copy FAILED') : '')); });
    if (offsite.dests.length) { /* encrypted copies to GitHub / Google Drive; a failure is logged and shown, never blocks the backup */
      let res; try { const j = db.backups ? await db.backups.read(b.name) : OPS.readBackup(dir, b.name); const man = await manifestOf(); if (man.length) j.__filemanifest = man; res = await pushOffsite(offsite, b.name, JSON.stringify(j), OPS.backupCfg(db.read()).keep); const fr = await pushFilesOffsite(); b.files = { total: man.length, sent: fr.sent, pending: fr.pending, failed: fr.failed.length }; if (fr.failed.length) res = res.concat({ dest: 'files', ok: false, error: fr.failed.length + ' file(s) did not copy: ' + fr.failed[0].dest + ': ' + fr.failed[0].error }); } catch (e) { res = [{ dest: 'all', ok: false, error: String(e.message).slice(0, 200) }]; }
      b.offsite = res; await db.tx(d => { d.backupLog = (d.backupLog || []).concat({ ts: clock(), kind: 'offsite', name: b.name, ok: res.every(x => x.ok), results: res, files: b.files }).slice(-200); if (res.some(x => !x.ok)) audit(d, 'system', 'backup:offsite-failed', b.name, res.filter(x => !x.ok).map(x => x.dest + ': ' + x.error).join('; ').slice(0, 300)); }); }
    return b; };
  const kick = () => { E.runOutbox(db, provider, clock()).catch(e => log('outbox error', e.message)); };

  /* ---------- scheduled work ---------- */
  /* Offers run on a short timer of their own, because a rider's accept time is measured in seconds. Only writes when an offer must start or has run out. */
  async function dispatchSweep(now = clock()) {
    if (leaseOn && !fresh()) return;
    let tells = [];
    if (RS.due(db.read(), now)) { await db.tx(d => { const t = RS.tick(d, now); for (const x of t) tells.push(x); for (const x of RS.trackTick(d, now)) tells.push(x); for (const bk of RS.st(d).book) if (['travel', 'active'].includes(bk.status)) { d.shifts = d.shifts || {}; const L = d.shifts[bk.rider] = d.shifts[bk.rider] || []; if (!(L[0] && !L[0].end)) L.unshift({ start: now, end: null, drops: 0 }); } });
      for (const t of tells) pushTo({ userId: t.user }, { title: t.title, body: t.body, url: '/', tag: 'shift' }).catch(() => {}); tells = []; }
    { const stale = (db.read().orders || []).filter(o => o.kind === 'chef' && !o.courier && !o.noCourierTold && ['ready', 'prep'].includes(o.status) && now - o.ts > 6 * 60000).map(o => o.id), t2 = [];
      if (stale.length) { await db.tx(d => { for (const id of stale) { const o = d.orders.find(x => x.id === id); if (o && !o.courier && !o.noCourierTold) { o.noCourierTold = now; t2.push(...ORD.chefTells(d, o, 'nocourier')); } } }); for (const t of t2) pushTo({ userId: t.user }, { title: t.title, body: t.body, url: '/', tag: t.tag }).catch(() => {}); } }
    if (!ORD.dispatchDue(db.read(), now)) return 0;
    await db.tx(d => { tells = ORD.dispatchTick(d, now); if (tells.length) audit(d, 'system', 'dispatch:tick', 'orders', tells.length + ' notices'); });
    for (const t of tells) pushTo(t.user ? { userId: t.user } : { role: t.role }, { title: t.title, body: t.body, url: '/', tag: 'offer' }).catch(() => {}); return tells.length;
  }
  async function sweep(now = clock()) {
    if (leaseOn && !fresh()) return;
    let n = 0;
    await db.tx(d => {
      purgeRiders(d, now);
      for (const c of d.contracts) for (const a of K.dueActions(c, now)) {
        const before = { ...c, escrow: { ...c.escrow } };
        if (a === 'expire') { Object.assign(c, K.expire(c, now)); } else if (a === 'windowExpired') { const r = K.act(c, 'settleNoDeal', { why: 'The customer did not answer the new window in time.' }, { role: 'system' }, now); Object.assign(c, r.c); } else { const r = K.act(c, 'autoRelease', {}, { role: 'system' }, now); Object.assign(c, r.c); }
        E.post(d, before, c, now, a); E.postTeam(d, before, c, now, a); audit(d, 'system', 'sweep:' + a, c.id, c.status); n++;
      }
    });
    await db.tx(d => { n += ORD.expireUnpaid(d, now); ORD.syncBookings(d, now); n += GRP.sweep(d, now); });
    /* meetings: start the ones that are due and remind people 10 minutes before, even with no admin console open */
    const due = []; await db.tx(d => { const k = d.desk; if (!k || !k.v || !k.v.meet) return; const mt = k.v.meet; let ch = false;
      const log = (x, action, detail) => { const e = { id: uid('ML', 4), ts: now, by: 'system', name: 'FoodVerse (automatic)', action, meeting: x.id, detail }; mt.log = [e, ...(mt.log || [])].slice(0, 500); x.log = [...(x.log || []), e]; audit(d, 'system', 'meeting:' + action, x.id, detail); };
      for (const x of mt.meetings || []) { if (x.status !== 'scheduled') continue;
        if (x.autoStart && x.start <= now) { x.status = 'live'; x.startedBy = 'system'; x.startedAt = now; log(x, 'Started automatically', x.title); due.push({ x: { ...x }, title: (x.urgency === 'urgent' ? 'Urgent meeting: ' : 'Meeting: ') + x.title, body: 'It is starting now. Tap to join.' }); ch = true; }
        else if (x.presets && x.presets.reminder && !x.remindedAt && x.start > now && x.start - now <= 600000) { x.remindedAt = now; log(x, 'Reminder sent', '10 minutes before'); due.push({ x: { ...x }, title: 'Meeting soon: ' + x.title, body: 'Starts in 10 minutes.' }); ch = true; } }
      if (ch) k.rev++; n += due.length; });
    for (const m of due) { const roles = new Set(); ((m.x.audience || {}).groups || []).forEach(g => roles.add(g === 'admins' || g === 'csrm' ? 'admin' : g === 'partner' ? 'restaurant' : g)); if ((m.x.audience || {}).people && m.x.audience.people.some(p => p.kind === 'admin')) roles.add('admin');
      for (const r of roles) pushTo({ role: r }, { title: m.title, body: m.body, url: m.x.url || '/', tag: m.x.id }).catch(() => {}); }
    /* a daily backup, and a push to admins when a new serious alert appears (each alert is announced once) */
    { const dd = db.read(); if (OPS.backupDue(dd, now)) { try { await takeBackupNow('system'); } catch (e) { log('backup', e.message); } }
      const al = OPS.alerts(db.read(), now, integ(db.read())).filter(a => a.sev !== 'low' && !a.ack), seen = db.read().alertSeen || {}, fresh = al.filter(a => !seen[a.id] || (a.sev === 'high' && now - seen[a.id] > 2 * 36e5)).slice(0, 3);
      if (fresh.length) { await db.tx(d => { d.alertSeen = d.alertSeen || {}; for (const a of fresh) d.alertSeen[a.id] = now; const ks = Object.keys(d.alertSeen); if (ks.length > 2000) for (const k of ks.slice(0, ks.length - 2000)) delete d.alertSeen[k]; }); for (const a of fresh) { pushTo({ role: 'admin' }, { title: a.title, body: a.detail.slice(0, 140), url: '/', tag: 'alert:' + a.id }).catch(() => {}); if (a.sev === 'high' && notifier.name !== 'none') for (const to of db.read().users.filter(u => u.role === 'admin' && !u.disabled).map(u => u.email)) notifier.send({ to, subject: 'FoodVerse alert: ' + a.title, text: a.detail }).catch(() => {}); } } }
    if (n) kick(); return n;
  }

  /* ---------- routes ---------- */
  const routes = [];
  const route = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

  /* ---- crew: helpers with their own logins, the event crew chat, quotas and shared numbers. Owned by the caterer; a crew user is tied to one owner. ---- */
  const crewAct = actor => { if (!['caterer', 'crew'].includes(actor.role)) throw forbid('Caterers and their crew only.'); };
  const crewRoot = (d, owner) => { d.crew = d.crew || {}; return (d.crew[owner] = d.crew[owner] || { members: {}, events: {} }); };
  const ownerOf = (d, actor) => (actor.role === 'caterer' ? actor.sub : (d.users.find(u => u.id === actor.sub) || {}).owner);
  const meOf = (root, actor) => (actor.role === 'caterer' ? { id: 'owner', name: 'Owner', head: true, owner: true } : Object.values(root.members).find(m => m.userId === actor.sub));
  const onEv = (e, v) => v.owner || (e.staff || []).some(x => x.id === v.id);
  const crewSees = (m, v, e) => v.owner || m.from === v.id || (m.vis === 'team' ? (e.staff || []).some(x => x.id === v.id) : m.vis === 'head' ? !!v.head : m.vis === 'person' ? m.to === v.id : false);
  const evFor = (root, id) => { const e = root.events[id]; if (!e) throw notFound('Event not found.'); return e; };
  route('POST', '/crew/invite', async ({ actor, body }) => {
    if (actor.role !== 'caterer') throw forbid('Only the caterer gives logins.'); const b = body || {};
    if (!/^[A-Za-z0-9\-]{2,24}$/.test(String(b.memberId))) throw bad('Bad member.'); if (!isStr(b.name, 2, 80)) throw bad('Enter the name.'); if (!/^\S+@\S+\.\S+$/.test(b.email || '')) throw bad('Enter a valid email.'); if (!isStr(b.password, 8, 200)) throw bad('Use a password of at least 8 characters.');
    return db.tx(d => { const root = crewRoot(d, actor.sub), email = b.email.trim().toLowerCase(), cur = root.members[b.memberId]; const taken = d.users.find(u => u.email === email); if (taken && !(cur && taken.id === cur.userId)) throw conflict('That email already has an account.');
      if (cur) { const u = d.users.find(x => x.id === cur.userId); u.email = email; u.pw = hashPassword(b.password); u.tokensFrom = clock(); u.name = b.name.trim(); cur.name = u.name; cur.role = String(b.role || '').slice(0, 60); cur.head = b.head === true; return { ok: true, reset: true }; }
      const u = { id: uid('U'), email, name: b.name.trim(), role: 'crew', owner: actor.sub, pw: hashPassword(b.password), createdAt: clock() }; d.users.push(u); root.members[b.memberId] = { id: b.memberId, name: u.name, role: String(b.role || '').slice(0, 60), head: b.head === true, userId: u.id, share: false, phone: '' }; return { ok: true }; });
  });

  /* ---- helper pool and open slots ----
     A helper can sign up on their own, and while "available" is on they can be invited to open slots. A slot needs N people. The caterer invites N or more, can name
     people who must be on it (they hold a seat), and the first responders fill the rest. When N is reached the slot closes by itself and the others no longer see it. */
  const crewOnly = actor => { if (actor.role !== 'crew') throw forbid('Helpers only.'); };
  const cleanIds = (a, max = 200) => [...new Set((Array.isArray(a) ? a : []).map(String))].slice(0, max);
  const skillsOf = v => String(v || '').slice(0, 120), plain = v => String(v || '').replace(/[<>]/g, '').trim();
  const poolOf = (d, id) => { d.helperPool = d.helperPool || {}; return (d.helperPool[id] = d.helperPool[id] || { available: false, skills: '', area: '', phone: '' }); };
  const reg = limiter(12, 60e3);
  route('POST', '/helpers/register', async ({ body, ip }) => {
    reg('helper:' + ip); const b = body || {}; if (!isStr(b.name, 2, 80)) throw bad('Enter your name.'); if (!/^\S+@\S+\.\S+$/.test(b.email || '')) throw bad('Enter a valid email.'); if (!isStr(b.password, 8, 200)) throw bad('Use a password of at least 8 characters.');
    return db.tx(d => { const email = b.email.trim().toLowerCase(); if (d.users.some(u => u.email === email)) throw conflict('That email already has an account. Log in instead.');
      const u = { id: uid('U'), email, name: plain(b.name), role: 'crew', pool: true, pw: hashPassword(b.password), createdAt: clock() }; d.users.push(u);
      Object.assign(poolOf(d, u.id), { available: false, skills: skillsOf(b.skills), area: plain(b.area).slice(0, 80), phone: plain(b.phone).slice(0, 30) }); return { ok: true, token: auth.sign(u) }; });
  });
  route('GET', '/helpers/me', async ({ actor }) => { crewOnly(actor); const d = db.read(), u = d.users.find(x => x.id === actor.sub) || {}, p = (d.helperPool || {})[actor.sub] || { available: false, skills: '', area: '', phone: '' }; return { ...p, name: u.name, onTeam: !!u.owner }; });
  route('POST', '/helpers/profile', async ({ actor, body }) => { crewOnly(actor); const b = body || {}; return db.tx(d => { const p = poolOf(d, actor.sub); if (b.available !== undefined) p.available = b.available === true; if (b.skills !== undefined) p.skills = skillsOf(b.skills); if (b.area !== undefined) p.area = plain(b.area).slice(0, 80); if (b.phone !== undefined) p.phone = plain(b.phone).slice(0, 30); return { ok: true, ...p }; }); });
  route('GET', '/helpers/pool', async ({ actor }) => {
    if (actor.role !== 'caterer') throw forbid('Caterers only.'); const d = db.read();
    return { helpers: d.users.filter(u => u.role === 'crew' && !u.disabled && ((d.helperPool || {})[u.id] || {}).available && (!u.owner || u.owner === actor.sub)).map(u => { const p = d.helperPool[u.id]; return { id: u.id, name: u.name, skills: p.skills, area: p.area, onMyTeam: u.owner === actor.sub }; }) };
  });
  const slotView = (sl, d, forOwner, me) => { const nm = id => (d.users.find(u => u.id === id) || {}).name || 'Helper', filled = sl.accepted.length;
    const base = { id: sl.id, title: sl.title, date: sl.date, time: sl.time, venue: sl.venue, role: sl.role, needed: sl.needed, filled, left: Math.max(0, sl.needed - filled), status: sl.status, note: sl.note || '', ev: sl.ev || '' };
    if (forOwner) return { ...base, invited: sl.invited.map(id => ({ id, name: nm(id), must: sl.must.includes(id), accepted: sl.accepted.some(a => a.id === id), declined: (sl.declined || []).includes(id) })), accepted: sl.accepted.map(a => ({ ...a, name: nm(a.id) })), createdAt: sl.createdAt, filledAt: sl.filledAt || null };
    return { ...base, owner: (d.users.find(u => u.id === sl.owner) || {}).name || 'Caterer', mine: sl.accepted.some(a => a.id === me) ? 'accepted' : 'open', must: sl.must.includes(me) }; };
  route('POST', '/slots', async ({ actor, body }) => {
    if (actor.role !== 'caterer') throw forbid('Only the caterer opens slots.'); const b = body || {};
    if (!isStr(b.title, 2, 80)) throw bad('Give the slot a title.'); const needed = Math.round(+b.needed); if (!(needed >= 1 && needed <= 50)) throw bad('How many helpers do you need? (1 to 50)');
    const must = cleanIds(b.must), invite = cleanIds([...(b.invite || []), ...must]);
    if (must.length > needed) throw bad('You named more must-have people than you need.'); if (invite.length < needed) throw bad('Invite at least ' + needed + ' people, and ideally a few more than you need.');
    return db.tx(d => { const okIds = new Set(d.users.filter(u => u.role === 'crew' && !u.disabled && ((d.helperPool || {})[u.id] || {}).available && (!u.owner || u.owner === actor.sub)).map(u => u.id));
      const bad1 = invite.filter(id => !okIds.has(id)); if (bad1.length) throw bad('Some people are not available for helper work any more. Refresh the list.');
      if (b.ev && !/^[A-Za-z0-9\-_]{1,40}$/.test(String(b.ev))) throw bad('Bad event.');
      const sl = { id: uid('SL'), owner: actor.sub, title: plain(b.title), date: String(b.date || '').slice(0, 10), time: String(b.time || '').slice(0, 5), venue: plain(b.venue).slice(0, 120), role: plain(b.role).slice(0, 60), note: plain(b.note).slice(0, 300), ev: b.ev ? String(b.ev) : '', needed, must, invite, invited: invite, accepted: [], declined: [], status: 'open', createdAt: clock() };
      d.slots = d.slots || {}; d.slots[sl.id] = sl;
      for (const id of must) sl.accepted.push({ id, at: clock(), must: true }); if (sl.accepted.length >= needed) { sl.status = 'filled'; sl.filledAt = clock(); }
      const ot = d.users.find(u => u.id === actor.sub); for (const id of invite) tells2.push({ user: id, title: must.includes(id) ? 'You are booked: ' + sl.title : 'Helper slot open: ' + sl.title, body: (ot ? ot.name + ' · ' : '') + sl.date + (must.includes(id) ? '. You were named for this one.' : '. First to accept gets it.') });
      const out = slotView(sl, d, true); return { ok: true, slot: out }; }).then(r => { flushTells2(); return r; });
  });
  let tells2 = []; const flushTells2 = () => { const t = tells2; tells2 = []; for (const x of t) pushTo({ userId: x.user }, { title: x.title, body: x.body, url: '/', tag: 'slot' }).catch(() => {}); };
  route('GET', '/slots', async ({ actor }) => { if (actor.role !== 'caterer') throw forbid('Caterers only.'); const d = db.read(); return { slots: Object.values(d.slots || {}).filter(x => x.owner === actor.sub).sort((a, b) => b.createdAt - a.createdAt).map(x => slotView(x, d, true)) }; });
  route('POST', '/slots/cancel', async ({ actor, body }) => { if (actor.role !== 'caterer') throw forbid('Caterers only.'); return db.tx(d => { const sl = (d.slots || {})[(body || {}).id]; if (!sl || sl.owner !== actor.sub) throw notFound('Slot not found.'); sl.status = 'cancelled'; for (const a of sl.accepted) tells2.push({ user: a.id, title: 'Slot cancelled: ' + sl.title, body: sl.date }); return { ok: true }; }).then(r => { flushTells2(); return r; }); });
  route('GET', '/slots/open', async ({ actor }) => { crewOnly(actor); const d = db.read(), p = (d.helperPool || {})[actor.sub] || {};
    return { available: !!p.available, slots: Object.values(d.slots || {}).filter(x => x.status !== 'cancelled' && (x.accepted.some(a => a.id === actor.sub) || (p.available && x.status === 'open' && x.invited.includes(actor.sub) && !(x.declined || []).includes(actor.sub)))).sort((a, b) => String(a.date).localeCompare(String(b.date))).map(x => slotView(x, d, false, actor.sub)) }; });
  route('POST', '/slots/accept', async ({ actor, body }) => { crewOnly(actor); return db.tx(d => {
    const sl = (d.slots || {})[(body || {}).id], p = (d.helperPool || {})[actor.sub] || {}, u = d.users.find(x => x.id === actor.sub); if (!sl || !sl.invited.includes(actor.sub) || !p.available) throw notFound('This slot is not open to you.');
    if (sl.accepted.some(a => a.id === actor.sub)) return { ok: true, status: sl.status, mine: 'accepted' };
    if (sl.status !== 'open') throw conflict(sl.status === 'filled' ? 'Too late. This slot is already full.' : 'This slot was cancelled.');
    if (u.owner && u.owner !== sl.owner) throw conflict('You are on another caterer’s team. Ask them to release you first.');
    sl.accepted.push({ id: actor.sub, at: clock() }); u.owner = sl.owner; const root = crewRoot(d, sl.owner), mid = 'H-' + actor.sub.slice(-6);
    if (!root.members[mid]) root.members[mid] = { id: mid, name: u.name, role: sl.role || 'Helper', head: false, userId: u.id, share: false, phone: p.phone || '' };
    if (sl.ev && root.events[sl.ev] && !root.events[sl.ev].staff.some(x => x.id === mid)) root.events[sl.ev].staff.push({ id: mid, name: u.name, role: sl.role || 'Helper' });
    const full = sl.accepted.length >= sl.needed; if (full) { sl.status = 'filled'; sl.filledAt = clock(); }
    tells2.push({ user: sl.owner, title: full ? 'Slot full: ' + sl.title : u.name + ' took a slot', body: sl.accepted.length + ' of ' + sl.needed + ' filled' }); return { ok: true, status: sl.status, mine: 'accepted', full }; }).then(r => { flushTells2(); return r; }); });
  route('POST', '/slots/decline', async ({ actor, body }) => { crewOnly(actor); return db.tx(d => { const sl = (d.slots || {})[(body || {}).id]; if (!sl || !sl.invited.includes(actor.sub)) throw notFound('Slot not found.');
    const was = sl.accepted.some(a => a.id === actor.sub); sl.accepted = sl.accepted.filter(a => a.id !== actor.sub); sl.declined = [...new Set([...(sl.declined || []), actor.sub])];
    if (was && sl.status === 'filled') { sl.status = 'open'; sl.filledAt = null; }
    if (was) tells2.push({ user: sl.owner, title: 'A helper pulled out: ' + sl.title, body: sl.accepted.length + ' of ' + sl.needed + ' filled. The slot is open again.' }); return { ok: true }; }).then(r => { flushTells2(); return r; }); });

  /* ---- run sheet (the caterer's times, visible to rostered helpers) and the caterer's private pay and debrief (never shown to helpers) ---- */
  const cleanRun = r => { const o = {}, m = k => { const n = Number(r[k]); return r[k] !== '' && r[k] != null && isFinite(n) && n >= 0 && n <= 720 ? n : null; };
    for (const k of ['setup', 'travel', 'load', 'pack', 'cook', 'service']) { const n = m(k); if (n != null) o[k] = n; }
    o.owners = {}; for (const [k, v2] of Object.entries(r.owners || {})) if (/^[A-Za-z0-9\-_]{1,30}$/.test(k) && /^[A-Za-z0-9\-_]{0,30}$/.test(String(v2))) o.owners[k] = String(v2);
    o.done = {}; for (const [k, v2] of Object.entries(r.done || {})) if (/^[A-Za-z0-9\-_]{1,30}$/.test(k) && Number.isFinite(+v2)) o.done[k] = +v2;
    o.extra = (Array.isArray(r.extra) ? r.extra : []).slice(0, 30).filter(x => x && /^[A-Za-z0-9\-_]{1,30}$/.test(String(x.id)) && Number.isFinite(+x.at)).map(x => ({ id: String(x.id), label: String(x.label || '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').slice(0, 80), at: +x.at })); return o; };
  route('POST', '/crew/run', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor); if (!v || !v.owner) throw forbid('Only the caterer sets the run sheet.'); const e = evFor(root, b.ev); e.run = { ...cleanRun(b.run || {}), at: clock() }; return { ok: true, at: e.run.at }; }); });
  route('POST', '/crew/run/done', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor), e = evFor(root, b.ev); if (!v || !onEv(e, v)) throw forbid('You are not on this event.'); const r = e.run; if (!r) throw notFound('There is no run sheet yet.');
    const step = String(b.step || ''); if (!/^[A-Za-z0-9\-_]{1,30}$/.test(step)) throw bad('Bad step.'); if (!v.owner && !v.head && (r.owners || {})[step] !== v.id) throw forbid('That step is not yours.');
    r.done = r.done || {}; if (b.on) r.done[step] = clock(); else delete r.done[step]; r.at = clock(); return { ok: true, at: r.at }; }); });
  route('POST', '/crew/private', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor); if (!v || !v.owner) throw forbid('Only the caterer keeps this.'); const e = evFor(root, b.ev);
    const pay = b.pay && typeof b.pay === 'object' ? b.pay : null, deb = b.debrief && typeof b.debrief === 'object' ? b.debrief : null; if (JSON.stringify([pay, deb]).length > 20000) throw bad('Too much to store.');
    e.priv = { pay: pay || (e.priv || {}).pay || null, debrief: deb || (e.priv || {}).debrief || null, at: clock() }; return { ok: true }; }); });
  route('GET', '/crew/private', async ({ actor }) => { crewAct(actor); const d = db.read(), root = (d.crew || {})[ownerOf(d, actor)] || { members: {}, events: {} }, v = meOf(root, actor); if (!v || !v.owner) throw forbid('Only the caterer keeps this.'); return { events: Object.fromEntries(Object.values(root.events).filter(e => e.priv).map(e => [e.id, e.priv])) }; });
  route('POST', '/crew/head', async ({ actor, body }) => { if (actor.role !== 'caterer') throw forbid('Only the caterer.'); return db.tx(d => { const m = crewRoot(d, actor.sub).members[(body || {}).memberId]; if (!m) throw notFound('Member not found.'); m.head = body.head === true; return { ok: true }; }); });
  route('POST', '/crew/remove', async ({ actor, body }) => { if (actor.role !== 'caterer') throw forbid('Only the caterer.'); return db.tx(d => { const root = crewRoot(d, actor.sub), m = root.members[(body || {}).memberId]; if (!m) return { ok: true }; const u = d.users.find(x => x.id === m.userId); if (u) { if (u.pool) { delete u.owner; } else u.disabled = true; } delete root.members[m.id]; Object.values(root.events).forEach(e => { e.staff = (e.staff || []).filter(x => x.id !== m.id); delete (e.quota || {})[m.id]; }); return { ok: true }; }); });
  route('POST', '/crew/event', async ({ actor, body }) => {
    if (actor.role !== 'caterer') throw forbid('Only the caterer.'); const b = body || {}; if (!/^[A-Za-z0-9\-_]{1,40}$/.test(String(b.id))) throw bad('Bad event.'); if (!Array.isArray(b.staff) || b.staff.length > 100) throw bad('Bad crew list.');
    return db.tx(d => { const root = crewRoot(d, actor.sub), cur = root.events[b.id] || { quota: {}, msgs: [] };
      const staff = b.staff.map(x => { const m = root.members[x.id]; return { id: String(x.id), name: m ? m.name : String(x.name || '').slice(0, 80), role: String(x.role || '').slice(0, 60) }; });
      root.events[b.id] = { ...cur, id: b.id, title: String(b.title || 'Event').slice(0, 80), date: String(b.date || '').slice(0, 10), time: String(b.time || '').slice(0, 5), guests: Math.max(0, Math.round(+b.guests || 0)), venue: String(b.venue || '').slice(0, 120), visible: b.visible === 'all' ? 'all' : 'rostered', staff, quota: Object.fromEntries(Object.entries(cur.quota || {}).filter(([k]) => staff.some(x => x.id === k))) };
      return { ok: true }; });
  });
  const crewView = (root, e, v) => ({ id: e.id, title: e.title, date: e.date, time: e.time, guests: e.guests, venue: e.venue, visible: e.visible, staff: (v.owner || v.head) ? e.staff.map(x => { const m = root.members[x.id] || {}; return { ...x, certExpiry: m.certExpiry || '', clearance: m.clearance || 'cleared', head: !!m.head }; }) : e.staff.map(x => { if (x.id !== v.id) return x; const m = root.members[x.id] || {}; return { ...x, certExpiry: m.certExpiry || '', clearance: m.clearance || 'cleared', head: !!m.head }; }), mine: onEv(e, v), quota: e.quota || {}, load: onEv(e, v) ? (e.load || { ticks: {}, signed: null }) : null, run: (v.owner || onEv(e, v)) ? (e.run || null) : null });
  route('GET', '/crew/events', async ({ actor }) => { crewAct(actor); const d = db.read(), owner = ownerOf(d, actor); if (!owner && actor.role === 'crew') return { me: { id: '', name: (d.users.find(u => u.id === actor.sub) || {}).name || '', role: '', head: false, share: false, phone: '', email: actor.email, owner: null, pool: true }, events: [] }; const root = (d.crew || {})[owner] || { members: {}, events: {} }, v = meOf(root, actor); if (!v) throw forbid('No crew record for this login.');
    const events = Object.values(root.events).filter(e => v.owner || onEv(e, v) || e.visible === 'all').map(e => crewView(root, e, v)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return { me: { id: v.id, name: v.name, role: v.role || '', head: !!v.head, share: !!v.share, phone: v.share ? v.phone : '', email: actor.email, owner }, events }; });
  route('POST', '/crew/quota', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const owner = ownerOf(d, actor), root = crewRoot(d, owner), v = meOf(root, actor); if (!v || !(v.owner || (v.head && onEv(evFor(root, b.ev), v)))) throw forbid('Only the owner or head chef sets quotas.'); const e = evFor(root, b.ev); if (!(e.staff || []).some(x => x.id === b.mid)) throw bad('That person is not on this event.'); if (!Number.isInteger(b.target) || b.target < 0 || b.target > 5000) throw bad('Enter whole portions between 0 and 5000.'); const q = (e.quota = e.quota || {})[b.mid] = e.quota[b.mid] || { target: 0, done: 0 }; q.target = b.target; q.done = Math.min(q.done, b.target); return { ok: true }; }); });
  route('POST', '/crew/log', async ({ actor, body }) => { if (actor.role !== 'crew') throw forbid('Crew only.'); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor), e = evFor(root, b.ev); if (!v || !onEv(e, v)) throw forbid('You are not on this event.'); const q = (e.quota || {})[v.id]; if (!q || !(q.target > 0)) throw bad('No quota has been set for you.'); if (!Number.isInteger(b.n) || b.n === 0 || Math.abs(b.n) > 5000) throw bad('Enter a whole number of portions.'); if (q.done + b.n > q.target) throw bad(`That is more than your quota (${q.target - q.done} left).`); if (q.done + b.n < 0) throw bad('That would go below zero.'); q.done += b.n; return { ok: true, done: q.done }; }); });
  const msgLimit = limiter(40, 60e3);
  route('POST', '/crew/msg', async ({ actor, body }) => { crewAct(actor); msgLimit(actor.sub); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor), e = evFor(root, b.ev); if (!v || !onEv(e, v)) throw forbid('You are not on this event.'); const text = String(b.text || '').trim(); if (!text || text.length > 400) throw bad('Write between 1 and 400 characters.'); if (!['team', 'head', 'person'].includes(b.vis)) throw bad('Choose who can read it.');
      let to = null; if (b.vis === 'person') { to = String(b.to || ''); if (to === v.id) throw bad('Choose someone else.'); if (to !== 'owner' && !(e.staff || []).some(x => x.id === to)) throw bad('That person is not on this event.'); }
      if (v.owner && b.vis === 'person' && to === 'owner') throw bad('Choose someone else.'); const re = typeof b.re === 'string' && (e.msgs || []).some(x => x.id === b.re) ? b.re : undefined; (e.msgs = e.msgs || []).push({ id: uid('M'), ts: clock(), from: v.id, fromName: v.name, fromHead: !!v.head, vis: b.vis, to, text, ...(re ? { re } : {}) }); if (e.msgs.length > 500) e.msgs.shift(); return { ok: true }; }); });
  route('GET', '/crew/thread/:ev', async ({ actor, params }) => { crewAct(actor); const d = db.read(), root = (d.crew || {})[ownerOf(d, actor)] || { members: {}, events: {} }, v = meOf(root, actor); if (!v) throw forbid('No crew record.'); const e = evFor(root, params.ev); if (!onEv(e, v)) throw forbid('You are not on this event.'); return { msgs: (e.msgs || []).filter(m => crewSees(m, v, e)) }; });
  route('POST', '/crew/share', async ({ actor, body }) => { if (actor.role !== 'crew') throw forbid('Crew only.'); const b = body || {}; return db.tx(d => { const m = meOf(crewRoot(d, ownerOf(d, actor)), actor); if (!m) throw forbid('No crew record.'); const ph = String(b.phone || '').trim(); if (b.on === true && !/^\+?[0-9 ()\-]{7,20}$/.test(ph)) throw bad('Enter a phone number.'); m.share = b.on === true; if (ph) m.phone = ph; return { ok: true }; }); });
  route('GET', '/crew/contacts/:ev', async ({ actor, params }) => { crewAct(actor); const d = db.read(), root = (d.crew || {})[ownerOf(d, actor)] || { members: {}, events: {} }, v = meOf(root, actor); if (!v) throw forbid('No crew record.'); const e = evFor(root, params.ev); if (!onEv(e, v)) throw forbid('You are not on this event.'); return { contacts: (e.staff || []).map(x => root.members[x.id]).filter(m => m && m.share && m.id !== v.id).map(m => ({ id: m.id, name: m.name, role: m.role, tel: 'tel:' + m.phone.replace(/[^+0-9]/g, '') })) }; });
  /* ---- certificates, clearance and the van load, held on the server so every phone shows the same ---- */
  const LOAD_N = 6, isDay = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '') && !Number.isNaN(Date.parse(x));
  const headOnly = (root, actor) => { const v = meOf(root, actor); if (!v || !(v.owner || v.head)) throw forbid('Only the owner or head chef.'); return v; };
  route('POST', '/crew/cert', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)); headOnly(root, actor); const m = root.members[b.memberId]; if (!m) throw notFound('Helper not found.'); if (!isDay(b.expiry)) throw bad('Enter the expiry date as YYYY-MM-DD.'); m.certExpiry = b.expiry; m.certAt = clock(); return { ok: true }; }); });
  route('POST', '/crew/clearance', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)); headOnly(root, actor); const m = root.members[b.memberId]; if (!m) throw notFound('Helper not found.'); if (!['cleared', 'excluded'].includes(b.status)) throw bad('Choose cleared or excluded.'); m.clearance = b.status; return { ok: true }; }); });
  route('POST', '/crew/load', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor), e = evFor(root, b.ev); if (!v || !onEv(e, v)) throw forbid('You are not on this event.'); if (!Number.isInteger(b.i) || b.i < 0 || b.i >= LOAD_N) throw bad('No such item.'); const l = (e.load = e.load || { ticks: {}, signed: null }); l.ticks[b.i] = !!b.on; l.signed = null; return { ok: true }; }); });
  route('POST', '/crew/load/sign', async ({ actor, body }) => { crewAct(actor); return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor), e = evFor(root, (body || {}).ev); if (!v || !onEv(e, v)) throw forbid('You are not on this event.'); const m = v.owner ? null : root.members[v.id]; if (m && (m.clearance || 'cleared') !== 'cleared') throw forbid('Refused: this person is excluded from food tasks and cannot sign the load.'); const l = (e.load = e.load || { ticks: {}, signed: null }), miss = Array.from({ length: LOAD_N }).filter((_, i) => !l.ticks[i]).length; if (miss) throw conflict(`Refused: ${miss} checklist item${miss === 1 ? ' is' : 's are'} not ticked.`); l.signed = { by: v.name, ts: clock() }; return { ok: true }; }); });
  /* ---- a kitchen alert to the owner's own phone (a paired watch shows phone alerts). Once per alert key, and rate-limited. ---- */
  const alertLimit = limiter(20, 60e3);
  route('POST', '/kitchen/alert', async ({ actor, body }) => { if (!['chef', 'caterer'].includes(actor.role)) throw forbid('Cooks and caterers only.'); alertLimit(actor.sub); const b = body || {}; const title = String(b.title || '').trim().slice(0, 80), text = String(b.body || '').trim().slice(0, 160), key = String(b.key || '').slice(0, 80); if (!title || !key) throw bad('Say what needs attention.');
    let fresh = false; await db.tx(d => { d.kAlerts = d.kAlerts || {}; const k = actor.sub + '|' + key, last = d.kAlerts[k] || 0; if (clock() - last > 6 * 3600e3) { d.kAlerts[k] = clock(); fresh = true; const ks = Object.keys(d.kAlerts); if (ks.length > 3000) for (const x of ks.slice(0, ks.length - 2000)) delete d.kAlerts[x]; } });
    if (fresh) pushTo({ userId: actor.sub }, { title, body: text, url: '/', tag: 'kitchen' }).catch(() => {}); return { ok: true, sent: fresh }; });
  /* ---- mentoring: who taught what. The sign-in decides who is speaking, so a mentee cannot sign off their own skill and nobody can sign for someone else. ---- */
  const SKILLS = ['Knife skills', 'Allergen handling', 'Cooling and reheating', 'Cold chain and delivery', 'Scaling recipes for events', 'Plating and service', 'Costing a menu', 'Running a pass'];
  const mName = (root, id) => (id === 'owner' ? 'Owner' : (root.members[id] || {}).name || id);
  const mView = (root, m) => ({ ...m, menteeName: mName(root, m.mentee), mentorName: mName(root, m.mentor), signedByName: m.signedBy ? mName(root, m.signedBy) : '' });
  route('GET', '/crew/mentor', async ({ actor }) => { crewAct(actor); const d = db.read(), root = (d.crew || {})[ownerOf(d, actor)] || { members: {}, events: {}, mentoring: [] }, v = meOf(root, actor); if (!v) throw forbid('No crew record.'); return { items: (root.mentoring || []).filter(m => v.owner || v.head || m.mentee === v.id || m.mentor === v.id).map(m => mView(root, m)), skills: SKILLS }; });
  route('POST', '/crew/mentor', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor); if (!v || !(v.owner || v.head)) throw forbid('Only the owner or head chef pairs people.'); const ok = id => id === 'owner' || !!root.members[id];
    if (!ok(b.mentee) || !ok(b.mentor)) throw bad('Choose people on the team.'); if (b.mentee === b.mentor) throw bad('A person cannot mentor themselves.'); const skill = String(b.skill || '').trim(); if (!SKILLS.includes(skill) && (skill.length < 3 || skill.length > 60)) throw bad('Choose a skill.');
    const m = { id: uid('MT'), mentee: b.mentee, mentor: b.mentor, skill, status: 'open', notes: [], at: clock() }; (root.mentoring = root.mentoring || []).push(m); return { ok: true, id: m.id }; }); });
  route('POST', '/crew/mentor/note', async ({ actor, body }) => { crewAct(actor); const b = body || {}; return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor), m = (root.mentoring || []).find(x => x.id === b.id); if (!v || !m) throw notFound('Not found.'); if (m.status === 'signed') throw conflict('Already signed off.'); if (v.id !== m.mentee && v.id !== m.mentor) throw forbid('Only the mentee or the mentor adds notes.'); const t = String(b.text || '').trim(); if (t.length < 3 || t.length > 300) throw bad('Write what was practised (3 to 300 characters).'); m.notes.push({ ts: clock(), by: v.id, byName: v.name, text: t }); return { ok: true }; }); });
  route('POST', '/crew/mentor/sign', async ({ actor, body }) => { crewAct(actor); return db.tx(d => { const root = crewRoot(d, ownerOf(d, actor)), v = meOf(root, actor), m = (root.mentoring || []).find(x => x.id === (body || {}).id); if (!v || !m) throw notFound('Not found.'); if (m.status === 'signed') throw conflict('Already signed off.'); if (v.id === m.mentee) throw forbid('The mentee cannot sign their own skill.'); if (v.id !== m.mentor) throw forbid('Only the mentor signs this off.');
    const days = new Set(m.notes.map(n => new Date(n.ts).toISOString().slice(0, 10))); if (days.size < 2) throw bad('Add practice notes from at least two different days first.'); m.status = 'signed'; m.signedBy = v.id; m.signedAt = clock(); return { ok: true }; }); });
  /* ---- shared documents: an incident pack or a watch summary as an expiring, withdrawable, logged link. Plain text only. ---- */
  const docLimit = limiter(60, 60e3);
  route('POST', '/doc/link', async ({ actor, body }) => {
    if (!['chef', 'caterer'].includes(actor.role)) throw forbid('Cooks and caterers only.'); const b = body || {};
    if (!/^dc-[a-z0-9]{20,40}$/.test(String(b.token))) throw bad('Bad link.'); if (!['pack', 'watch'].includes(b.kind)) throw bad('Unknown kind.');
    const max = b.kind === 'pack' ? 14 * 864e5 : 30 * 864e5; if (!Number.isFinite(b.expires) || b.expires < clock() - 1000 || b.expires > clock() + max) throw bad(`The link must expire within ${b.kind === 'pack' ? 14 : 30} days.`);
    const text = String(b.text || ''); if (!text.trim() || text.length > (b.kind === 'pack' ? 30000 : 400)) throw bad('Too short or too long.');
    await db.tx(d => { d.docLinks = d.docLinks || {}; const cur = d.docLinks[b.token]; if (cur && cur.owner !== actor.sub) throw forbid('Not your link.'); if (Object.values(d.docLinks).filter(x => x.owner === actor.sub).length >= 200 && !cur) throw bad('Too many links. Withdraw some first.');
      d.docLinks[b.token] = { owner: actor.sub, kind: b.kind, title: String(b.title || (b.kind === 'pack' ? 'Incident record pack' : 'Kitchen status')).slice(0, 80), text, level: b.level === 'attention' ? 'attention' : 'ok', expires: Math.round(b.expires), revoked: !!(cur && cur.revoked), updated: clock(), log: cur ? cur.log : [] }; });
    return { ok: true };
  });
  route('POST', '/doc/revoke', async ({ actor, body }) => { await db.tx(d => { const l = (d.docLinks || {})[(body || {}).token]; if (!l || l.owner !== actor.sub) throw notFound('Link not found.'); l.revoked = true; }); return { ok: true }; });
  route('GET', '/doc/:token/log', async ({ actor, params }) => { const l = (db.read().docLinks || {})[params.token]; if (!l || l.owner !== actor.sub) throw notFound('Link not found.'); return { log: l.log || [], revoked: !!l.revoked, expires: l.expires }; });
  route('GET', '/d/:token/manifest', async ({ params }) => { const l = (db.read().docLinks || {})[params.token]; if (!l || l.revoked || clock() > l.expires || l.kind !== 'watch') throw notFound('Not found.'); return { __json: { name: 'Kitchen status', short_name: 'Kitchen', start_url: '/d/' + params.token, scope: '/d/' + params.token, display: 'standalone', background_color: '#0B3B2A', theme_color: '#0B3B2A', icons: [] }, __type: 'application/manifest+json' }; });
  route('GET', '/d/:token', async ({ params, ip }) => {
    docLimit(ip || 'x'); const d = db.read(), l = (d.docLinks || {})[params.token], now = clock();
    const page = (title, inner, status = 200, extra = '') => ({ status, __html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${extra}<title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:20px;background:#fff;color:#111}pre{white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace}.m{color:#555;font-size:13px}.w{min-height:90vh;display:grid;place-items:center;text-align:center;color:#fff;border-radius:16px;padding:16px}.w h1{font-size:34px;line-height:1.1}</style></head><body>${inner}</body></html>` });
    const note = r => { if (l) db.tx(x => { const k = x.docLinks[params.token]; k.log = [{ ts: now, result: r }, ...(k.log || [])].slice(0, 100); }); };
    if (!l) return page('Document', '<h1>Not found</h1><p>This link is not valid.</p>', 404);
    if (l.revoked) { note('revoked'); return page('Document', '<h1>Withdrawn</h1><p>The sender withdrew this link.</p>', 410); }
    if (now > l.expires) { note('expired'); return page('Document', '<h1>Expired</h1><p>This link has expired. Ask the sender for a new one.</p>', 410); }
    note('viewed');
    if (l.kind === 'watch') return page(l.title, `<div class="w" style="background:${l.level === 'attention' ? '#7A1F1F' : '#0B3B2A'}"><div><h1>${esc(l.text.split('\n')[0])}</h1>${l.text.split('\n').slice(1).map(x => `<p>${esc(x)}</p>`).join('')}<p class="m" style="color:#ddd">Updated ${new Date(l.updated).toISOString().slice(11, 16)} UTC</p></div></div>`, 200, `<meta http-equiv="refresh" content="30"><link rel="manifest" href="/d/${params.token}/manifest"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="theme-color" content="#0B3B2A">`);
    return page(l.title, `<h1>${esc(l.title)}</h1><p class="m">Shared by the kitchen. Link expires ${new Date(l.expires).toISOString().slice(0, 10)}. Plain text, copied from the kitchen's own records.</p><pre>${esc(l.text)}</pre>`);
  });
  /* ---- deletion-proof register: an append-only chain of protected-record anchors per cook or caterer. Nothing here can be changed or removed through the API. ---- */
  const anchorHash = (prev, ref, head, ts) => crypto.createHash('sha256').update(['anchor', prev || '', ref, head, ts].join('|')).digest('hex');
  /* A receipt says: this server saw this fingerprint at this time. Anyone can ask the server whether a receipt is genuine, without logging in. */
  const receiptSig = (by, ref, head, chain, at) => crypto.createHmac('sha256', secret).update(['receipt', by, ref, head, chain, at].join('|')).digest('hex');
  route('POST', '/anchors/verify', async ({ body, ip }) => { statusLimit(ip || 'x'); const r = body || {}; const good = typeof r.sig === 'string' && /^[a-f0-9]{64}$/.test(r.sig) && Number.isFinite(r.at) && crypto.timingSafeEqual(Buffer.from(r.sig, 'hex'), Buffer.from(receiptSig(String(r.by), String(r.ref), String(r.head), String(r.chain), r.at), 'hex')); return { valid: !!good, text: good ? 'The FoodVerse server recorded this fingerprint at that time.' : 'This receipt does not match anything the server recorded.' }; });
  route('GET', '/anchors', async ({ actor }) => { if (!['chef', 'caterer'].includes(actor.role)) throw forbid('Cooks and caterers only.'); return { by: actor.sub, anchors: ((db.read().anchors || {})[actor.sub]) || [] }; });
  route('POST', '/anchors', async ({ actor, body }) => {
    if (!['chef', 'caterer'].includes(actor.role)) throw forbid('Cooks and caterers only.'); const list = (body || {}).anchors; if (!Array.isArray(list) || !list.length || list.length > 50) throw bad('Send between 1 and 50 anchors.');
    let added = 0;
    await db.tx(d => {
      d.anchors = d.anchors || {}; const mine = d.anchors[actor.sub] = d.anchors[actor.sub] || [];
      for (const a of list) {
        if (!a || !/^FR-[A-Z0-9]{1,12}$/.test(String(a.ref)) || !/^[a-f0-9]{64}$/.test(String(a.head)) || !/^[a-f0-9]{64}$/.test(String(a.chain)) || !Number.isFinite(a.ts)) throw bad('Bad anchor.');
        const dup = mine.find(x => x.ref === a.ref); if (dup) { if (dup.head === a.head && dup.chain === a.chain) continue; throw new HttpError(409, 'That reference is already registered with different content.'); }
        const prev = mine.length ? mine[mine.length - 1].chain : ''; if (a.prev !== prev) throw new HttpError(409, 'The chain does not continue from the last registered anchor.'); if (anchorHash(prev, a.ref, a.head, a.ts) !== a.chain) throw bad('The chain hash does not match.');
        if (mine.length >= 5000) throw bad('The register is full.'); const at = clock(); mine.push({ ref: a.ref, head: a.head, ts: Math.round(a.ts), prev, chain: a.chain, registered: at, sig: receiptSig(actor.sub, a.ref, a.head, a.chain, at) }); added++;
      }
    });
    return { ok: true, added };
  });
  /* ---- client status links: plain statuses only; the page is public by link, expires, can be withdrawn, and every use is logged ---- */
  const STATUS_TITLES = { diet: 'Dietary checks', safety: 'Food safety', delivery: 'Delivery' };
  const STATUS_TEXTS = { diet: ['Dietary checks complete', 'Dietary checks in progress'], safety: ['No open issues', 'Under review'], delivery: ['On track', 'Needs attention'] };
  const statusLimit = limiter(30, 60e3);
  const statusFor = (token, ip, how) => {
    statusLimit(ip || 'x');
    const d = db.read(), l = (d.statusLinks || {})[token], now = clock(); const note = r => { if (l) db.tx(x => { const k = x.statusLinks[token]; k.log = [{ ts: now, result: r, how }, ...(k.log || [])].slice(0, 100); }); };
    if (!l) throw notFound('This link is not valid.');
    if (l.revoked) { note('revoked'); throw new HttpError(410, 'This link has been withdrawn.'); }
    if (now > l.expires) { note('expired'); throw new HttpError(410, 'This link has expired.'); }
    note('viewed'); return { type: l.type, when: l.when, updated: l.updated, statuses: l.statuses };
  };
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  route('POST', '/status/link', async ({ actor, body }) => {
    if (!['chef', 'caterer'].includes(actor.role)) throw forbid('Cooks and caterers only.'); const b = body || {};
    if (!/^st-[a-z0-9]{20,40}$/.test(String(b.token))) throw bad('Bad link.'); if (!Number.isFinite(b.expires) || b.expires < clock() - 1000 || b.expires > clock() + 15 * 864e5) throw bad('The link must expire within 14 days.');
    if (!Array.isArray(b.statuses) || b.statuses.length !== 3) throw bad('Three statuses are needed.');
    const statuses = b.statuses.map(x => { const k = String(x.k), tone = STATUS_TITLES[k] ? STATUS_TEXTS[k].indexOf(x.text) : -1; if (tone < 0) throw bad('Only the plain status wording is accepted.'); return { k, title: STATUS_TITLES[k], text: STATUS_TEXTS[k][tone], tone: tone ? 'warn' : 'ok' }; });
    await db.tx(d => { d.statusLinks = d.statusLinks || {}; const cur = d.statusLinks[b.token]; if (cur && cur.owner !== actor.sub) throw forbid('Not your link.'); d.statusLinks[b.token] = { owner: actor.sub, expires: Math.round(b.expires), revoked: !!(cur && cur.revoked) || b.revoked === true, type: esc(String(b.type || '').slice(0, 40)), when: esc(String(b.when || '').slice(0, 40)), updated: clock(), statuses, log: (cur && cur.log) || [] }; });
    return { ok: true };
  });
  route('POST', '/status/revoke', async ({ actor, body }) => { await db.tx(d => { const l = (d.statusLinks || {})[(body || {}).token]; if (!l || l.owner !== actor.sub) throw notFound('Link not found.'); l.revoked = true; }); return { ok: true }; });
  route('GET', '/status/:token/log', async ({ actor, params }) => { const l = (db.read().statusLinks || {})[params.token]; if (!l || l.owner !== actor.sub) throw notFound('Link not found.'); return { log: l.log || [], revoked: !!l.revoked, expires: l.expires }; });
  route('GET', '/status/:token', async ({ params, ip }) => statusFor(params.token, ip, 'json'));
  route('GET', '/s/:token', async ({ params, ip }) => {
    const page = (title, inner, status = 200) => ({ status, __html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#F6F8F6;color:#14211B}main{max-width:480px;margin:0 auto;padding:24px 16px}h1{font-size:22px;margin:0 0 4px}.row{display:flex;justify-content:space-between;gap:12px;background:#fff;border:1px solid #DDE5DF;border-radius:14px;padding:14px;margin:10px 0}.ok{color:#0B6B47;font-weight:600}.warn{color:#9A4A00;font-weight:600}.m{color:#55655D;font-size:14px}</style></head><body><main>${inner}</main></body></html>` });
    try { const v = statusFor(params.token, ip, 'page'); return page('Event status', `<h1>Event status</h1><p class="m">${v.type} · ${v.when}</p>${v.statuses.map(x => `<div class="row"><span>${esc(x.title)}</span><span class="${x.tone}">${esc(x.text)}</span></div>`).join('')}<p class="m">Your caterer has been told about anything marked for attention. Updated ${esc(new Date(v.updated).toUTCString())}.</p>`); }
    catch (e) { if (e instanceof HttpError) return page('Event status', `<h1>Event status</h1><p>${esc(e.message)}</p><p class="m">Ask your caterer for a new link.</p>`, e.status); throw e; }
  });
  route('GET', '/health', async () => ({ ok: true, version: VERSION, provider: provider.name, storage: db.kind || 'file', ...(leaseOn ? { active: fresh(), instance: ME } : {}), ...(db.pairStatus ? { db: db.pairStatus() } : {}) }));

  route('POST', '/auth/register', async ({ body, ip }) => {
    loginLimit('reg:' + ip);
    if (!isStr(body.name, 2, 80)) throw bad('Enter your name.'); if (!/^\S+@\S+\.\S+$/.test(body.email || '')) throw bad('Enter a valid email.'); if (!isStr(body.password, 8, 200)) throw bad('Use a password of at least 8 characters.');
    return db.tx(d => { const email = body.email.trim().toLowerCase(); if (d.users.some(u => u.email === email)) throw conflict('That email already has an account.'); const u = { id: uid('U'), email, name: body.name.trim(), role: 'customer', pw: hashPassword(body.password), createdAt: clock() }; d.users.push(u); return { user: pub(u), token: auth.sign(u) }; });
  });
  /* Browsing without an account. The token has role 'guest': it can read the public restaurant list and nothing else, so a guest can never place an order, book, or see anyone's data. */
  route('POST', '/auth/guest', async ({ ip }) => { loginLimit(ip + ':guest'); return { guest: true, token: auth.sign({ id: 'GUEST', role: 'guest' }, { ttl: 12 * 3600e3 }) }; });
  route('POST', '/auth/login', async ({ body, ip, req }) => {
    const email = String(body.email || '').trim().toLowerCase(); loginLimit(ip + ':' + email);
    const u = db.read().users.find(x => x.email === email);
    if (!u || !checkPassword(String(body.password || ''), u.pw)) throw new HttpError(401, 'Email or password is incorrect.');
    if (u.disabled) throw forbid('This account is suspended.');
    if (u.role === 'admin' && u.expires && u.expires < Date.now()) throw forbid('Your time-limited access has ended.');
    if (u.role === 'admin' && u.mfa && u.mfa.on) return { mfa: true, ticket: auth.sign(u, { kind: 'mfa', ttl: 5 * 60e3 }) };
    if (u.role === 'customer') await seeDevice(u.id, req);
    return { user: pub(u), token: auth.sign(u, u.role === 'admin' && roleOn(db.read()) ? { ttl: RL.LOGIN(u.adminRole || 'super').sessionHours * 3600e3 } : {}) };
  });
  /* ---- passwords: forgot, reset, change. The emailed link carries a one-time token; only its hash is kept. The reply never says whether an email has an account. ---- */
  const APP_URL = String(process.env.FV_APP_URL || '').replace(/\/+$/, ''), tokHash = t => crypto.createHash('sha256').update(String(t)).digest('hex'), newTok = () => crypto.randomBytes(24).toString('base64url');
  const pwOk = (pw, email) => { if (!isStr(pw, 8, 200)) throw bad('Use a password of at least 8 characters.'); if (String(pw).toLowerCase() === String(email || '').toLowerCase()) throw bad('The password cannot be your email.'); };
  const mailLink = (kind, tok) => (APP_URL ? `${APP_URL}/?${kind}=${tok}` : '');
  const sendMail = async (to, subject, text) => { try { const r = await notifier.send({ to, subject, text }); return !!r.sent; } catch { return false; } };
  const putTok = (d, u, kind, ttlMs) => { d.pwTokens = d.pwTokens || {}; const now = clock(); for (const [h, v] of Object.entries(d.pwTokens)) if (v.exp < now || (v.uid === u.id && v.kind === kind)) delete d.pwTokens[h]; const t = newTok(); d.pwTokens[tokHash(t)] = { uid: u.id, kind, exp: now + ttlMs }; return t; };
  route('POST', '/auth/forgot', async ({ body, ip }) => {
    const email = String((body || {}).email || '').trim().toLowerCase(); loginLimit(ip + ':forgot'); if (email) loginLimit('forgot:' + email);
    let u = null, tok = ''; await db.tx(d => { u = d.users.find(x => x.email === email && !x.disabled && x.role !== 'guest'); if (u) { tok = putTok(d, u, 'reset', 30 * 60e3); audit(d, u.email, 'auth:forgot', u.id, ''); } });
    if (u) { const link = mailLink('reset', tok); await sendMail(u.email, 'Reset your password', link ? `Someone asked to reset the password for this account.\n\nChoose a new password here (the link works once, for 30 minutes):\n${link}\n\nIf this was not you, ignore this email: your password has not changed.` : 'A password reset was asked for, but this server has no app address set (FV_APP_URL), so no link can be built. Tell the administrator.'); }
    return { ok: true, note: 'If that email has an account, a link is on its way.' };
  });
  route('POST', '/auth/reset', async ({ body, ip }) => {
    loginLimit(ip + ':reset'); const b = body || {}; if (!isStr(b.token, 20, 80)) throw bad('This link is not valid.');
    return db.tx(d => { const h = tokHash(b.token), t = (d.pwTokens || {})[h]; if (!t || t.exp < clock()) throw bad('This link has expired or was already used. Ask for a new one.');
      const u = d.users.find(x => x.id === t.uid); if (!u || u.disabled) throw bad('This link is not valid.'); pwOk(b.password, u.email);
      u.pw = hashPassword(b.password); delete u.setup; u.tokensFrom = Date.now(); for (const [k, v] of Object.entries(d.pwTokens)) if (v.uid === u.id) delete d.pwTokens[k]; audit(d, u.email, t.kind === 'setup' ? 'auth:password-set' : 'auth:password-reset', u.id, ''); return { ok: true, email: u.email }; });
  });
  route('POST', '/auth/change-password', async ({ actor, body, ip }) => {
    if (actor.role === 'guest') throw forbid('Sign in first.'); loginLimit(ip + ':chpw:' + actor.sub); const b = body || {};
    return db.tx(d => { const u = d.users.find(x => x.id === actor.sub); if (!u || !checkPassword(String(b.current || ''), u.pw)) throw new HttpError(401, 'Your current password is not right.'); pwOk(b.password, u.email); if (b.password === b.current) throw bad('Choose a password you have not used just now.');
      u.pw = hashPassword(b.password); u.tokensFrom = Date.now(); audit(d, u.email, 'auth:password-change', u.id, ''); return { ok: true, token: auth.sign(u) }; });
  });
  /* ---- partner applications: kept on the server, seen by every admin on any device. Approval creates the login and emails a link to choose a password. ---- */
  const PARTNER = ['restaurant', 'courier', 'chef', 'caterer'], appLimit = limiter(6, 60e3), appLook = limiter(30, 60e3);
  const appPub = a => ({ ref: a.ref, role: a.role, name: a.name, business: a.business, email: a.email, phone: a.phone, status: a.status, note: a.note || '', ts: a.ts, decidedAt: a.decidedAt || null, providerId: a.providerId || null });
  route('POST', '/partners/applications', async ({ body, ip }) => {
    appLimit(ip); const b = body || {};
    if (!PARTNER.includes(b.role)) throw bad('Choose what you want to join as.'); if (!isStr(b.name, 2, 80)) throw bad('Enter your name.'); if (!/^\S+@\S+\.\S+$/.test(b.email || '')) throw bad('Enter a valid email.');
    if (b.business != null && !isStr(String(b.business), 0, 120)) throw bad('That business name is too long.'); if (b.phone != null && !isStr(String(b.phone), 0, 30)) throw bad('That phone number is too long.');
    const details = b.details == null ? {} : b.details; if (typeof details !== 'object' || Array.isArray(details) || JSON.stringify(details).length > 40000) throw bad('The application details are too large.');
    const email = b.email.trim().toLowerCase(); let a, bankChk = null, chal = null;
    if (b.bank && BANK_CODES[b.bank.bank] && /^\d{10}$/.test(String(b.bank.account || '')) && provider.resolveAccount) { /* the server asks the bank itself; the app's own answer is never used */
      try { const r = await provider.resolveAccount({ accountNumber: b.bank.account, bankCode: BANK_CODES[b.bank.bank], expectName: b.role === 'courier' ? b.name : (b.business || b.name) }); bankChk = { bank: b.bank.bank, last4: b.bank.account.slice(-4), accountName: r.accountName, match: nameMatch(r.accountName, b.role === 'courier' ? b.name : (b.business || b.name)), simulated: !!r.simulated, at: clock() }; }
      catch (e) { bankChk = { bank: b.bank.bank, last4: b.bank.account.slice(-4), accountName: '', match: 'unchecked', simulated: false, error: String(e.message || e).slice(0, 120), at: clock() }; } }
    if (b.challenge && chalOk(b.challenge.code, b.challenge.proof)) chal = String(b.challenge.code);
    const idChk = b.identity && ['bvn', 'nin'].includes(b.identity.type) ? await idCheck(b.identity.type, b.identity.number, b.name) : null, phoneOk = !!b.phoneProof && phoneProofOk(b.phone, b.phoneProof);
    await db.tx(d => { d.applications = d.applications || []; if (d.users.some(u => u.email === email)) throw conflict('That email already has an account. Log in instead.');
      if (d.applications.some(x => x.email === email && x.status !== 'rejected')) throw conflict('An application for this email is already in. Check its status with your reference number.');
      if (d.applications.filter(x => x.status === 'pending').length >= 2000) throw conflict('Applications are paused. Try again later.');
      a = { ref: 'PA-' + crypto.randomBytes(4).toString('hex').toUpperCase(), role: b.role, name: b.name.trim(), business: String(b.business || '').trim(), email, phone: String(b.phone || '').trim(), details, bank: bankChk, identity: idChk, phoneVerified: phoneOk, challenge: chal, files: [], status: 'pending', ts: clock(), history: [{ ts: clock(), what: 'received' }] }; d.applications.push(a); });
    await sendMail(email, 'We received your application', `Thank you, ${a.name}.\n\nYour application reference is ${a.ref}. We will review it and email you when there is a decision. You can check its status in the app with this reference.`);
    return { ref: a.ref, status: 'pending' };
  });
  route('GET', '/partners/applications/:ref', async ({ params, req, ip }) => {
    appLook(ip); const email = String(new URL(req.url, 'http://x').searchParams.get('email') || '').trim().toLowerCase(); const a = ((db.read().applications) || []).find(x => x.ref === params.ref);
    if (!a || !email || a.email !== email) throw notFound('No application found for that reference and email.'); return appPub(a);
  });

  /* ---- application documents, the live selfie and the bank-name check: all kept and judged on the server, never taken from the app's word ---- */
  const BANK_CODES = { 'Access Bank': '044', 'GTBank': '058', 'Zenith Bank': '057', 'First Bank': '011', 'UBA': '033', 'Opay': '999992', 'Kuda': '50211', 'Moniepoint': '50515', 'Wema Bank': '035', 'Sterling Bank': '232', 'Fidelity Bank': '070', 'Union Bank': '032' };
  const nameTok = x => String(x || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !/^(LTD|LIMITED|ENTERPRISES?|NIG|NIGERIA|AND|THE|OF|CO)$/.test(w));
  const nameMatch = (resolved, expected) => { const r = new Set(nameTok(resolved)), e = nameTok(expected); if (!r.size || !e.length) return 'mismatch'; const hit = e.filter(w => r.has(w)).length; return hit === e.length || (e.length >= 2 && hit >= 2) ? 'match' : hit >= 1 ? 'partial' : 'mismatch'; };
  /* ---- phone codes by text message. The code is kept only as a hash, tried at most 5 times, valid 10 minutes; a proof (signed, 1 hour) is what the sign-up or application carries ---- */
  /* no code is stored anywhere: it is worked out from the number, the time slot and the server secret, so it survives a restart and works on every copy. A slot is 5 minutes and the previous one is also accepted. Wrong tries (5, then the number is locked 10 minutes) and used codes are kept in the database, so a restart or a second copy cannot reset them, and asking for a new code does not clear a lock. */
  const phLimit = limiter(5, 600e3), phNum = limiter(3, 600e3), phTry = limiter(20, 600e3), SLOT = 300e3;
  const phoneCode = (num, slot) => String(100000 + parseInt(crypto.createHmac('sha256', secret).update('phonecode|' + num + '|' + slot).digest('hex').slice(0, 10), 16) % 900000);
  const phoneKey = x => String(x || '').replace(/[^\d]/g, '').replace(/^0/, '234'); const mockSms = process.env.FV_ALLOW_MOCK_SMS === '1';
  const phoneSig = (num, exp) => crypto.createHmac('sha256', secret).update('phone|' + num + '|' + exp).digest('hex').slice(0, 24);
  const phoneProofOk = (phone, proof) => { const m = /^(\d+)\.([0-9a-f]{24})$/.exec(String(proof || '')); return !!m && +m[1] > Date.now() && m[2] === phoneSig(phoneKey(phone), m[1]); };
  route('POST', '/auth/phone/send', async ({ body, ip }) => { phLimit(ip); const num = phoneKey((body || {}).phone); if (!/^234[789]\d{9}$/.test(num)) throw bad('Enter a Nigerian mobile number, like 0803 000 0000.'); phNum(num);
    if (!sms && !mockSms) throw new HttpError(503, 'Text messages are not set up on this server yet.'); const code = phoneCode(num, Math.floor(clock() / SLOT));
    if (!sms) return { sent: true, mock: true, code }; /* test only: FV_ALLOW_MOCK_SMS=1 */
    const r = await sms.send(num, `Your FoodVerse code is ${code}. It works for 5 minutes. Never share it.`); if (!r.sent) throw new HttpError(502, 'We could not send the text message. Try again in a minute.'); return { sent: true }; });
  route('POST', '/auth/phone/verify', async ({ body, ip }) => { phTry(ip); const b = body || {}, num = phoneKey(b.phone), now = clock(), given = String(b.code || '').trim(), slot = Math.floor(now / SLOT), usedKey = num + '|' + given;
    const g0 = db.read().phoneGuard || { fails: {}, used: {} }; const f0 = g0.fails[num]; if (f0 && f0.until > now) throw bad('Too many tries. Wait a few minutes, then ask for a new code.');
    const ok = !(g0.used[usedKey] > now) && /^\d{6}$/.test(given) && [slot, slot - 1].some(sl => { const w = Buffer.from(phoneCode(num, sl)), g = Buffer.from(given); return w.length === g.length && crypto.timingSafeEqual(w, g); });
    await db.tx(d => { const g = d.phoneGuard = d.phoneGuard || { fails: {}, used: {} }; for (const k of Object.keys(g.used)) if (g.used[k] <= now) delete g.used[k]; for (const k of Object.keys(g.fails)) if (g.fails[k].until <= now && now - (g.fails[k].t || 0) > 864e5) delete g.fails[k];
      if (ok) { delete g.fails[num]; g.used[usedKey] = now + 2 * SLOT; } else { const f = g.fails[num] = g.fails[num] || { n: 0, until: 0 }; f.t = now; if (Object.keys(g.fails).length > 5000) delete g.fails[Object.keys(g.fails)[0]]; if (++f.n >= 5) { f.n = 0; f.until = now + 600e3; } } });
    if (!ok) throw bad('That code is not right, or it has expired. Ask for a new one.'); const exp = Date.now() + 3600e3; return { ok: true, proof: exp + '.' + phoneSig(num, exp) }; });
  /* ---- BVN / NIN: checked by the server through Dojah; the number is never stored, only its last 4 digits and the result ---- */
  const idCheck = async (type, number, name) => { const num = String(number || '').replace(/\D/g, ''); if (!idc || !/^\d{11}$/.test(num)) return null; const parts = nameTok(name), first = parts[0] || '', last = parts[parts.length - 1] || '';
    const base = { type, last4: num.slice(-4), at: clock() };
    try { if (type === 'bvn') { const r = await idc.bvn(num, first, last); if (r.error) return { ...base, result: 'unchecked', error: r.error }; return { ...base, result: !r.found ? 'notfound' : r.firstOk && r.lastOk ? 'match' : r.firstOk || r.lastOk ? 'partial' : 'mismatch' }; }
      const r = await idc.nin(num); if (r.error) return { ...base, result: 'unchecked', error: r.error }; if (!r.found) return { ...base, result: 'notfound' }; return { ...base, result: nameMatch(r.first + ' ' + r.middle + ' ' + r.last, name), holder: (r.first + ' ' + r.last).trim() }; }
    catch (e) { return { ...base, result: 'unchecked', error: String(e.message || e).slice(0, 100) }; } };
  const resLimit = limiter(10, 60e3), chalLimit = limiter(20, 60e3), upLimit = limiter(40, 60e3);
  route('POST', '/bank/resolve', async ({ body, ip }) => { resLimit(ip); const b = body || {}; const code = BANK_CODES[b.bank]; if (!code) throw bad('Choose a bank from the list.'); if (!/^\d{10}$/.test(String(b.account || ''))) throw bad('Account number must be 10 digits.');
    if (!provider.resolveAccount) throw bad('Bank lookup is not available.'); const r = await provider.resolveAccount({ accountNumber: String(b.account), bankCode: code, expectName: b.name });
    return { accountName: r.accountName, match: nameMatch(r.accountName, b.name), simulated: !!r.simulated }; });
  /* a one-use-per-person code the applicant writes on paper and holds in the selfie, so an old photo cannot be reused. Signed, so it needs no storage. */
  const chalSig = (c, day) => crypto.createHmac('sha256', secret).update('chal|' + c + '|' + day).digest('hex').slice(0, 16);
  route('GET', '/partners/challenge', async ({ ip }) => { chalLimit(ip); const code = String(crypto.randomInt(1000, 10000)), day = Math.floor(Date.now() / 864e5); return { code, proof: day + '.' + chalSig(code, day) }; });
  const chalOk = (code, proof) => { const m = /^(\d+)\.([0-9a-f]{16})$/.exec(String(proof || '')); if (!m || !/^\d{4}$/.test(String(code || ''))) return false; const day = Math.floor(Date.now() / 864e5); return day - +m[1] >= 0 && day - +m[1] <= 2 && m[2] === chalSig(code, +m[1]); };
  const PA_DOC_TYPE = /^(image\/(jpeg|png|webp)|application\/pdf)$/;
  route('POST', '/partners/applications/:ref/files', async ({ params, body, ip }) => {
    upLimit(ip); if (!db.blobs) throw bad('This database cannot keep files.'); const b = body || {};
    if (!/^PA-[0-9A-F]{8}$/.test(params.ref)) throw notFound('No application found for that reference and email.');
    const email = String(b.email || '').trim().toLowerCase(), key = String(b.key || ''); if (!/^[a-z][a-z0-9]{1,15}$/.test(key)) throw bad('That document type is not known.');
    const m = /^data:([^;,]*);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(b.url || '')); if (!m) throw bad('The file could not be read.'); const type = m[1].toLowerCase(); if (!PA_DOC_TYPE.test(type)) throw bad('Use a PDF, JPG or PNG.');
    const buf = Buffer.from(m[2].replace(/\s/g, ''), 'base64'); if (!buf.length) throw bad('The file is empty.'); if (buf.length > 5 * 1024 * 1024) throw bad('Each file can be up to 5 MB.');
    const okMagic = (type === 'application/pdf' && buf.slice(0, 4).toString() === '%PDF') || (type === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (type === 'image/png' && buf.slice(1, 4).toString() === 'PNG') || (type === 'image/webp' && buf.slice(8, 12).toString() === 'WEBP'); if (!okMagic) throw bad('That file is not really a ' + type.split('/')[1].toUpperCase() + '.');
    const st = await db.blobs.stat(); if (st.bytes + buf.length > FILE_CAP) throw conflict('Document storage is full right now. Please try again later.');
    { /* strangers can upload here, so applicant files get their own ceiling (60% of the store) and each application a small one, so they can never crowd out the admins' evidence */
      const all = (db.read().applications || []), mine = all.find(x => x.ref === params.ref), used = all.reduce((n, x) => n + (x.files || []).reduce((m, f) => m + f.size, 0), 0), own = ((mine && mine.files) || []).filter(f => f.key !== key).reduce((m, f) => m + f.size, 0);
      if (used + buf.length > FILE_CAP * 0.6) throw conflict('Document storage for applications is full right now. Please try again later.'); if (own + buf.length > 30 * 1024 * 1024) throw conflict('This application has reached its 30 MB limit.'); }
    const sha = crypto.createHash('sha256').update(buf).digest('hex'), fid = 'pa-' + params.ref.slice(3).toLowerCase() + '-' + key + '-' + sha.slice(0, 8), name = String(b.name || key).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 120) || key;
    await db.tx(d => { const a = (d.applications || []).find(x => x.ref === params.ref); if (!a || a.email !== email) throw notFound('No application found for that reference and email.'); if (!['pending', 'info'].includes(a.status)) throw conflict('This application is closed.');
      a.files = a.files || []; if (!a.files.some(f => f.key === key) && a.files.length >= 10) throw conflict('Too many documents on this application.'); });
    await db.blobs.put(fid, { name, type, size: buf.length, sha, by: email, ts: clock() }, buf);
    await db.tx(d => { const a = d.applications.find(x => x.ref === params.ref); const rec = { key, fid, name, type, size: buf.length, sha, ts: clock() }; const i = a.files.findIndex(f => f.key === key); if (i >= 0) { if (a.files[i].fid !== fid) { d.orphans = d.orphans || []; d.orphans.push({ fid: a.files[i].fid, ts: clock() }); } a.files[i] = rec; } else a.files.push(rec); a.history.push({ ts: clock(), what: 'file:' + key }); });
    if (face && (key === 'selfie' || key === 'id')) { /* both pictures are on the server now: liveness and face match run there, never in the app */
      const a2 = db.read().applications.find(x => x.ref === params.ref), fs_ = (a2.files || []), sf = fs_.find(f => f.key === 'selfie'), idf = fs_.find(f => f.key === 'id');
      if (sf) { try { const sb = await db.blobs.get(sf.fid), ib = idf && /^image\//.test(idf.type) ? await db.blobs.get(idf.fid) : null;
        const r = await face.check({ buf: sb.buf, type: sf.type, name: 'selfie' }, ib ? { buf: ib.buf, type: idf.type, name: 'id' } : null);
        await db.tx(d => { const x = d.applications.find(y => y.ref === params.ref); x.face = r; x.history.push({ ts: clock(), what: 'facecheck:' + (r.error ? 'unavailable' : r.liveness + '/' + (r.match || 'not-run')) }); }); } catch (e) { /* a person still checks by eye */ } } }
    sweepOrphans().catch(() => {}); return { ok: true, key, size: buf.length };
  });
  /* a replaced applicant picture is removed an hour later, unless some application still points to it (the same picture sent again). Evidence files are never touched. */
  async function sweepOrphans() { const d0 = db.read(); if (!db.blobs || !db.blobs.del || !(d0.orphans || []).some(o => o.ts < clock() - 3600e3)) return; let gone = [];
    await db.tx(d => { const live = new Set((d.applications || []).flatMap(a => (a.files || []).map(f => f.fid))); const keep = []; for (const o of d.orphans || []) { if (o.ts >= clock() - 3600e3) keep.push(o); else if (!live.has(o.fid)) gone.push(o.fid); } d.orphans = keep; });
    for (const id of gone) { try { await db.blobs.del(id); } catch (e) { /* the next sweep never sees it again; a stray picture is harmless */ } } }
  route('GET', '/admin/partners/applications/:ref/files/:key', async ({ actor, params }) => { adminOnly(actor); await sensitiveRead(actor, 'documents', { flag: 30, stop: 60 }); const d0 = db.read(); if (!hasPerm(d0, actor, '*') && !hasPerm(d0, actor, 'approve')) throw forbid('Your admin role cannot review applications.');
    const a = (d0.applications || []).find(x => x.ref === params.ref), f = a && (a.files || []).find(x => x.key === params.key); if (!f || !db.blobs) throw notFound('That file is not on the server.'); const blob = await db.blobs.get(f.fid); if (!blob) throw notFound('That file is missing from storage. Ask the applicant to upload it again.');
    if (crypto.createHash('sha256').update(blob.buf).digest('hex') !== f.sha) throw conflict('That file failed its integrity check.');
    await db.tx(d => { const x = d.applications.find(y => y.ref === params.ref); x.viewed = x.viewed || {}; x.viewed[params.key + '|' + actor.email + '|' + f.sha.slice(0, 8)] = clock(); audit(d, actor.email, 'partner:file-view', params.ref, params.key); });
    return { key: f.key, name: f.name, type: f.type, size: f.size, sha: f.sha, url: 'data:' + f.type + ';base64,' + blob.buf.toString('base64') }; });
  route('GET', '/admin/partners/applications', async ({ actor, req }) => { await sensitiveRead(actor, 'lists', { flag: 120 }); adminOnly(actor); const d = db.read(); if (!hasPerm(d, actor, '*') && !hasPerm(d, actor, 'approve')) throw forbid('Your admin role cannot review applications.');
    const st = new URL(req.url, 'http://x').searchParams.get('status'); return { list: (d.applications || []).filter(a => !st || a.status === st).map(a => ({ ...appPub(a), details: a.details, history: a.history, files: (a.files || []).map(f => ({ key: f.key, name: f.name, type: f.type, size: f.size, viewedByMe: !!(a.viewed || {})[f.key + '|' + actor.email + '|' + f.sha.slice(0, 8)] })), bank: a.bank || null, identity: a.identity || null, phoneVerified: !!a.phoneVerified, face: a.face || null, challenge: a.challenge || null })).reverse() }; });
  route('POST', '/admin/partners/applications/:ref/decide', async ({ actor, params, body }) => {
    adminOnly(actor); const b = body || {}; if (!['approve', 'reject', 'info'].includes(b.decision)) throw bad('Decide: approve, reject or ask for more information.'); if (b.decision !== 'approve' && !isStr(b.note, 3, 500)) throw bad('Write a short reason or question for the applicant.');
    let tok = '', a;
    await db.tx(d => { if (!hasPerm(d, actor, '*') && !hasPerm(d, actor, 'approve')) throw forbid('Your admin role cannot decide applications.');
      a = (d.applications || []).find(x => x.ref === params.ref); if (!a) throw notFound('Application not found.'); if (a.status === 'approved') throw conflict('Already approved.'); if (a.status === 'rejected' && b.decision !== 'approve') throw conflict('Already rejected.');
      const now = clock(); a.history = a.history || [];
      if (b.decision === 'approve') {
        const unseen = (a.files || []).filter(f => !(a.viewed || {})[f.key + '|' + actor.email + '|' + f.sha.slice(0, 8)]); if (unseen.length) throw conflict('Open and look at every document first. Not yet viewed by you: ' + unseen.map(f => f.name).join(', ') + '.');
        if (a.face && !a.face.error && (a.face.liveness === 'Declined' || a.face.match === 'Declined') && !isStr(b.override, 8, 500)) throw bad('The face check declined this selfie (' + [a.face.liveness === 'Declined' ? 'liveness' : '', a.face.match === 'Declined' ? 'does not match the ID' : ''].filter(Boolean).join(', ') + '). Write why you are still approving, at least 8 characters.');
        if (a.identity && ['partial', 'mismatch', 'notfound'].includes(a.identity.result) && !isStr(b.override, 8, 500)) throw bad('The ' + a.identity.type.toUpperCase() + ' check did not match this applicant (' + a.identity.result + '). Write why you are still approving, at least 8 characters.');
        if (a.bank && a.bank.match !== 'match' && !isStr(b.override, 8, 500)) throw bad('The bank account name did not clearly match (' + a.bank.match + '). Write why you are still approving, at least 8 characters.');
        if (d.users.some(u => u.email === a.email)) throw conflict('That email already has an account.');
        const pid = a.role === 'courier' ? 'c-' + uid('', 4).toLowerCase() : String(b.providerId || '').trim(); if (a.role !== 'courier' && !isStr(pid, 2, 40)) throw bad('A provider id is needed to approve a restaurant, chef or caterer.');
        if (d.users.some(u => u.providerId && u.providerId === pid)) throw conflict('That provider id is already in use.');
        const u = { id: uid('U'), email: a.email, name: a.business || a.name, role: a.role, providerId: pid, pw: hashPassword(crypto.randomBytes(24).toString('hex')), setup: true, createdAt: now, applicationRef: a.ref }; d.users.push(u);
        tok = putTok(d, u, 'setup', 3 * 864e5); a.status = 'approved'; a.providerId = pid; a.userId = u.id; a.note = String(b.note || '').slice(0, 500); if (b.override) a.bankOverride = { by: actor.email, why: String(b.override).slice(0, 500) }; audit(d, actor.email, 'partner:approve', a.ref, a.role + ' ' + a.email + (b.override ? ' · bank override: ' + String(b.override).slice(0, 200) : ''));
      } else if (b.decision === 'reject') { a.status = 'rejected'; a.note = b.note; audit(d, actor.email, 'partner:reject', a.ref, b.note); }
      else { a.status = 'info'; a.note = b.note; audit(d, actor.email, 'partner:info', a.ref, b.note); }
      a.decidedAt = now; a.history.push({ ts: now, what: b.decision, by: actor.email, note: String(b.note || '').slice(0, 200) }); });
    let mailed = false;
    if (b.decision === 'approve') { const link = mailLink('setup', tok); mailed = await sendMail(a.email, 'You are approved: choose your password', link ? `Good news, ${a.name}: your application ${a.ref} is approved.\n\nChoose your password here (the link works once, for 3 days):\n${link}\n\nThen sign in as usual.` : `Your application ${a.ref} is approved, but no app address is set on the server (FV_APP_URL), so no password link could be built. Ask the administrator.`); }
    else mailed = await sendMail(a.email, b.decision === 'reject' ? 'About your application' : 'We need a little more information', `${b.note}\n\nReference: ${a.ref}`);
    return { ok: true, status: a.status, providerId: a.providerId || null, mailed };
  });
  /* is mail connected? one button in the admin console sends a real test email and says what is missing */
  /* ---- service accounts the super admin manages from the app (paste, switch on or off, remove). The chains are rebuilt whenever the saved list or a switch changes. ---- */
  const SVC_BASE = { notifier, sms, idc, face, fcm }; let svcSig = '';
  const siteList = () => { const d = db.read(); return (d.svcOff || {}).sites ? [] : (d.serviceAccounts || []).filter(a => a.enabled && a.service === 'site').map(a => a.f.url); };
  function syncServices() {
    const d = db.read(), accts = d.serviceAccounts || [], off = d.svcOff || {}; const sig = JSON.stringify([accts.map(a => [a.id, a.enabled, a.ts]), off]); if (sig === svcSig) return; svcSig = sig;
    const env = synthEnv(process.env, accts, off, secret), used = g => off[g] || accts.some(a => a.enabled && SERVICES[a.service] && SERVICES[a.service].group === g);
    try { if (used('mail')) notifier = notifierFromEnv(env); else notifier = SVC_BASE.notifier; if (used('sms')) sms = smsFromEnv(env); else sms = SVC_BASE.sms; if (used('identity')) idc = idFromEnv(env); else idc = SVC_BASE.idc; if (used('face')) face = faceFromEnv(env); else face = SVC_BASE.face; if (used('push')) fcm = fcmFromEnv(env); else fcm = SVC_BASE.fcm; if (db.setPaused) db.setPaused(!!off.neon); }
    catch (e) { console.error('service accounts: could not rebuild:', String(e.message || e).slice(0, 200)); }
  }
  const superOnly = actor => { adminOnly(actor); if (!hasPerm(db.read(), actor, '*')) throw forbid('Only a super admin can manage service accounts.'); };
  const envCount = g => { const n = (names) => names.reduce((t, b) => t + ['', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', '_10'].filter(x => process.env[b + x]).length, 0); return g === 'mail' ? n(['RESEND_API_KEY', 'BREVO_API_KEY']) : g === 'sms' ? n(['TERMII_API_KEY']) : g === 'identity' ? n(['DOJAH_SECRET']) : g === 'face' ? n(['DIDIT_API_KEY']) : g === 'push' ? (process.env.FCM_SERVICE_ACCOUNT ? 1 : 0) : g === 'servers' ? 0 : g === 'sites' ? String(process.env.FV_CORS || '').split(',').filter(Boolean).length : 0; };
  const acctView = a => { const def = SERVICES[a.service] || { fields: [], label: a.service }; const shown = def.fields.filter(f => !f.secret).map(f => (a.f || {})[f.k]).filter(Boolean).join(' · '), sec = def.fields.find(f => f.secret); return { id: a.id, service: a.service, name: def.label, label: a.label, enabled: !!a.enabled, auto: !!a.auto, detail: shown, masked: sec && a.tail ? '••••' + a.tail : '', ts: a.ts, by: a.by }; };
  route('GET', '/admin/accounts', async ({ actor }) => { superOnly(actor); const d = db.read(), off = d.svcOff || {}, accts = d.serviceAccounts || [];
    const live = { mail: notifier.status ? notifier.status().length || (notifier.name !== 'none' && notifier.name ? 1 : 0) : (notifier.name && notifier.name !== 'none' ? 1 : 0), sms: sms ? sms.count : 0, identity: idc ? idc.count : 0, face: face ? face.count : 0, push: fcm ? 1 : 0 };
    return { groups: Object.keys(GROUPS).map(g => ({ id: g, label: GROUPS[g], on: !off[g], fromEnvironment: envCount(g), live: live[g] ?? null, services: Object.entries(SERVICES).filter(([, v]) => v.group === g).map(([id, v]) => ({ id, label: v.label, what: v.what, help: v.help, fields: v.fields, single: !!v.single })), accounts: accts.filter(a => SERVICES[a.service] && SERVICES[a.service].group === g).map(acctView) })),
      infra: { database: db.pairStatus ? db.pairStatus() : { kind: db.kind || 'file' }, storage: db.kind || 'file', mirrorOn: !off.neon, secondDatabaseInEnvironment: !!process.env.DATABASE_URL_2, instance: ME, version: VERSION } }; });
  route('POST', '/admin/accounts', async ({ actor, body }) => { superOnly(actor); const b = body || {}, f = validate(b.service, b.fields); if (typeof f === 'string') throw bad(f); const def = SERVICES[b.service], fp = crypto.createHash('sha256').update(JSON.stringify(f)).digest('hex').slice(0, 16);
    return db.tx(d => { d.serviceAccounts = d.serviceAccounts || []; if (d.serviceAccounts.some(a => a.fp === fp)) throw conflict('That account is already in the list.'); if (d.serviceAccounts.filter(a => a.service === b.service).length >= 10) throw conflict('Up to 10 accounts per service.'); if (def.single && d.serviceAccounts.some(a => a.service === b.service)) throw conflict('Only one ' + def.label + ' account is used. Remove the old one first.');
      const rec = { id: uid('SA'), service: b.service, label: String(b.label || '').trim().slice(0, 60) || def.label + ' ' + (d.serviceAccounts.filter(a => a.service === b.service).length + 1), enabled: !!b.activate, auto: !!b.activate, f: {}, sec: {}, fp, ts: clock(), by: actor.email };
      for (const fd of def.fields) { if (fd.secret) { rec.sec[fd.k] = seal(secret, f[fd.k]); if (!rec.tail) rec.tail = f[fd.k].slice(-4); } else rec.f[fd.k] = f[fd.k]; }
      d.serviceAccounts.push(rec); audit(d, actor.email, 'service-account:add', rec.id, def.label + (rec.enabled ? ' (on)' : ' (saved, off)')); return acctView(rec); }).then(v => { syncServices(); return v; }); });
  route('POST', '/admin/accounts/:id', async ({ actor, params, body }) => { superOnly(actor); const b = body || {};
    const v = await db.tx(d => { const a = (d.serviceAccounts || []).find(x => x.id === params.id); if (!a) throw notFound('No such account.'); if (typeof b.enabled === 'boolean') { a.enabled = b.enabled; a.ts = clock(); } if (isStr(b.label, 1, 60)) a.label = b.label.trim(); audit(d, actor.email, 'service-account:' + (typeof b.enabled === 'boolean' ? (b.enabled ? 'on' : 'off') : 'edit'), a.id, a.service); return acctView(a); }); syncServices(); return v; });
  route('POST', '/admin/accounts/:id/delete', async ({ actor, params }) => { superOnly(actor); await db.tx(d => { const n = (d.serviceAccounts || []).length; d.serviceAccounts = (d.serviceAccounts || []).filter(x => x.id !== params.id); if (d.serviceAccounts.length === n) throw notFound('No such account.'); audit(d, actor.email, 'service-account:remove', params.id, ''); }); syncServices(); return { ok: true }; });
  route('POST', '/admin/service-groups/:g', async ({ actor, params, body }) => { superOnly(actor); if (!(GROUPS[params.g] || params.g === 'neon')) throw bad('Unknown group.'); if (typeof (body || {}).on !== 'boolean') throw bad('Say on or off.');
    await db.tx(d => { d.svcOff = d.svcOff || {}; if (body.on) delete d.svcOff[params.g]; else d.svcOff[params.g] = true; audit(d, actor.email, 'service-group:' + (body.on ? 'on' : 'off'), params.g, ''); }); syncServices(); return { ok: true, on: body.on }; });
  route('POST', '/admin/sms/test', async ({ actor, body }) => { superOnly(actor); if (!sms) throw bad('No text-message account is on.'); const to = String((body || {}).to || ''); if (!/^(\+?234|0)[789]\d{9}$/.test(to.replace(/\s/g, ''))) throw bad('Enter a Nigerian mobile number.'); const r = await sms.send(to, 'FoodVerse test message. Your text-message account works.'); return { sent: !!r.sent, error: r.error || '' }; });
  route('GET', '/public/servers', async () => { const d = db.read(); return { servers: (d.svcOff || {}).servers ? [] : (d.serviceAccounts || []).filter(a => a.enabled && a.service === 'server').map(a => a.f.url) }; });
  route('GET', '/admin/mail', async ({ actor }) => { adminOnly(actor); const d = db.read(); if (!hasPerm(d, actor, '*')) throw forbid('Only a super admin can see mail settings.'); return { sms: sms ? { provider: sms.name, accounts: sms.status() } : null, identity: idc ? { provider: idc.name, accounts: idc.status() } : null, nativePush: fcm ? { project: fcm.project, devices: ((d.push || {}).native || []).length } : null, face: face ? { provider: face.name, accounts: face.status() } : null, provider: notifier.name, accounts: notifier.status ? notifier.status() : (notifier.name === 'none' ? [] : [{ name: notifier.name, resting: false }]), appUrl: APP_URL || null, missing: [...(notifier.name === 'none' ? ['a mail key (RESEND_API_KEY or BREVO_API_KEY) with FV_ALERT_FROM'] : []), ...(APP_URL ? [] : ['FV_APP_URL (the address of the app, for links in emails)'])] }; });
  route('POST', '/admin/mail/test', async ({ actor, body }) => { adminOnly(actor); const d = db.read(); if (!hasPerm(d, actor, '*')) throw forbid('Only a super admin can send a test email.'); const to = String((body || {}).to || actor.email || '').trim(); if (!/^\S+@\S+\.\S+$/.test(to)) throw bad('Enter an email address.'); const r = await notifier.send({ to, subject: 'FoodVerse test email', text: 'If you can read this, email is connected. Password and approval emails will reach people.' }); await db.tx(dd => audit(dd, actor.email, 'mail:test', to, r.sent ? 'sent' : 'not sent')); return { sent: !!r.sent, via: r.via || notifier.name, why: r.sent ? undefined : r.why }; });
  /* second step of an admin sign-in: a 6-digit code from the authenticator app, or one recovery code */
  route('POST', '/auth/mfa', async ({ body, ip }) => {
    let t; try { t = auth.verify(body.ticket); } catch { throw new HttpError(401, 'Start the sign-in again.'); }
    if (t.kind !== 'mfa') throw new HttpError(401, 'Start the sign-in again.'); loginLimit(ip + ':mfa:' + t.sub);
    const out = await db.tx(d => {
      const u = d.users.find(x => x.id === t.sub); if (!u || u.disabled || !u.mfa || !u.mfa.on) throw new HttpError(401, 'Start the sign-in again.');
      const now = clock(); if (u.mfa.lockUntil && u.mfa.lockUntil > now) throw new HttpError(429, 'Too many wrong codes. This account is locked for a few minutes.');
      const code = String(body.code || '').trim(), st = T.checkCode(u.mfa.secret, code, now), rec = T.hashRec(code), ri = (u.mfa.rec || []).indexOf(rec);
      if (st > (u.mfa.last || 0)) u.mfa.last = st; else if (ri >= 0) { u.mfa.rec.splice(ri, 1); audit(d, u.email, 'auth:recovery-code-used', u.id, u.mfa.rec.length + ' left'); }
      else { u.mfa.fails = (u.mfa.fails || 0) + 1; if (u.mfa.fails >= 5) { u.mfa.lockUntil = now + 10 * 60e3; u.mfa.fails = 0; audit(d, u.email, 'auth:mfa-locked', u.id, '5 wrong codes'); } return { err: 'That code is not right, or it was already used.' }; }
      u.mfa.fails = 0; audit(d, u.email, 'auth:mfa-ok', u.id, ''); return { user: pub(u), token: auth.sign(u, { mfa: true, ...(roleOn(d) ? { ttl: RL.LOGIN(u.adminRole || 'super').sessionHours * 3600e3 } : {}) }), recoveryLeft: (u.mfa.rec || []).length };
    });
    if (out.err) throw new HttpError(401, out.err); return out;
  });
  /* turning two-step sign-in on and off. A different admin can reset it for someone who lost their phone. */
  route('GET', '/admin/2fa', async ({ actor }) => { if (actor.role !== 'admin') throw forbid('Admins only.'); const u = db.read().users.find(x => x.id === actor.sub); return { on: !!(u.mfa && u.mfa.on), recoveryLeft: u.mfa && u.mfa.on ? (u.mfa.rec || []).length : 0, required: REQUIRE_MFA }; });
  route('GET', '/admin/2fa/admins', async ({ actor }) => { if (actor.role !== 'admin') throw forbid('Admins only.'); return { admins: db.read().users.filter(u => u.role === 'admin' && !u.disabled).map(u => ({ id: u.id, email: u.email, name: u.name, mfa: !!(u.mfa && u.mfa.on), me: u.id === actor.sub })) }; });
  route('POST', '/admin/2fa/setup', async ({ actor }) => db.tx(d => { if (actor.role !== 'admin') throw forbid('Admins only.'); const u = d.users.find(x => x.id === actor.sub); if (u.mfa && u.mfa.on) throw conflict('Two-step sign-in is already on. Turn it off first to set it up again.'); const secret = T.newSecret(); u.mfa = { ...(u.mfa || {}), pending: secret }; return { secret, uri: T.uri(u.email, secret) }; }));
  route('POST', '/admin/2fa/enable', async ({ actor, body }) => db.tx(d => {
    if (actor.role !== 'admin') throw forbid('Admins only.'); const u = d.users.find(x => x.id === actor.sub); if (!u.mfa || !u.mfa.pending) throw bad('Start the setup first.');
    const st = T.checkCode(u.mfa.pending, body.code, clock()); if (st < 0) throw bad('That code is not right. Check the time on your phone and try the next code.');
    const codes = T.recoveryCodes(); u.mfa = { on: true, secret: u.mfa.pending, last: st, rec: codes.map(T.hashRec), fails: 0 }; audit(d, u.email, 'auth:mfa-enabled', u.id, ''); return { ok: true, recoveryCodes: codes, token: auth.sign(u, { mfa: true, ...(roleOn(d) ? { ttl: RL.LOGIN(u.adminRole || 'super').sessionHours * 3600e3 } : {}) }) };
  }));
  route('POST', '/admin/2fa/disable', async ({ actor, body }) => db.tx(d => {
    if (actor.role !== 'admin') throw forbid('Admins only.'); const u = d.users.find(x => x.id === actor.sub); if (!u.mfa || !u.mfa.on) return { ok: true };
    if (mfaFor(d, actor)) throw forbid(mfaReq() ? 'This server requires two-step sign-in for admins.' : 'Your role needs two-step sign-in, so it cannot be turned off.');
    const ok = T.checkCode(u.mfa.secret, body.code, clock()) >= 0 || (u.mfa.rec || []).includes(T.hashRec(body.code || '')); if (!ok) throw bad('Enter a current code, or a recovery code, to turn it off.');
    u.mfa = undefined; audit(d, u.email, 'auth:mfa-disabled', u.id, ''); return { ok: true };
  }));
  route('POST', '/admin/2fa/reset', async ({ actor, body }) => db.tx(d => {
    if (actor.role !== 'admin') throw forbid('Admins only.'); needPerm(d, actor, '*'); const u = d.users.find(x => x.id === body.userId && x.role === 'admin'); if (!u) throw notFound('No such admin.'); if (u.id === actor.sub) throw forbid('Another admin must reset yours.');
    if (!isStr(body.reason, 10, 300)) throw bad('Give a reason of at least 10 characters.'); u.mfa = undefined; audit(d, actor.email, 'auth:mfa-reset', u.id, body.reason); return { ok: true };
  }));
  const pkCfg = req => PK.cfgOf(process.env, (req && req.headers && req.headers.origin) || '');
  /* every payment passes here: the payment password, or, if the person added a fingerprint or face device, a one-time approval tied to this exact payment */
  const needPay = async (actor, req, body) => { const path = String((req && req.url) || '').split('?')[0], hdr = n => (req && req.headers && req.headers[n]) || '';
    const m = await db.tx(d => PK.gate(d, actor, { passkey: hdr('x-pay-passkey') || (body && body.passkey), intent: PK.intentOf((req && req.method) || 'POST', path, body), pw: hdr('x-pay-pw') || (body && body.payPw), now: clock(), cfg: pkCfg(req), PPverify: PP.verify })); if (m) throw forbid(m); };
  /* fingerprint or face payment */
  route('GET', '/me/passkey', async ({ actor, req }) => ({ ...PK.list(db.read(), actor), ready: pkCfg(req).ready }));
  route('POST', '/me/passkey/begin', async ({ actor, body, req }) => db.tx(d => PK.begin(d, actor, body || {}, clock(), pkCfg(req), PP.verify)));
  route('POST', '/me/passkey/finish', async ({ actor, body, req }) => db.tx(d => { const r = PK.finish(d, actor, body || {}, clock(), pkCfg(req)); audit(d, actor.email, 'passkey:added', actor.sub, 'Fingerprint or face device added'); return r; }));
  route('POST', '/me/passkey/remove', async ({ actor, body }) => db.tx(d => { const r = PK.remove(d, actor, body || {}, clock(), PP.verify); audit(d, actor.email, 'passkey:removed', actor.sub, 'Fingerprint or face device removed'); return r; }));
  route('POST', '/me/passkey/policy', async ({ actor, body }) => db.tx(d => { const r = PK.policy(d, actor, body || {}, clock(), PP.verify); audit(d, actor.email, 'passkey:policy', actor.sub, r.only ? 'Payments now accept only fingerprint or face' : 'Payments also accept the payment password'); return r; }));
  route('POST', '/me/passkey/challenge', async ({ actor, body, req }) => db.tx(d => PK.challenge(d, actor, body || {}, clock(), pkCfg(req))));
  route('GET', '/me/paypw', async ({ actor }) => ({ set: PP.isSet(db.read(), actor) }));
  route('POST', '/me/paypw', async ({ actor, body }) => { const r = await db.tx(d => { const x = PP.set(d, actor, body, clock()); if (!x.error) audit(d, actor.email, 'paypw:set', actor.sub, 'Payment password set or changed'); return x; }); if (r.error) throw forbid(r.error); return r; });
  route('POST', '/me/paypw/remove', async ({ actor, body }) => { const r = await db.tx(d => { const x = PP.remove(d, actor, body, clock()); if (!x.error) audit(d, actor.email, 'paypw:removed', actor.sub, 'Payment password removed'); return x; }); if (r.error) throw forbid(r.error); return r; });
  route('POST', '/me/paypw/reset', async ({ actor, body }) => { const r = await db.tx(d => { const u = d.users.find(x => x.id === actor.sub); if (!u || !u.payPw) throw conflict('No payment password is set.'); const x = PP.reset(d, actor, body, clock()); if (!x.error) audit(d, actor.email, 'paypw:reset', actor.sub, 'Payment password reset with the login password'); return x; }); if (r.error) throw forbid(r.error); return r; });
  route('POST', '/me/paypw/verify', async ({ actor, body }) => { const m = await db.tx(d => PP.verify(d, actor, body.payPw, clock())); if (m) throw forbid(m); return { ok: true }; });
  route('POST', '/me/active', async () => ({ ok: true }));
  route('GET', '/me', async ({ actor }) => pub(db.read().users.find(u => u.id === actor.sub)));

  route('GET', '/catalog/chefs', async () => { const L = db.read().chefListings || {}; return [...CHEFS.map(c => K.chefOf(c.id)), ...Object.keys(L).filter(id => !CHEFS.some(c => c.id === id)).map(id => K.chefOf(id))].map(c => ({ id: c.id, name: c.name, rating: c.rating, modes: c.modes, days: c.days, fee: c.fee, rate: c.rate })); });
  route('GET', '/catalog/caterers', async () => CATERERS.map(c => ({ id: c.id, name: c.name, rating: c.rating, minGuests: c.minGuests, maxGuests: c.maxGuests })));
  route('POST', '/quote', async ({ body, req }) => {
    let cust = null; try { const a = actorOf(req); if (a.role === 'customer') cust = a.sub; } catch { /* anonymous quote: list price plus offers open to everyone */ }
    const d = db.read(), scope = body.kind === 'chef' ? 'chef' : 'catering', disc = discountsFor(d, scope, body.providerId, cust, clock(), body.promo);
    return { price: K.quoteFor(body.kind, body.providerId, { ...(body.draft || {}), discounts: disc }), offers: disc.names };
  });

  /* Customer creates a contract; money goes into escrow through the payment provider. */
  route('POST', '/contracts', async ({ body, actor }) => {
    if (actor.role !== 'customer') throw forbid('Only customers can book.');
    const user = db.read().users.find(u => u.id === actor.sub), now = clock();
    if (!['chef', 'catering'].includes(body.kind)) throw bad('Choose chef or catering.');
    const kit0 = ((db.read().kitchens || {})[body.providerId]) || null, rkm = kit0 && body.draft && body.draft.dropGeo ? await router.km(kit0, geoOf(body.draft.dropGeo)) : null, draft0 = rkm != null ? { ...body.draft, dropKm: rkm, routed: true } : { ...body.draft, routed: false };
    const c = K.createContract({ kitchen: rkm != null ? null : kit0, card: RC.cardOf(((db.read().config || {}).rateCards), now), kind: body.kind, providerId: body.providerId, draft: draft0, user: { id: user.id, name: user.name }, now, discounts: discountsFor(db.read(), body.kind === 'chef' ? 'chef' : 'catering', body.providerId, user.id, now, body.promo), id: body.id });
    const reference = 'FV-' + uid('', 6), init = await provider.initialize({ reference, amount: c.price.total, email: user.email, callbackUrl: body.callbackUrl });
    c.payment = { status: 'pending', reference, url: init.url };
    return db.tx(d => { { const e = availErr(d, [c]); if (e) throw conflict(e); } if (d.contracts.some(x => x.id === c.id)) throw conflict('That booking number is already used.'); const pr = c.discounts && c.discounts.code ? d.promos.find(p => p.code === c.discounts.code.code) : null; if (pr) pr.used = (pr.used || 0) + 1; d.contracts.push(c); audit(d, user.email, 'contract:create', c.id, c.kind + ' ' + c.price.total); if (init.paid) markPaid(d, c, now); return { contract: view(c, actor) }; });
  });

  /* Hire plans: several sessions with one chef, one payment. Each session is an ordinary contract with its own escrow, so release, dispute and cancel work as they do for a single booking. */
  route('POST', '/plans', async ({ body, actor }) => {
    if (actor.role !== 'customer') throw forbid('Only customers can book.'); const user = db.read().users.find(u => u.id === actor.sub), now = clock();
    if (!/^HP-\d{5,6}$/.test(body.planId || '')) throw bad('A plan needs a plan number like HP-30100.'); if (!['one', 'range', 'custom', 'ongoing', 'phased'].includes(body.planKind)) throw bad('Unknown plan type.');
    if (!Array.isArray(body.items) || body.items.length < (body.planKind === 'phased' ? 1 : 2) || body.items.length > 60) throw bad(body.planKind === 'phased' ? 'A phase has 1 to 60 sessions.' : 'A plan has 2 to 60 sessions.');
    const prior = body.append ? (db.read().plans || {})[body.planId] : null; if (body.append && (!prior || prior.customerId !== actor.sub || prior.chefId !== body.providerId)) throw notFound('That plan was not found.');
    const seq0 = prior ? db.read().contracts.filter(x => x.planId === body.planId).length : 0;
    const list = body.items.map((it, i) => { const c = K.createContract({ kitchen: ((db.read().kitchens || {})[body.providerId]) || null, card: RC.cardOf(((db.read().config || {}).rateCards), now), kind: 'chef', providerId: body.providerId, draft: it.draft, user: { id: user.id, name: user.name }, now, discounts: i === 0 && !prior ? discountsFor(db.read(), 'chef', body.providerId, user.id, now, body.promo) : null, id: it.id }); c.planId = body.planId; c.planSeq = seq0 + i + 1; c.planOf = seq0 + body.items.length; return c; });
    if (new Set(list.map(c => c.id)).size !== list.length) throw bad('Two sessions have the same number.');
    const total = list.reduce((t, c) => t + c.price.total, 0), reference = 'FV-' + uid('', 6), init = await provider.initialize({ reference, amount: total, email: user.email, callbackUrl: body.callbackUrl });
    list.forEach(c => { c.payment = { status: 'pending', reference, url: init.url }; });
    return db.tx(d => { { const e = availErr(d, list); if (e) throw conflict(e); } if (d.contracts.some(x => list.some(c => c.id === x.id))) throw conflict('One of those booking numbers is already used.'); if (!body.append && (d.plans || {})[body.planId]) throw conflict('That plan number is already used.');
      d.plans = d.plans || {}; const key = body.append ? body.planId + '#' + (Object.keys(d.plans).filter(k => k.startsWith(body.planId + '#')).length + 2) : body.planId;
      d.plans[key] = { id: body.planId, part: body.append ? key.split('#')[1] : 1, kind: body.planKind, chefId: body.providerId, customerId: user.id, contractIds: list.map(c => c.id), reference, total, createdAt: now };
      list.forEach(c => d.contracts.push(c)); audit(d, user.email, 'plan:create', body.planId, list.length + ' sessions ₦' + total); if (init.paid) list.forEach(c => markPaid(d, c, now));
      return { plan: d.plans[key], contracts: list.map(c => view(c, actor)), url: init.url || null }; }); });

  /* The browser (after the Paystack redirect) and the webhook both land here. Safe to call many times. */
  async function confirmReference(reference) {
    const v = await provider.verify(reference); if (!v.paid) return { status: 'pending' };
    const out = await db.tx(d => {
      const now = clock(), od = (d.orders || []).find(x => x.pay && x.pay.reference === reference);
      if (od) { if (ltM(v.amount, od.total)) throw conflict('The amount paid is less than the order total.'); const was = od.status === 'unpaid'; if (ORD.markPaid(d, od, now)) audit(d, 'system', 'order:paid', od.id, '₦' + od.total); return { status: 'paid', orderId: od.id, fresh: was }; }
      const tp = (d.topups || {})[reference]; if (tp) { if (tp.status === 'done') return { status: 'paid', topup: true }; if (ltM(v.amount, tp.amount)) throw conflict('The amount paid is less than requested.'); WL.credit(d, tp.sub, 'topup', tp.amount, reference, 'Added money', now); tp.status = 'done'; audit(d, 'system', 'wallet:topup', reference, '₦' + tp.amount); return { status: 'paid', topup: true }; }
      { const pl = Object.values(d.plans || {}).find(x => x.reference === reference); if (pl) { if (ltM(v.amount, pl.total)) throw conflict('The amount paid is less than the plan total.'); d.contracts.filter(x => pl.contractIds.includes(x.id)).forEach(x => markPaid(d, x, now)); return { status: 'paid', planId: pl.id }; } }
      const c = d.contracts.find(x => x.payment.reference === reference);
      if (c) { if (ltM(v.amount, c.price.total)) throw conflict('The amount paid is less than the contract total.'); markPaid(d, c, now); return { status: 'paid', contractId: c.id }; }
      const it = (d.intents || {})[reference]; if (!it) throw notFound('Unknown payment reference.');
      if (it.status === 'done') return { status: 'paid', contractId: it.contractId };
      if (ltM(v.amount, it.amount)) throw conflict('The amount paid is less than requested.');
      const cc = d.contracts.find(x => x.id === it.contractId); cc.topup = null; apply(d, cc, it.action, { ...it.payload, _paid: true }, it.actor, now); it.status = 'done'; return { status: 'paid', contractId: cc.id };
    });
    kick(); if (out.fresh) announceOrder(db.read().orders.find(y => y.id === out.orderId)); return out;
  }
  route('POST', '/payments/confirm', async ({ body }) => { if (!isStr(body.reference, 3, 80)) throw bad('Missing reference.'); return confirmReference(body.reference); });
  route('POST', '/webhooks/paystack', async ({ raw, req }) => {
    if (!provider.verifyWebhook(raw, req.headers['x-paystack-signature'])) throw new HttpError(401, 'Bad signature.');
    const ev = JSON.parse(raw), key = (ev.data && (ev.data.id || ev.data.reference)) + ':' + ev.event;
    if (db.read().processed[key]) return { ok: true, duplicate: true };
    if (ev.event === 'charge.success') { const r = await confirmReference(ev.data.reference); if (r.status !== 'paid') throw new HttpError(409, 'Not confirmed by the provider yet. Try again.'); /* not remembered as handled, so the retry can finish it */ }
    if (/^transfer\.(pending|success|failed|reversed)$/.test(ev.event)) await db.tx(d => { const r = E.providerTransferEvent(d, ev.data.reference, ev.event, clock()); if (r.ok) audit(d, 'provider', 'payout:' + r.status, ev.data.reference, ev.event); });
    await db.tx(d => { d.processed[key] = clock(); }); return { ok: true };
  });

  route('GET', '/contracts', async ({ actor }) => ({ contracts: db.read().contracts.filter(c => canSee(c, actor)).sort((a, b) => b.createdAt - a.createdAt).map(c => view(c, actor)) }));
  route('GET', '/contracts/:id', async ({ actor, params }) => { const c = db.read().contracts.find(x => x.id === params.id); if (!c || !canSee(c, actor)) throw notFound('Contract not found.'); return { contract: view(c, actor), integrity: K.integrity(c) }; });
  /* Cooking camera: the chef switches it on, and the customer on that booking can watch one still picture that refreshes every few seconds.
     Pictures are held in memory only (never saved, never in the log), the latest one replaces the last, and it stops by itself. */
  const CAMS = new Map(), CAM_TTL = 30000, CAM_MAX = 90000;
  /* Event safety passport: the provider signs a counts-only summary; the customer can read it. No staff names or guest health data are accepted here. */
  route('POST', '/contracts/:id/passport', async ({ actor, params, body }) => {
    const d0 = db.read(), c0 = d0.contracts.find(x => x.id === params.id);
    if (!c0 || !canSee(c0, actor) || !['chef', 'caterer', 'restaurant'].includes(actor.role)) throw notFound('Contract not found.');
    if (!/^[0-9a-f]{64}$/.test(String(body.ref || ''))) throw bad('An integrity reference is required.');
    const summary = String(body.summary || '').slice(0, 3000); if (summary.length < 10) throw bad('Summary is required.');
    const issues = (Array.isArray(body.issues) ? body.issues : []).slice(0, 20).map(x => String(x).slice(0, 200));
    return db.tx(d => { const c = d.contracts.find(x => x.id === params.id); c.passport = { ts: clock(), ref: body.ref, summary, issues, note: String(body.note || '').slice(0, 300) }; audit(d, actor.email, 'passport.sign', c.id, body.ref); return c.passport; });
  });
  route('GET', '/contracts/:id/passport', async ({ actor, params }) => { const c = db.read().contracts.find(x => x.id === params.id); if (!c || !canSee(c, actor)) throw notFound('Contract not found.'); return { passport: c.passport || null }; });
  route('POST', '/contracts/:id/cookcam', async ({ actor, params, body }) => { const d = db.read(), c = d.contracts.find(x => x.id === params.id); if (!c || !canSee(c, actor) || !['chef', 'caterer'].includes(actor.role)) throw notFound('Contract not found.');
    if (!['accepted', 'ing_sub', 'ing_ok', 'cooking', 'preparing'].includes(c.status)) throw conflict('The camera can only be on while the job is being prepared.');
    if (body.on === false) { CAMS.delete(c.id); audit(d, actor.email, 'cookcam:off', c.id, ''); return { on: false }; }
    if (typeof body.frame === 'string') { if (!/^data:image\/jpeg;base64,/.test(body.frame) || body.frame.length > CAM_MAX) throw bad('That picture is too large or not a JPEG.'); }
    const cur = CAMS.get(c.id); if (!cur) { db.tx(dd => { audit(dd, actor.email, 'cookcam:on', c.id, ''); }); }
    CAMS.set(c.id, { frame: body.frame || (cur && cur.frame) || null, ts: clock(), by: actor.email }); return { on: true }; });
  route('GET', '/contracts/:id/cookcam', async ({ actor, params }) => { const c = db.read().contracts.find(x => x.id === params.id); if (!c || !canSee(c, actor)) throw notFound('Contract not found.'); const x = CAMS.get(c.id);
    if (!x || clock() - x.ts > CAM_TTL) return { on: false }; return { on: true, frame: x.frame, ts: x.ts }; });
  route('POST', '/contracts/:id/actions', async ({ actor, params, body }) => {
    if (!isStr(body.action, 2, 40)) throw bad('Missing action.');
    let routedKm = null; if (body.action === 'changeDrop' && body.payload) { const c0 = db.read().contracts.find(x => x.id === params.id), k0 = c0 && (c0.pickup && Number.isFinite(c0.pickup.lat) ? c0.pickup : (db.read().kitchens || {})[c0.providerId]); routedKm = k0 ? await router.km(k0, geoOf(body.payload.dropGeo)) : null; }
    const out = await db.tx(d => { const c = d.contracts.find(x => x.id === params.id); if (!c || !canSee(c, actor)) throw notFound('Contract not found.'); if (body.payload && Object.keys(body.payload).some(k => k[0] === '_')) throw forbid('Not allowed.');
      if (body.action === 'resolve' && actor.role === 'admin') {
        needPerm(d, actor, 'resolve'); const p = body.payload || {}, amt = p.outcome === 'refund' ? c.escrow.held : p.outcome === 'split' ? r2(+p.amount || 0) : 0, lim = (d.policy || {}).dualAbove == null ? 100000 : d.policy.dualAbove;
        if (lim > 0 && amt >= lim) { if (!approvers(d, actor, 'resolve').length) emergency(d, actor, 'resolve', `${p.outcome} of ₦${amt.toLocaleString('en-NG')} on ${c.id}`, true); return { ...request(d, actor, 'resolve', `${p.outcome} of ₦${amt.toLocaleString('en-NG')} on ${c.id}`, { id: c.id, p }, 'resolve'), contract: view(c, actor) }; }
      }
      if (body.action === 'chargebackLost' && actor.role === 'admin') { needPerm(d, actor, 'resolve'); const amt = c.chargeback && c.chargeback.state === 'open' ? c.chargeback.amount : 0, lim = (d.policy || {}).dualAbove == null ? 100000 : d.policy.dualAbove;
        if (lim > 0 && amt >= lim) { if (!approvers(d, actor, 'resolve').length) emergency(d, actor, 'chargeback', `Accept chargeback of ₦${amt.toLocaleString('en-NG')} on ${c.id}`, true); return { ...request(d, actor, 'chargeback', `Accept chargeback of ₦${amt.toLocaleString('en-NG')} on ${c.id}`, { id: c.id, p: body.payload || {} }, 'resolve'), contract: view(c, actor) }; } }
      if ((body.action === 'chargebackOpen' || body.action === 'chargebackWon') && actor.role === 'admin') needPerm(d, actor, 'resolve');
      if (body.action === 'teamNoShow' && body.payload && body.payload.replacementId && !(d.coverPool || []).includes(String(body.payload.replacementId))) throw bad('That chef is not in the cover pool.');
      const r = apply(d, c, body.action, body.action === 'changeDrop' ? { ...(body.payload || {}), _routedKm: routedKm } : body.payload, actor, clock()); return { contract: view(c, actor), ...r }; });
    /* An extra payment (a dearer fee or a farther address) is opened with the payment provider like any other charge. */
    if (out.intent) { const init = await provider.initialize({ reference: out.intent.reference, amount: out.intent.amount, email: actor.email, callbackUrl: body.callbackUrl }); if (init.url) out.intent.url = init.url; }
    kick();
    if (out.contract && ['declined', 'cancelled'].includes(out.contract.status) && actor.role !== 'customer') { const c = db.read().contracts.find(x => x.id === params.id); if (c) pushTo({ userId: c.customerId }, { title: out.contract.status === 'declined' ? 'Booking declined' : 'Booking cancelled', body: `${c.id} was ${out.contract.status}. Your money is returned in full.`, url: '/', tag: c.id }).catch(e => log('push', e.message)); }
    return out;
  });

  /* Provider wallet */
  /* The wallet a signed-in account draws from. Chefs, restaurants, caterers and fleets use their provider id. An independent courier has none on the account, so it is the same id the delivery pay is credited to ('c-' + the account id). A rider who belongs to a fleet is paid by that fleet, so has no wallet of their own. */
  const walletPid = actor => { if (actor.role === 'courier') { const u = db.read().users.find(x => x.id === actor.sub) || {}; if (u.fleet) throw forbid('Your fleet company pays you. Ask them for your payout.'); return u.providerId || ('c-' + actor.sub); } if (!actor.pid) throw forbid('Providers only.'); return actor.pid; };
  route('GET', '/wallet', async ({ actor }) => { const wpid = walletPid(actor); if (actor.role === 'restaurant') { const d0 = db.read(), { wallets, ...r } = restAvail(d0, actor.pid); return { ...r, history: d0.ledger.filter(e => e.type === 'withdrawal' && restProviders(actor.pid).some(p => e.from === 'provider:' + p)).slice(-30).reverse().map(e => ({ id: e.id, ts: e.ts, amount: e.amount, status: e.status })) }; } const d1 = db.read(); return { ...E.walletOf(d1, wpid), history: d1.ledger.filter(e => e.type === 'withdrawal' && e.from === 'provider:' + wpid).slice(-30).reverse().map(e => ({ id: e.id, ts: e.ts, amount: e.amount, status: e.status })) }; });
  route('POST', '/wallet/withdraw', async ({ actor, body, req }) => {
    await needPay(actor, req, body);
    const wpid = walletPid(actor);
    if (!isStr(body.accountNumber, 10, 10) || !/^\d{10}$/.test(body.accountNumber) || !isStr(body.bankCode, 2, 8)) throw bad('Enter a 10-digit account number and a bank code.');
    const r = await db.tx(d => {
      /* A restaurant's kitchen and catering money is pulled into its own wallet first, so one withdrawal can take all of it. */
      if (actor.role === 'restaurant') { let need = Number(body.amount) - E.walletOf(d, actor.pid).available; for (const pid of restProviders(actor.pid)) { if (need <= 0) break; if (pid === actor.pid) continue; const t = Math.min(need, Math.max(0, E.walletOf(d, pid).available)); if (t > 0) { d.ledger.push({ id: uid('L'), ts: clock(), contractId: 'XFER', type: 'transfer', amount: t, from: 'provider:' + pid, to: 'provider:' + actor.pid, why: 'Moved to the restaurant wallet for a withdrawal' }); need -= t; } } }
      const x = E.withdraw(d, wpid, body.amount, { accountNumber: body.accountNumber, bankCode: body.bankCode, name: body.accountName || actor.email }, clock(), (d.policy || {}).payoutDualAbove == null ? 500000 : d.policy.payoutDualAbove); if (x.error) throw bad(x.error); audit(d, actor.email, 'wallet:withdraw', wpid, String(body.amount)); return x; });
    kick(); return r;
  });

  /* Sealing: a provider sends the fingerprint of their private records. The server stamps it with its own clock on the tamper-evident audit log, so the chef or caterer can later show the records are unchanged since that time. The server never receives the records. */
  /* Hold list: a provider's lot hold, release and discard events, shared between their own devices. Events merge by id; the server never edits or deletes one. */
  route('POST', '/records/holds', async ({ actor, body }) => {
    if (!actor.email || actor.role === 'admin') throw forbid('Not available for this account.');
    const ev = (Array.isArray(body.events) ? body.events : []).slice(0, 200), key = String(actor.pid || actor.email);
    for (const e of ev) { if (!/^[A-Za-z0-9\-]{3,40}$/.test(String(e.id || '')) || !/^[A-Za-z0-9\-]{3,40}$/.test(String(e.receipt || '')) || !['quarantine', 'release', 'discard'].includes(e.action) || !Number.isFinite(Number(e.ts))) throw bad('Invalid hold event.'); }
    return db.tx(d => {
      d.lotHolds = d.lotHolds || []; const have = new Set(d.lotHolds.filter(x => x.key === key).map(x => x.id));
      for (const e of ev) if (!have.has(e.id)) d.lotHolds.push({ key, id: e.id, ts: Number(e.ts), receipt: e.receipt, action: e.action, note: String(e.note || '').slice(0, 200), by: String(e.by || '').slice(0, 60), item: String(e.item || '').slice(0, 80), lot: String(e.lot || '').slice(0, 40), at: clock() });
      return { events: d.lotHolds.filter(x => x.key === key).sort((a, b) => b.ts - a.ts).slice(0, 500).map(({ key: _k, at, ...rest }) => rest) };
    });
  });
  route('POST', '/records/seal', async ({ actor, body }) => {
    if (!actor.email || actor.role === 'admin') throw forbid('Not available for this account.');
    if (!['kitchen', 'events'].includes(body.kind)) throw bad('Unknown record set.');
    if (!/^[0-9a-f]{64}$/.test(String(body.hash || ''))) throw bad('A 64-character fingerprint is required.');
    const n = Number(body.count); if (!Number.isInteger(n) || n < 0 || n > 1e6) throw bad('Invalid count.');
    return db.tx(d => { const a = audit(d, actor.email, 'records.seal', body.kind, body.hash + ' n=' + n); return { id: a.id, ts: a.ts, kind: body.kind, hash: body.hash, count: n }; });
  });
  route('GET', '/records/seals', async ({ actor }) => db.read().audit.filter(e => e.who === actor.email && e.action === 'records.seal').slice(-20).reverse().map(e => { const [hash, n] = String(e.detail).split(' n='); return { id: e.id, ts: e.ts, kind: e.target, hash, count: Number(n) }; }));

  /* Admin */
  const adminOnly = a => { if (a.role !== 'admin') throw forbid('Admins only.'); };
  route('GET', '/admin/overview', async ({ actor }) => {
    adminOnly(actor); const d = db.read(), sum = t => d.ledger.filter(e => e.type === t).reduce((a, e) => a + e.amount, 0);
    const held = d.contracts.filter(c => c.payment.status === 'paid').reduce((a, c) => a + c.escrow.held, 0);
    return { contracts: d.contracts.length, open: d.contracts.filter(K.isOpen).length, disputed: d.contracts.filter(c => c.status === 'disputed').length, deposits: sum('deposit') + sum('topup'), held, released: sum('release'), fees: sum('fee'), refunded: sum('refund'), outboxPending: d.outbox.filter(o => o.status !== 'done').length, problems: E.audit(d, K.integrity), config: d.config };
  });
  route('GET', '/admin/contracts', async ({ actor }) => { await sensitiveRead(actor, 'lists', { flag: 120 }); adminOnly(actor); return { contracts: db.read().contracts.map(c => ({ ...view(c, actor), integrity: K.integrity(c) })) }; });
  route('GET', '/admin/ledger', async ({ actor }) => { adminOnly(actor); return { ledger: db.read().ledger.slice(-500).reverse() }; });
  route('GET', '/admin/audit', async ({ actor }) => { adminOnly(actor); return { audit: db.read().audit.slice(-500).reverse() }; });
  /* Payouts: who asked, who approved, what the provider said, and whether a statement agrees. */
  route('GET', '/admin/payouts', async ({ actor }) => { adminOnly(actor); const d = db.read(); return { states: E.PAYOUT_STATES, payouts: d.ledger.filter(e => e.type === 'withdrawal').slice(-300).reverse().map(l => { const o = d.outbox.find(x => x.ledgerId === l.id) || {}; return { id: l.id, ts: l.ts, amount: l.amount, who: l.from, status: l.status, provider: o.providerRef || null, attempts: o.attempts || 0, error: o.error || null, approvedBy: l.approvedBy || null, rejectReason: l.rejectReason || null, recon: l.recon || null, bank: o.bank ? { name: o.bank.name, last4: String(o.bank.accountNumber || '').slice(-4) } : null }; }) }; });
  route('POST', '/admin/payouts/:id/approve', async ({ actor, params }) => { const r = await db.tx(d => { needPerm(d, actor, 'payouts'); const x = E.approvePayout(d, params.id, actor.email, clock()); if (x.error) throw new HttpError(x.code, x.error); audit(d, actor.email, 'payout:approve', params.id, ''); return x; }); kick(); return r; });
  route('POST', '/admin/payouts/:id/reject', async ({ actor, params, body }) => { if (!isStr(body.reason, 8, 300)) throw bad('Give a reason of at least 8 characters.'); return db.tx(d => { needPerm(d, actor, 'payouts'); const x = E.rejectPayout(d, params.id, actor.email, body.reason, clock()); if (x.error) throw new HttpError(x.code, x.error); audit(d, actor.email, 'payout:reject', params.id, body.reason); return x; }); });
  route('POST', '/admin/payouts/:id/reconcile', async ({ actor, params, body }) => db.tx(d => { needPerm(d, actor, 'payouts'); const x = E.reconcilePayout(d, params.id, body, actor.email, clock()); if (x.error) throw new HttpError(x.code, x.error); audit(d, actor.email, 'payout:reconcile', params.id, x.recon.status + (x.recon.diff ? ' diff ' + x.recon.diff : '')); return x; }));
  /* Things that need a person soon, risk reasons, statement import, recall and backups. */
  const integ = d => E.audit(d, K.integrity);
  route('GET', '/admin/alerts', async ({ actor }) => { adminOnly(actor); const d = db.read(); return { alerts: OPS.alerts(d, clock(), integ(d)) }; });
  route('POST', '/admin/risk/case', async ({ actor, body }) => { adminOnly(actor); if (!isStr(body.key, 1, 80)) throw bad('Which account?'); if (!['dismissed', 'confirmed', 'reopen'].includes(body.status)) throw bad('Choose dismissed, confirmed or reopen.'); if (!isStr(body.reason, 8, 300)) throw bad('Give a reason of at least 8 characters.');
    return db.tx(d => { const now = clock(), cur = OPS.risk(d, now).find(r => r.key === body.key); d.riskCases = d.riskCases || {}; if (body.status === 'reopen') { delete d.riskCases[body.key]; } else { if (!cur) throw bad('That account has no signals to review.'); d.riskCases[body.key] = { status: body.status, reason: body.reason.trim(), by: actor.email, at: now, points: cur.points, ...(body.status === 'dismissed' ? { until: now + 30 * 864e5 } : {}) }; } audit(d, actor.email, 'risk:' + body.status, body.key, body.reason.trim().slice(0, 200)); return { ok: true }; }); });
  route('GET', '/admin/risk', async ({ actor }) => { adminOnly(actor); const r = OPS.risk(db.read(), clock()); return { risk: r, hidden: r.hidden || 0, note: 'Points add up reasons to look. A high score is not proof of wrongdoing and nothing is blocked automatically.' }; });
  route('POST', '/admin/payouts/import', async ({ actor, body }) => { adminOnly(actor); const p = OPS.parseStatement(body.csv); if (p.error) throw bad(p.error); return db.tx(d => { needPerm(d, actor, 'payouts'); const r = OPS.matchStatement(d, p.rows, actor.email, clock()); audit(d, actor.email, 'payout:statement', String(p.rows.length) + ' rows', `${r.matched} matched, ${r.mismatch} differ, ${r.unmatched.length} unmatched`); return { rows: p.rows.length, ...r }; }); });
  route('POST', '/admin/recall', async ({ actor, body }) => {
    adminOnly(actor); const byBatch = !!(body.lot || body.ingredient); if (byBatch ? !isStr(body.lot || body.ingredient, 2, 80) : !isStr(body.dish, 3, 80)) throw bad(byBatch ? 'Type a lot number or an ingredient.' : 'Type the dish name (at least 3 letters).'); const days = Number(body.days) || 7;
    if (byBatch) body.dish = (body.lot ? 'Lot ' + body.lot : body.ingredient) + (body.rest ? ' at ' + body.rest : '');
    const list = byBatch ? (pool => [...new Set([...(body.lot ? TR.ordersWith(pool, { lot: body.lot }) : []), ...TR.ordersWith(pool, { ingredient: body.ingredient || body.lot })])])((db.read().orders || []).filter(o => (!body.rest || o.rest === body.rest) && o.ts >= clock() - Math.max(1, Math.min(365, days)) * 864e5 && !['cancelled', 'declined', 'expired', 'unpaid'].includes(o.status))) : OPS.recallOrders(db.read(), body.dish, days, clock()), subs = ((db.read().push || {}).subs || []);
    const found = list.map(o => ({ id: o.id, rest: o.rest, status: o.status, ts: o.ts, cust: (o.snap || {}).cust || '', email: o.custEmail, allergy: (o.snap || {}).allergy || '', reachable: subs.some(x => x.userId === o.custId) }));
    if (!body.text) { await db.tx(d => { needPerm(d, actor, 'foodsafety'); }); return { found }; }
    if (!isStr(body.text, 10, 400)) throw bad('Write the notice (at least 10 characters).');
    const ids = [...new Set(list.map(o => o.custId))]; await db.tx(d => { needPerm(d, actor, 'foodsafety'); d.recalls = d.recalls || []; d.recalls.push({ ts: clock(), by: actor.email, dish: body.dish, orders: list.length, text: body.text }); audit(d, actor.email, 'recall:notice', body.dish, `${list.length} orders, ${ids.length} customers`); });
    /* phone notification first; anyone it did not reach gets an email when an email provider is set up */
    let pushed = 0, emailed = 0; const missed = [];
    for (const id of ids) { const r = await pushTo({ userId: id }, { title: 'Food safety notice', body: body.text, url: '/', tag: 'recall' }).catch(() => ({ sent: 0 })); if (r && r.sent) pushed++; else missed.push(id); }
    for (const id of missed) { const o = list.find(x => x.custId === id); if (!o || !o.custEmail) continue; try { const r = await notifier.send({ to: o.custEmail, subject: 'Food safety notice from FoodVerse', text: body.text + '\n\nOrder: ' + list.filter(x => x.custId === id).map(x => x.id).join(', ') }); if (r.sent) emailed++; } catch (e) { /* counted as not reached */ } }
    return { found, customers: ids.length, pushed, emailed, emailProvider: notifier.name, notReached: found.filter(f => { const o = list.find(x => x.id === f.id); return !f.reachable && !(emailed && missed.includes(o.custId) && notifier.name !== 'none'); }).map(f => ({ id: f.id, cust: f.cust, email: f.email })) };
  });
  /* Table bookings. Seats are counted; a booking holds its seats for the usual stay and becomes a no-show if nobody comes within the hold time. */
  const bkView = (b, forCust) => ({ id: b.id, rest: b.rest, party: b.party, at: b.at, status: b.status, table: b.tableName || null, branch: b.branch || null, deposit: b.deposit || null, orderId: b.orderId || null, name: b.name, ...(b.note ? { note: b.note } : {}), ...(b.reason ? { reason: b.reason } : {}), ...(forCust && b.pin ? { pin: b.pin } : {}), ts: b.ts });
  /* Branch registry: the restaurant adds and pauses its own branches; a new one waits for FoodVerse; only admins suspend or reopen. */
  const BST = ['pending', 'active', 'paused', 'suspended'], brClean = b => ({ id: b.id, name: b.name, addr: b.addr, lat: b.lat ?? null, lng: b.lng ?? null, phone: b.phone || '', status: b.status, why: b.why || '', at: b.at, by: b.by });
  const brList = (d, rid) => ((d.branches || {})[rid] || []);
  route('GET', '/branches', async ({ actor, req }) => { const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams); if (!isStr(q.rest, 2, 40)) throw bad('Which restaurant?'); const d = db.read(), all = brList(d, q.rest);
    const mine = actor && (actor.role === 'admin' || (actor.role === 'restaurant' && actor.pid === q.rest)); return { branches: (mine ? all : all.filter(b => b.status === 'active')).map(brClean) }; });
  route('POST', '/branches', async ({ actor, body }) => { if (actor.role !== 'restaurant' || !actor.pid) throw forbid('Only the restaurant adds its own branches.');
    if (!isStr(body.name, 2, 60) || !isStr(body.addr, 4, 160)) throw bad('A branch needs a name and an address.');
    if (body.lat != null && body.lng != null && !(Math.abs(+body.lat) <= 90 && Math.abs(+body.lng) <= 180)) throw bad('Those GPS numbers are not a real place.');
    return db.tx(d => { const rid = actor.pid, l = ((d.branches = d.branches || {})[rid] = d.branches[rid] || []);
      const b = { id: rid + '-b' + (l.length + 1), name: body.name.trim(), addr: body.addr.trim(), lat: body.lat ?? null, lng: body.lng ?? null, phone: String(body.phone || '').slice(0, 30), status: 'pending', at: clock(), by: actor.email };
      l.push(b); audit(d, actor.email, 'branch:add', b.id, b.name); return { branch: brClean(b) }; }); });
  route('POST', '/branches/:id/status', async ({ actor, params, body }) => { if (!BST.includes(body.status)) throw bad('Unknown status.');
    return db.tx(d => { const rid = Object.keys(d.branches || {}).find(r => d.branches[r].some(x => x.id === params.id)), b = rid && brList(d, rid).find(x => x.id === params.id); if (!b) throw notFound('No such branch.');
      if (actor.role === 'admin') { if (!isStr(body.reason, 8, 300)) throw bad('Say why (at least 8 characters).'); }
      else if (actor.role === 'restaurant' && actor.pid === rid) { if (!['active', 'paused'].includes(body.status) || ['pending', 'suspended'].includes(b.status)) throw forbid(b.status === 'pending' ? 'Waiting for FoodVerse approval.' : 'Only FoodVerse can change that.'); }
      else throw forbid('Not your branch.');
      if (b.status === body.status) throw conflict('Already ' + b.status + '.'); const was = b.status; b.status = body.status; b.why = String(body.reason || '').slice(0, 300); audit(d, actor.email, 'branch:' + body.status, b.id, was + ' > ' + body.status); return { branch: brClean(b) }; }); });
  route('GET', '/dine/slots', async ({ actor, req }) => { const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams), party = Number(q.party) || 2; if (!isStr(q.rest, 2, 40)) throw bad('Which restaurant?');
    return db.tx(d => { const now = clock(); ORD.syncBookings(d, now); const rv = (((d.restState || {})[q.rest] || {}).v || {}), cfg = DN.cfgOf(rv.dine); if (!cfg.on) return { on: false, slots: [] };
      const block = ts => ORD.orderingBlockAt(d, ts), slots = SCH.slots(now, rv.hours, block, 3).filter(s => DN.fits(d.bookings, s.ts, cfg, party, q.branch || '')).map(s => ({ ...s, free: DN.free(d.bookings, s.ts, cfg) })); return { on: true, cfg, slots }; }); });
  route('POST', '/bookings', async ({ actor, body, req }) => { if (actor.role !== 'customer') throw forbid('Only customers book tables.'); { const d0 = db.read(), c0 = DN.cfgOf((((d0.restState || {})[body.rest] || {}).v || {}).dine); if ((Number(c0.deposit) || 0) > 0) await needPay(actor, req, body); }
    return db.tx(d => { const now = clock(); ORD.syncBookings(d, now); const rv = (((d.restState || {})[body.rest] || {}).v || {}), cfg = DN.cfgOf(rv.dine), party = Number(body.party), at = Number(body.at);
      if (DN.blocked(d.bookings, actor.sub, now)) throw conflict('Table bookings are paused for this account after missed bookings.');
      if ((d.bookings || []).filter(b => b.custId === actor.sub && DN.live(b) && b.at > now).length >= 5) throw conflict('You have 5 upcoming bookings. Cancel one first.');
      { const reg = brList(d, body.rest); if (body.branch && reg.length) { const bb = reg.find(x => x.id === body.branch); if (!bb) throw conflict('That branch does not exist.'); if (bb.status !== 'active') throw conflict('That branch is not taking bookings right now.'); } }
      if (body.request) { const gw = DN.groupProblem(cfg, party) || SCH.schedProblem(at, now, rv.hours, ts => ORD.orderingBlockAt(d, ts)); if (gw) throw conflict(gw);
        if ((d.bookings || []).filter(b => b.custId === actor.sub && b.status === 'request').length >= 3) throw conflict('You already have 3 group requests waiting.');
        const bid = 'BK-' + uid('', 6), bk = { id: bid, rest: body.rest, custId: actor.sub, custEmail: actor.email, name: String(body.name || actor.name || '').slice(0, 40), party, at, status: 'request', note: String(body.note || '').slice(0, 300), ts: now };
        (d.bookings = d.bookings || []).unshift(bk); audit(d, actor.email, 'booking:request', bk.id, body.rest); return { booking: { ...bkView(bk, true), note: bk.note } }; }
      const why = SCH.schedProblem(at, now, rv.hours, ts => ORD.orderingBlockAt(d, ts)) || DN.problem(cfg, d.bookings, party, at, body.branch || ''); if (why) throw conflict(why);
      const tb = DN.assign(d.bookings, at, cfg, party, body.branch || ''), dep = DN.depositFor(cfg, party), bid = 'BK-' + uid('', 6);
      if (dep && body.payWith === 'wallet') WL.debit(d, actor.sub, dep, bid, 'Table deposit', now);
      const bk = { id: bid, rest: body.rest, custId: actor.sub, custEmail: actor.email, name: String(body.name || actor.name || '').slice(0, 40), party, at, status: 'booked', pin: String(1000 + Math.floor(Math.random() * 9000)), ts: now, ...(tb && tb.id ? { table: tb.id, tableName: tb.name, branch: tb.branch } : {}), ...(dep ? { deposit: { amount: dep, state: 'held', at: now, ...(body.payWith === 'wallet' ? { paid: 'wallet' } : {}) } } : {}) };
      (d.bookings = d.bookings || []).unshift(bk); audit(d, actor.email, 'booking:create', bk.id, body.rest); return { booking: bkView(bk, true) }; }); });
  route('GET', '/bookings', async ({ actor, req }) => db.tx(d => { ORD.syncBookings(d, clock()); const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    if (actor.role === 'customer') return { bookings: (d.bookings || []).filter(b => b.custId === actor.sub).slice(0, 100).map(b => bkView(b, true)) };
    if (actor.role === 'restaurant') { const rid = restOf(actor, q); return { bookings: (d.bookings || []).filter(b => b.rest === rid).slice(0, 300).map(b => ({ ...bkView(b, false), party: b.party })) }; }
    adminOnly(actor); return { bookings: (d.bookings || []).filter(b => !q.rest || b.rest === q.rest).slice(0, 300).map(b => bkView(b, false)) }; }));
  /* The restaurant answers a group request: yes (it takes a table or seats, like any booking) or no with a reason the guest sees. */
  route('POST', '/bookings/:id/decide', async ({ actor, params, body }) => { if (actor.role !== 'restaurant') throw forbid('Only the restaurant answers group requests.');
    return db.tx(d => { const now = clock(); ORD.syncBookings(d, now); const b = (d.bookings || []).find(x => x.id === params.id); if (!b || b.rest !== restOf(actor, {})) throw notFound('No such request.'); if (b.status !== 'request') throw conflict('This request has already been answered.');
      const rv = (((d.restState || {})[b.rest] || {}).v || {}), cfg = DN.cfgOf(rv.dine);
      if (body.ok) { if (b.at < now) throw conflict('That time has passed.'); const tb = DN.assign(d.bookings, b.at, cfg, b.party, ''); if (!tb) throw conflict('No table or seats are free for that group then. Decline and say why, or free up space first.');
        b.status = 'booked'; b.pin = String(1000 + Math.floor(Math.random() * 9000)); if (tb.id) { b.table = tb.id; b.tableName = tb.name; b.branch = tb.branch; } audit(d, actor.email || actor.role, 'booking:group-accept', b.id, b.party + ' people'); }
      else { const why = String(body.reason || '').trim(); if (why.length < 3) throw bad('Tell the guest why, in a few words.'); b.status = 'declined'; b.reason = why.slice(0, 200); audit(d, actor.email || actor.role, 'booking:group-decline', b.id, why.slice(0, 60)); }
      return { booking: bkView(b, false) }; }); });
  route('POST', '/bookings/:id/cancel', async ({ actor, params }) => db.tx(d => { const now = clock(); ORD.syncBookings(d, now); const b = (d.bookings || []).find(x => x.id === params.id); if (!b) throw notFound('No such booking.');
    const own = actor.role === 'customer' && b.custId === actor.sub, rest = actor.role === 'restaurant' && restOf(actor, {}) === b.rest; if (!own && !rest) throw forbid('This is not your booking.'); if (b.status === 'request') { b.status = 'cancelled'; audit(d, actor.email || actor.role, 'booking:request-cancel', b.id, ''); return { ok: true }; }
    if (b.status !== 'booked') throw conflict('This booking is already ' + b.status + '.'); if (b.orderId) { const o = d.orders.find(x => x.id === b.orderId); if (o && !['new', 'unpaid'].includes(o.status)) throw conflict('The kitchen has started this order, so the booking cannot be cancelled. Ask the restaurant.'); if (o && o.status === 'new') throw conflict('Cancel the food order instead. That cancels the booking too.'); }
    b.status = 'cancelled'; if (b.deposit && b.deposit.state === 'held') b.deposit = { ...b.deposit, state: (rest || DN.refundable(b, now)) ? 'refunded' : 'kept', at: now }; WL.settleDeposit(d, b, now); audit(d, actor.email || actor.sub, 'booking:cancel', b.id, own ? 'by customer' : 'by restaurant'); return { booking: bkView(b, own) }; }));
  route('POST', '/bookings/:id/seat', async ({ actor, params, body }) => db.tx(d => { const now = clock(); ORD.syncBookings(d, now); const b = (d.bookings || []).find(x => x.id === params.id); if (!b) throw notFound('No such booking.'); if (actor.role !== 'restaurant' || restOf(actor, {}) !== b.rest) throw forbid('Only this restaurant seats its guests.');
    if (b.status !== 'booked') throw conflict('This booking is already ' + b.status + '.'); if ((b.badPins || 0) >= 5) throw conflict('Too many wrong codes.');
    if (String(body.pin || '') !== b.pin) { b.badPins = (b.badPins || 0) + 1; throw bad(`That code is not right. Ask the guest to check their app. (${5 - b.badPins} tries left)`); } b.status = 'seated'; b.seatedAt = now; ORD.syncBookings(d, now); return { booking: bkView(b, false) }; }));
  /* How long a courier would take to reach this restaurant: online, not on a delivery, with a recent position. */
  route('GET', '/restaurant/courier-eta', async ({ actor, req }) => {
    const rid = restOf(actor, Object.fromEntries(new URL(req.url, 'http://x').searchParams)), d = db.read(), now = clock(), spot = (((d.restState || {})[rid] || {}).v || {}).geo, busy = new Set((d.orders || []).filter(o => o.courier && !['delivered', 'cancelled', 'declined', 'expired'].includes(o.status)).map(o => o.courier.id));
    const riders = []; for (const [id, p] of Object.entries(d.riderLoc || {})) { const L = (d.shifts || {})[id], open = L && L[0] && !L[0].end; if (!open || now - p.ts > RIDER_STALE) continue; riders.push({ lat: p.lat, lng: p.lng, busy: busy.has(id) }); }
    for (const [id, L] of Object.entries(d.shifts || {})) if (L && L[0] && !L[0].end && !(d.riderLoc || {})[id]) riders.push({ busy: busy.has(id) });
    return ETA.courierEta(spot && spot.lat != null ? spot : null, riders);
  });
  /* A restaurant recalls one of its own batches: it is marked, no new order uses it, and the people whose orders used it are told. */
  route('POST', '/restaurant/lots/recall', async ({ actor, body }) => {
    const rid = restOf(actor, body || {}); if (!isStr(body.lotId, 1, 40)) throw bad('Which batch?'); if (!isStr(body.text, 10, 400)) throw bad('Write the notice (at least 10 characters).');
    const found = await db.tx(d => { const st = (d.restState || {})[rid]; const lot = st && st.v && (st.v.lots || []).find(l => l.id === body.lotId); if (!lot) throw notFound('That batch is not recorded.'); lot.status = 'recalled'; lot.recalledAt = clock(); st.rev++;
      const list = TR.ordersWith((d.orders || []).filter(o => o.rest === rid && !['cancelled', 'declined', 'expired', 'unpaid'].includes(o.status)), { lotId: lot.id, lot: lot.lot }); d.recalls = d.recalls || []; d.recalls.push({ ts: clock(), by: actor.email || rid, dish: 'Lot ' + lot.lot + ' (' + lot.ingredient + ')', orders: list.length, text: body.text, rest: rid }); audit(d, actor.email || rid, 'recall:lot', rid + '/' + lot.lot, list.length + ' orders'); return { list, lot: lot.lot }; });
    const subs = ((db.read().push || {}).subs || []), ids = [...new Set(found.list.map(o => o.custId))]; let pushed = 0, emailed = 0; const missed = [];
    for (const id of ids) { const r = await pushTo({ userId: id }, { title: 'Food safety notice', body: body.text, url: '/', tag: 'recall' }).catch(() => ({ sent: 0 })); if (r && r.sent) pushed++; else missed.push(id); }
    for (const id of missed) { const o = found.list.find(x => x.custId === id); if (!o || !o.custEmail) continue; try { const r = await notifier.send({ to: o.custEmail, subject: 'Food safety notice from FoodVerse', text: body.text + '\n\nOrder: ' + found.list.filter(x => x.custId === id).map(x => x.id).join(', ') }); if (r.sent) emailed++; } catch (e) { /* counted as not reached */ } }
    return { orders: found.list.length, customers: ids.length, pushed, emailed, emailProvider: notifier.name, notReached: found.list.filter(o => !subs.some(x => x.userId === o.custId) && !(emailed && missed.includes(o.custId))).map(o => ({ id: o.id, cust: (o.snap || {}).cust || '', email: o.custEmail })) };
  });
  /* Which orders used a batch or an ingredient, for the restaurant itself. */
  route('GET', '/restaurant/trace', async ({ actor, req }) => { const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams), rid = restOf(actor, q); if (!q.lot && !q.ingredient) throw bad('Give a lot number or an ingredient.'); return { orders: TR.ordersWith((db.read().orders || []).filter(o => o.rest === rid), { lot: q.lot, ingredient: q.ingredient }).map(o => ({ id: o.id, ts: o.ts, status: o.status, cust: (o.snap || {}).cust || '' })) }; });
  /* Two-step sign-in for every admin can be required from here, not only by a server setting. */
  route('GET', '/admin/security', async ({ actor }) => { adminOnly(actor); const u = db.read().users.find(x => x.id === actor.sub); return { requireMfa: mfaReq(), roleLogin: roleOn(db.read()), forcedByServer: REQUIRE_MFA, mine: !!(u && u.mfa && u.mfa.on), without: db.read().users.filter(x => x.role === 'admin' && !x.disabled && !(x.mfa && x.mfa.on)).length }; });
  route('POST', '/admin/security/mfa', async ({ actor, body }) => { adminOnly(actor); if (typeof body.on !== 'boolean') throw bad('Choose on or off.'); if (REQUIRE_MFA && !body.on) throw conflict('This server forces it on with a server setting. Change that setting to turn it off.');
    return db.tx(d => { needPerm(d, actor, '*'); const u = d.users.find(x => x.id === actor.sub); if (body.on && !(u && u.mfa && u.mfa.on)) throw conflict('Turn on two-step sign-in for your own account first, or you would lock yourself out.'); d.policy = d.policy || {}; d.policy.requireMfa = body.on; audit(d, actor.email, 'security:mfa-required', body.on ? 'on' : 'off', ''); return { requireMfa: body.on }; }); });
  route('POST', '/admin/security/role-login', async ({ actor, body }) => { adminOnly(actor); if (typeof body.on !== 'boolean') throw bad('Choose on or off.');
    return db.tx(d => { needPerm(d, actor, '*'); const u = d.users.find(x => x.id === actor.sub); if (body.on && RL.LOGIN((u && u.adminRole) || 'super').mfa && !(u && u.mfa && u.mfa.on)) throw conflict('Turn on two-step sign-in for your own account first, or you would lock yourself out.'); d.policy = d.policy || {}; d.policy.roleLogin = body.on; audit(d, actor.email, 'security:role-login', body.on ? 'on' : 'off', ''); return { roleLogin: body.on }; }); });
  /* Acknowledging an alert stops the reminders. A high alert nobody acknowledges is pushed again every 2 hours. */
  route('POST', '/admin/alerts/ack', async ({ actor, body }) => { adminOnly(actor); const id = String(body.id || '').slice(0, 120); return db.tx(d => { if (!OPS.alerts(d, clock(), integ(d)).some(a => a.id === id)) throw new HttpError(404, 'That alert is no longer active.'); d.alertAck = d.alertAck || {}; d.alertAck[id] = { by: actor.email, at: clock() }; audit(d, actor.email, 'alert:ack', id, ''); return { ok: true }; }); });
  route('GET', '/admin/backup/settings', async ({ actor }) => { adminOnly(actor); return { ...OPS.backupCfg(db.read()), choices: OPS.BACKUP_EVERY, secondCopy: !!copyDir }; });
  route('POST', '/admin/backup/settings', async ({ actor, body }) => { adminOnly(actor); if (typeof body.auto !== 'boolean' || !OPS.BACKUP_EVERY.includes(Number(body.everyH))) throw bad('Choose on or off and an interval from the list.'); const keep = Number(body.keep); if (!(keep >= 3 && keep <= 60)) throw bad('Keep between 3 and 60 copies.'); return db.tx(d => { needPerm(d, actor, '*'); const before = OPS.backupCfg(d); d.backupCfg = { auto: body.auto, everyH: Number(body.everyH), keep }; audit(d, actor.email, 'backup:settings', 'auto backup', `${before.auto ? 'on' : 'off'} every ${before.everyH}h keep ${before.keep} → ${body.auto ? 'on' : 'off'} every ${body.everyH}h keep ${keep}`); return OPS.backupCfg(d); }); });
  /* An off-site copy: the admin downloads it to their own computer. */
  route('GET', '/admin/backup/download/:name', async ({ actor, params }) => { adminOnly(actor); await db.tx(d => { needPerm(d, actor, '*'); audit(d, actor.email, 'backup:download', params.name, ''); }); const j = db.backups ? await db.backups.read(params.name) : OPS.readBackup(dir, params.name); if (!j) throw new HttpError(404, 'That backup was not found.'); return j; });
  /* Putting a copy back. It is tested first, a safety copy of the present data is taken, and the restore is recorded in the audit log. */
  route('POST', '/admin/backup/restore', async ({ actor, body }) => {
    adminOnly(actor); if (body.confirm !== 'RESTORE') throw bad('Type RESTORE to confirm.'); if (!isStr(body.reason, 8, 300)) throw bad('Give a reason of at least 8 characters.');
    await db.tx(d => { needPerm(d, actor, '*'); });
    const t = db.backups ? OPS.testBackupData(await db.backups.read(String(body.name || '')), K.integrity, E.audit) : OPS.testBackup(dir, String(body.name || ''), K.integrity, E.audit); if (!t.ok) throw new HttpError(409, 'That copy failed its test, so it was not restored: ' + t.problems.join('; ').slice(0, 200));
    const safety = await takeBackupNow(actor.email), j = db.backups ? await db.backups.read(String(body.name)) : OPS.readBackup(dir, String(body.name));
    await db.replace(j);
    await db.tx(d => { d.backupLog = (d.backupLog || []).concat({ ts: clock(), kind: 'restore', name: body.name, ok: true, by: actor.email }).slice(-200); audit(d, actor.email, 'backup:restore', String(body.name), body.reason + ' (safety copy ' + safety.name + ')'); });
    return { ok: true, restored: body.name, safetyCopy: safety.name, counts: t.counts };
  });
  route('GET', '/admin/backups', async ({ actor }) => { adminOnly(actor); return { backups: db.backups ? await db.backups.list() : OPS.listBackups(dir), log: (db.read().backupLog || []).slice(-30).reverse(), offsite: offsiteStatus() }; });
  /* Pull: a scoped token (FV_BACKUP_PULL_TOKEN) lets a script on YOUR computer download the newest ENCRYPTED backup. Nothing else, and never plain data. */
  const pullAuth = (req, ip) => { loginLimit(ip + ':pull'); const t = String(req.headers['x-backup-token'] || ''); if (!offsite.pullToken || offsite.pullToken.length < 24 || !offsite.key || !safeEq(t, offsite.pullToken)) throw new HttpError(401, 'Not allowed.'); };
  route('GET', '/backup-pull/list', async ({ req, ip }) => { pullAuth(req, ip); return { backups: (db.backups ? await db.backups.list() : OPS.listBackups(dir)).slice(0, 30).map(b => b.name || b) }; });
  route('GET', '/backup-pull/get/:name', async ({ req, ip, params }) => { pullAuth(req, ip); const j = db.backups ? await db.backups.read(params.name) : OPS.readBackup(dir, params.name); if (!j) throw notFound('No such backup.'); { const man = await manifestOf(); if (man.length) j.__filemanifest = man; } return { name: params.name.replace(/\.json$/, '') + '.fvb', data: encryptBackup(JSON.stringify(j), offsite.key).toString('base64') }; });
  route('GET', '/backup-pull/files', async ({ req, ip }) => { pullAuth(req, ip); return { files: await manifestOf() }; });
  route('GET', '/backup-pull/file/:id', async ({ req, ip, params }) => { pullAuth(req, ip); const f = db.blobs && await db.blobs.get(params.id); if (!f) throw notFound('No such file.'); return { name: 'fvfile-' + params.id + '.fvf', data: encryptBackup(JSON.stringify({ id: params.id, meta: f.meta, b64: f.buf.toString('base64') }), offsite.key).toString('base64') }; });
  route('POST', '/admin/backup', async ({ actor }) => { adminOnly(actor); await db.tx(d => { needPerm(d, actor, '*'); }); return takeBackupNow(actor.email); });
  route('POST', '/admin/backup/test', async ({ actor, body }) => { adminOnly(actor); const r = db.backups ? OPS.testBackupData(await db.backups.read(String(body.name || '')), K.integrity, E.audit) : OPS.testBackup(dir, String(body.name || ''), K.integrity, E.audit); await db.tx(d => { needPerm(d, actor, '*'); d.backupLog = (d.backupLog || []).concat({ ts: clock(), kind: 'test', name: body.name, ok: r.ok, by: actor.email }).slice(-200); audit(d, actor.email, 'backup:test', String(body.name), r.ok ? 'ok' : r.problems.join('; ').slice(0, 200)); }); return r; });
  route('GET', '/admin/outbox', async ({ actor }) => { adminOnly(actor); return { outbox: db.read().outbox.slice(-200).reverse() }; });
  route('POST', '/admin/outbox/run', async ({ actor }) => { adminOnly(actor); return { sent: await E.runOutbox(db, provider, clock()) }; });
  route('POST', '/admin/platform', async ({ actor, body }) => {
    adminOnly(actor); const h = body.operatingHours, w = body.maintWindow, hm = t => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
    if (h && h.on && !(hm(h.open) && hm(h.close))) throw bad('Use 24-hour times like 08:00.'); if (w && !(Number(w.from) > 0 && Number(w.to) > Number(w.from))) throw bad('The maintenance window must end after it starts.');
    if (!isStr(body.reason, 5, 200)) throw bad('Give a reason (at least 5 characters).');
    return db.tx(d => { needPerm(d, actor, '*'); const was = d.platformRules || null; d.platformRules = { operatingHours: h ? { on: !!h.on, open: String(h.open || ''), close: String(h.close || ''), msg: String(h.msg || '').slice(0, 200) } : null, maintWindow: w ? { from: Number(w.from), to: Number(w.to), msg: String(w.msg || '').slice(0, 200) } : null, at: clock(), by: actor.email };
      audit(d, actor.email, 'platform', 'rules', JSON.stringify({ from: was, to: d.platformRules, why: body.reason }).slice(0, 600)); return d.platformRules; });
  });
  route('POST', '/admin/config', async ({ actor, body }) => {
    adminOnly(actor);
    const { chefFeePct: a, caterFeePct: b, depositPct: c } = body; if (!isInt(a, 0, 30) || !isInt(b, 0, 30) || !isInt(c, 10, 100)) throw bad('Fees 0 to 30%, deposit 10 to 100%.');
    const cur = db.read().config || {}, cp = { cancelFreeHrs: body.cancelFreeHrs ?? cur.cancelFreeHrs ?? 48, cancelMidHrs: body.cancelMidHrs ?? cur.cancelMidHrs ?? 24, cancelMidPct: body.cancelMidPct ?? cur.cancelMidPct ?? 25, cancelLatePct: body.cancelLatePct ?? cur.cancelLatePct ?? 50 , lateStepMin: body.lateStepMin ?? cur.lateStepMin ?? 30, lateStepPct: body.lateStepPct ?? cur.lateStepPct ?? 10, lateMaxPct: body.lateMaxPct ?? cur.lateMaxPct ?? 50, custCutMin: body.custCutMin ?? cur.custCutMin ?? 60, noDealChefPct: body.noDealChefPct ?? cur.noDealChefPct ?? 50, windowAnswerHrs: body.windowAnswerHrs ?? cur.windowAnswerHrs ?? 12 };
    if (!isInt(cp.cancelFreeHrs, 0, 720) || !isInt(cp.cancelMidHrs, 0, 720) || !isInt(cp.cancelMidPct, 0, 100) || !isInt(cp.cancelLatePct, 0, 100)) throw bad('Cancellation hours 0 to 720, shares 0 to 100%.');
    if (!isInt(cp.lateStepMin, 5, 240) || !isInt(cp.lateStepPct, 0, 100) || !isInt(cp.lateMaxPct, 0, 100) || !isInt(cp.custCutMin, 15, 720) || !isInt(cp.noDealChefPct, 0, 100) || !isInt(cp.windowAnswerHrs, 1, 72)) throw bad('Lateness settings are out of range.'); if (cp.lateStepPct > cp.lateMaxPct) throw bad('One step cannot take more than the most that can be deducted.');
    if (cp.cancelMidHrs > cp.cancelFreeHrs) throw bad('The late-cancellation band cannot start before the free window ends.'); if (cp.cancelMidPct > cp.cancelLatePct) throw bad('The later band cannot keep less than the earlier one.');
    return db.tx(d => {
      needPerm(d, actor, '*'); const next = { chefFeePct: a, caterFeePct: b, depositPct: c, ...cp };
      if (approvers(d, actor, 'fees').length) return request(d, actor, 'config', 'Change fees: ' + JSON.stringify(next), next, 'fees');
      emergency(d, actor, 'config', 'Change fees: ' + JSON.stringify(next), false);
      d.config = next; K.applyConfig(d.config); audit(d, actor.email, 'config', 'fees', JSON.stringify(d.config)); return d.config;
    });
  });
  route('POST', '/admin/users', async ({ actor, body }) => {
    adminOnly(actor); if (body.adminRole && !PERMS[body.adminRole]) throw bad('Unknown admin role.'); if (!ROLES.includes(body.role) || body.role === 'customer') throw bad('Role must be chef, restaurant, caterer, fleet, courier or admin.'); if (!/^\S+@\S+\.\S+$/.test(body.email || '') || !isStr(body.password, 8, 200) || !isStr(body.name, 2, 80)) throw bad('Name, email and an 8+ character password are required.');
    if (body.role !== 'admin' && body.role !== 'courier' && !isStr(body.providerId, 2, 40)) throw bad('providerId is required for chefs, restaurants, caterers and fleets.');
    if (body.role === 'caterer' && !CATERERS.some(c => c.id === body.providerId && !c.rest)) throw bad('That is not an independent caterer on the FoodVerse list.');
    if (body.role === 'fleet' && !/^[A-Z]{2,5}$/.test(body.providerId)) throw bad('A fleet code is 2 to 5 capital letters, for example SWF.');
    return db.tx(d => { const email = body.email.trim().toLowerCase(); if (d.users.some(u => u.email === email)) throw conflict('That email already has an account.'); needPerm(d, actor, '*'); const u = { id: uid('U'), email, name: body.name.trim(), role: body.role, adminRole: body.role === 'admin' ? (body.adminRole || 'support') : undefined, providerId: body.role === 'admin' ? null : body.role === 'courier' ? 'c-' + uid('', 4).toLowerCase() : body.providerId, pw: hashPassword(body.password), createdAt: clock() }; if (body.role === 'admin' && dualOn(d)) return request(d, actor, 'user', `Add admin ${u.email} as ${u.adminRole}`, { user: u }, 'team2'); d.users.push(u); audit(d, actor.email, 'user:create', email, body.role); return pub(u); });
  });
  route('POST', '/admin/users/:id/disable', async ({ actor, params, body }) => { adminOnly(actor); return db.tx(d => { needPerm(d, actor, '*'); const u = d.users.find(x => x.id === params.id); if (!u) throw notFound(); if (u.id === actor.sub) throw conflict('You cannot disable yourself.'); u.disabled = body.disabled !== false; audit(d, actor.email, u.disabled ? 'user:disable' : 'user:enable', u.email); return pub(u); }); });

  /* urgent alerts: recorded, then emailed to every active admin when an email provider is configured */
  route('POST', '/admin/alerts', async ({ actor, body }) => {
    adminOnly(actor); if (!isStr(body.kind, 2, 80) || !isStr(body.text, 2, 500)) throw bad('Give the alert a title and a text.');
    const admins = db.read().users.filter(u => u.role === 'admin' && !u.disabled).map(u => u.email); let sent = 0, failed = 0;
    for (const to of admins) { try { const r = await notifier.send({ to, subject: 'FoodVerse urgent: ' + body.kind, text: body.text }); if (r.sent) sent++; } catch (e) { failed++; } }
    await db.tx(d => { (d.alerts = d.alerts || []).push({ id: uid('AL'), ts: clock(), by: actor.email, kind: body.kind, text: body.text, sent, failed, channel: notifier.name }); d.alerts = d.alerts.slice(-300); audit(d, actor.email, 'alert', body.kind, body.text.slice(0, 120)); });
    return { sent, failed, provider: notifier.name };
  });
  route('GET', '/admin/alerts', async ({ actor }) => { adminOnly(actor); return { alerts: (db.read().alerts || []).slice(-100).reverse() }; });
  /* messages from admins to people, and their replies, kept for the admin team */
  route('POST', '/admin/messages', async ({ actor, body }) => db.tx(d => {
    adminOnly(actor); if (!isStr(body.text, 2, 2000) || !isStr(body.thread, 2, 120)) throw bad('A message needs a thread and a text.');
    const m = { id: uid('M'), ts: clock(), dir: 'out', thread: body.thread, role: String(body.role || '').slice(0, 20), label: String(body.label || '').slice(0, 80), ref: String(body.ref || '').slice(0, 40), by: actor.email, kind: String(body.kind || 'direct').slice(0, 20), text: body.text, noReply: !!body.noReply };
    (d.messages = d.messages || []).push(m); d.messages = d.messages.slice(-2000); audit(d, actor.email, 'message', m.thread, m.text.slice(0, 120)); return m; }));
  route('POST', '/messages/reply', async ({ actor, body }) => db.tx(d => {
    if (!isStr(body.text, 1, 2000) || !isStr(body.thread, 2, 120)) throw bad('A reply needs a thread and a text.');
    const first = (d.messages || []).find(x => x.thread === body.thread && x.dir === 'out'); if (!first) throw notFound('No such conversation.'); if (first.noReply) throw conflict('This was sent as a notice, so it does not take replies.');
    if (actor.role !== 'admin' && !(first.role === actor.role || first.role === 'customer' && actor.role === 'customer')) throw forbid('This conversation is not yours.');
    const m = { id: uid('M'), ts: clock(), dir: 'in', thread: body.thread, role: actor.role, label: first.label, ref: first.ref, by: actor.email, kind: 'reply', text: body.text };
    d.messages.push(m); return m; }));
  route('GET', '/admin/messages', async ({ actor }) => { await sensitiveRead(actor, 'lists', { flag: 120 }); adminOnly(actor); return { messages: (db.read().messages || []).slice(-500) }; });
  /* ---- phone and desktop push (Web Push, free, no third party) ---- */
  const vapidKeys = async () => { if (process.env.FV_VAPID_PUBLIC && process.env.FV_VAPID_PRIVATE) return { publicKey: process.env.FV_VAPID_PUBLIC, privateKey: process.env.FV_VAPID_PRIVATE };
    const have = (db.read().push || {}).vapid; if (have) return have; return db.tx(d => { d.push = d.push || { subs: [] }; if (!d.push.vapid) d.push.vapid = makeVapid(); return d.push.vapid; }); };
  const pushSubject = () => process.env.FV_PUSH_SUBJECT || ('mailto:' + (process.env.FV_ADMIN_EMAIL || 'admin@foodverse.invalid'));
  /* sends to every device that matches { userId } or { role }; devices that have unsubscribed are dropped */
  async function pushTo(match, payload) {
    const sel = x => (match.userId ? x.userId === match.userId : match.role ? x.role === match.role : false), subs = ((db.read().push || {}).subs || []).filter(sel), nat = fcm ? ((db.read().push || {}).native || []).filter(sel) : [];
    if (!subs.length && !nat.length) return { sent: 0, failed: 0, removed: 0 }; let sent = 0, failed = 0; const dead = [], deadNat = [];
    await Promise.all(nat.map(async x => { const r = await fcm.send(x.token, payload); if (r.ok) sent++; else { failed++; if (r.gone) deadNat.push(x.token); } }));
    if (deadNat.length) await db.tx(d => { d.push.native = (d.push.native || []).filter(x => !deadNat.includes(x.token)); });
    const vapid = subs.length ? await vapidKeys() : null;
    await Promise.all(subs.map(async x => { try { const r = await sendPush(x, payload, { vapid, subject: pushSubject(), fetchImpl: pushFetch }); if (r.ok) sent++; else { failed++; if (r.gone) dead.push(x.endpoint); } } catch (e) { failed++; } }));
    if (dead.length) await db.tx(d => { d.push.subs = d.push.subs.filter(x => !dead.includes(x.endpoint)); });
    return { sent, failed, removed: dead.length + deadNat.length };
  }
  route('POST', '/push/native', async ({ actor, body }) => { const t = String((body || {}).token || ''); if (!/^[\w:.\-]{20,400}$/.test(t)) throw bad('That is not a valid device token.'); const platform = (body || {}).platform === 'ios' ? 'ios' : 'android';
    return db.tx(d => { d.push = d.push || { subs: [] }; d.push.native = (d.push.native || []).filter(x => x.token !== t); const mine = d.push.native.filter(x => x.userId === actor.sub); if (mine.length >= 5) { const drop = mine[0].token; d.push.native = d.push.native.filter(x => x.token !== drop); }
      d.push.native.push({ id: uid('PN'), userId: actor.sub, role: actor.role, token: t, platform, ts: clock() }); return { ok: true }; }); });
  route('POST', '/push/native/remove', async ({ actor, body }) => db.tx(d => { d.push = d.push || { subs: [] }; const n = (d.push.native || []).length; d.push.native = (d.push.native || []).filter(x => !(x.token === (body || {}).token && x.userId === actor.sub)); return { ok: true, removed: n - d.push.native.length }; }));
  route('GET', '/push/key', async () => ({ publicKey: (await vapidKeys()).publicKey }));
  route('POST', '/push/subscribe', async ({ actor, body }) => {
    const sub = body.subscription || {}; if (!isStr(sub.endpoint, 20, 1000) || !pushUrlOk(sub.endpoint)) throw bad('That is not a valid push subscription.');
    if (!sub.keys || !isStr(sub.keys.p256dh, 40, 200) || !isStr(sub.keys.auth, 10, 100)) throw bad('The subscription is missing its keys.');
    await vapidKeys();
    return db.tx(d => { d.push = d.push || { subs: [] }; d.push.subs = d.push.subs.filter(x => x.endpoint !== sub.endpoint);
      const mine = d.push.subs.filter(x => x.userId === actor.sub); if (mine.length >= 5) { const drop = mine[0].endpoint; d.push.subs = d.push.subs.filter(x => x.endpoint !== drop); }
      d.push.subs.push({ id: uid('PS'), userId: actor.sub, role: actor.role, endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, ts: clock() }); return { ok: true, devices: d.push.subs.filter(x => x.userId === actor.sub).length }; });
  });
  route('POST', '/push/unsubscribe', async ({ actor, body }) => db.tx(d => { d.push = d.push || { subs: [] }; const n = d.push.subs.length; d.push.subs = d.push.subs.filter(x => !(x.endpoint === body.endpoint && x.userId === actor.sub)); return { ok: true, removed: n - d.push.subs.length }; }));
  route('POST', '/push/notify', async ({ actor, body }) => {
    adminOnly(actor); if (!isStr(body.title, 2, 80) || !isStr(body.body, 2, 300)) throw bad('A push needs a title and a text.'); if (!body.userId && !body.role) throw bad('Say who it is for.');
    const r = await pushTo({ userId: body.userId, role: body.role }, { title: body.title, body: body.body, url: body.url || '/', tag: body.tag }); await db.tx(d => audit(d, actor.email, 'push', body.userId || body.role, body.title)); return r;
  });
  /* ---- shared support desk and meetings: one copy on the server, so every admin sees the same tickets and meetings ---- */
  const deskOf = d => (d.desk = d.desk || { rev: 0, v: {} });
  /* Last Call (surplus-food bags). The customer's money is held from the reservation until the restaurant types the pickup code; a bag the restaurant closes, or a reservation the customer cancels in time, refunds the wallet. */
  const lcWhy = body => { const r = String((body || {}).why || '').trim(); if (r.length < 10) throw bad('Say why (at least 10 characters). It is recorded.'); return r.slice(0, 300); };
  route('GET', '/lastcall', async ({ actor, req }) => { const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams); const rid = actor.role === 'restaurant' ? restOf(actor, q) : null; if (!['customer', 'restaurant', 'admin'].includes(actor.role)) throw forbid('Not for this account.');
    return db.tx(d => { const now = clock(); const n = LCS.sweep(d, now); if (n) audit(d, 'system', 'lastcall:noshow', String(n), n + ' bag(s) not collected'); return LCS.viewFor(d, actor, rid, now); }); });
  route('POST', '/lastcall/bags', async ({ actor, body }) => { if (actor.role !== 'restaurant') throw forbid('Only a restaurant can post a bag.'); const rid = restOf(actor, {});
    return db.tx(d => { const now = clock(), nm = ((((d.restState || {})[rid] || {}).v || {}).profile || {}).name || actor.name; const bag = LCS.postBag(d, rid, nm, body, now); audit(d, actor.email, 'lastcall:post', bag.id, bag.qty + ' bags at ' + bag.price); return { bag: LCS.bagView(bag) }; }); });
  route('POST', '/lastcall/bags/:id/close', async ({ actor, params, body }) => { if (actor.role !== 'restaurant' && actor.role !== 'admin') throw forbid('Not allowed.');
    return db.tx(d => { const now = clock(); if (actor.role === 'admin') { const why = lcWhy(body), r = LCS.closeBag(d, params.id, now, { by: 'admin' }); audit(d, actor.email, 'lastcall:admin-close', params.id, r.refunded.length + ' refunded · ' + why); return { ok: true, refunded: r.refunded.length }; }
      const r = LCS.closeBag(d, params.id, now, { rid: restOf(actor, {}) }); audit(d, actor.email, 'lastcall:close', params.id, r.refunded.length + ' refunded'); return { ok: true, refunded: r.refunded.length }; }); });
  route('POST', '/lastcall/bags/:id/reserve', async ({ actor, params, body }) => { if (actor.role !== 'customer') throw forbid('Sign in as a customer to reserve a bag.');
    return db.tx(d => { const now = clock(); LCS.sweep(d, now); const r = LCS.reserve(d, actor, params.id, body.qty, body.allergens, now); audit(d, actor.email, 'lastcall:reserve', r.claim.id, r.claim.qty + ' x ' + r.bag.title + ' · ' + r.claim.total); return { claim: { id: r.claim.id, bag: r.claim.bag, qty: r.claim.qty, total: r.claim.total, code: r.claim.code, status: r.claim.status, ts: r.claim.ts }, balance: WL.walletOf(d, actor.sub).balance }; }); });
  route('POST', '/lastcall/claims/:id/cancel', async ({ actor, params }) => { if (actor.role !== 'customer') throw forbid('Only the customer can cancel.'); return db.tx(d => { const c = LCS.cancel(d, actor, params.id, clock()); audit(d, actor.email, 'lastcall:cancel', c.id, String(c.total)); return { ok: true, refunded: c.total, balance: WL.walletOf(d, actor.sub).balance }; }); });
  route('POST', '/lastcall/handover', async ({ actor, body }) => { if (actor.role !== 'restaurant') throw forbid('Only the restaurant hands a bag over.'); const rid = restOf(actor, {}); return db.tx(d => { const r = LCS.handOver(d, rid, body.code, clock()); audit(d, actor.email, 'lastcall:collect', r.claim.id, r.claim.total + ' paid, fee ' + r.fee); return { ok: true, claim: { id: r.claim.id, name: r.claim.name, qty: r.claim.qty, total: r.claim.total, fee: r.fee }, bag: LCS.bagView(r.bag) }; }); });
  route('POST', '/lastcall/claims/:id/refund', async ({ actor, params, body }) => { adminOnly(actor); const why = lcWhy(body); return db.tx(d => { const c = LCS.refundClaim(d, params.id, clock()); audit(d, actor.email, 'lastcall:admin-refund', c.id, c.total + ' · ' + why); return { ok: true, refunded: c.total }; }); });
  route('POST', '/lastcall/fee', async ({ actor, body }) => { adminOnly(actor); const p = Number(body.pct), why = lcWhy(body); if (!(p >= 0 && p <= 30) || Math.round(p * 10) !== p * 10) throw bad('Enter a percent from 0 to 30 (one decimal place at most).'); return db.tx(d => { d.config = d.config || {}; const old = d.config.lastcallFeePct || 0; d.config.lastcallFeePct = p; audit(d, actor.email, 'lastcall:fee', 'fee', old + '% to ' + p + '% · ' + why); return { ok: true, feePct: p }; }); });
  /* Evidence files for cases, record books and registers. The records (names, sizes, ids) already sync as shared admin data; these routes hold the file bytes
     so another device can open them. Files are checked again here (kind, size, content hash), never trusted from the app, and live in their own table, not in memory. */
  const FILE_MAX = 8 * 1024 * 1024, FILE_CAP = Math.max(10, Number(process.env.FV_FILES_MAX_MB) || 150) * 1048576;
  const FILE_TYPE = /^(image|audio|video)\/[\w.+-]+$|^application\/(pdf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\.[\w.+-]+|vnd\.ms-(excel|powerpoint)|vnd\.oasis\.opendocument\.[\w.+-]+|octet-stream)$|^text\/(plain|csv)$/i;
  route('POST', '/admin/files', async ({ actor, body }) => { adminOnly(actor);
    if (!db.blobs) throw bad('This database cannot keep files.'); const b = body || {};
    const fid = String(b.fid || ''); if (!/^[A-Za-z0-9_-]{4,40}$/.test(fid)) throw bad('A file needs an id.');
    const m = /^data:([^;,]*)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(b.url || '')); if (!m) throw bad('The file could not be read.');
    const type = String(b.type || m[1] || 'application/octet-stream').slice(0, 100), name = String(b.name || 'file').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 120) || 'file';
    if (!FILE_TYPE.test(type)) throw bad('That kind of file cannot be kept.');
    const buf = Buffer.from(m[2].replace(/\s/g, ''), 'base64'); if (!buf.length) throw bad('The file is empty.'); if (buf.length > FILE_MAX) throw bad('Each file can be up to 8 MB.');
    const st = await db.blobs.stat(); if (st.bytes + buf.length > FILE_CAP) throw bad('The evidence store is full (' + Math.round(FILE_CAP / 1048576) + ' MB). Ask the owner to raise the limit or move older files out.');
    const meta = { name, type, size: buf.length, sha: crypto.createHash('sha256').update(buf).digest('hex'), by: actor.email, ts: clock() };
    let created; try { created = await db.blobs.put(fid, meta, buf); } catch (e) { if (e.exists) throw conflict('A different file already has that id.'); throw e; }
    if (created) await db.tx(d => audit(d, actor.email, 'file:add', fid, name + ' · ' + buf.length + ' bytes'));
    return { ok: true, fid, name, type, size: buf.length, sha: meta.sha, created }; });
  route('GET', '/admin/files/:fid', async ({ actor, params }) => { adminOnly(actor); await sensitiveRead(actor, 'documents', { flag: 30, stop: 60 }); if (!db.blobs) throw notFound('No such file.'); const f = await db.blobs.get(params.fid); if (!f) throw notFound('That file is not on the server.');
    return { fid: params.fid, name: f.meta.name, type: f.meta.type, size: f.meta.size, sha: f.meta.sha, url: 'data:' + f.meta.type + ';base64,' + f.buf.toString('base64') }; });
  route('GET', '/admin/files', async ({ actor }) => { adminOnly(actor); const st = db.blobs ? await db.blobs.stat() : { count: 0, bytes: 0 }; return { ...st, capBytes: FILE_CAP }; });
  route('GET', '/admin/desk', async ({ actor }) => { adminOnly(actor); const k = db.read().desk || { rev: 0, v: {} }; return { rev: k.rev, desk: k.v, tmsgs: db.read().tmsgs || {} }; });
  route('POST', '/admin/desk', async ({ actor, body }) => db.tx(d => {
    adminOnly(actor); const k = deskOf(d), v = body.desk;
    if (!v || typeof v !== 'object' || !Array.isArray(v.tickets) || !Array.isArray(v.kb) || !v.meet || !Array.isArray(v.meet.meetings)) throw bad('That is not a desk.');
    if (v.tickets.length > 400 || v.kb.length > 300 || v.meet.meetings.length > 200) throw bad('The desk is too large.');
    if (body.base !== k.rev) throw new HttpError(409, 'The desk changed on the server. Reload and try again.', { rev: k.rev });
    k.v = { tickets: v.tickets, meet: v.meet, kb: v.kb, sla: v.sla || null, ptags: Array.isArray(v.ptags) ? v.ptags : [] }; k.rev++;
    audit(d, actor.email, 'desk:save', 'desk', `${v.tickets.length} tickets, ${v.meet.meetings.length} meetings`); return { rev: k.rev };
  }));
  /* shared admin records: registers, stock, recipes, expenses and tax settings. One copy, so every admin sees the same thing.
     The app checks its rules before saving; the server keeps the copy, refuses stale saves and records who saved. */
  const sharedOf = d => (d.shared = d.shared || { rev: 0, v: {} });
  route('GET', '/admin/shared', async ({ actor }) => { adminOnly(actor); return { rev: sharedOf(db.read()).rev, v: sharedOf(db.read()).v }; });
  route('POST', '/admin/shared', async ({ actor, body }) => db.tx(d => {
    adminOnly(actor); const k = sharedOf(d), v = body.v;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad('That is not a record set.');
    const out = {};
    if (v.regs != null) { if (typeof v.regs !== 'object' || Array.isArray(v.regs)) throw bad('Registers must be an object.'); out.regs = {}; for (const [id, rows] of Object.entries(v.regs)) { if (!/^[a-z]{2,24}$/.test(id) || !Array.isArray(rows) || rows.length > 500 || rows.some(r => !r || typeof r !== 'object' || typeof r.id !== 'string' || typeof r.st !== 'string')) throw bad('A register is malformed.'); out.regs[id] = rows; } }
    if (v.books != null) { const b = v.books; if (typeof b !== 'object' || Array.isArray(b) || typeof b.ing !== 'object' || !Array.isArray(b.mv) || !Array.isArray(b.exp) || !Array.isArray(b.obl) || typeof b.tax !== 'object' || typeof b.rec !== 'object' || typeof b.ded !== 'object' || (b.drawer != null && (!Array.isArray(b.drawer) || b.drawer.length > 3000)) || (b.bs != null && (!Array.isArray(b.bs) || b.bs.length > 200 || b.bs.some(x => !x || !['asset', 'liab'].includes(x.kind) || !Number.isFinite(Number(x.amount))))) ) throw bad('The books are malformed.'); if (Object.keys(b.ing).length > 300 || b.mv.length > 400 || b.exp.length > 3000 || b.obl.length > 60 || Object.keys(b.ded).length > 20000) throw bad('The books are too large.'); out.books = b; }
    if (v.gov != null) { const g = v.gov; if (typeof g !== 'object' || Array.isArray(g)) throw bad('The governance records are malformed.'); if (JSON.stringify(g).length > 4000000) throw bad('The governance records are too large.'); out.gov = g; }
    if (body.base !== k.rev) throw new HttpError(409, 'The shared records changed on the server. Reload and try again.', { rev: k.rev });
    if (out.gov) { const elig = (perm, excl) => d.users.filter(u => u.role === 'admin' && !u.disabled && !(u.expires && u.expires < Date.now()) && !excl.includes(u.email) && (PERMS[u.adminRole || 'super'] || []).some(x => x === '*' || x === perm)); verifyGov(k.v.gov, out.gov, p => hasPerm(d, actor, p), actor.email, elig, bad); }
    if (out.regs) verifyRegs(k.v.regs, out.regs, p => hasPerm(d, actor, p), actor.email, bad);
    if (out.gov) out.gov = { ...(k.v.gov || {}), ...out.gov };   // a save that carries only some sets never drops the others
    k.v = { ...k.v, ...out }; k.rev++;
    audit(d, actor.email, 'shared:save', 'shared', `${out.regs ? Object.values(out.regs).reduce((t, r) => t + r.length, 0) + ' register rows' : ''}${out.books ? ', ' + Object.keys(out.books.ing).length + ' ingredients, ' + out.books.exp.length + ' expenses' : ''}`); return { rev: k.rev };
  }));

  /* ---------- HR: one shared record for the admins, and server-checked clock-ins and leave ----------
     Admins share the HR record (people, pay, runs, reviews, hiring, training, policies) with a revision number, like the registers.
     Clock records, leave and policy acceptance are kept by the server itself, so a restaurant, courier or chef phone and the admin console agree.
     The server knows roles and organisations, not individual staff sign-ins, so who-may-act-for-whom is checked at organisation level. */
  const hrDoc = d => (d.hr = d.hr || { rev: 0, v: null });
  /* attendance register: append-only, hash-chained; badge seeds; desk checks; correction requests */
  const hrReg = d => (d.hrReg = d.hrReg || { list: [], seeds: {}, desk: {}, corr: [] });
  const regAdd = (d, e) => { const r = hrReg(d); r.list.push(AR.next(r.list, e)); if (r.list.length > 300000) throw bad('The attendance register is full. Ask the platform owner.'); };
  const seedOf = (d, key) => { const r = hrReg(d); return (r.seeds[key] = r.seeds[key] || AR.newSeed()); };
  const hrOps = d => (d.hrOps = d.hrOps || { att: [], leave: [], acks: [], goalp: {}, rack: {}, emerg: {} });
  const hrShim = d => { const k = hrDoc(d).v || {}, o = hrOps(d), base = HR.defHr(); return { hr: { ...base, ...k, att: o.att, leave: o.leave, acks: o.acks }, __dir: k.dir || [] }; };
  const hrAdmin = (d, a, w) => a.role === 'admin' && (hasPerm(d, a, 'hr') || (!w && hasPerm(d, a, 'pii')));
  const mine = (d, a) => (hrDoc(d).v && hrDoc(d).v.dir || []).filter(p => a.role === 'restaurant' ? p.kind === 'restaurant' && p.org === a.pid : a.role === 'courier' ? p.kind === 'courier' : a.role === 'chef' ? p.key === 'ch:' + a.pid : a.role === 'admin' ? p.kind === 'staff' && p.email === String(a.email || '').toLowerCase() : false);
  /* one worker's own key (for a courier or chef there is one; a restaurant owner may act for the whole team) */
  const may = (d, a, key, own) => { if (hrAdmin(d, a, true)) return true; const m = mine(d, a); return a.role === 'restaurant' && !own ? m.some(p => p.key === key) : m.some(p => p.key === key); };
  const ownKey = (d, a, key) => mine(d, a).some(p => p.key === key);
  const iso = ts => HR.iso(ts);
  const HR_CAP = 2500000;
  route('GET', '/hr/state', async ({ actor }) => {
    const d = db.read(), k = hrDoc(d), o = hrOps(d);
    if (hrAdmin(d, actor, false)) return { rev: k.rev, v: k.v, ops: { att: o.att, leave: o.leave, acks: o.acks, goalp: o.goalp, rack: o.rack, emerg: o.emerg || {} } };
    if (!['restaurant', 'courier', 'chef', 'admin'].includes(actor.role)) throw forbid('Not for customers.');
    const keys = new Set(mine(d, actor).map(p => p.key)), v = k.v || {}, pub = HR.defHr();
    const goals = (v.goals || []).filter(g => keys.has(g.key)).map(g => ({ ...g, progress: o.goalp[g.id] != null ? o.goalp[g.id] : g.progress })), perf = (v.perf || []).filter(r => keys.has(r.key)).map(r => ({ ...r, ack: o.rack[r.id] || r.ack }));
    const rec = {}; for (const key of keys) if ((v.rec || {})[key] || (o.emerg || {})[key]) { const b = (v.rec || {})[key] || {}, e = (o.emerg || {})[key]; rec[key] = e && !((b.emergency || {}).at > e.at) ? { ...b, emergency: e } : b; }
    return { rev: k.rev, mine: { rec, people: (v.people || []).filter(p => keys.has('hx:' + p.id)), att: o.att.filter(x => keys.has(x.key)), leave: o.leave.filter(x => keys.has(x.key)), acks: o.acks.filter(x => keys.has(x.key)), goals, perf, done: (v.done || []).filter(x => keys.has(x.key)),
      runs: (v.runs || []).filter(r => ['approved', 'paid'].includes(r.status)).map(r => ({ ...r, lines: r.lines.filter(l => keys.has(l.key)) })).filter(r => r.lines.length),
      hol: v.hol || pub.hol, courses: v.courses || pub.courses, policies: v.policies || pub.policies, cfg: (c => ({ leave: c.leave, workWeek: c.workWeek, stdHours: c.stdHours, otMult: c.otMult, lateGrace: c.lateGrace, probationDays: c.probationDays }))({ ...pub.cfg, ...(v.cfg || {}) }) } };
  });
  route('POST', '/hr/state', async ({ actor, body }) => db.tx(d => {
    if (!hrAdmin(d, actor, true)) throw forbid('Your admin role is not allowed to change HR records.');
    const k = hrDoc(d), v = body.v; if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad('That is not an HR record.');
    for (const f of ['people', 'runs', 'adj', 'perf', 'goals', 'jobs', 'cands', 'done', 'hol', 'courses', 'policies', 'dir']) if (v[f] != null && !Array.isArray(v[f])) throw bad('HR record field ' + f + ' is malformed.');
    if (v.rec != null && (typeof v.rec !== 'object' || Array.isArray(v.rec))) throw bad('HR records are malformed.'); if (v.cfg != null && (typeof v.cfg !== 'object' || Array.isArray(v.cfg) || !v.cfg.leave)) throw bad('HR settings are malformed.');
    if (v.ops != null) { const o = v.ops; if (typeof o !== 'object' || Array.isArray(o)) throw bad('HR operations records are malformed.'); for (const f of ['swaps', 'tips', 'remit', 'griev']) if (o[f] != null && (!Array.isArray(o[f]) || o[f].length > 5000)) throw bad('HR operations field ' + f + ' is malformed.'); if (o.roster != null && (typeof o.roster !== 'object' || Array.isArray(o.roster))) throw bad('The roster is malformed.'); if (o.dp != null && (typeof o.dp !== 'object' || Array.isArray(o.dp) || (o.dp.reqs != null && !Array.isArray(o.dp.reqs)) || (o.dp.rows != null && !Array.isArray(o.dp.rows)))) throw bad('The data register is malformed.'); }
    if (v.people && v.people.length > 3000) throw bad('Too many people.'); if (JSON.stringify(v).length > HR_CAP) throw bad('The HR record is too large.');
    if (body.base !== k.rev) throw new HttpError(409, 'The HR record changed on the server. Reload and try again.', { rev: k.rev });
    const o = hrOps(d); if (body.ops && !o.att.length && !o.leave.length && !o.acks.length) { const g = (a, n) => (Array.isArray(a) && a.length <= n ? a.filter(x => x && typeof x === 'object' && typeof x.id === 'string' || a === body.ops.acks) : []); o.att = g(body.ops.att, 20000); o.leave = g(body.ops.leave, 5000); o.acks = (Array.isArray(body.ops.acks) && body.ops.acks.length <= 5000 ? body.ops.acks.filter(x => x && typeof x.key === 'string' && typeof x.policy === 'string') : []); }
    const { att, leave, acks, ...clean } = v; k.v = clean; k.rev++; audit(d, actor.email, 'hr:save', 'hr', `${(clean.people || []).length} added people, ${(clean.runs || []).length} runs`); return { rev: k.rev };
  }));
  route('POST', '/hr/op', async ({ actor, body }) => db.tx(d => {
    const o = hrOps(d), k = hrDoc(d), op = body.op, sh = () => hrShim(d), p = key => (k.v && k.v.dir || []).find(x => x.key === key);
    const day = ts => iso(ts), now = clock(), me = String(actor.email || actor.pid || actor.role);
    if (!['restaurant', 'courier', 'chef', 'admin'].includes(actor.role)) throw forbid('Not for customers.');
    const ID = /^[A-Za-z0-9-]{3,40}$/; const person = key => { const x = p(key); if (!x) throw notFound('That person is not in the HR record yet.'); return x; };
    if (op === 'breakStart' || op === 'breakEnd') {
      const key = body.key; person(key); if (!ownKey(d, actor, key)) throw forbid('That is not your record.'); const open = o.att.find(a => a.key === key && !a.out); if (!open) throw bad('You are not clocked in.');
      const now = clock(), cur = (open.breaks || []).find(b => !b.e);
      if (op === 'breakStart') { if (cur) throw bad('You are already on a break.'); open.breaks = [...(open.breaks || []), { s: now }].slice(-20); } else { if (!cur) throw bad('You are not on a break.'); cur.e = now; }
      regAdd(d, { key, type: op === 'breakStart' ? 'bs' : 'be', at: now, att: open.id, by: me });
      return { ok: true, at: now };
    }
    if (op === 'clockIn' || op === 'clockOut') {
      const key = body.key, x = person(key); if (!ownKey(d, actor, key)) throw forbid('That is not your record.'); const open = o.att.find(a => a.key === key && !a.out);
      if (op === 'clockIn') { if (!HR.eligibleForLeave({ ...x, contract: { type: x.contract.type } }) || x.status === 'offboarded') throw bad('Clocking in is for employees.'); if (open) throw bad('You are already clocked in.'); if (HR.onLeaveToday(sh(), key)) throw bad('You are on approved leave today.'); if (!ID.test(body.id || '') || o.att.some(a => a.id === body.id)) throw bad('Bad record id.');
        let geo = null; { const m = /^rt:([^:]+):(.+)$/.exec(key), st = m && ((d.restState || {})[m[1]] || {}).v, g = st && st.geo, mem = st && (st.team || []).find(t => t.id === m[2]); if (g && g.on && !(mem && mem.remote)) { const ps = body.pos; if (!ps || !GEO.gpsOk(Number(ps.lat), Number(ps.lng))) throw bad('Share your location to sign in. Your restaurant checks that you are at work.'); if (Number(ps.acc) > 200) throw bad('Your location is not accurate enough. Step outside or switch on precise location, then try again.'); const dist = GEO.km({ lat: Number(ps.lat), lng: Number(ps.lng) }, g) * 1000; if (dist - Math.min(Number(ps.acc) || 0, 50) > g.radius) throw bad('You are about ' + Math.round(dist) + ' m from the restaurant. Sign in when you arrive (within ' + g.radius + ' m).'); geo = { d: Math.round(dist), r: g.radius }; if (g.siteCode) { if (!siteCodeOk(m[1], body.code, now)) { siteLimit(actor.sub); throw bad('Enter the code shown on the restaurant screen. It changes every minute.'); } geo.code = true; } const fl = GEO.trust({ lat: Number(ps.lat), lng: Number(ps.lng), acc: Number(ps.acc), ts: Number(ps.ts) || undefined }, { now }); if (fl.length) geo.flags = fl; } }
        let badged = false; { const m = /^rt:([^:]+):(.+)$/.exec(key), st = m && ((d.restState || {})[m[1]] || {}).v, g = st && st.geo, mem = st && (st.team || []).find(t => t.id === m[2]);
          if (g && g.on && g.badge && !(mem && mem.remote)) { const dk = hrReg(d).desk[key]; if (!dk || now - dk.at > AR.DESK_MS || dk.day !== day(now)) throw bad('Show your badge to the manager at work first. They check it, then you can clock in.'); badged = true; delete hrReg(d).desk[key]; } }
        const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') && Math.abs(new Date(body.date) - new Date(day(now))) <= 2 * 864e5 ? body.date : day(now); o.att.unshift({ id: body.id, key, date, in: now, out: null, late: !!body.late, plan: body.plan || null, source: 'clock', ...(geo ? { geo } : {}), ...(badged ? { badge: true } : {}) }); if (o.att.length > 20000) o.att.length = 20000; regAdd(d, { key, type: 'in', at: now, att: body.id, by: me, ...(geo ? { geo: { d: geo.d, code: !!geo.code } } : {}), ...(badged ? { badge: true } : {}) }); }
      else { if (!open) throw bad('You are not clocked in.'); open.out = now; for (const b of open.breaks || []) if (!b.e) b.e = now; regAdd(d, { key, type: 'out', at: now, att: open.id, by: me }); }
      return { ok: true, at: now };
    }
    if (op === 'leave') {
      const r = body, x = person(r.key); if (!may(d, actor, r.key, true)) throw forbid('You can only ask for your own leave.'); if (!ID.test(r.id || '') || o.leave.some(l => l.id === r.id)) throw bad('Bad request id.');
      const why = HR.leaveProblem(sh(), r.key, r); if (why) throw bad(why); const days = HR.workDays(r.from, r.to, sh().hr);
      o.leave.unshift({ id: r.id, key: r.key, type: r.type, from: r.from, to: r.to, days, note: String(r.note || '').slice(0, 300), status: 'pending', at: now, by: me }); return { ok: true, days };
    }
    if (op === 'decide') {
      const l = o.leave.find(x => x.id === body.id); if (!l || l.status !== 'pending') throw bad('That request is already decided.'); const x = person(l.key);
      const hrOk = hrAdmin(d, actor, true) && !(actor.role === 'admin' && x.kind === 'staff' && x.email === String(actor.email || '').toLowerCase()), mgr = actor.role === 'restaurant' && x.kind === 'restaurant' && x.org === actor.pid;
      if (!hrOk && !mgr) throw forbid('You cannot decide this request.'); if (!body.ok && !String(body.note || '').trim()) throw bad('Say why it is declined.');
      if (body.ok) { const s2 = sh(); s2.hr.leave = s2.hr.leave.filter(y => y.id !== l.id); const why = HR.leaveProblem(s2, l.key, l); if (why) throw bad(why); }
      l.status = body.ok ? 'approved' : 'rejected'; l.decidedBy = me; l.decidedAt = now; l.reason = String(body.note || '').slice(0, 300); audit(d, me, 'hr:leave.' + (body.ok ? 'approve' : 'reject'), l.key, `${l.from} to ${l.to}`); return { ok: true };
    }
    if (op === 'cancel') { const l = o.leave.find(x => x.id === body.id); if (!l || !['pending', 'approved'].includes(l.status)) throw bad('Nothing to cancel.'); if (!may(d, actor, l.key, true)) throw forbid('You cannot cancel this.'); if (l.status === 'approved' && l.from <= day(now) && !hrAdmin(d, actor, true)) throw bad('Leave that has started cannot be cancelled. Ask HR to change it.'); l.status = 'cancelled'; return { ok: true }; }
    if (op === 'ack') { const pol = ((k.v && k.v.policies) || HR.defHr().policies).find(x => x.id === body.policy); if (!pol) throw notFound('Unknown policy.'); if (!ownKey(d, actor, body.key)) throw forbid('That is not your record.'); person(body.key); if (!o.acks.some(a => a.key === body.key && a.policy === pol.id && a.v === pol.v)) o.acks.push({ key: body.key, policy: pol.id, v: pol.v, at: now }); return { ok: true }; }
    if (op === 'emergency') { const key = body.key; person(key); if (!ownKey(d, actor, key)) throw forbid('That is not your record.'); const name = String(body.name || '').trim(), rel = String(body.rel || '').trim(), phone = String(body.phone || '').replace(/[^\d+]/g, '');
      if (name.length < 2 || name.length > 80) throw bad('Enter the contact\'s name.'); if (phone.replace(/\D/g, '').length < 7 || phone.length > 20) throw bad('Enter a phone number with at least 7 digits.'); (o.emerg = o.emerg || {})[key] = { name, phone, rel: rel.slice(0, 40), at: now }; audit(d, me, 'hr:emergency.set', key, ''); return { ok: true }; }
    if (op === 'goal') { const g = ((k.v && k.v.goals) || []).find(x => x.id === body.id); if (!g) throw notFound('Goal not found.'); if (!may(d, actor, g.key, true)) throw forbid('That is not your goal.'); o.goalp[g.id] = Math.max(0, Math.min(100, Math.round(Number(body.progress) || 0))); return { ok: true }; }
    if (op === 'rack') { const r = ((k.v && k.v.perf) || []).find(x => x.id === body.id); if (!r) throw notFound('Review not found.'); if (!ownKey(d, actor, r.key)) throw forbid('Only the person reviewed can mark it as seen.'); o.rack[r.id] = now; return { ok: true }; }
    if (op === 'editAtt') { if (!hrAdmin(d, actor, true)) throw forbid('Only HR can correct clock records.'); const a = o.att.find(x => x.id === body.id); if (!a) throw notFound('Record not found.'); const inn = body.in != null ? +body.in : a.in, out = body.out !== undefined ? body.out : a.out; if (out != null && out < inn) throw bad('Clock-out is before clock-in.'); if (!String(body.note || '').trim()) throw bad('Say why you are changing this record.'); const pIn = a.in, pOut = a.out; a.in = inn; a.out = out; a.edited = true; a.note = String(body.note).trim().slice(0, 300); regAdd(d, { key: a.key, type: 'amend', at: now, att: a.id, by: me, note: a.note, data: { in: inn, out, from: { in: pIn, out: pOut } } }); audit(d, me, 'hr:attendance.edit', a.key, a.note); return { ok: true }; }
    if (op === 'addAtt') { if (!hrAdmin(d, actor, true)) throw forbid('Only HR can add clock records.'); person(body.key); if (!ID.test(body.id || '') || o.att.some(a => a.id === body.id)) throw bad('Bad record id.'); if (!(+body.out > +body.in) || !/^\d{4}-\d{2}-\d{2}$/.test(body.date || '') || !String(body.note || '').trim()) throw bad('Check the date, times and reason.'); o.att.unshift({ id: body.id, key: body.key, date: body.date, in: +body.in, out: +body.out, source: 'manual', edited: true, note: String(body.note).trim().slice(0, 300) }); regAdd(d, { key: body.key, type: 'amend', at: now, att: body.id, by: me, note: 'Added by HR: ' + String(body.note).trim().slice(0, 200), data: { in: +body.in, out: +body.out } }); audit(d, me, 'hr:attendance.add', body.key, body.date); return { ok: true }; }
    throw bad('Unknown HR action.');
  }));
  /* ---- restaurant payroll balance: the restaurant's real wallet on the server. It counts everything released to the restaurant (orders, kept or applied table deposits)
     and to its kitchen and catering accounts (chef and catering contracts), less withdrawals and payroll already paid. ---- */
  const restProviders = rid => [rid, rid === 'royal' ? 'royalkit' : 'kit:' + rid, rid === 'royal' ? 'royal' : 'rc:' + rid].filter((x, n, a) => a.indexOf(x) === n);
  const restAvail = (d, rid) => { const w = restProviders(rid).map(pid => ({ pid, ...E.walletOf(d, pid) })); return { earned: w.reduce((t, x) => t + x.earned, 0), spent: w.reduce((t, x) => t + x.earned - x.available, 0), available: Math.max(0, w.reduce((t, x) => t + Math.max(0, x.available), 0)), wallets: w }; };
  route('GET', '/rest/ledger', async ({ actor, req }) => { const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams), d = db.read(), rid = actor.role === 'restaurant' ? actor.pid : q.rest;
    if (actor.role === 'restaurant' ? !rid : !(hasPerm(d, actor, 'payouts') || hasPerm(d, actor, 'hr'))) throw forbid('Not allowed.'); if (!rid) throw bad('Which restaurant?'); const { wallets, ...r } = restAvail(d, rid); return { rest: rid, ...r, debits: d.ledger.filter(e => e.type === 'payroll' && restProviders(rid).some(p => e.from === 'provider:' + p)).slice(-30).reverse() }; });
  route('POST', '/admin/payroll/wallet', async ({ actor, body }) => db.tx(d => {
    if (!(hasPerm(d, actor, 'payouts') && hasPerm(d, actor, 'hr'))) throw forbid('Paying payroll needs both the payouts and HR permissions.');
    const rid = body.rest, items = Array.isArray(body.items) ? body.items : [], now = clock(); if (!isStr(rid, 1, 40) || !isStr(body.run, 1, 40) || !isStr(body.ref, 1, 60)) throw bad('Run, restaurant and reference are required.');
    if (!items.length || items.length > 500 || !items.every(i => isStr(i.key, 1, 60) && Number.isInteger(i.net) && i.net > 0 && i.net < 1e9)) throw bad('Each payslip needs a person and a whole-naira amount.');
    const dup = items.filter(i => d.ledger.some(x => x.type === 'payroll' && x.contractId === body.run + ':' + i.key)); if (dup.length) throw conflict('Already paid from the wallet: ' + dup.map(i => i.key).join(', ') + '.');
    const av = restAvail(d, rid), sum = items.reduce((t, i) => t + i.net, 0); if (sum > av.available) throw conflict('The restaurant wallet has ₦' + av.available.toLocaleString('en-NG') + ' but this needs ₦' + sum.toLocaleString('en-NG') + '. Nothing was paid.');
    const pool = av.wallets.map(w => ({ pid: w.pid, left: Math.max(0, w.available) })); /* each payslip comes out of the restaurant's own wallet first, then its kitchen, then catering */
    for (const i of items) { let need = i.net; for (const w of pool) { if (!need) break; const t = Math.min(need, w.left); if (!t) continue; w.left -= t; need -= t; d.ledger.push({ id: uid('L'), ts: now, contractId: body.run + ':' + i.key, type: 'payroll', amount: t, from: 'provider:' + w.pid, to: 'payroll', why: 'Staff pay ' + body.run + ' ' + body.ref, by: actor.email }); } }
    audit(d, actor.email, 'payroll:wallet.pay', rid, body.run + ' · ₦' + sum + ' to ' + items.length);
    return { ok: true, paid: items.length, amount: sum, available: restAvail(d, rid).available }; }));
  /* ---- attendance register, badge, desk check, corrections ---- */
  const canSeeAll = (d, a) => hrAdmin(d, a, false);
  route('GET', '/hr/register', async ({ actor, req }) => {
    const d = db.read(), r = hrReg(d), q = Object.fromEntries(new URL(req.url, 'http://x').searchParams), all = canSeeAll(d, actor);
    if (!['restaurant', 'courier', 'chef', 'admin'].includes(actor.role)) throw forbid('Not for customers.');
    const keys = new Set(mine(d, actor).map(p => p.key)); let list = all ? r.list : r.list.filter(e => keys.has(e.key)); if (q.key && all) list = list.filter(e => e.key === q.key);
    const ok = AR.verify(r.list); const cut = Math.min(Math.max(parseInt(q.limit, 10) || 5000, 1), 20000);
    return { entries: list.slice(-cut), chain: ok, total: r.list.length, corr: (all ? r.corr : r.corr.filter(c => keys.has(c.key))).slice(-500) };
  });
  route('GET', '/hr/badge', async ({ actor, req }) => db.tx(d => {
    const key = new URL(req.url, 'http://x').searchParams.get('key'); if (!['restaurant', 'courier', 'chef'].includes(actor.role)) throw forbid('Badges are for workers.');
    if (!key || !ownKey(d, actor, key) || !((hrDoc(d).v && hrDoc(d).v.dir) || []).some(p => p.key === key)) throw forbid('That is not your record.');
    const day = iso(clock()); return { day, code: AR.badgeFor(seedOf(d, key), key, day) };
  }));
  /* a manager at the workplace checks a worker's badge. It only counts for people of their own restaurant. */
  route('POST', '/hr/badge/check', async ({ actor, body }) => db.tx(d => {
    if (actor.role !== 'restaurant') throw forbid('Only the restaurant on site can check a badge.'); const now = clock(), day = iso(now), me = String(actor.email || actor.pid);
    const st = ((d.restState || {})[actor.pid] || {}).v, g = st && st.geo, ps = body.pos;
    if (g && g.on) { if (!ps || !GEO.gpsOk(Number(ps.lat), Number(ps.lng))) throw bad('Share this device\'s location. The check must be made at the restaurant.'); const dist = GEO.km({ lat: Number(ps.lat), lng: Number(ps.lng) }, g) * 1000; if (dist - Math.min(Number(ps.acc) || 0, 50) > g.radius) throw bad('This device is ' + Math.round(dist) + ' m from the restaurant. Check badges on site.'); }
    const code = body.code, rows = mine(d, actor).filter(p => p.kind === 'restaurant'), hit = rows.find(p => AR.sameCode(code, AR.badgeFor(seedOf(d, p.key), p.key, day)));
    if (!hit) { const f = (hrReg(d).fails = hrReg(d).fails || {}); f[actor.pid] = (f[actor.pid] || []).filter(t => now - t < 600000); f[actor.pid].push(now); if (f[actor.pid].length > 10) throw new HttpError(429, 'Too many wrong codes. Wait ten minutes.'); throw bad('That code does not match any of your team for today.'); }
    if (hit.email && hit.email === String(actor.email || '').toLowerCase()) throw forbid('You cannot check your own badge. Ask another manager.');
    hrReg(d).desk[hit.key] = { at: now, day, by: me }; return { ok: true, key: hit.key, name: hit.name, until: now + AR.DESK_MS };
  }));
  route('POST', '/hr/corr', async ({ actor, body }) => db.tx(d => {
    const r = hrReg(d), now = clock(), op = body.op, me = String(actor.email || actor.pid || actor.role);
    if (op === 'ask') {
      if (!['restaurant', 'courier', 'chef'].includes(actor.role)) throw forbid('Only workers ask for corrections.'); const key = body.key; if (!ownKey(d, actor, key)) throw forbid('That is not your record.');
      const ref = r.list.find(e => e.n === Number(body.ref) && e.key === key); if (!ref) throw bad('Choose one of your own register entries.'); const note = String(body.note || '').trim(); if (note.length < 8 || note.length > 400) throw bad('Say what is wrong (8 to 400 characters).');
      if (r.corr.some(c => c.ref === ref.n && c.status === 'open')) throw bad('You already asked about that entry.'); const c = { id: 'CR-' + (r.corr.length + 1001), key, ref: ref.n, note, at: now, by: me, status: 'open', ...(Number(body.want) ? { want: Number(body.want) } : {}) }; r.corr.push(c); return { ok: true, id: c.id };
    }
    if (op === 'decide') {
      if (!hrAdmin(d, actor, true)) throw forbid('Only HR decides corrections.'); const c = r.corr.find(x => x.id === body.id); if (!c || c.status !== 'open') throw bad('That request is already decided.'); const note = String(body.note || '').trim(); if (note.length < 8) throw bad('Say why (at least 8 characters).');
      const ref = r.list.find(e => e.n === c.ref); c.status = body.ok ? 'approved' : 'declined'; c.by2 = me; c.at2 = now; c.note2 = note;
      if (body.ok) { const o = hrOps(d), a = o.att.find(x => x.id === (ref && ref.att)); if (c.want && a && ref.type === 'in') { if (a.out != null && a.out < c.want) throw bad('That time is after the clock-out.'); a.in = c.want; a.edited = true; a.note = note; } else if (c.want && a && ref.type === 'out') { if (c.want < a.in) throw bad('That time is before the clock-in.'); a.out = c.want; a.edited = true; a.note = note; }
        regAdd(d, { key: c.key, type: 'amend', at: now, att: ref && ref.att, ref: c.ref, by: me, note, data: { id: c.id, from: ref && ref.at, to: c.want || null } }); }
      audit(d, me, 'hr:attendance.' + c.status, c.key, c.id + ' ' + note); return { ok: true };
    }
    throw bad('Unknown action.');
  }));
  /* a person's help request reaches the desk even if no admin has the console open */
  route('POST', '/tickets/intake', async ({ actor, body }) => {
    const t = body.ticket; if (!t || !isStr(t.id, 4, 24) || !/^TK-/.test(t.id) || !isStr(t.text, 2, 2000)) throw bad('A request needs an id and a text.');
    const pri = ['high', 'medium', 'normal'].includes(t.pri) ? t.pri : 'normal';
    const out = await db.tx(d => { const k = deskOf(d); k.v.tickets = k.v.tickets || []; const have = k.v.tickets.find(x => x.id === t.id); if (have) { if (!have.uid) have.uid = actor.sub; return { rev: k.rev, dup: true }; }
      const now = clock(); k.v.tickets.unshift({ id: t.id, ts: now, uid: actor.sub, role: actor.role, who: String(t.who || '').slice(0, 80), topic: String(t.topic || '').slice(0, 80), text: t.text, pri, status: 'open', lastIn: now, firstReply: null }); k.v.tickets = k.v.tickets.slice(0, 400); k.rev++;
      audit(d, actor.email || actor.role, 'ticket:intake', t.id, String(t.topic || '').slice(0, 60)); return { rev: k.rev }; });
    if (pri === 'high' && !out.dup) pushTo({ role: 'admin' }, { title: 'Safety request ' + t.id, body: String(t.text).slice(0, 120), url: '/', tag: t.id }).catch(() => {});
    return out;
  });
  /* a person's own requests and the conversation on each, readable from any device they sign in on */
  const tmsgs = d => (d.tmsgs = d.tmsgs || {});
  route('GET', '/tickets/mine', async ({ actor }) => { const d = db.read(), ts = ((d.desk || {}).v || {}).tickets || []; return { tickets: ts.filter(t => t.uid === actor.sub).slice(0, 20).map(t => ({ id: t.id, topic: t.topic, role: t.role, who: t.who, status: t.status, ts: t.ts, pri: t.pri, text: t.text, msgs: (tmsgs(d)[t.id] || []).slice(-60) })) }; });
  route('POST', '/tickets/:id/message', async ({ actor, params, body }) => {
    if (!isStr(body.text, 1, 2000)) throw bad('Write a message first.');
    const out = await db.tx(d => { const k = d.desk, t = k && k.v && (k.v.tickets || []).find(x => x.id === params.id); if (!t) throw notFound('No such request.');
      const adm = actor.role === 'admin'; if (!adm && t.uid !== actor.sub) throw forbid('This request is not yours.');
      const list = (tmsgs(d)[t.id] = tmsgs(d)[t.id] || []), m = { id: uid('TM', 4), ts: clock(), dir: adm ? 'out' : 'in', by: adm ? actor.email : actor.role, text: body.text }; list.push(m); if (list.length > 100) list.splice(0, list.length - 100);
      if (!adm) { t.status = 'open'; t.lastIn = m.ts; k.rev++; } audit(d, actor.email || actor.role, 'ticket:' + (adm ? 'reply' : 'followup'), t.id, body.text.slice(0, 80)); return { m, uid: t.uid, topic: t.topic }; });
    if (out.m.dir === 'out' && out.uid) pushTo({ userId: out.uid }, { title: 'Support replied', body: body.text.slice(0, 120), url: '/', tag: params.id }).catch(() => {});
    return { message: out.m };
  });
  /* a restaurant's own setup (profile, opening hours, team list, shift plan, open or busy) lives on the server, so it follows the login to any device.
     Bank details and balances are never part of it. Saves carry the revision they were based on; a stale save is refused. */
  const SHIFT_OK = ['off', 'am', 'pm', 'full'], DAYS7 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], cl = (v, n) => String(v == null ? '' : v).slice(0, n);
  const restOf = (actor, q) => { const rid = actor.role === 'restaurant' ? actor.pid : actor.role === 'admin' ? q.rest : null; if (!rid || !isStr(rid, 2, 40)) throw forbid('Only the restaurant, or an admin for it, can use this.'); return rid; };
  const cleanRest = v => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad('That is not a restaurant setup.'); const o = {};
    if (v.profile) o.profile = { name: cl(v.profile.name, 80), cuisine: cl(v.profile.cuisine, 80), addr: cl(v.profile.addr, 200), phone: cl(v.profile.phone, 30), desc: cl(v.profile.desc, 400) };
    if (v.hours) { o.hours = {}; for (const d of DAYS7) { const h = v.hours[d]; if (h) { if (!/^\d\d:\d\d$/.test(h.open) || !/^\d\d:\d\d$/.test(h.close)) throw bad('Opening hours are not valid.'); o.hours[d] = { on: !!h.on, open: h.open, close: h.close }; } } }
    if (Array.isArray(v.team)) { if (v.team.length > 60) throw bad('A team has up to 60 people.'); o.team = v.team.map(t => { if (!isStr(t.id, 1, 40) || !isStr(t.name, 1, 80)) throw bad('A team member is not valid.'); return { id: t.id, name: t.name, role: cl(t.role, 30), contact: cl(t.contact, 120), ...(t.remote ? { remote: true } : {}) }; }); }
    if (v.geo) { const g = v.geo, r = Number(g.radius); if (g.on && !GEO.gpsOk(Number(g.lat), Number(g.lng))) throw bad('Set the restaurant spot before turning the location check on.'); if (!(r >= 30 && r <= 1000)) throw bad('The allowed distance is between 30 m and 1 km.'); o.geo = { on: !!g.on, radius: r, ...(g.siteCode ? { siteCode: true } : {}), ...(g.badge ? { badge: true } : {}), ...(GEO.gpsOk(Number(g.lat), Number(g.lng)) ? { lat: +Number(g.lat).toFixed(5), lng: +Number(g.lng).toFixed(5) } : {}) }; }
    if (v.dine !== undefined) { const g = v.dine || {}, bad0 = DN.checkCfg(g); if (bad0) throw bad(bad0); const dc = DN.cfgOf(g); o.dine = { on: !!g.on, seats: dc.seats, stay: dc.stay, hold: dc.hold, maxParty: dc.maxParty, maxGroup: dc.maxGroup, tables: dc.tables, deposit: dc.deposit }; }
    if (v.lots !== undefined) { if (!Array.isArray(v.lots) || v.lots.length > 500) throw bad('Up to 500 ingredient batches.'); const ids = new Set(); o.lots = v.lots.map(l => { if (!l || !isStr(l.id, 1, 40) || ids.has(l.id) || !isStr(l.ingredient, 1, 60) || !isStr(l.lot, 1, 60)) throw bad('A batch needs an ingredient and a lot number.'); ids.add(l.id); for (const k of ['received', 'expiry']) if (l[k] && !/^\d{4}-\d{2}-\d{2}$/.test(l[k])) throw bad('Batch dates look like 2026-11-30.'); return { id: l.id, ingredient: cl(l.ingredient, 60), supplier: cl(l.supplier, 80), lot: cl(l.lot, 60), received: l.received || '', expiry: l.expiry || '', qty: l.qty == null || l.qty === '' ? null : Math.max(0, Number(l.qty) || 0), unit: cl(l.unit, 12), status: l.status === 'recalled' ? 'recalled' : 'ok', note: cl(l.note, 200), ...(l.recalledAt ? { recalledAt: Number(l.recalledAt) || 0 } : {}) }; }); }
    if (v.recipes !== undefined) { if (!v.recipes || typeof v.recipes !== 'object' || Array.isArray(v.recipes) || Object.keys(v.recipes).length > 300) throw bad('The ingredient lists are not valid.'); o.recipes = {}; for (const [k, list] of Object.entries(v.recipes)) { if (!Array.isArray(list) || list.length > 40) throw bad('A dish has up to 40 ingredients.'); o.recipes[cl(k, 60)] = list.map(x => cl(x, 60).trim()).filter(Boolean); } }
    if (v.roster) { if (typeof v.roster !== 'object' || Array.isArray(v.roster) || Object.keys(v.roster).length > 60) throw bad('The shift plan is not valid.'); o.roster = {}; for (const [id, days] of Object.entries(v.roster)) { if (!days || typeof days !== 'object') throw bad('The shift plan is not valid.'); o.roster[cl(id, 40)] = Object.fromEntries(Object.entries(days).filter(([d, sh]) => DAYS7.includes(d) && SHIFT_OK.includes(sh))); } }
    if (v.open != null) o.open = !!v.open; if (v.busy != null) o.busy = !!v.busy;
    return o; };
  const siteCodeAt = (rid, step) => String(crypto.createHmac('sha256', secret).update('site:' + rid + ':' + step).digest().readUInt32BE(0) % 1e6).padStart(6, '0');
  const siteCodeOk = (rid, code, now) => { const st = Math.floor(now / 60e3), c = String(code || '').trim(); return c.length === 6 && (c === siteCodeAt(rid, st) || c === siteCodeAt(rid, st - 1)); };
  const siteLimit = limiter(6, 60e3);
  route('GET', '/restaurant/sitecode', async ({ actor, req }) => { const rid = restOf(actor, Object.fromEntries(new URL(req.url, 'http://x').searchParams)), now = clock(); return { code: siteCodeAt(rid, Math.floor(now / 60e3)), expiresIn: 60 - Math.floor((now % 60e3) / 1e3) }; });
  route('GET', '/restaurant/state', async ({ actor, req }) => { const rid = restOf(actor, Object.fromEntries(new URL(req.url, 'http://x').searchParams)); const r = (db.read().restState || {})[rid]; return r ? { rev: r.rev, v: r.v } : { rev: 0, v: null }; });
  route('POST', '/restaurant/state', async ({ actor, body }) => db.tx(d => { const rid = restOf(actor, { rest: body.rest }); const v = cleanRest(body.v); d.restState = d.restState || {}; const cur = d.restState[rid] || { rev: 0, v: {} };
    if (body.base !== cur.rev) throw new HttpError(409, 'This restaurant was changed on another device. Reload and try again.', { rev: cur.rev });
    d.restState[rid] = { rev: cur.rev + 1, v: { ...cur.v, ...v }, ts: clock(), by: actor.email }; audit(d, actor.email, 'restaurant:state', rid, Object.keys(v).join(', ')); return { rev: cur.rev + 1 }; }));
  /* ---- food orders held on the server ---- */
  const announceOrder = o => pushTo({ role: 'restaurant' }, { title: 'New order ' + o.id, body: `${o.items.reduce((t, i) => t + i.q, 0)} items${o.snap.allergy ? ' · allergy: ' + o.snap.allergy.toLowerCase() : ''}`, url: '/', tag: o.id }).catch(() => {});
  route('GET', '/food/restaurants', async () => { const M = db.read().menus || {}; return { rules: db.read().platformRules || null, restaurants: Object.keys(M), meta: Object.fromEntries(Object.entries(M).filter(([, m]) => m.meta).map(([id, m]) => [id, m.meta])), menus: Object.fromEntries(Object.entries(M).map(([id, m]) => [id, m.dishes.filter(x => x.on).map(x => ({ id: x.id, name: x.name, price: x.price }))])) }; });
  /* Group orders: customers only. Friends join with the code from their own phone. */
  const grp = fn => async ctx => { if (ctx.actor.role !== 'customer') throw forbid('Group orders are for customers.'); let out; const notes = []; await db.tx(d => { const r = fn(d, ctx.actor, ctx); notes.push(...(r.notes || [])); out = r.g ? GRP.view(r.g, ctx.actor, d) : r; }); for (const n of notes) pushTo({ userId: n.userId }, { title: n.title, body: n.body, url: '/', tag: 'grp' }).catch(() => {}); return out; };
  route('POST', '/groups', grp((d, a, c) => GRP.create(d, a, c.body, clock())));
  route('GET', '/groups/mine', grp((d, a) => ({ groups: GRP.listMine(d, a, clock()) })));
  route('GET', '/groups/:code', grp((d, a, c) => GRP.get(d, a, c.params.code, clock())));
  route('POST', '/groups/:code/join', grp((d, a, c) => GRP.join(d, a, c.params.code, c.body, clock())));
  route('POST', '/groups/:code/lines', grp((d, a, c) => GRP.setLines(d, a, c.params.code, c.body, clock())));
  route('POST', '/groups/:code/split', grp((d, a, c) => GRP.setSplit(d, a, c.params.code, c.body, clock())));
  route('POST', '/groups/:code/ask', grp((d, a, c) => GRP.ask(d, a, c.params.code, c.body, clock())));
  route('POST', '/groups/:code/respond', grp((d, a, c) => GRP.respond(d, a, c.params.code, c.body, clock())));
  route('POST', '/groups/:code/decide', grp((d, a, c) => GRP.decide(d, a, c.params.code, c.body, clock())));
  route('POST', '/groups/:code/fund', async ctx => { await needPay(ctx.actor, ctx.req, ctx.body); return grp((d, a, c) => GRP.fund(d, a, c.params.code, c.body, clock()))(ctx); });
  route('POST', '/groups/:code/unfund', grp((d, a, c) => GRP.unfund(d, a, c.params.code, c.body, clock())));
  route('POST', '/groups/:code/leave', async ctx => { if (ctx.actor.role !== 'customer') throw forbid('Group orders are for customers.'); const notes = []; await db.tx(d => { notes.push(...GRP.leave(d, ctx.actor, ctx.params.code, clock()).notes); }); for (const n of notes) pushTo({ userId: n.userId }, { title: n.title, body: n.body, url: '/', tag: 'grp' }).catch(() => {}); return { ok: true }; });
  route('POST', '/groups/:code/cancel', grp((d, a, c) => GRP.cancel(d, a, c.params.code, clock())));
  route('GET', '/orders', async ({ actor }) => ({ orders: ORD.listFor(db.read(), actor, clock()) }));
  route('POST', '/pricing', async ({ actor, body }) => db.tx(d => { const r = ORD.setPricing(d, actor, body, clock()); audit(d, actor.email, 'pricing:published', actor.pid || 'admin', JSON.stringify(r).slice(0, 100)); return r; }));
  route('POST', '/menu', async ({ actor, body }) => db.tx(d => { const r = ORD.setMenu(d, actor, body, clock()); audit(d, actor.email, 'menu:published', actor.pid, `${r.dishes} dishes`); return r; }));
  route('GET', '/route', async ({ actor, req }) => { const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams), n = k => (q[k] === undefined || q[k] === '' ? NaN : +q[k]);
    const r = await RT.roadRoute({ lat: n('fromLat'), lng: n('fromLng') }, { lat: n('toLat'), lng: n('toLng') }); if (!r) throw bad('Give fromLat, fromLng, toLat and toLng as real coordinates.'); return r; });
  /* Voice calls inside an order. Customer, restaurant and the courier on the order can call each other while the order is live. No phone numbers are shown to anyone,
     nothing is recorded, and only the time and length of a call go in the order log. Audio goes straight between the two phones (WebRTC); the server only passes the set-up
     messages. Calls are held in memory and end by themselves. */
  const CALLS = new Map(), RING_MS = 45000, MAX_MS = 30 * 60000, PAIRS = ['courier:customer', 'courier:restaurant', 'customer:restaurant'];
  const partyOf = (o, actor) => (actor.role === 'customer' && actor.sub === o.custId ? 'customer' : actor.role === 'restaurant' && actor.pid === o.rest ? 'restaurant' : actor.role === 'courier' && o.courier && o.courier.id === actor.sub ? 'courier' : null);
  const liveOrder = (o, now) => o && o.status !== 'unpaid' && (!['delivered', 'cancelled', 'declined', 'failed'].includes(o.status) || now - (o.tDone || o.tCancel || o.t0 || 0) < 30 * 60000);
  const callView = (c, me) => ({ id: c.id, order: c.order, from: c.from, to: c.to, state: c.state, mine: me, incoming: me === c.to, startedAt: c.startedAt, answeredAt: c.answeredAt || null, endedAt: c.endedAt || null, reason: c.reason || null, ...(me === c.to && c.state === 'ringing' ? { offer: c.offer } : {}), ...(me === c.from && c.answer ? { answer: c.answer } : {}), ice: me === c.from ? c.iceTo : c.iceFrom });
  const endCall = (c, reason, who) => { if (c.state === 'ended') return; const now = clock(); c.state = 'ended'; c.endedAt = now; c.reason = reason; const len = c.answeredAt ? Math.round((now - c.answeredAt) / 1000) : 0;
    db.tx(d => { const o = d.orders.find(x => x.id === c.order); if (o) { o.log = o.log || []; o.log.push({ ts: now, what: `voice call ${c.from} to ${c.to}: ${c.answeredAt ? 'lasted ' + len + ' s' : reason === 'declined' ? 'declined' : 'not answered'}`, by: who || 'system' }); } }); };
  const callSweep = () => { const now = clock(); for (const c of CALLS.values()) { if (c.state === 'ringing' && now - c.startedAt > RING_MS) endCall(c, 'missed'); else if (c.state === 'active' && now - c.answeredAt > MAX_MS) endCall(c, 'time limit'); } for (const [k, c] of CALLS) if (c.state === 'ended' && now - c.endedAt > 60000) CALLS.delete(k); };
  /* Admin check of the two outside services: is routing set and answering, and does the call config hold a relay that can be reached. Reports what it saw; it cannot prove a call works on a phone. */
  route('GET', '/admin/services-check', async ({ actor, ip }) => { adminOnly(actor);
    const out = { routing: { configured: !!process.env.ROUTING_URL }, calls: {} };
    if (out.routing.configured) { const r = await RT.roadRoute({ lat: 6.4281, lng: 3.4219 }, { lat: 6.5244, lng: 3.3792 }, { timeoutMs: 4000 }); out.routing.source = r && r.source; out.routing.answering = !!r && r.source === 'road'; out.routing.note = out.routing.answering ? 'The routing service answered with a road route.' : 'ROUTING_URL is set but the service did not answer; couriers see labelled estimates.'; } else out.routing.note = 'ROUTING_URL is not set; couriers see labelled estimates.';
    let ice = [{ urls: 'stun:stun.l.google.com:19302' }]; try { if (process.env.ICE_SERVERS) ice = JSON.parse(process.env.ICE_SERVERS); } catch (e) { out.calls.error = 'ICE_SERVERS is not valid JSON.'; }
    const urls = ice.flatMap(x => [].concat(x.urls || [])), turn = urls.filter(u => /^turns?:/i.test(u)); out.calls.stun = urls.filter(u => /^stuns?:/i.test(u)).length; out.calls.turn = turn.length; out.calls.reachable = [];
    for (const u of turn.slice(0, 4)) { const m = /^turns?:([^:?]+)(?::(\d+))?/i.exec(u); if (!m) { out.calls.reachable.push({ url: u, ok: false }); continue; } const ok = await new Promise(res => { const so = net.connect({ host: m[1], port: +(m[2] || 3478), timeout: 3000 }); so.on('connect', () => { so.destroy(); res(true); }); so.on('timeout', () => { so.destroy(); res(false); }); so.on('error', () => res(false)); }); out.calls.reachable.push({ url: u.replace(/\/\/.*@/, ''), ok }); }
    out.calls.note = !turn.length ? 'No TURN relay is set. Calls work on most Wi-Fi but often fail between phones on mobile data.' : out.calls.reachable.every(x => x.ok) ? 'The relay port answers (this does not test credentials or a real call).' : 'A relay is listed but its port did not answer.'; 
    /* Database, payments, push and the app address: what this server can see about itself. Reports what it saw, nothing more. */
    const t0 = Date.now(); let dbs = { kind: db.kind || 'file' }; try { if (db.status) { const st = await db.status(); dbs = { ...st, pingMs: Date.now() - t0 }; } } catch (e) { dbs.error = e.message; }
    dbs.keepAlive = app_ka && app_ka.status ? app_ka.status() : { on: false };
    dbs.durable = dbs.kind === 'postgres'; dbs.note = dbs.error ? 'The database did not answer: ' + dbs.error : dbs.durable ? 'Data is saved in Postgres and survives restarts and sleeping.' : 'Data is saved in a file on this server. A free host that sleeps can lose it. Set DATABASE_URL.'; out.database = dbs;
    const pay = { provider: provider.name || 'mock' }; if (provider.ping) { try { Object.assign(pay, await provider.ping()); } catch (e) { pay.ok = false; pay.error = e.message; } } else { pay.ok = true; pay.mode = 'mock'; pay.warning = 'MOCK PAYMENTS: wallets can be topped up for free. Never use for real customers.'; }
    const base = process.env.RENDER_EXTERNAL_URL || process.env.FV_PUBLIC_URL || ''; pay.webhook = (base || 'https://<your-server>') + '/webhooks/paystack';
    pay.note = pay.mode === 'mock' ? 'Built-in mock payments. No real money moves.' : pay.ok ? `Paystack accepted the ${pay.mode} key. Put ${pay.webhook} in Paystack as the webhook address.` : 'Paystack refused the key or could not be reached: ' + (pay.error || ''); out.payments = pay;
    let vk = null; try { vk = await vapidKeys(); } catch (e) { /* */ } out.push = { configured: !!(vk && vk.publicKey), fromEnv: !!(process.env.FV_VAPID_PUBLIC && process.env.FV_VAPID_PRIVATE), note: vk ? 'Push keys exist. A real phone must still subscribe and receive a test push.' : 'No push keys.' };
    out.backups = offsiteStatus();
    out.app = { seenAs: ip, rateLimitPerMin: rateLimit || 0, trustProxy, corsOrigin: corsOrigin || '', note: corsOrigin ? 'Only ' + corsOrigin + ' may call this server from a browser.' : 'FV_CORS is empty: browsers on other addresses are blocked.' };
    return out; });
  route('GET', '/calls/config', async () => ({ iceServers: process.env.ICE_SERVERS ? JSON.parse(process.env.ICE_SERVERS) : [{ urls: 'stun:stun.l.google.com:19302' }] }));
  route('POST', '/orders/:id/call', async ({ actor, params, body }) => { callSweep(); const d = db.read(), o = d.orders.find(x => x.id === params.id), me = o && partyOf(o, actor); if (!me) throw notFound('Order not found.');
    if (!['customer', 'restaurant', 'courier'].includes(body.to) || body.to === me || !PAIRS.includes([me, body.to].sort().join(':'))) throw bad('You can call the customer, the restaurant or the courier on this order.');
    if (!liveOrder(o, clock())) throw conflict('This order is finished, so calls are closed.'); if (body.to === 'courier' && !o.courier) throw conflict('No courier has taken this order yet.');
    if (!isStr(body.offer, 20, 20000)) throw bad('A call needs a connection offer.');
    for (const c of CALLS.values()) if (c.order === o.id && c.state !== 'ended') throw conflict('There is already a call on this order.');
    const hour = [...CALLS.values()].filter(c => c.order === o.id && c.from === me && clock() - c.startedAt < 3600e3).length; if (hour >= 6) throw conflict('Too many calls on this order in the last hour. Send a message instead.');
    const c = { id: 'CL-' + uid('', 6), order: o.id, from: me, to: body.to, fromSub: actor.sub, state: 'ringing', offer: body.offer, answer: null, iceFrom: [], iceTo: [], startedAt: clock() }; CALLS.set(c.id, c);
    db.tx(dd => { const oo = dd.orders.find(x => x.id === o.id); oo.log = oo.log || []; oo.log.push({ ts: clock(), what: `voice call from ${me} to ${body.to} started`, by: actor.role }); });
    return { call: callView(c, me) }; });
  const myCalls = actor => { const d = db.read(), out = []; for (const c of CALLS.values()) { const o = d.orders.find(x => x.id === c.order); if (!o) continue; const me = partyOf(o, actor); if (me && (me === c.from || me === c.to) && (me !== c.from || c.fromSub === actor.sub)) out.push(callView(c, me)); } return out; };
  route('GET', '/calls/mine', async ({ actor }) => { callSweep(); return { calls: myCalls(actor).filter(c => c.state !== 'ended' || clock() - c.endedAt < 20000) }; });
  const callOf = (actor, id) => { callSweep(); const c = CALLS.get(id), o = c && db.read().orders.find(x => x.id === c.order), me = o && partyOf(o, actor); if (!me || !(me === c.from || me === c.to)) throw notFound('Call not found.'); return [c, me]; };
  route('POST', '/calls/:id/answer', async ({ actor, params, body }) => { const [c, me] = callOf(actor, params.id); if (me !== c.to) throw forbid('Only the person being called can answer.'); if (c.state !== 'ringing') throw conflict('That call is no longer ringing.'); if (!isStr(body.answer, 20, 20000)) throw bad('An answer is needed.'); c.answer = body.answer; c.state = 'active'; c.answeredAt = clock(); return { call: callView(c, me) }; });
  route('POST', '/calls/:id/ice', async ({ actor, params, body }) => { const [c, me] = callOf(actor, params.id); if (c.state === 'ended') throw conflict('The call has ended.'); if (!isStr(body.candidate, 2, 2000)) throw bad('Bad candidate.'); const list = me === c.from ? c.iceFrom : c.iceTo; if (list.length < 60) list.push(body.candidate); return { ok: true }; });
  route('POST', '/calls/:id/end', async ({ actor, params, body }) => { const [c, me] = callOf(actor, params.id); const reason = c.state === 'ringing' ? (me === c.to ? 'declined' : 'cancelled') : 'hangup'; endCall(c, reason, actor.role); return { call: callView(c, me) }; });
  /* Customer wallet */
  route('GET', '/me/wallet', async ({ actor }) => { if (actor.role !== 'customer') throw forbid('Customers only.'); const d = db.read(), w = (d.wallets || {})[actor.sub] || { balance: 0, tx: [] }; return { balance: w.balance, tx: w.tx.slice(0, 100), pickupCredit: WL.pickupCreditOf(d), termsAccepted: !!w.termsAt, frozen: !!w.frozen, limits: WL.limitsOf(d) }; });
  route('POST', '/me/wallet/terms', async ({ actor }) => { if (actor.role !== 'customer') throw forbid('Customers only.'); return db.tx(d => { const w = WL.acceptTerms(d, actor.sub, clock()); audit(d, actor.email, 'wallet:terms', actor.sub, ''); return { termsAt: w.termsAt }; }); });
  route('POST', '/admin/wallet-limits', async ({ actor, body }) => { adminOnly(actor); const n = k => (body[k] == null || body[k] === '' ? null : +body[k]); const L = { maxBalance: n('maxBalance'), maxTopup: n('maxTopup'), dailyTopup: n('dailyTopup') };
    for (const v of Object.values(L)) if (v != null && !(Number.isInteger(v) && v >= 500 && v <= 1e9)) throw bad('Limits are whole naira, at least 500, or blank for no limit.');
    return db.tx(d => { needPerm(d, actor, '*'); d.config = { ...(d.config || {}), walletLimits: L }; audit(d, actor.email, 'config', 'walletLimits', JSON.stringify(L)); return { limits: L }; }); });
  route('POST', '/admin/wallets/:sub/freeze', async ({ actor, params, body }) => { adminOnly(actor); if (!isStr(body.reason, 8, 300) && body.on !== false) throw bad('Say why (at least 8 characters).');
    return db.tx(d => { needPerm(d, actor, '*'); const w = WL.walletOf(d, params.sub); w.frozen = body.on === false ? null : { why: body.reason, by: actor.email, at: clock() }; audit(d, actor.email, body.on === false ? 'wallet:unfreeze' : 'wallet:freeze', params.sub, body.reason || ''); return { frozen: !!w.frozen }; }); });
  route('POST', '/me/wallet/topup', async ({ actor, body, req }) => { if (actor.role !== 'customer') throw forbid('Customers only.'); await needPay(actor, req, body); if (!isMoney(body.amount, 500, 500000)) throw bad('Add between ₦500 and ₦500,000.');
    await db.tx(d => WL.checkTopup(d, actor.sub, body.amount, clock()));
    const reference = 'WT-' + uid('', 8); await db.tx(d => { (d.topups = d.topups || {})[reference] = { sub: actor.sub, amount: body.amount, status: 'pending', ts: clock() }; });
    const init = await provider.initialize({ reference, amount: body.amount, email: actor.email, callbackUrl: body.callbackUrl }); if (init.paid) await confirmReference(reference);
    const d = db.read(), w = (d.wallets || {})[actor.sub] || { balance: 0 }; return { reference, url: init.url || null, paid: !!init.paid, balance: w.balance }; });
  route('POST', '/admin/pickup-credit', async ({ actor, body }) => { adminOnly(actor); if (!isInt(body.amount, 0, 5000)) throw bad('0 to 5,000.');
    return db.tx(d => { needPerm(d, actor, '*'); d.config = { ...(d.config || {}), pickupCredit: body.amount }; audit(d, actor.email, 'config', 'pickupCredit', String(body.amount)); return { pickupCredit: body.amount }; }); });
  /* Courier bonus rules: any signed-in courier, fleet or admin can read them; only a full admin changes them, and the change is audited. */
  route('GET', '/courier-pay', async ({ actor }) => { if (!['courier', 'fleet', 'admin'].includes(actor.role)) throw forbid('Not for this account.'); return { pay: CP.payOf((db.read().config || {}).courierPay) }; });
  /* Loyalty points: the admin sets the scheme (off until switched on); a customer's points come from their delivered orders; redeeming credits their wallet. */
  const loyState = (d, sub, now) => { const cfg = LY.cfgOf(d.config && d.config.loyalty), os = (d.orders || []).filter(o => o.custId === sub), red = ((d.loyalty || {})[sub] || []), used = red.reduce((t, x) => t + x.pts, 0), e = LY.earned(cfg, os, now), bal = LY.balance(cfg, os, used, now); return { cfg, bal, e, red, tier: LY.tierOf(cfg, e.lifetime) }; };
  route('GET', '/me/loyalty', async ({ actor }) => { if (actor.role !== 'customer') throw forbid('Customers only.'); const d = db.read(), st = loyState(d, actor.sub, clock()); return { on: st.cfg.on, balance: st.bal, lifetime: st.e.lifetime, expiringSoon: st.e.soon, tier: st.tier, cfg: st.cfg, redeemed: st.red.slice(0, 20) }; });
  route('POST', '/me/loyalty/redeem', async ({ actor, body }) => { if (actor.role !== 'customer') throw forbid('Customers only.');
    return db.tx(d => { const now = clock(), st = loyState(d, actor.sub, now), pts = Number(body.points), why = LY.redeemCheck(st.cfg, st.bal, pts); if (why) throw bad(why); if (WL.frozen(d, actor.sub)) throw conflict('This wallet is frozen. Contact support.');
      const value = LY.valueOf(st.cfg, pts), id = uid('LY'); d.loyalty = d.loyalty || {}; (d.loyalty[actor.sub] = d.loyalty[actor.sub] || []).unshift({ id, at: now, pts, value }); WL.credit(d, actor.sub, 'loyalty', value, id, 'Loyalty points redeemed (' + pts + ')', now); audit(d, actor.email, 'loyalty.redeem', actor.sub, pts + ' points = ' + value);
      return { ok: true, id, value, balance: LY.balance(st.cfg, (d.orders || []).filter(o => o.custId === actor.sub), st.red.reduce((t, x) => t + x.pts, 0) + pts, now) }; }); });
  route('POST', '/admin/loyalty', async ({ actor, body }) => { adminOnly(actor); const c = { on: !!body.on, earnPer: Number(body.earnPer), redeemValue: Number(body.redeemValue), minRedeem: Number(body.minRedeem), expiryDays: Number(body.expiryDays), tiers: Array.isArray(body.tiers) ? body.tiers.map(x => [String(x[0] || '').trim(), Number(x[1])]) : null }, e = LY.checkCfg(c); if (e.length) throw bad(e[0]); if (!isStr(body.why, 8, 200)) throw bad('Say why (at least 8 characters).');
    return db.tx(d => { needPerm(d, actor, '*'); d.config = { ...(d.config || {}), loyalty: c }; audit(d, actor.email, 'config', 'loyalty', JSON.stringify(c).slice(0, 180) + ' · ' + body.why); return { loyalty: c }; }); });
  route('GET', '/admin/loyalty', async ({ actor }) => { adminOnly(actor); const d = db.read(), now = clock(), out = {}; for (const u of d.users.filter(x => x.role === 'customer')) { const st = loyState(d, u.id, now); out[u.id] = { name: u.name, balance: st.bal, lifetime: st.e.lifetime, tier: st.tier.name }; } return { cfg: LY.cfgOf(d.config && d.config.loyalty), customers: out }; });
  /* Merging two accounts of the same customer: one admin proposes with a reason, a different admin approves. The old account is closed and everything moves to the one kept. */
  const custInfo = (d, u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone || '', orders: (d.orders || []).filter(o => o.custId === u.id).length, wallet: ((d.wallets || {})[u.id] || {}).balance || 0, mergedInto: u.mergedInto || null, disabled: !!u.disabled });
  route('GET', '/admin/duplicates', async ({ actor }) => { adminOnly(actor); const d = db.read(), cs = d.users.filter(u => u.role === 'customer' && !u.mergedInto).map(u => custInfo(d, u)); return { groups: DP.groups(cs), merges: (d.merges || []).slice(0, 50) }; });
  route('POST', '/admin/merges', async ({ actor, body }) => { adminOnly(actor);
    return db.tx(d => { needPerm(d, actor, 'resolve'); const a = d.users.find(u => u.id === body.primary && u.role === 'customer'), b = d.users.find(u => u.id === body.secondary && u.role === 'customer'), e = DP.mergeCheck(a, b, d.merges || []); if (e) throw conflict(e); if (!isStr(body.reason, 8, 300)) throw bad('Say why these are the same person (at least 8 characters).');
      const m = { id: uid('MG'), primary: a.id, secondary: b.id, names: [a.name, b.name], reason: body.reason.trim(), by: actor.email, at: clock(), status: 'pending' }; (d.merges = d.merges || []).unshift(m); audit(d, actor.email, 'merge.propose', a.id + ' <- ' + b.id, m.reason); return { merge: m }; }); });
  route('POST', '/admin/merges/:id/reject', async ({ actor, params, body }) => { adminOnly(actor);
    return db.tx(d => { needPerm(d, actor, 'resolve'); const m = (d.merges || []).find(x => x.id === params.id); if (!m || m.status !== 'pending') throw notFound('No waiting merge with that ID.'); if (!isStr(body.why, 4, 200)) throw bad('Say why.'); m.status = 'rejected'; m.decidedBy = actor.email; m.decidedAt = clock(); m.why = body.why.trim(); audit(d, actor.email, 'merge.reject', m.id, m.why); return { merge: m }; }); });
  route('POST', '/admin/merges/:id/approve', async ({ actor, params }) => { adminOnly(actor);
    return db.tx(d => { needPerm(d, actor, '*'); const m = (d.merges || []).find(x => x.id === params.id); if (!m || m.status !== 'pending') throw notFound('No waiting merge with that ID.'); if (m.by === actor.email) throw forbid('A different admin must approve a merge you proposed.');
      const a = d.users.find(u => u.id === m.primary), b = d.users.find(u => u.id === m.secondary), e = DP.mergeCheck(a, b, []); if (e) throw conflict(e); const now = clock();
      if ((d.orders || []).some(o => o.custId === b.id && !['delivered', 'cancelled', 'declined', 'expired', 'rejected', 'unpaid'].includes(o.status))) throw conflict('The account being closed has an order in progress. Merge after it finishes.');
      if (WL.frozen(d, a.id) || WL.frozen(d, b.id)) throw conflict('A wallet is frozen. Resolve that first.');
      let moved = 0; for (const o of d.orders || []) if (o.custId === b.id) { o.custId = a.id; o.mergedFrom = b.id; moved++; } for (const c of d.contracts || []) if (c.custId === b.id) c.custId = a.id;
      const bal = WL.walletOf(d, b.id).balance; if (bal > 0) { WL.debit(d, b.id, bal, m.id, 'Moved to your other account', now); WL.credit(d, a.id, 'merge', bal, m.id, 'Balance from a merged account', now); }
      if ((d.loyalty || {})[b.id]) { d.loyalty[a.id] = [...(d.loyalty[a.id] || []), ...d.loyalty[b.id]]; delete d.loyalty[b.id]; }
      b.disabled = true; b.mergedInto = a.id; m.status = 'done'; m.decidedBy = actor.email; m.decidedAt = now; m.moved = { orders: moved, wallet: bal }; audit(d, actor.email, 'merge.approve', m.id, a.id + ' <- ' + b.id + ' · ' + moved + ' orders, ' + bal + ' wallet'); return { merge: m }; }); });
  /* Places for dispatch, shared by every admin. Checked for shape and size; names are text only. */
  /* Automatic offers: the settings an admin controls, and a live view of every job being offered. */
  route('GET', '/admin/dispatch', async ({ actor }) => { adminOnly(actor); const d = db.read(), now = clock(), c = ORD.dispatchCfg(d);
    const board = (d.orders || []).filter(o => o.offer && (['offering', 'pool', 'escalated'].includes(o.offer.state) || (o.offer.state === 'taken' && now - (o.offer.takenAt || 0) < 3600e3))).slice(-40).map(o => ({ id: o.id, rest: o.rest, status: o.status, state: o.offer.state, to: o.offer.to, until: o.offer.until, n: o.offer.n, tried: o.offer.tried || [], takenBy: o.offer.takenBy || null, byAdmin: !!o.offer.byAdmin, courier: o.courier ? o.courier.name : null }));
    return { cfg: c, board, response: AD.responseRates(d.orders) }; });
  route('POST', '/admin/dispatch', async ({ actor, body }) => { adminOnly(actor); const r = AD.checkCfg(body.cfg); if (r.error) throw bad(r.error);
    return db.tx(d => { if (!hasPerm(d, actor, '*') && !hasPerm(d, actor, 'dispatch')) throw forbid('Your admin role cannot change dispatch settings.'); d.config = d.config || {}; d.config.dispatch = r.cfg; audit(d, actor.email, 'dispatch:settings', 'auto-offer', (r.cfg.on ? 'on' : 'off') + ', ' + r.cfg.secs + 's, ' + r.cfg.maxOffers + ' riders'); return { cfg: r.cfg }; }); });
  route('POST', '/admin/vehicle-limits', async ({ actor, body }) => { adminOnly(actor); const r = VH.checkLimits(body.limits); if (r.error) throw bad(r.error);
    return db.tx(d => { if (!hasPerm(d, actor, '*') && !hasPerm(d, actor, 'dispatch')) throw forbid('Your admin role cannot change vehicle limits.'); d.config = d.config || {}; d.config.vehLimits = r.limits; audit(d, actor.email, 'vehicle:limits', 'size limits', JSON.stringify(r.limits)); return { limits: r.limits }; }); });
  /* Reserved courier shifts (busy hours): FoodVerse opens slots, couriers book them, and the lock is enforced on claim and going offline. */
  const shAdmin = (d, actor) => { adminOnly(actor); if (!hasPerm(d, actor, '*') && !hasPerm(d, actor, 'dispatch')) throw forbid('Your admin role cannot change reserved shifts.'); };
  route('GET', '/admin/rshifts', async ({ actor }) => { adminOnly(actor); return RS.adminView(db.read(), clock()); });
  route('POST', '/admin/rshifts/cfg', async ({ actor, body }) => db.tx(d => { shAdmin(d, actor); const c = RS.setCfg(d, body.cfg, actor.email, clock()); audit(d, actor.email, 'shifts:settings', 'reserved shifts', c.on ? 'on' : 'off'); return { cfg: c }; }));
  route('POST', '/admin/rshifts/slots', async ({ actor, body }) => db.tx(d => { shAdmin(d, actor); const sl = RS.addSlot(d, body, actor.email, clock()); audit(d, actor.email, 'shifts:add', sl.area, sl.day + ' ' + sl.from + '-' + sl.to); return { slot: sl }; }));
  route('POST', '/admin/rshifts/slots/:id/open', async ({ actor, params, body }) => db.tx(d => { shAdmin(d, actor); const sl = RS.setOpen(d, params.id, body.open); audit(d, actor.email, 'shifts:open', sl.area, sl.open ? 'opened' : 'closed'); return { slot: sl }; }));
  route('POST', '/admin/rshifts/slots/:id/remove', async ({ actor, params }) => db.tx(d => { shAdmin(d, actor); RS.removeSlot(d, params.id); audit(d, actor.email, 'shifts:remove', params.id, ''); return { ok: true }; }));
  route('POST', '/admin/rshifts/book/:id/release', async ({ actor, params, body }) => { let tell; const r = await db.tx(d => { shAdmin(d, actor); tell = RS.release(d, params.id, body.reason, actor.email, clock()); audit(d, actor.email, 'shifts:release', params.id, body.reason); return { ok: true }; }); pushTo({ userId: tell.user }, { title: tell.title, body: tell.body, url: '/', tag: 'shift' }).catch(() => {}); return r; });
  const courierOnly = a => { if (a.role !== 'courier') throw forbid('Only couriers book reserved shifts.'); };
  route('GET', '/courier/rshifts', async ({ actor }) => { courierOnly(actor); const d = db.read(); return RS.courierView(d, (d.users || []).find(x => x.id === actor.sub) || {}, clock()); });
  route('POST', '/courier/rshifts/book', async ({ actor, body }) => { courierOnly(actor); return db.tx(d => ({ booking: RS.book(d, (d.users || []).find(x => x.id === actor.sub) || {}, String(body.slot || ''), clock()) })); });
  route('POST', '/courier/rshifts/:id/cancel', async ({ actor, params }) => { courierOnly(actor); return db.tx(d => RS.cancel(d, (d.users || []).find(x => x.id === actor.sub) || {}, params.id, clock())); });
  route('POST', '/courier/rshifts/:id/arrive', async ({ actor, params }) => { courierOnly(actor); return db.tx(d => ({ booking: RS.arrive(d, (d.users || []).find(x => x.id === actor.sub) || {}, params.id, clock()) })); });
  /* watching during a shift: the phone sends readings; the server keeps them, judges them, and sends the fixed messages */
  const meU = (d, actor) => (d.users || []).find(x => x.id === actor.sub);
  route('POST', '/courier/rshifts/track', async ({ actor, body }) => { courierOnly(actor); return db.tx(d => (body && body.denied ? RS.denied(d, meU(d, actor), String(body.denied), clock()) : RS.point(d, meU(d, actor), { lat: Number(body.lat), lng: Number(body.lng), acc: body.acc == null ? undefined : Number(body.acc) }, clock()))); });
  route('GET', '/courier/rshifts/track', async ({ actor }) => { courierOnly(actor); const d = db.read(); return { track: RS.trackMine(d, meU(d, actor), clock()) }; });
  route('GET', '/admin/rshifts/track', async ({ actor }) => { adminOnly(actor); return RS.trackBoard(db.read(), clock()); });
  route('POST', '/admin/rshifts/track/cfg', async ({ actor, body }) => db.tx(d => { shAdmin(d, actor); const c = RS.setTrackCfg(d, body.cfg, actor.email, clock()); audit(d, actor.email, 'shifts.track', 'courier watching', (c.on ? 'on' : 'off') + ', no signal ' + c.noSignalMin + ' min, not moving ' + c.idleMin + ' min'); return { cfg: c }; }));
  route('POST', '/admin/rshifts/track/:id/remind', async ({ actor, params }) => { let tell; const r = await db.tx(d => { shAdmin(d, actor); const x = RS.remind(d, params.id, actor.email, clock()); tell = x.tell; audit(d, actor.email, 'shifts.track.remind', params.id, x.title); return { ok: true, title: x.title }; }); if (tell) pushTo({ userId: tell.user }, { title: tell.title, body: tell.body, url: '/', tag: 'shift' }).catch(() => {}); return r; });
  route('GET', '/admin/zones', async ({ actor }) => { adminOnly(actor); const d = db.read(); return { zones: (d.config && d.config.zones) || null }; });
  route('POST', '/admin/zones', async ({ actor, body }) => { adminOnly(actor); const z = body.zones; const ok = z && Array.isArray(z.levels) && z.levels.length >= 1 && z.levels.length <= 6 && z.levels.every(l => isStr(l, 2, 20)) && Array.isArray(z.places) && z.places.length <= 300 && z.places.every(p => p && isStr(p.id, 2, 12) && isStr(p.name, 2, 40) && Number.isInteger(p.level) && p.level >= 0 && p.level < z.levels.length && (p.parent == null || z.places.some(q => q.id === p.parent && q.level === p.level - 1))) && z.rest && typeof z.rest === 'object' && z.rider && typeof z.rider === 'object' && Object.keys(z.rest).length <= 500 && Object.keys(z.rider).length <= 2000 && Object.values({ ...z.rest, ...z.rider }).every(v => z.places.some(p => p.id === v));
    if (!ok) throw bad('The places are not valid.');
    return db.tx(d => { if (!hasPerm(d, actor, '*') && !hasPerm(d, actor, 'resolve') && !hasPerm(d, actor, 'orders')) throw forbid('Your admin role is not allowed to do this.'); if (!hasPerm(d, actor, '*')) { const cur = (d.config && d.config.zones) || null; if (!cur || JSON.stringify(cur.levels) !== JSON.stringify(z.levels) || JSON.stringify(cur.places.map(p => [p.id, p.name, p.level, p.parent || null])) !== JSON.stringify(z.places.map(p => [p.id, p.name, p.level, p.parent || null]))) throw forbid('Only a full admin can change the places. You can place riders and restaurants.'); }
      const keep = { levels: z.levels, places: z.places.map(p => ({ id: p.id, name: p.name, level: p.level, parent: p.parent || null })), rest: z.rest, rider: z.rider, n: Number(z.n) || z.places.length }; d.config = { ...(d.config || {}), zones: keep }; audit(d, actor.email, 'config', 'zones', z.places.length + ' places, ' + z.levels.length + ' levels'); return { ok: true }; }); });
  /* The courier rate card: anyone signed in can read the current card (it decides what a customer is charged and what a courier is quoted); only an admin changes it, and a change is a new numbered version for new jobs. */
  const geoOf = g => g && Number.isFinite(Number(g.lat)) && Number.isFinite(Number(g.lng)) && Math.abs(g.lat) <= 90 && Math.abs(g.lng) <= 180 ? { lat: +Number(g.lat).toFixed(5), lng: +Number(g.lng).toFixed(5) } : null;
  /* A chef saves the kitchen's map point once. The server then works out every booking's distance itself, so a customer cannot shorten it. */
  /* The chef's availability: working weekdays, blocked dates and the most orders they take in a day. Dropping an accepted order is recorded as a penalty. */
  route('POST', '/chef/availability', async ({ actor, body }) => { if (actor.role !== 'chef' || !actor.pid) throw forbid('Chefs only.'); const b = body || {};
    const days = Array.isArray(b.days) ? [...new Set(b.days.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))] : null, blocked = Array.isArray(b.blocked) ? [...new Set(b.blocked.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(String(x))).map(String))].slice(0, 400) : [], cap = Math.min(50, Math.max(1, Math.round(Number(b.maxPerDay)) || 3)), hrs = b.hours && /^\d{2}:\d{2}$/.test(b.hours.from || '') && /^\d{2}:\d{2}$/.test(b.hours.to || '') && b.hours.from < b.hours.to ? { from: b.hours.from, to: b.hours.to } : null;
    await db.tx(d => { d.chefAvail = d.chefAvail || {}; d.chefAvail[actor.pid] = { days, blocked, maxPerDay: cap, hours: hrs, ts: clock() }; audit(d, actor.email || actor.role, 'chef:availability', actor.pid, 'cap ' + cap + ', ' + blocked.length + ' blocked'); }); return { ok: true, days, blocked, maxPerDay: cap }; });
  /* A chef's public listing: who they are and what they charge. Customers can only book a chef whose rates are set. */
  route('POST', '/chef/cover', async ({ actor, body }) => { if (actor.role !== 'chef' || !actor.pid) throw forbid('Chefs only.'); const on = (body || {}).on === true; await db.tx(d => { const set = new Set(d.coverPool || []); on ? set.add(actor.pid) : set.delete(actor.pid); d.coverPool = [...set]; }); return { ok: true, on }; });
  route('GET', '/catalog/cover', async () => ({ pool: db.read().coverPool || [] }));
  route('POST', '/chef/listing', async ({ actor, body }) => { if (actor.role !== 'chef' || !actor.pid) throw forbid('Chefs only.'); const b = body || {}, p = Math.round(+b.portion), h = Math.round(+b.hour), t = b.travel == null ? null : Math.round(+b.travel);
    if (!(p >= 500 && p <= 100000) || !(h >= 1000 && h <= 500000) || (t != null && !(t >= 0 && t <= 50000))) throw bad('Those rates are outside the allowed range.');
    const L = { name: String(b.name || '').slice(0, 80) || undefined, tagline: String(b.tagline || '').slice(0, 120) || undefined, area: String(b.area || '').slice(0, 60) || undefined, cuisine: Array.isArray(b.cuisine) ? b.cuisine.map(x => String(x).slice(0, 40)).slice(0, 6) : undefined, modes: Array.isArray(b.modes) ? b.modes.filter(x => ['online', 'onsite'].includes(x)) : undefined, days: Array.isArray(b.days) ? b.days.map(Number).filter(n => n >= 0 && n <= 6) : undefined, rate: { portion: p, hour: h }, ...(t != null ? { travel: t } : {}) };
    Object.keys(L).forEach(k => L[k] === undefined && delete L[k]);
    await db.tx(d => { d.chefListings = d.chefListings || {}; d.chefListings[actor.pid] = { ...(d.chefListings[actor.pid] || {}), ...L }; K.setChefListings(d.chefListings); audit(d, actor.email || actor.role, 'chef:listing', actor.pid, 'portion ' + p + ', hour ' + h); }); return { ok: true }; });
  route('GET', '/catalog/chef-listings', async () => { const d = db.read(); return Object.entries(d.chefListings || {}).map(([id, l]) => ({ id, ...l })); });
  route('GET', '/chef/availability', async ({ actor }) => { if (actor.role !== 'chef' || !actor.pid) throw forbid('Chefs only.'); const d = db.read(); return { availability: (d.chefAvail || {})[actor.pid] || null, penalties: (d.chefPenalties || []).filter(x => x.chefId === actor.pid) }; });
  route('POST', '/chef/kitchen-location', async ({ actor, body }) => { if (actor.role !== 'chef' || !actor.pid) throw forbid('Chefs only.'); const g = geoOf(body); if (!g) throw bad('Send the kitchen map point.');
    await db.tx(d => { d.kitchens = d.kitchens || {}; d.kitchens[actor.pid] = { ...g, where: String(body.where || '').slice(0, 160), name: String(body.name || 'Chef kitchen').slice(0, 60), ts: clock() }; audit(d, actor.email || actor.role, 'kitchen:location', actor.pid, g.lat + ',' + g.lng); }); return { ok: true, ...g }; });
  /* A chef sets what each dish adds to (or takes off) the per-portion price. The server prices every booking from these. */
  route('POST', '/chef/dish-rates', async ({ actor, body }) => { if (actor.role !== 'chef' || !actor.pid) throw forbid('Chefs only.'); const src = body && body.rates && typeof body.rates === 'object' && !Array.isArray(body.rates) ? body.rates : null; if (!src) throw bad('Send the dish prices.');
    const names = Object.keys(src); if (names.length > 60) throw bad('Up to 60 dishes can carry a price.'); const rates = {}; for (const n of names) { const k = String(n).trim().slice(0, 60), v = Number(src[n]); if (!k) continue; if (!Number.isFinite(v) || v < -50000 || v > 50000) throw bad('A dish price must be between -50,000 and 50,000.'); rates[k] = Math.round(v * 100) / 100; }
    await db.tx(d => { d.dishRates = d.dishRates || {}; d.dishRates[actor.pid] = rates; K.setChefRates(d.dishRates); audit(d, actor.email || actor.role, 'dishrates', actor.pid, Object.keys(rates).length + ' dishes'); }); return { ok: true, rates }; });
  /* What the delivery will cost for an address: the same maths the booking uses, before anyone pays. */
  route('POST', '/delivery/quote', async ({ actor, body }) => { if (actor.role !== 'customer') throw forbid('Customers only.'); const d = db.read(), now = clock(), g = geoOf(body.dropGeo);
    let card = RC.cardOf((d.config || {}).rateCards, now), kit = (d.kitchens || {})[body.providerId] || null, c = body.contractId ? d.contracts.find(x => x.id === body.contractId && x.customerId === actor.sub) : null;
    if (c) { card = RC.cardOf((d.config || {}).rateCards, c.createdAt || now); kit = c.pickup && Number.isFinite(c.pickup.lat) ? c.pickup : kit; }
    const rr = kit && g ? await router.km(kit, g) : null, rk = rr != null ? rr : kit && g ? RC.roadKm(card, kit, g) : null, dk = rk != null ? rk : Number(body.dropKm), fin = RC.customerCharge(card, Number.isFinite(dk) && dk >= 0 && dk <= 200 ? dk : NaN, { time: body.time || (c && c.time), area: body.dropLine, portions: body.portions || (c && c.portions) });
    const was = c ? (Number.isFinite(c.logisticsFixed) ? c.logisticsFixed : c.price.logistics) : null; return { km: fin.km, estimated: fin.estimated, amt: fin.amt, parts: fin.parts, serverMeasured: rk != null, routed: rr != null, ...(was != null ? { was, delta: fin.amt - was } : {}) }; });
  /* The rider says what they ride. It sets the vehicle line on the pay of any job they take next. */
  route('POST', '/courier/vehicle', async ({ actor, body }) => { if (actor.role !== 'courier') throw forbid('Couriers only.'); const v = String(body.vehicle || ''); if (!RC.VEHICLES.includes(v)) throw bad('Choose Bicycle, Motorbike, Tricycle or Car.');
    await db.tx(d => { const u = d.users.find(x => x.id === actor.sub); if (!u) throw notFound('No such user.'); u.vehicle = v; audit(d, actor.email, 'courier:vehicle', actor.sub, v); }); return { ok: true, vehicle: v }; });
  route('GET', '/rate-card', async ({ actor }) => { const list = (db.read().config || {}).rateCards || []; return { card: RC.cardOf(list, clock()), ...(actor.role === 'admin' ? { history: list.slice(-30).reverse() } : {}) }; });
  route('POST', '/admin/rate-card', async ({ actor, body }) => { adminOnly(actor); const list0 = (db.read().config || {}).rateCards || [], next = RC.nextCard(list0, body || {}, clock()), errs = RC.checkCard(next); if (errs.length) throw bad(errs[0]);
    return db.tx(d => { needPerm(d, actor, '*'); const list = (d.config || {}).rateCards || [];
    /* With another admin on the team, a rate card change waits for that admin's approval (the same two-person rule as fees). A lone admin saves directly. */
    if (approvers(d, actor, 'fees').length) return request(d, actor, 'ratecard', 'Rate card change: ' + String((body || {}).note || '').slice(0, 80) + ' ' + JSON.stringify({ pay: next.pay, customer: next.customer, cond: next.cond && { night: next.cond.night, heavy: next.cond.heavy, zones: (next.cond.zones || []).length }, vehicles: next.vehicles, incentives: next.incentives }).slice(0, 300), body || {}, 'fees');
    const nx = RC.nextCard(list, body || {}, clock()); d.config = { ...(d.config || {}), rateCards: [...list, nx].slice(-50) }; audit(d, actor.email, 'config', 'rateCard', 'v' + nx.v + ' ' + JSON.stringify({ pay: nx.pay, customer: nx.customer }).slice(0, 160)); return { card: nx }; }); });
  route('POST', '/admin/courier-pay', async ({ actor, body }) => { adminOnly(actor); const bad2 = CP.checkPay(body); if (bad2.length) throw bad(bad2[0]);
    return db.tx(d => { needPerm(d, actor, '*'); d.config = { ...(d.config || {}), courierPay: CP.payOf(body) }; audit(d, actor.email, 'config', 'courierPay', JSON.stringify(body).slice(0, 180)); return { pay: d.config.courierPay }; }); });
  /* ---- chat on an order or a booking: one thread both sides read, with reply and voice notes. Only the people on that order or contract (and the admin, to read) can open it. ---- */
  const chatParse = (d, actor, thread, write) => {
    const m = /^(order|booking|catering):([A-Za-z0-9_-]{2,40})$/.exec(String(thread || '')); if (!m) throw bad('Unknown chat.');
    if (actor.role === 'admin') { if (write) throw forbid('The admin reads chats but does not write in them.'); }
    if (m[1] === 'order') { const o = d.orders.find(x => x.id === m[2]); if (!o || (actor.role !== 'admin' && !partyOf(o, actor))) throw notFound('Chat not found.'); return { key: thread, open: liveOrder(o, clock()) }; }
    const c = d.contracts.find(x => x.id === m[2]); if (!c || !canSee(c, actor)) throw notFound('Chat not found.'); return { key: thread, open: true };
  };
  route('GET', '/chat/:thread', async ({ actor, params, req }) => { const d = db.read(); const { key } = chatParse(d, actor, params.thread, false); const after = Number(new URL(req.url, 'http://x').searchParams.get('after')) || 0; return { msgs: ((d.chats || {})[key] || []).filter(m => m.ts > after) }; });
  route('POST', '/chat/:thread', async ({ actor, params, body }) => {
    const b = body || {}; const text = String(b.text || '').slice(0, 4000);
    const v = b.voice && typeof b.voice.url === 'string' && /^data:audio\//.test(b.voice.url) && b.voice.url.length < 3_500_000 ? { url: b.voice.url, dur: Math.max(1, Math.min(600, Math.round(+b.voice.dur) || 1)) } : null;
    if (!text.trim() && !v) throw bad('A message needs some text or a voice note.');
    return db.tx(d => {
      const { key, open } = chatParse(d, actor, params.thread, true); if (!open) throw conflict('This order is finished, so the chat is closed.');
      d.chats = d.chats || {}; const list = d.chats[key] = d.chats[key] || [];
      const cid = /^[A-Za-z0-9_-]{4,40}$/.test(String(b.id || '')) ? String(b.id) : uid('m'); const dup = list.find(x => x.id === cid); if (dup) return { ok: true, msg: dup };
      let re = null; if (b.reply) { const q = list.find(x => x.id === String(b.reply)); if (q) re = { id: q.id, from: q.from, text: String(q.text || '').slice(0, 140), voice: !!q.voice }; }
      const last = list.length ? list[list.length - 1].ts : 0; const m = { id: cid, from: actor.role, by: actor.name || actor.email || '', ts: Math.max(clock(), last + 1), text: v && !text.trim() ? 'Voice note' : text, ...(v ? { voice: v } : {}), ...(re ? { reply: re } : {}) };
      list.push(m); while (list.length > 300) list.shift();
      let voiceBytes = 0; for (let i = list.length - 1; i >= 0; i--) { const n = list[i].voice ? list[i].voice.url.length : 0; voiceBytes += n; if (voiceBytes > 12_000_000 && n) delete list[i].voice; }
      return { ok: true, msg: m };
    });
  });
  route('POST', '/orders', async ({ actor, body, req }) => {
    await needPay(actor, req, body);
    if (actor.role !== 'customer') throw forbid('Only customers place orders.');
    await seeDevice(actor.sub, req);
    if (body.payWith === 'group' && !body.groupCode) throw bad('Say which group order this is paid from.');
    let notes = []; const o = await db.tx(d => { const o = ORD.place(d, actor, body, clock()); if (body.groupCode) { notes = GRP.settle(d, actor, String(body.groupCode), o, clock(), body.payWith).notes; if (o.payGroup) { ORD.markPaid(d, o, clock()); audit(d, actor.email, 'order:paid-group', o.id, '₦' + o.total + ' from ' + o.payGroup.name); } } audit(d, actor.email, 'order:placed', o.id, '₦' + o.total); return o; });
    for (const n of notes) pushTo({ userId: n.userId }, { title: n.title, body: n.body, url: '/', tag: 'grp' }).catch(() => {});
    if (o.payGroup) { announceOrder(db.read().orders.find(y => y.id === o.id)); return { order: ORD.viewFor(db.read().orders.find(y => y.id === o.id), actor) }; }
    if (body.payWith === 'wallet') {
      try { await db.tx(d => { const x = d.orders.find(y => y.id === o.id); WL.debit(d, actor.sub, x.total, x.id, 'Paid for ' + x.id, clock()); x.payWallet = true; ORD.markPaid(d, x, clock()); audit(d, actor.email, 'order:paid-wallet', x.id, '₦' + x.total); }); }
      catch (e) { await db.tx(d => { const x = d.orders.find(y => y.id === o.id); if (x && x.status === 'unpaid') { x.status = 'cancelled'; x.log.push({ ts: clock(), what: 'wallet payment failed', by: 'system' }); } }); throw e; }
      announceOrder(db.read().orders.find(y => y.id === o.id)); return { order: ORD.viewFor(db.read().orders.find(y => y.id === o.id), actor) };
    }
    const init = await provider.initialize({ reference: o.pay.reference, amount: o.total, email: actor.email, callbackUrl: body.callbackUrl });
    const paid = await db.tx(d => { const x = d.orders.find(y => y.id === o.id); x.pay.url = init.url; if (init.paid) { ORD.markPaid(d, x, clock()); audit(d, 'system', 'order:paid', x.id, '₦' + x.total); return true; } return false; });
    if (paid) announceOrder(db.read().orders.find(y => y.id === o.id));
    return { order: ORD.viewFor(db.read().orders.find(y => y.id === o.id), actor) };
  });
  const commCat = n => { const t = n.title || ''; return /refund|payment|paid/i.test(t) ? 'payment' : /courier|deliver|on the way|picked/i.test(t) ? 'delivery' : /order|ready|accepted|declin/i.test(t) ? 'order' : /offer|promo|discount|deal/i.test(t) ? 'marketing' : 'other'; };
  /* notices the app raises on a phone (offers, account warnings, chat) are reported here so one log holds them; they are marked device-reported because the phone, not the server, decided to send them */
  route('POST', '/comm/note', async ({ actor, body }) => { if (!actor) throw forbid('Sign in first.'); const cat = ['payment', 'delivery', 'order', 'account', 'marketing', 'other'].includes(body.category) ? body.category : 'other', to = ['customer', 'restaurant', 'courier', 'chef', 'admin', 'partner'].includes(body.to) ? body.to : 'other';
    return db.tx(d => { d.commLog = d.commLog || []; const n = (d.commN = (d.commN || 0) + 1); const recent = d.commLog.filter(x => x.by === (actor.email || actor.sub) && x.at > clock() - 60000).length; if (recent >= 60) throw conflict('Too many notices reported. Slow down.');
      d.commLog.push({ id: 'CM-' + String(n).padStart(5, '0'), at: clock(), to, channel: 'in-app', category: cat, kind: cat === 'marketing' ? 'marketing' : 'transactional', trigger: String(body.trigger || '').slice(0, 80), status: 'sent', src: 'device', by: actor.email || actor.sub }); if (d.commLog.length > 2000) d.commLog.splice(0, d.commLog.length - 2000); return { ok: true }; }); });
  route('GET', '/admin/commlog', async ({ actor }) => { await sensitiveRead(actor, 'lists', { flag: 120 }); adminOnly(actor); return { log: (db.read().commLog || []).slice(-500).reverse() }; });
  /* rider shifts: the courier's app reports going online and offline; the server keeps them and counts deliveries inside each */
  route('POST', '/courier/shift', async ({ actor, body }) => { if (actor.role !== 'courier') throw forbid('Only couriers keep shifts.'); return db.tx(d => { d.shifts = d.shifts || {}; const L = d.shifts[actor.sub] = d.shifts[actor.sub] || [], open = L[0] && !L[0].end, now = clock();
    if (body.on) { if (!open) L.unshift({ start: now, end: null, drops: 0 }); } else { const blk = RS.offlineBlock(d, actor.sub, now); if (blk) throw conflict(blk); if (open) L[0].end = now; if (d.riderLoc) delete d.riderLoc[actor.sub]; } L.length = Math.min(L.length, 60); return { shifts: L }; }); });
  /* Rider location for FoodVerse operations. Only while the rider is on shift (going offline removes the live point at once); an admin reads it only with a reason, every read is audited and visible to the rider; the trail is kept 30 days then deleted. The rider's choice to share with the customer is separate and does not change this. */
  const RIDER_KEEP = 30 * 864e5, RIDER_STALE = 10 * 60e3;
  const purgeRiders = (d, now) => { for (const [id, t] of Object.entries(d.riderTrail || {})) { const k = t.filter(x => now - x.ts < RIDER_KEEP); if (k.length) d.riderTrail[id] = k; else delete d.riderTrail[id]; } for (const [id, v] of Object.entries(d.locViews || {})) { const k = v.filter(x => now - x.ts < 365 * 864e5); if (k.length) d.locViews[id] = k; else delete d.locViews[id]; } };
  route('POST', '/courier/ping', async ({ actor, body }) => { if (actor.role !== 'courier') throw forbid('Only couriers report a position.'); const la = Number(body.lat), lo = Number(body.lng); if (!GEO.gpsOk(la, lo)) throw bad('That location does not look right.');
    return db.tx(d => { const L = (d.shifts || {})[actor.sub], open = L && L[0] && !L[0].end; if (!open) throw new HttpError(409, 'Go online first. Your position is only used during a shift.'); const now = clock(), prev = (d.riderLoc || {})[actor.sub], pt = { lat: +la.toFixed(5), lng: +lo.toFixed(5), acc: Math.round(Number(body.acc) || 0), ts: now }, fl = GEO.trust({ lat: la, lng: lo, acc: Number(body.acc), ts: Number(body.ts) || undefined }, { now, prev }); pt.same = prev && prev.lat === pt.lat && prev.lng === pt.lng && prev.acc === pt.acc ? (prev.same || 0) + 1 : 0; if (fl.length) pt.flags = fl;
      d.riderLoc = d.riderLoc || {}; d.riderLoc[actor.sub] = pt; d.riderTrail = d.riderTrail || {}; const T = d.riderTrail[actor.sub] = d.riderTrail[actor.sub] || [], last = T[T.length - 1];
      if (!last || now - last.ts > 120e3 || GEO.km(last, pt) * 1000 > 25) { T.push({ lat: pt.lat, lng: pt.lng, ts: now }); if (T.length > 1500) T.splice(0, T.length - 1500); } if (!last || now - last.ts > 3600e3) purgeRiders(d, now); return { ok: true }; }); });
  const needFleet = (d, a) => { adminOnly(a); if (!hasPerm(d, a, 'dispatch') && !hasPerm(d, a, 'fleet')) throw forbid('Your admin role cannot see rider locations.'); };
  const whyOf = b => { const r = String((b && b.reason) || '').trim(); if (r.length < 12) throw bad('Say why you need to see rider locations (at least 12 characters). It is recorded and the rider can see it.'); return r.slice(0, 200); };
  route('POST', '/admin/riders/live', async ({ actor, body }) => { const why = whyOf(body); return db.tx(d => { needFleet(d, actor); const now = clock(), out = [];
    for (const [id, p] of Object.entries(d.riderLoc || {})) { const L = (d.shifts || {})[id], open = L && L[0] && !L[0].end; if (!open || now - p.ts > RIDER_STALE) continue; out.push({ id, name: (d.users.find(u => u.id === id) || {}).name || id, lat: p.lat, lng: p.lng, acc: p.acc, flags: p.flags || [], ageSec: Math.round((now - p.ts) / 1000), since: L[0].start }); (d.locViews = d.locViews || {})[id] = [{ ts: now, role: adminRoleOfUser(d, actor), reason: why, kind: 'live' }, ...((d.locViews || {})[id] || [])].slice(0, 200); }
    audit(d, actor.email, 'rider-location:view', out.length + ' on shift', why); return { riders: out, at: now }; }); });
  route('POST', '/admin/riders/:id/trail', async ({ actor, params, body }) => { const why = whyOf(body); return db.tx(d => { needFleet(d, actor); const now = clock(), hrs = Math.min(72, Math.max(1, Number(body.hours) || 8)), T = ((d.riderTrail || {})[params.id] || []).filter(x => now - x.ts <= hrs * 3600e3);
    (d.locViews = d.locViews || {})[params.id] = [{ ts: now, role: adminRoleOfUser(d, actor), reason: why, kind: 'trail ' + hrs + ' h' }, ...((d.locViews || {})[params.id] || [])].slice(0, 200); audit(d, actor.email, 'rider-location:trail', params.id, hrs + ' h · ' + why); return { trail: T, hours: hrs }; }); });
  route('GET', '/courier/location-access', async ({ actor }) => { if (actor.role !== 'courier') throw forbid('Only couriers see this.'); const d = db.read(), L = (d.shifts || {})[actor.sub], open = !!(L && L[0] && !L[0].end); return { onShift: open, views: ((d.locViews || {})[actor.sub] || []).slice(0, 30), keepDays: 30 }; });
  route('GET', '/courier/shifts', async ({ actor }) => { if (actor.role !== 'courier') throw forbid('Only couriers keep shifts.'); return { shifts: ((db.read().shifts || {})[actor.sub] || []) }; });

  /* Fleet services: a fleet company signs in as role 'fleet' (provider id = its code, e.g. SWF), registers its riders as courier accounts
     with rider IDs (SWF-001), can suspend and reinstate them, and sees every delivery they carried. Delivery money for fleet riders is paid to the
     fleet's wallet, which the fleet settles with its riders. Admins can see, trace and suspend any fleet. */
  const fleetOf = (d, a, code) => { const c = a.role === 'fleet' ? a.pid : code; if (a.role === 'admin') { adminOnly(a); if (!hasPerm(d, a, 'fleet') && !hasPerm(d, a, 'dispatch') && !hasPerm(d, a, '*')) throw forbid('Your admin role cannot see fleets.'); } else if (a.role !== 'fleet') throw forbid('Fleet managers only.'); if (!c) throw bad('Which fleet? Give its code.'); return c; };
  const riderView = (d, u) => ({ id: u.id, riderId: u.riderId, name: u.name, email: u.email, phone: u.phone || '', status: u.disabled ? 'disabled' : (u.fleetStatus || 'active'), reason: u.fleetReason || '', since: u.createdAt, trips: (d.orders || []).filter(o => o.courier && o.courier.id === u.id && o.status === 'delivered').length });
  route('GET', '/fleet/riders', async ({ actor, req }) => { const d = db.read(), code = fleetOf(d, actor, new URL(req.url, 'http://x').searchParams.get('fleet')); return { fleet: code, status: ((d.fleets || {})[code] || {}).status || 'active', riders: d.users.filter(u => u.fleet === code).map(u => riderView(d, u)) }; });
  route('POST', '/fleet/riders', async ({ actor, body }) => {
    if (actor.role !== 'fleet') throw forbid('Only the fleet manager registers riders.');
    if (!isStr(body.name, 2, 80) || !/^\S+@\S+\.\S+$/.test(body.email || '') || !isStr(body.password, 8, 200)) throw bad('Name, email and an 8+ character password are required.');
    return db.tx(d => { const code = actor.pid, f = (d.fleets = d.fleets || {})[code] || (d.fleets[code] = { status: 'active', seq: 0 }); if (f.status === 'suspended') throw forbid('This fleet is suspended.');
      const email = body.email.trim().toLowerCase(); if (d.users.some(u => u.email === email)) throw conflict('That email already has an account.');
      f.seq += 1; const u = { id: uid('U'), email, name: body.name.trim(), role: 'courier', providerId: 'c-' + uid('', 4).toLowerCase(), pw: hashPassword(body.password), createdAt: clock(), fleet: code, riderId: code + '-' + String(f.seq).padStart(3, '0'), fleetStatus: 'active', phone: String(body.phone || '').slice(0, 20) };
      d.users.push(u); audit(d, actor.email, 'fleet:rider.add', u.riderId, u.name); return riderView(d, u); }); });
  route('POST', '/fleet/riders/:id/status', async ({ actor, params, body }) => {
    if (!['active', 'suspended'].includes(body.status)) throw bad('Status is active or suspended.'); if (body.status === 'suspended' && !isStr(body.reason, 8, 300)) throw bad('Give a reason of at least 8 characters.');
    return db.tx(d => { const u = d.users.find(x => x.id === params.id && x.fleet); if (!u) throw notFound('No such rider.'); const code = fleetOf(d, actor, u.fleet); if (code !== u.fleet) throw forbid('That rider is not in your fleet.');
      u.fleetStatus = body.status; u.fleetReason = body.status === 'suspended' ? body.reason.trim() : ''; audit(d, actor.email, 'fleet:rider.' + body.status, u.riderId, u.fleetReason); return riderView(d, u); }); });
  /* Stand-ins: people a fleet registers so they have an ID too (SWF-S01). A rider can hand a job to one of them, or to someone not listed; unlisted people are flagged to the fleet and to FoodVerse. */
  route('GET', '/fleet/standins', async ({ actor, req }) => { const d = db.read(), code = actor.role === 'courier' ? ((d.users || []).find(u => u.id === actor.sub) || {}).fleet : fleetOf(d, actor, new URL(req.url, 'http://x').searchParams.get('fleet')); if (!code) throw forbid('You do not work for a fleet.'); return { fleet: code, standins: ((d.fleets || {})[code] || {}).standins || [] }; });
  route('POST', '/fleet/standins', async ({ actor, body }) => { if (actor.role !== 'fleet') throw forbid('Only the fleet manager registers stand-ins.'); if (!isStr(body.name, 3, 60) || !isStr(body.phone, 7, 20)) throw bad('Enter the stand-in\'s full name and phone number.');
    return db.tx(d => { const code = actor.pid, f = (d.fleets = d.fleets || {})[code] || (d.fleets[code] = { status: 'active', seq: 0 }); f.standins = f.standins || []; const id = code + '-S' + String(f.standins.length + 1).padStart(2, '0'); const x = { id, name: body.name.trim(), phone: body.phone.trim(), idRef: isStr(body.idRef, 2, 40) ? body.idRef.trim() : '', at: clock() }; f.standins.push(x); audit(d, actor.email, 'fleet:standin.add', id, x.name); return x; }); });
  route('GET', '/fleet/trace', async ({ actor, req }) => { const d = db.read(), q = new URL(req.url, 'http://x').searchParams, code = fleetOf(d, actor, q.get('fleet')), rid = q.get('rider');
    const list = (d.orders || []).filter(o => o.courier && o.courier.fleet === code && (!rid || o.courier.riderId === rid)).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 200).map(o => ({ order: o.id, riderId: o.courier.riderId, rider: o.courier.name, status: o.status, rest: o.rest, at: o.tAssign || o.ts, area: o.area || '', delivered: o.status === 'delivered', ...(o.courier.sub ? { standin: o.courier.sub } : {}), ...(o.earn ? { earn: o.earn } : {}) }));
    return { fleet: code, deliveries: list }; });
  route('GET', '/admin/fleets', async ({ actor }) => { const d = db.read(); adminOnly(actor); if (!hasPerm(d, actor, 'fleet') && !hasPerm(d, actor, 'dispatch') && !hasPerm(d, actor, '*')) throw forbid('Your admin role cannot see fleets.');
    const codes = new Set([...d.users.filter(u => u.role === 'fleet').map(u => u.providerId), ...Object.keys(d.fleets || {})]);
    return { fleets: [...codes].map(c => { const rs = d.users.filter(u => u.fleet === c); return { code: c, name: (d.users.find(u => u.role === 'fleet' && u.providerId === c) || {}).name || c, status: ((d.fleets || {})[c] || {}).status || 'active', riders: rs.length, suspended: rs.filter(u => u.fleetStatus === 'suspended').length, trips: (d.orders || []).filter(o => o.courier && o.courier.fleet === c && o.status === 'delivered').length }; }) }; });
  route('POST', '/admin/fleets/:code/status', async ({ actor, params, body }) => { adminOnly(actor); if (!['active', 'suspended'].includes(body.status)) throw bad('Status is active or suspended.'); if (!isStr(body.reason, 8, 300)) throw bad('Give a reason of at least 8 characters.');
    return db.tx(d => { needPerm(d, actor, 'fleet'); d.fleets = d.fleets || {}; const f = d.fleets[params.code] || (d.fleets[params.code] = { status: 'active', seq: 0 }); f.status = body.status; f.reason = body.reason.trim(); audit(d, actor.email, 'fleet:' + body.status, params.code, f.reason); return { code: params.code, status: f.status }; }); });
  route('GET', '/admin/shifts', async ({ actor }) => { adminOnly(actor); const d = db.read(), nm = id => (d.users.find(u => u.id === id) || {}).name || id; return { couriers: Object.entries(d.shifts || {}).map(([id, shifts]) => ({ id, name: nm(id), shifts: shifts.slice(0, 20) })) }; });
  /* a customer's own food and contact preferences */
  route('GET', '/me/prefs', async ({ actor }) => ({ prefs: ((db.read().users.find(u => u.id === actor.sub) || {}).prefs) || {} }));
  route('POST', '/me/prefs', async ({ actor, body }) => { if (actor.role !== 'customer') throw forbid('Preferences belong to customers.'); return db.tx(d => { const u = d.users.find(x => x.id === actor.sub); if (!u) throw notFound(); const q = {};
    for (const [k, , opts] of PF.PREF_FIELDS) { if (body[k] === undefined) continue; const v = String(body[k]).trim().slice(0, 160); if (opts && v && !opts.includes(v)) throw bad('Choose one of the options for ' + k + '.'); q[k] = v; } u.prefs = { ...(u.prefs || {}), ...q }; return { prefs: u.prefs }; }); });
  /* deletion request: remove the person's name, address and photos from their orders (amounts stay for the books); signed and logged */
  route('POST', '/admin/anonymise', async ({ actor, body }) => { adminOnly(actor); return db.tx(d => { needPerm(d, actor, 'privacy'); const em = String(body.email || '').trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(em)) throw bad('Give the customer email.'); if (body.holdChecked !== true) throw bad('Confirm you checked for legal holds, open disputes and records that must be kept.'); if (!isStr(body.holdNote, 8, 300)) throw bad('Write what you checked (at least 8 characters).');
    let n = 0; for (const o of d.orders || []) { if (String(o.custEmail || '').toLowerCase() !== em || o.anon) continue; o.snap = { ...o.snap, cust: 'Former customer', drop: 'Removed', dropNote: '', allergy: o.snap.allergy ? 'recorded' : null }; o.custEmail = ''; o.pod = undefined; o.courierLoc = null; o.trail = undefined; if (o.rating) o.rating.text = ''; o.anon = clock(); n++; }
    const u = d.users.find(x => x.email === em); if (u) { u.prefs = {}; u.name = 'Former customer'; u.disabled = true; }
    audit(d, actor.email, 'privacy:anonymised', em.replace(/^(.).*(@.*)$/, '$1***$2'), n + ' orders · ' + body.holdNote.trim().slice(0, 150)); return { orders: n }; }); });
  route('POST', '/orders/:id/:action', async ({ actor, params, body: body0 }) => {
    let body = body0; let pk = null; if (params.action === 'claim' && body && body.here) { const o0 = db.read().orders.find(x => x.id === params.id); pk = o0 && o0.kitchen ? await router.km(geoOf(body.here), o0.kitchen) : null; } body = { ...(body || {}), _pk: pk };
    const r = await db.tx(d => { const now0 = clock(), r = ORD.act(d, actor, params.id, params.action, body, now0); if (r.o.kind === 'chef' && params.action === 'deliver' && r.o.status === 'delivered') { const cc = d.contracts.find(x => x.id === r.o.bookingId); if (cc && cc.status === 'delivering') apply(d, cc, 'markDelivered', {}, actor, now0); } audit(d, actor.email || actor.role, 'order:' + params.action, params.id, r.o.status); r.tell.push(...ORD.chefTells(d, r.o, params.action === 'claim' || params.action === 'accept' ? 'claim' : r.o.status === 'pickedup' && params.action === 'step' ? 'pickedup' : r.o.status === 'delivered' && params.action === 'deliver' ? 'delivered' : '')); r.tell.push(...ORD.dispatchTick(d, now0));
      d.commLog = d.commLog || []; for (const t of r.tell) { const cat = commCat(t); d.commLog.push({ id: 'CM-' + String(((d.commN = (d.commN || 0) + 1))).padStart(5, '0'), at: clock(), to: t.user ? 'customer' : String(t.role), channel: 'push', category: cat, kind: cat === 'marketing' ? 'marketing' : 'transactional', trigger: String(t.title || '').slice(0, 80), order: r.o.id, status: 'queued' }); } if (d.commLog.length > 2000) d.commLog.splice(0, d.commLog.length - 2000); return r; });
    if (r.err) throw bad(r.err);
    for (const t of r.tell) pushTo(t.user ? { userId: t.user } : { role: t.role }, { title: t.title, body: t.body, url: '/', tag: r.o.id }).catch(() => {});
    return { order: ORD.viewFor(r.o, actor) };
  });
  route('GET', '/admin/audit/verify', async ({ actor }) => { adminOnly(actor); return verifyChain(db.read().audit); });
  route('GET', '/admin/approvals', async ({ actor }) => { adminOnly(actor); const d = db.read(); return { approvals: d.approvals.slice().reverse(), twoPerson: dualOn(d), blocked: !approvers(d, actor, 'fees').length, glass: d.glass && d.glass.until > clock() ? d.glass : null, reviews: (d.reviews || []).slice().reverse() }; });
  route('POST', '/admin/emergency', async ({ actor, body }) => { adminOnly(actor); return db.tx(d => { needPerm(d, actor, '*'); if (!isStr(body.reason, 12, 300)) throw bad('Explain the emergency in a sentence (at least 12 characters).'); if (['fees', 'team2'].every(x => approvers(d, actor, x).length)) throw conflict('Emergency access is only for when no other admin can approve. Ask another admin.'); d.glass = { by: actor.email, reason: clean(body.reason), ts: clock(), until: clock() + 15 * 60000 }; audit(d, actor.email, 'emergency:open', actor.email, d.glass.reason); return { glass: d.glass }; }); });
  route('POST', '/admin/emergency/close', async ({ actor }) => { adminOnly(actor); return db.tx(d => { needPerm(d, actor, '*'); d.glass = null; audit(d, actor.email, 'emergency:close', actor.email, ''); return { ok: true }; }); });
  route('POST', '/admin/reviews/:id', async ({ actor, params, body }) => { adminOnly(actor); return db.tx(d => { const r = (d.reviews || []).find(x => x.id === params.id); if (!r || r.status !== 'open') throw conflict('Already reviewed.'); if (r.by === actor.email) throw forbid('You took this action. A different admin must review it.'); if (!isStr(body.note, 3, 500)) throw bad('Write your finding.'); Object.assign(r, { status: 'reviewed', by2: actor.email, ts2: clock(), note: clean(body.note) }); audit(d, actor.email, 'emergency:reviewed', r.id, clean(body.note)); return { review: r }; }); });
  route('POST', '/admin/approvals/:id/decide', async ({ actor, params, body }) => {
    adminOnly(actor);
    const out = await db.tx(d => {
      const ap = d.approvals.find(x => x.id === params.id); if (!ap || ap.status !== 'pending') throw conflict('This request is no longer pending.');
      needPerm(d, actor, ap.perm); if (ap.byId === actor.sub) throw forbid('You made this request. A different admin must decide it.');
      const ok = body.ok === true;
      if (ok && ap.bound && ap.bound !== bindOf(ap.type, ap.payload)) { Object.assign(ap, { status: 'void', ts2: clock(), note: 'Changed after it was requested' }); audit(d, actor.email, 'approval:void', ap.id, ap.summary); return { error: 'This request changed after it was made, so the approval is void.', approval: ap }; }
      if (ok) {
        const now = clock();
        if (ap.type === 'config') { d.config = ap.payload; K.applyConfig(d.config); }
        else if (ap.type === 'ratecard') { const list = (d.config || {}).rateCards || [], nx = RC.nextCard(list, ap.payload || {}, now), errs = RC.checkCard(nx); if (errs.length) throw bad(errs[0]); d.config = { ...(d.config || {}), rateCards: [...list, nx].slice(-50) }; audit(d, actor.email, 'config', 'rateCard', 'v' + nx.v + ' approved'); }
        else if (ap.type === 'user') { if (d.users.some(u => u.email === ap.payload.user.email)) throw conflict('That email already has an account.'); d.users.push(ap.payload.user); }
        else if (ap.type === 'resolve') { const c = d.contracts.find(x => x.id === ap.payload.id); apply(d, c, 'resolve', ap.payload.p, { sub: actor.sub, role: 'admin', email: actor.email }, now); }
        else if (ap.type === 'chargeback') { const c = d.contracts.find(x => x.id === ap.payload.id); apply(d, c, 'chargebackLost', ap.payload.p, { sub: actor.sub, role: 'admin', email: actor.email }, now); }
      }
      Object.assign(ap, { status: ok ? 'approved' : 'declined', by2: actor.email, ts2: clock(), note: clean(body.note) }); audit(d, actor.email, ok ? 'approval:granted' : 'approval:declined', ap.id, ap.summary);
      return { approval: ap };
    });
    kick(); return out;
  });

  route('GET', '/admin/promos', async ({ actor }) => { adminOnly(actor); return { promos: db.read().promos }; });
  route('POST', '/admin/promos', async ({ actor, body }) => db.tx(d => {
    adminOnly(actor); needPerm(d, actor, 'promos'); const code = String(body.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,14}$/.test(code)) throw bad('Code: 4 to 14 letters or numbers.'); if (!['chef', 'catering', 'all'].includes(body.scope)) throw bad('Scope must be chef, catering or all.');
    if (!['pct', 'flat'].includes(body.type) || !(+body.value > 0) || (body.type === 'pct' && +body.value > 100)) throw bad('Give a percentage up to 100 or a flat amount.');
    const rec = { code, desc: clean(body.desc), type: body.type, value: Math.round(+body.value), cap: Math.max(0, Math.round(+body.cap || 0)), scope: body.scope, on: body.on !== false }, ex = d.promos.find(p => p.code === code);
    if (ex) Object.assign(ex, rec); else d.promos.push({ used: 0, ...rec }); audit(d, actor.email, ex ? 'promo:update' : 'promo:create', code, `${rec.scope} ${rec.type} ${rec.value}`); return { promo: d.promos.find(p => p.code === code) };
  }));
  route('POST', '/admin/promos/:code/toggle', async ({ actor, params }) => db.tx(d => { adminOnly(actor); needPerm(d, actor, 'promos'); const p = d.promos.find(x => x.code === params.code.toUpperCase()); if (!p) throw notFound('No such code.'); p.on = !p.on; audit(d, actor.email, 'promo:toggle', p.code, String(p.on)); return { promo: p }; }));
  route('POST', '/admin/promos/:code/remove', async ({ actor, params }) => db.tx(d => { adminOnly(actor); needPerm(d, actor, 'promos'); const n = d.promos.length; d.promos = d.promos.filter(x => x.code !== params.code.toUpperCase()); if (d.promos.length === n) throw notFound('No such code.'); audit(d, actor.email, 'promo:remove', params.code, ''); return { ok: true }; }));

  /* offers: admin campaigns (waive FoodVerse fee) and provider discounts (provider pays) */
  const offerFrom = (d, actor, body, existing) => {
    const by = offerOwner(actor); if (!by) throw forbid('You cannot create offers.');
    if (actor.role === 'admin') needPerm(d, actor, 'promos');
    const scope = actor.role === 'admin' ? body.scope : actor.role === 'chef' ? 'chef' : 'catering';
    if (!['chef', 'catering', 'food'].includes(scope) || (actor.role === 'admin' && scope === 'food')) throw bad('Offers here cover chef bookings and catering.');
    const pct = Math.round(+body.pct), max = actor.role === 'admin' ? 100 : 90; if (!(pct >= 1 && pct <= max)) throw bad(`Discount must be 1 to ${max}%.`);
    if (!isStr(body.name, 3, 40)) throw bad('Give the offer a name of 3 to 40 characters.');
    if (body.endsAt && body.endsAt <= clock()) throw bad('The end date must be in the future.');
    return { used: 0, given: 0, createdAt: clock(), ...(existing || {}), id: existing ? existing.id : 'OF-' + uid('', 5), by, scope, target: actor.role === 'admin' ? (body.target || null) : actor.pid, name: body.name.trim(), pct, newOnly: !!body.newOnly, startsAt: body.startsAt || null, endsAt: body.endsAt || null, on: body.on !== false };
  };
  const mayEdit = (o, a) => a.role === 'admin' || o.by === offerOwner(a);
  route('GET', '/offers', async ({ actor }) => { const d = db.read(); return { offers: (d.offers || []).filter(o => mayEdit(o, actor)) }; });
  route('POST', '/offers', async ({ actor, body }) => db.tx(d => {
    const ex = body.id ? d.offers.find(o => o.id === body.id) : null; if (body.id && (!ex || !mayEdit(ex, actor))) throw notFound('Offer not found.');
    const o = offerFrom(d, actor, body, ex); if (ex) Object.assign(ex, o); else d.offers.push(o); audit(d, actor.email, ex ? 'offer:update' : 'offer:create', o.id, `${o.by} ${o.scope} ${o.pct}%`); return { offer: o };
  }));
  route('POST', '/offers/:id/toggle', async ({ actor, params }) => db.tx(d => { const o = d.offers.find(x => x.id === params.id); if (!o || !mayEdit(o, actor)) throw notFound('Offer not found.'); o.on = !o.on; audit(d, actor.email, 'offer:toggle', o.id, String(o.on)); return { offer: o }; }));
  route('POST', '/offers/:id/remove', async ({ actor, params }) => db.tx(d => { const o = d.offers.find(x => x.id === params.id); if (!o || !mayEdit(o, actor)) throw notFound('Offer not found.'); d.offers = d.offers.filter(x => x !== o); audit(d, actor.email, 'offer:remove', o.id, o.name); return { ok: true }; }));

  /* ---------- bootstrap ---------- */
  (async () => {
    const email = (process.env.FV_ADMIN_EMAIL || '').toLowerCase(), pw = process.env.FV_ADMIN_PASSWORD;
    if (email && pw) await db.tx(d => { if (!d.users.some(u => u.email === email)) d.users.push({ id: uid('U'), email, name: 'Administrator', role: 'admin', adminRole: 'super', pw: hashPassword(pw), createdAt: clock() }); });
  })();

  /* ---------- http ---------- */
  const readBody = (req, max = 200_000) => new Promise((res, rej) => { const parts = []; let n = 0; req.on('data', b => { n += b.length; if (n > max) { rej(new HttpError(413, 'Request too large.')); req.destroy(); } else parts.push(b); }); req.on('end', () => res(Buffer.concat(parts).toString('utf8'))); req.on('error', rej); });
  /* Live nudges: a signed-in app opens one event stream and is told the moment anything is saved, then fetches what it is allowed to see through
     the normal checked routes. The stream carries no data of its own, only "something changed". */
  const sse = new Set(), tickets = new Map(); let nudgeT = null;
  const nudge = () => { if (nudgeT || !sse.size) return; nudgeT = setTimeout(() => { nudgeT = null; for (const c of sse) { if (c.writableEnded || c.destroyed) { sse.delete(c); continue; } try { c.write('data: {"t":' + Date.now() + '}\n\n'); } catch { sse.delete(c); } } }, 120); nudgeT.unref && nudgeT.unref(); };
  const rawTx = db.tx.bind(db); db.tx = async fn => { const out = await rawTx(fn); nudge(); return out; };
  route('POST', '/events/ticket', async ({ actor }) => { const t = crypto.randomBytes(18).toString('hex'); for (const [k, v] of tickets) if (v.exp < Date.now()) tickets.delete(k); if (tickets.size > 2000) throw bad('Too many open requests. Try again shortly.'); tickets.set(t, { sub: actor.sub, exp: Date.now() + 30_000 }); return { ticket: t }; });
  let lastHit = 0; const app_ka_ref = { v: null }; const app_ka = { status: () => (app_ka_ref.v ? app_ka_ref.v.status() : { on: false }) }; /* last time a real person used the API (health checks do not count); lets the database keep-warm run only while the app is in use */
  /* FV_CORS may list several app addresses (the website and the store app's https://localhost); the one that asked is echoed back, never a wildcard */
  const CORS_LIST = String(corsOrigin || '').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean), pickCors = o => { const all = [...CORS_LIST, ...siteList()]; return all.length ? (all.includes(o) ? o : all[0]) : ''; };
  /* ---- the AI helper: a signed-in person asks in words; the model may only call the listed tools, and each tool is an ordinary route run as that person (src/aihelper.mjs, docs/AUTH-ARCHITECTURE.md) ---- */
  const aiGw = makeAiGateway({ routes, db, audit, clock, HttpError, model: ai, offerAll: aiOfferAll, log });
  route('POST', '/ai/chat', async ({ actor, body }) => { const b = body || {}; return aiGw.chat(actor, b.message, { reset: b.reset === true }); });
  route('GET', '/ai/status', async ({ actor }) => ({ on: !!ai, tools: aiGw.offered(actor).map(t => ({ name: t.name, about: t.about })) }));
  const server = http.createServer(async (req, res) => {
    const corsOrigin = pickCors(req.headers.origin); try { syncServices(); } catch { /* the old chains keep working */ }
    if (req.method === 'GET' && req.url.startsWith('/events?')) {
      const tk = new URL(req.url, 'http://x').searchParams.get('ticket'), t = tk && tickets.get(tk); tickets.delete(tk);
      if (!t || t.exp < Date.now() || sse.size >= 1000) { res.writeHead(401, { 'Content-Type': 'application/json', ...(corsOrigin ? { 'Access-Control-Allow-Origin': corsOrigin } : {}) }); return res.end('{"error":"Open the stream again."}'); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', ...(corsOrigin ? { 'Access-Control-Allow-Origin': corsOrigin } : {}) });
      res.on('error', () => { sse.delete(res); }); res.write('retry: 4000\ndata: {"hello":1}\n\n'); sse.add(res); const hb = setInterval(() => { if (res.writableEnded || res.destroyed) { clearInterval(hb); sse.delete(res); return; } try { res.write(': keep-alive\n\n'); } catch { /* closed */ } }, 25_000); hb.unref && hb.unref();
      req.on('close', () => { clearInterval(hb); sse.delete(res); }); return;
    }
    const send = (code, obj) => { const txt = JSON.stringify(obj), gz = txt.length > 1024 && txt.length < 4e6 && /\bgzip\b/.test(String(req.headers['accept-encoding'] || '')); const hd = { Vary: 'Origin', 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', ...(corsOrigin ? { 'Access-Control-Allow-Origin': corsOrigin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, x-fv-device, x-pay-pw, x-pay-passkey, X-FV-Device', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' } : {}) }; if (!gz) { res.writeHead(code, hd); return res.end(txt); } zlib.gzip(txt, { level: 5 }, (e, z) => { if (e) { res.writeHead(code, hd); return res.end(txt); } res.writeHead(code, { ...hd, 'Content-Encoding': 'gzip', Vary: 'Origin, Accept-Encoding', 'Content-Length': z.length }); res.end(z); }); };
    try {
      if (req.method === 'OPTIONS') return send(204, {});
      if (leaseOn && !req.url.startsWith('/health')) { if (!(await ensureLeader())) { res.setHeader('Retry-After', '5'); return send(503, { error: 'This server is standing by. Trying the next one.', standby: true }); } }
      if (req.url !== '/health' && !req.url.startsWith('/events')) lastHit = Date.now();
      if (rl) { const k = clientIp(req); if (req.url !== '/health') { rl(k); if (req.method === 'POST') rlPost(k); } }
      const url = new URL(req.url, 'http://x'), r = routes.find(x => x.method === req.method && x.re.test(url.pathname)); if (!r) throw notFound('No such endpoint.');
      const params = url.pathname.match(r.re).groups || {}, raw = req.method === 'POST' ? await readBody(req, (url.pathname === '/admin/desk' || url.pathname === '/admin/shared') ? 3_000_000 : url.pathname.startsWith('/chat/') ? 5_000_000 : (url.pathname === '/admin/files' || /^\/partners\/applications\/PA-[0-9A-F]{8}\/files$/.test(url.pathname)) ? 12_500_000 : 200_000) : '';
      let body = {}; if (raw) { try { body = JSON.parse(raw, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v)); } catch { throw bad('Send valid JSON.'); } if (body === null || typeof body !== 'object' || Array.isArray(body)) throw bad('Send a JSON object.'); }
      const open = ['/health', '/auth/register', '/helpers/register', '/auth/login', '/auth/guest', '/auth/mfa', '/auth/forgot', '/auth/reset', '/partners/applications', '/partners/challenge', '/public/servers', '/bank/resolve', '/auth/phone/send', '/auth/phone/verify', '/catalog/chefs', '/catalog/cover', '/catalog/caterers', '/quote', '/payments/confirm', '/webhooks/paystack', '/push/key', '/anchors/verify'].includes(url.pathname) || url.pathname.startsWith('/backup-pull/') || (req.method === 'GET' && /^\/partners\/applications\/PA-[A-Z0-9]{6,12}$/.test(url.pathname)) || (req.method === 'POST' && /^\/partners\/applications\/PA-[0-9A-F]{8}\/files$/.test(url.pathname)) || (req.method === 'GET' && /^\/(status|s)\/st-[a-z0-9]{20,40}$/.test(url.pathname)) || (req.method === 'GET' && /^\/d\/dc-[a-z0-9]{20,40}(\/manifest)?$/.test(url.pathname));
      const actor = open ? null : actorOf(req), ip = clientIp(req);
      if (actor && actor.role === 'guest' && !(req.method === 'GET' && url.pathname === '/food/restaurants')) throw forbid('Create a free account to do this.');
      if (actor && actor.role === 'admin' && !actor.mfa && !['/me', '/admin/2fa', '/admin/2fa/setup', '/admin/2fa/enable'].includes(url.pathname) && mfaFor(db.read(), actor)) throw forbid(mfaReq() ? 'Turn on two-step sign-in first. This server requires it for admins.' : 'Turn on two-step sign-in first. Your role needs it.');
      req.fvActor = actor; if (actor && actor.role === 'admin' && ADMIN_IDLE > 0) await adminIdle(actor, req.method !== 'GET' || url.pathname === '/me/active'); req.fvPath = url.pathname;
      const out = await r.fn({ req, raw, body, params, actor, ip }); if (out && out.__html) { res.writeHead(out.status || 200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'", 'Referrer-Policy': 'no-referrer' }); res.end(out.__html); return; } if (out && out.__json) { res.writeHead(200, { 'Content-Type': out.__type || 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(out.__json)); return; } send(200, out);
    } catch (e) {
      if (e instanceof HttpError && e.status === 403 && req.fvActor && req.fvActor.email) { try { await auditDenied(req.fvActor, req.method, req.fvPath || '', e.message); } catch { /* the answer is still the refusal */ } }
      if (e instanceof HttpError) return send(e.status, { error: e.message, ...(e.extra || {}) });
      log('unhandled', e && e.stack); send(500, { error: 'Something went wrong on our side.' });
    }
  });
  server.requestTimeout = 30_000; server.headersTimeout = 15_000; server.keepAliveTimeout = 65_000; server.maxHeadersCount = 60;
  let timer = null, timer2 = null;
  return { server, db, sweep, dispatchSweep, flush: () => E.runOutbox(db, provider, clock()), lastActivity: () => lastHit, setKeepAlive: k => { app_ka_ref.v = k; }, listen: (port, host = '0.0.0.0') => new Promise(r => server.listen(port, host, () => { timer = setInterval(() => sweep().catch(e => log('sweep', e.message)), 60e3); timer2 = setInterval(() => dispatchSweep().catch(e => log('dispatch', e.message)), 4e3); timer.unref(); timer2.unref(); r(server.address().port); })), close: async () => { clearInterval(timer); clearInterval(timer2); if (leaseOn && leader) { try { await db.lease.release(ME); } catch { /* the lease runs out by itself */ } leader = false; } server.closeAllConnections(); return new Promise(r => server.close(() => { if (db.close) db.close(); r(); })); }, ensureLeader, isLeader: () => fresh(), instanceId: ME };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv[2] === 'copy-db') {
  try { const r = await copyDb(process.argv[3], process.argv[4], { force: process.argv.includes('--force'), log: console.log }); console.log(`Copied and checked: ${r.collections} collections, ${r.rows} records, no differences (${r.from} -> ${r.to}).`); process.exit(0); }
  catch (e) { console.error('Copy failed: ' + e.message); process.exit(1); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv[2] === 'restore-backup') {
  try { const fsx = await import('node:fs'), pth = await import('node:path'); const j = JSON.parse(decryptBackup(fsx.readFileSync(process.argv[3]), process.env.FV_BACKUP_KEY).toString('utf8')); const jf = Array.isArray(j.__files) ? j.__files : [], man = Array.isArray(j.__filemanifest) ? j.__filemanifest : []; delete j.__files; delete j.__filemanifest;
    const fi = process.argv.indexOf('--files'), fdir = fi > 0 ? process.argv[fi + 1] : ''; if (fdir) for (const n of fsx.readdirSync(fdir).filter(x => /\.fvf$/.test(x))) { const x = JSON.parse(decryptBackup(fsx.readFileSync(pth.join(fdir, n)), process.env.FV_BACKUP_KEY).toString('utf8')); if (!jf.some(y => y.id === x.id)) jf.push(x); }
    const miss = man.filter(m => { const x = jf.find(y => y.id === m.id); return !x || crypto.createHash('sha256').update(Buffer.from(x.b64, 'base64')).digest('hex') !== m.sha; });
    if (miss.length && !process.argv.includes('--force')) throw new Error(miss.length + ' evidence file(s) named in this backup are missing or damaged (first: ' + miss[0].id + '). Put the matching fvfile-*.fvf copies in a folder and add --files <folder>, or add --force to restore without them.');
    const r = await writeChecked({ ...emptyData(), ...j }, 'backup file', process.argv[4], { force: process.argv.includes('--force'), log: console.log, blobSrc: { ids: async () => jf.map(x => x.id), get: async id => { const x = jf.find(y => y.id === id); return x ? { meta: x.meta, buf: Buffer.from(x.b64, 'base64') } : null; } } }); console.log(`Restored and checked: ${r.collections} collections, ${r.files || 0} files, ${r.rows} records (backup file -> ${r.to}).`); process.exit(0); }
  catch (e) { console.error('Restore failed: ' + e.message); process.exit(1); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  /* The built-in mock "pays" instantly and credits wallets for nothing, so it must be asked for by name and is never for real customers. */
  if (!process.env.PAYSTACK_SECRET_KEY && process.env.FV_ALLOW_MOCK_PAYMENTS !== '1') { console.error('No payment provider is set. Set PAYSTACK_SECRET_KEY (a sk_test_ key is fine for testing), or FV_ALLOW_MOCK_PAYMENTS=1 for a demo with no real or test money.'); process.exit(1); }
  if (process.env.FV_ALLOW_MOCK_PAYMENTS === '1' && !process.env.PAYSTACK_SECRET_KEY) console.warn('WARNING: mock payments are on. Wallets can be topped up for free. Demo only.');
  const provider = process.env.PAYSTACK_SECRET_KEY ? paystackProvider({ secret: process.env.PAYSTACK_SECRET_KEY }) : mockProvider();
  const dbUrls = [process.env.DATABASE_URL, process.env.DATABASE_URL_2].filter(Boolean), pg = dbUrls.length ? await openPgPair(dbUrls, emptyData(), { log: (...a) => console.log(new Date().toISOString(), ...a) }) : null;
  const app = createApp({ failover: !!pg && process.env.FV_FAILOVER !== '0', db: pg || undefined, dir: process.env.FV_DATA || './data', provider, notifier: notifierFromEnv(), rateLimit: +process.env.FV_RATE_LIMIT || 1500 });
  const KA_MIN = process.env.FV_DB_KEEPALIVE_MIN === undefined ? 4 : +process.env.FV_DB_KEEPALIVE_MIN; /* 0 turns it off */
  const ka = pg ? startKeepAlive({ db: pg, activity: app.lastActivity, everyMin: KA_MIN, activeWindowMin: +process.env.FV_DB_KEEPALIVE_ACTIVE_MIN || 60, maxMinPerDay: +process.env.FV_DB_KEEPALIVE_MAX_MIN_DAY || 600, always: process.env.FV_DB_KEEPALIVE_ALWAYS === '1', log: (w, m) => console.warn(w + ': ' + m) }) : null; app.setKeepAlive(ka);
  /* one stray failed promise must not take the whole server down mid-request; a truly broken state still stops it, and the other copy takes over */
  process.on('unhandledRejection', e => console.error('unhandled rejection:', String((e && e.message) || e).slice(0, 300)));
  process.on('uncaughtException', e => { console.error('fatal:', String((e && e.message) || e).slice(0, 300)); app.close().finally(() => process.exit(1)); setTimeout(() => process.exit(1), 5000).unref(); });
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { app.close().finally(() => process.exit(0)); });   // hand the lease over at once when this copy is stopped
  app.listen(+process.env.PORT || 8787, '0.0.0.0').then(p => console.log(`FoodVerse API on :${p} using the ${provider.name} payment provider and ${pg ? 'PostgreSQL' : 'file'} storage`));
}
