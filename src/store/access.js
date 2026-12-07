import { r2 } from '../data/money.js';
import * as C from '../engine/contract';
import * as K from '../engine/catering';
import { stockSync, defBooks, booksOf } from '../data/books';
import * as RF from '../data/refunds';
import * as TR from '../data/trust';
import * as PB from '../data/playbooks';
import * as MD from '../data/moderation';
import * as CP from '../data/comp';
import * as ZN from '../data/zones';
import * as FL from '../data/fleet';
import * as MM from '../data/menumod';
import * as PR from '../data/pricing';
import * as AT from '../core/attach';
import * as CS from '../data/cases';
import * as AC from '../data/accountability';
import * as LG from '../data/legal';
import * as RG from '../data/register';
import * as OP from '../data/opsrec';
import * as PF from '../data/profiles';
import * as GEO from '../data/geo';
import * as LP from '../data/locperm';
import * as FLD from '../data/fleets';
const LP_WHO = s => { const email = (s.session && s.session.email) || 'chuks@foodverse.app', l = FLD.findByEmail(s, email) || (s.fleetMe ? { fleet: { id: s.fleetMe.fleet }, rider: { riderId: s.fleetMe.riderId } } : null); return { email, riderId: l && l.rider && (l.rider.riderId || l.rider.id), fleet: l && l.fleet && l.fleet.id, zone: s.courier.zone || 'Victoria Island' }; };
import * as ETA from '../data/eta';
import * as BK from '../data/recbooks';
import * as TP from '../data/totp';
import { uid, isoDay, addDays, DAYS, serviceTs, naira, setDisplay, VAT } from '../core/format';
import { onExport as __onExport } from '../core/exporthook';
import { KEY, S, STORE_CAP, T, hooks, pw, set, storeChars, storeInfo, sub } from './core';
import { admLog, by, cartTotals, commLog, cur, distFor, promoUses, pushN, restId, restOf } from './selectors';
import { DENY, EXEC, adminRole, allow, approversFor, gate, hasPerm, raw, restCan } from './gov';
import { mergeOrders, req, restListSync, srvHooks, srvOn, srvOrd, tokenOf } from './server';
import { A } from './actions';
import { reasonOk } from './verif';
import { hours } from './seed';



/* ============ Access control (review, revoke, time limits) and the shared case record ============ */
const accOf = email => S.accounts.find(a => a.email === email && a.role === 'admin');
const putC = (fn, action, target, detail, chg) => set(s => { const n = { ...s, cases: fn(CS.casesOf(s)) }; return action ? admLog(n, action, target, detail, chg) : n; });
const caseOf = id => CS.casesOf(S).list.find(c => c.id === id);
const mapCase = (id, f) => c => c.id === id ? f(c) : c;

/* ---------- refunds: three keys, held by different people ---------- */
const putR = (fn, action, target, detail) => set(s => { const n = { ...s, refunds: fn(RF.refundsOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const refundOf = id => RF.refundsOf(S).list.find(r => r.id === id);
const mapR = (id, f) => r => r.id === id ? f(r) : r;
/* other eligible people for a key, excluding those who already hold another key on this refund */
const othersFor = (perm, exclude) => S.accounts.filter(a => a.role === 'admin' && !a.revoked && !(a.expires && a.expires < Date.now()) && hasPerm(a.adminRole, perm) && !exclude.includes(a.email));
const isSuper = email => { const a = S.accounts.find(x => x.email === email); return !!a && hasPerm(a.adminRole, '*'); };

/* ---------- fraud and trust: trust staff recommend, a different admin decides ---------- */
const putT = (fn, action, target, detail) => set(s => { const n = { ...s, trust: fn(TR.trustOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const flagOf = id => TR.trustOf(S).flags.find(f => f.id === id);
const mapT = (id, f) => x => x.id === id ? f(x) : x;
const canTrust = () => allow('risk') || allow('suspend') || allow('resolve') || allow('*');

/* ---------- food-safety playbooks ---------- */
const putPB = (fn, action, target, detail) => set(s => { const n = { ...s, playbooks: fn(PB.playbooksOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const canPB = () => allow('foodsafety') || allow('resolve') || allow('*');

/* ---------- review moderation ---------- */
const putM = (fn, action, target, detail) => set(s => { const n = { ...s, moderation: fn(MD.modOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const itemOf = id => MD.modOf(S).items.find(i => i.id === id);
const mapM = (id, f) => x => x.id === id ? f(x) : x;
const canMod = () => allow('risk') || allow('merchant') || allow('resolve') || allow('*');

/* ---------- compensation catalogue and service targets ---------- */
const putK = (fn, action, target, detail) => set(s => { const n = { ...s, comp: fn(CP.compOf(s)) }; return action ? admLog(n, action, target, detail) : n; });

/* ---------- delivery zones: fee changes and new zones need a second admin when one can approve ---------- */
const putZ = (fn, action, target, detail, chg) => set(s => { const n = { ...s, zones: fn(ZN.zonesOf(s)) }; return action ? admLog(n, action, target, detail, chg) : n; });
const zoneOf = id => ZN.zonesOf(S).list.find(z => z.id === id);
const zRaw = {
  add: p => putZ(Z => ({ ...Z, n: Z.n + 1, list: [...Z.list, { id: 'ZN-' + String(Z.n + 1).padStart(3, '0'), name: p.name, areas: p.areas, fee: p.fee, status: 'active', note: p.note || '' }] }), 'zone.added', p.name, p.areas.join(', ') + (p.fee == null ? ' · standard fee' : ' · fee ' + p.fee)),
  fee: (id, fee) => putZ(Z => ({ ...Z, list: Z.list.map(z => z.id === id ? { ...z, fee } : z) }), 'zone.fee', id, fee == null ? 'standard fee' : String(fee)),
  rules: (id, rules) => putZ(Z => ({ ...Z, list: Z.list.map(z => z.id === id ? { ...z, rules: { ...(z.rules || {}), ...rules } } : z) }), 'zone.rules', id, Object.keys(rules).join(', '), Object.keys(rules).map(k => ({ k, from: ((ZN.zonesOf(S).list.find(z => z.id === id) || {}).rules || {})[k], to: rules[k] }))),
};
const zGuard = (type, summary, payload) => { if (approversFor(S, 'zones').length) return gate(type, summary, payload, 'zones'); EXEC[type](payload); set(s => admLog(s, 'zone.solo', summary, 'No other admin could approve, so it applied at once')); return { ok: true, solo: true }; };
const feeParse = v => (v === '' || v == null ? { ok: true, v: null } : Number(v) >= 0 ? { ok: true, v: Math.round(Number(v)) } : { ok: false });

/* ---------- information register: owners, access, retention and class are set by compliance or the Super admin ---------- */
const RGF = { mand: v => ['', 'Mandatory', 'Optional'].includes(v), prio: v => ['P0', 'P1', 'P2', 'P3'].includes(v), sens: v => [1, 2, 3, 4, 5].includes(Number(v)) };

/* ---------- restaurant operating records and menu detail: set by onboarding or merchant staff, every change logged with a reason ---------- */
const OPSEC = { profile: OP.PROFILE, kitchen: OP.KITCHEN, commercial: OP.COMMERCIAL, branch: OP.BRANCH };
const canOps = () => allow('restprofile') || allow('*');
const clean = (defs, patch) => { const q = {}, bad = []; for (const d of defs) { if (patch[d[0]] === undefined) continue; let v = String(patch[d[0]]).trim().slice(0, 600); if (d[2] === 'number' && v !== '') { const n = Number(v); if (!(n >= 0) || !isFinite(n)) { bad.push(d[1]); continue; } if (d[0] === 'lat' && n > 90) { bad.push(d[1]); continue; } if (d[0] === 'lng' && n > 180) { bad.push(d[1]); continue; } v = String(n); } if (d[2] === 'yn' && !['', 'yes', 'no'].includes(v)) { bad.push(d[1]); continue; } if (d[2] === 'recall' && v && !OP.RECALL[v]) { bad.push(d[1]); continue; } if (d[2] === 'nut' && v && !OP.NUTSRC[v]) { bad.push(d[1]); continue; } q[d[0]] = v; } return { q, bad }; };
const putOps = (fn, action, target, detail, chg) => set(s => { const O = OP.opsOf(s); return admLog({ ...s, restOps: { ...fn({ n: O.n + 1, rest: O.rest, dish: O.dish }) } }, action, target, detail, chg); });
const devOf = () => { try { const u = navigator.userAgent || ''; const b = /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'Browser', o = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : ''; return b + (o ? ' on ' + o : ''); } catch (e) { return 'Unknown'; } };
const sessLog = (email, role, event, mfa) => set(s => ({ ...s, admin: { ...s.admin, sessions: [{ id: 'SE-' + Date.now().toString(36) + Math.floor(Math.random() * 99), at: Date.now(), email: String(email || '').toLowerCase().slice(0, 120), role: role || '', event, method: mfa === 'on' ? 'password and authenticator code' : 'password', mfa: mfa || 'off', device: devOf() }, ...((s.admin && s.admin.sessions) || [])].slice(0, 200) } }));

/* ---------- live rider location during a delivery, trail, and proof-of-delivery photo ---------- */
const TRAIL_MAX = 80, POD_KEEP = 15, POD_MAX = 120000;
const patchLocal = (s, id, fn) => ({ ...s, orders: s.orders.map(o => o.id === id ? fn(o) : o) });

/* ---------- two-step sign-in for admin and restaurant accounts (authenticator app) ---------- */
const meAcct = () => S.accounts.find(x => x.email === S.session.email);

/* ---------- courier welfare and dispatch rules ---------- */
const putF = (fn, action, target, detail) => set(s => { const n = { ...s, fleet: fn(FL.fleetOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const repOf = id => FL.fleetOf(S).reports.find(r => r.id === id);
const mapF = (id, f) => r => r.id === id ? f(r) : r;
const canFleet = () => allow('fleet') || allow('dispatch') || allow('*');

/* ---------- menu and catalogue moderation ---------- */
const putMM = (fn, action, target, detail) => set(s => { const n = { ...s, menumod: fn(MM.menuModOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const mmOf = id => MM.menuModOf(S).items.find(i => i.id === id);
const mapMM = (id, f) => x => x.id === id ? f(x) : x;
const canMM = () => allow('merchant') || allow('risk') || allow('foodsafety') || allow('resolve') || allow('*');

/* ---------- pricing governance ---------- */
const putPR = (fn, action, target, detail) => set(s => { const n = { ...s, pricing: fn(PR.pricingOf(s)) }; return action ? admLog(n, action, target, detail) : n; });

/* ---------- delivery exceptions: assignment stamp, rider release, failed delivery ---------- */
const FAIL_REASONS = [['no_answer', 'Customer did not answer'], ['wrong_address', 'Address could not be found'], ['refused', 'Customer refused the order'], ['unsafe', 'Unsafe to deliver'], ['no_access', 'Could not get access to the building'], ['other', 'Another reason']];

/* hours and the maintenance window are also kept on the live server, which refuses orders from every phone */
function pushRules(patch, reason) { if (!('operatingHours' in patch || 'maintWindow' in patch) || !srvOn() || !tokenOf('admin')) return; const c = S.admin.cfg;
  req('POST', '/admin/platform', { operatingHours: c.operatingHours || null, maintWindow: c.maintWindow || null, reason: String(reason || 'Updated in the admin console') }, 'admin').then(() => restListSync('admin')).catch(e => srvHooks.error('The server did not take the hours or maintenance window (' + e.message + ').')); }

/* the phone also reports each notice it raises to the server log (best effort; the device's own copy is kept either way) */
function reportComm(to, category, trigger) { try { const role = ['customer', 'restaurant', 'courier', 'admin', 'chef', 'partner'].find(r => srvOn() && tokenOf(r)); if (role) req('POST', '/comm/note', { to, category, trigger: String(trigger || '') }, role).catch(() => {}); } catch (e) { /* offline */ } }
export function install_access_0() {
A.access = {
  revoke: (email, reason) => {
    if (!allow('access') && !allow('*')) return DENY; const a = accOf(email); if (!a) return { error: 'Admin not found.' };
    if (!reasonOk(reason, 8)) return { error: 'Give a reason (at least 8 characters).' };
    if (email === S.session.email) return { error: 'You cannot end your own access.' };
    if (a.revoked) return { error: 'Access already ended.' };
    if ((a.adminRole || 'super') === 'super' && AC.supers(S).length <= 1) return { error: 'This is the last Super Admin. Add another before ending this one.' };
    set(s => admLog({ ...s, accounts: s.accounts.map(x => x.email === email ? { ...x, revoked: Date.now() } : x) }, 'access.revoked', email, String(reason).trim())); return { ok: true };
  },
  restore: (email, reason) => {
    if (!allow('*')) return DENY; const a = accOf(email); if (!a || !a.revoked) return { error: 'That admin\u2019s access is not ended.' }; if (!reasonOk(reason, 8)) return { error: 'Give a reason (at least 8 characters).' };
    set(s => admLog({ ...s, accounts: s.accounts.map(x => x.email === email ? { ...x, revoked: undefined } : x) }, 'access.restored', email, String(reason).trim())); return { ok: true };
  },
  setExpiry: (email, iso) => {
    if (!allow('*')) return DENY; const a = accOf(email); if (!a) return { error: 'Admin not found.' };
    const ts = iso ? Date.parse(iso + 'T23:59:59') : null; if (iso && !Number.isFinite(ts)) return { error: 'Enter a real date.' }; if (ts && ts < Date.now()) return { error: 'That date has passed.' };
    set(s => admLog({ ...s, accounts: s.accounts.map(x => x.email === email ? { ...x, expires: ts || undefined } : x) }, 'access.time-limit', email, iso || 'removed')); return { ok: true };
  },
  signOff: note => {
    if (!allow('access') && !allow('*')) return DENY; if (!reasonOk(note, 5)) return { error: 'Write what you reviewed.' };
    set(s => admLog({ ...s, admin: { ...s.admin, accessReviews: [{ at: Date.now(), by: s.session.email, note: String(note).trim() }, ...(s.admin.accessReviews || [])].slice(0, 20) } }, 'access.review-signed', 'Admin access', String(note).trim())); return { ok: true };
  },
};
A.cases = {
  open: f => {
    if (!allow('cases') && !allow('resolve') && !allow('*')) return DENY; const summary = String(f.summary || '').trim(); if (summary.length < 5) return { error: 'Say what happened (at least 5 characters).' };
    if (!CS.KINDS[f.kind]) return { error: 'Pick the kind of case.' }; let id;
    const det = CS.partiesFrom(S, (f.subject || '') + ' ' + summary); putC(C => { id = 'CASE-' + String(C.n + 1).padStart(4, '0'); const steps = (f.depts && f.depts.length ? f.depts : CS.SUGGEST[f.kind]).map(d => ({ dept: d, task: CS.DEPTS[d].does, status: 'todo', owner: '', note: '', at: null }));
      return { ...C, n: C.n + 1, list: [{ id, kind: f.kind, category: CS.CATEGORIES[f.category] ? f.category : 'other', priority: CS.PRIORITY[f.priority] ? f.priority : 'normal', subject: String(f.subject || '').trim(), summary, status: 'open', owner: S.session.email, opened: Date.now(), by: S.session.email, steps, links: f.link ? [f.link, ...det.links.filter(l => l.ref !== f.link.ref)] : det.links, parties: det.parties, log: [], notes: [], closed: null }, ...C.list] }; }, 'case.opened', 'case', summary); 
    return { ok: true, id };
  },
  route: (id, dept, task) => { if (!allow('cases') && !allow('*')) return DENY; const c = caseOf(id); if (!c || c.status === 'closed') return { error: 'Case not open.' }; if (!CS.DEPTS[dept]) return { error: 'Unknown department.' }; if (c.steps.some(x => x.dept === dept && x.status !== 'done')) return { error: 'That department already has an open step.' };
    putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, steps: [...k.steps, { dept, task: String(task || CS.DEPTS[dept].does), status: 'todo', owner: '', note: '', at: null }] }))) }), 'case.routed', id, CS.DEPTS[dept].label); return { ok: true }; },
  setPriority: (id, priority) => { if (!allow('cases') && !allow('*')) return DENY; if (!CS.PRIORITY[priority]) return { error: 'Pick a priority.' }; const c = caseOf(id); if (!c) return { error: 'Case not found.' }; putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, priority }))) }), 'case.priority', id, (c.priority || 'normal') + ' → ' + priority, [{ k: 'priority', from: c.priority || 'normal', to: priority }]); return { ok: true }; },
  rate: (id, score, note) => { if (!allow('cases') && !allow('*')) return DENY; const c = caseOf(id); if (!c) return { error: 'Case not found.' }; if (c.status !== 'closed') return { error: 'Record satisfaction after the case is closed.' }; const n = Math.round(Number(score)); if (!(n >= 1 && n <= 5)) return { error: 'Score is 1 to 5.' }; putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, csat: { score: n, note: String(note || '').trim().slice(0, 300), at: Date.now(), by: S.session.email } }))) }), 'case.satisfaction', id, n + ' of 5'); return { ok: true }; },
  take: (id, idx) => { if (!allow('cases') && !allow('*')) return DENY; const c = caseOf(id); if (!c || !c.steps[idx]) return { error: 'Step not found.' }; putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, steps: k.steps.map((x, i) => i === idx ? { ...x, status: 'doing', owner: S.session.email } : x) }))) }), 'case.step-taken', id, CS.DEPTS[c.steps[idx].dept].label); return { ok: true }; },
  finish: (id, idx, note) => { if (!allow('cases') && !allow('*')) return DENY; const c = caseOf(id); if (!c || !c.steps[idx]) return { error: 'Step not found.' }; if (!reasonOk(note, 5)) return { error: 'Write the outcome of this step.' };
    putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, steps: k.steps.map((x, i) => i === idx ? { ...x, status: 'done', owner: x.owner || S.session.email, note: String(note).trim(), at: Date.now() } : x) }))) }), 'case.step-done', id, CS.DEPTS[c.steps[idx].dept].label + ': ' + String(note).trim()); return { ok: true }; },
  note: (id, text) => { if (!allow('cases') && !allow('*')) return DENY; if (!reasonOk(text, 3)) return { error: 'Write a note.' }; const c = caseOf(id); if (!c) return { error: 'Case not found.' }; putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, notes: [{ at: Date.now(), by: S.session.email, text: String(text).trim() }, ...k.notes] }))) }), 'case.note', id, ''); return { ok: true }; },
  link: (id, module, ref) => { if (!allow('cases') && !allow('*')) return DENY; const c = caseOf(id); if (!c) return { error: 'Case not found.' }; if (!String(ref || '').trim()) return { error: 'Give the reference.' }; putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, links: [...k.links, { module, ref: String(ref).trim() }] }))) }), 'case.linked', id, module + ' ' + ref); return { ok: true }; },
  close: (id, reason) => { if (!allow('cases') && !allow('*')) return DENY; const c = caseOf(id); if (!c || c.status === 'closed') return { error: 'Case not open.' }; if (!reasonOk(reason, 8)) return { error: 'Write how it was resolved (at least 8 characters).' };
    const open = CS.openSteps(c); if (open.length) return { error: open.length + ' department step' + (open.length > 1 ? 's are' : ' is') + ' still open. Finish them first.' };
    putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, status: 'closed', closed: { at: Date.now(), by: S.session.email, reason: String(reason).trim() } }))) }), 'case.closed', id, String(reason).trim()); return { ok: true }; },
  reopen: (id, reason) => { if (!allow('cases') && !allow('*')) return DENY; const c = caseOf(id); if (!c || c.status !== 'closed') return { error: 'Case is not closed.' }; if (!reasonOk(reason, 8)) return { error: 'Say why it is being reopened.' }; putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, status: 'open', closed: null }))) }), 'case.reopened', id, String(reason).trim()); return { ok: true }; },
};
/* People on a case, a log of every message and call, and evidence. Each entry is stamped with who and when, and the case's first response clock starts on the first outbound contact. */
{
  const gate = () => (allow('cases') || allow('*')) ? null : DENY, find = id => caseOf(id), openC = id => { const c = find(id); return !c ? { error: 'Case not found.' } : c.status === 'closed' ? { error: 'This case is closed. Reopen it first.' } : null; };
  const clean = (x, n) => String(x || '').trim().slice(0, n);
  const addLog = (id, e, action, detail, outbound) => putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, ...(outbound && !k.firstResponse ? { firstResponse: Date.now() } : {}), log: [...(k.log || []), { id: uid('CL'), at: Date.now(), by: S.session.email, ...e }].slice(-400) }))) }), action, id, detail);
  const partyOf = (c, i) => (c.parties || [])[i];
  Object.assign(A.cases, {
    addParty: (id, p) => { const d = gate() || openC(id); if (d) return d; if (!CS.PARTY_ROLES[p && p.role]) return { error: 'Pick who this person is.' }; if (clean(p.name, 80).length < 2) return { error: 'Enter their name.' };
      const c = find(id); if ((c.parties || []).some(x => x.role === p.role && x.name.toLowerCase() === clean(p.name, 80).toLowerCase())) return { error: 'They are already on this case.' };
      putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, parties: [...(k.parties || []), { role: p.role, name: clean(p.name, 80), ref: clean(p.ref, 40), phone: clean(p.phone, 24) }] }))) }), 'case.party-added', id, CS.PARTY_ROLES[p.role] + ': ' + clean(p.name, 80)); return { ok: true }; },
    setPhone: (id, i, phone) => { const d = gate() || openC(id); if (d) return d; const c = find(id); if (!partyOf(c, i)) return { error: 'Person not found.' }; const t = clean(phone, 24); if (t && !/^[+0-9 ()-]{6,24}$/.test(t)) return { error: 'Enter a phone number with digits only.' };
      putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, parties: k.parties.map((x, j) => j === i ? { ...x, phone: t } : x) }))) }), 'case.phone-set', id, c.parties[i].name); return { ok: true }; },
    /* In the app: goes to the person's phone as a notification with a thread they can reply in. Other channels: a record of what was sent or said outside the app. */
    message: (id, i, f) => { const d = gate() || openC(id); if (d) return d; const c = find(id), p = partyOf(c, i); if (!p) return { error: 'Pick who the message is for.' }; const text0 = clean(f && f.text, 1500); if (text0.length < 3) return { error: 'Write the message.' };
      const ch = CS.CHANNELS[f.channel] ? f.channel : 'inapp', dir = f.dir === 'in' ? 'in' : 'out';
      /* an outgoing message names the order or booking it is about, so the person can tell which transaction it refers to */
      const refs = [...new Set((c.links || []).map(l => String(l.ref || '').trim()).filter(Boolean))].slice(0, 3), text = dir === 'out' && refs.length && !refs.some(r => text0.includes(r)) ? 'About ' + refs.join(', ') + ': ' + text0 : text0;
      if (ch === 'inapp') { if (dir === 'in') return { error: 'Replies in the app arrive by themselves. Use another channel to record what they said.' }; if (!CS.APP_ROLE[p.role]) return { error: p.name + ' has no app. Use phone, SMS, WhatsApp or email.' }; A.adm.messageParties(id, [p.role], text, f.reply !== false); putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, firstResponse: k.firstResponse || Date.now() }))) })); return { ok: true }; }
      addLog(id, { kind: 'message', dir, party: p.role, partyName: p.name, channel: ch, text }, 'case.message', (dir === 'out' ? 'To ' : 'From ') + p.name + ' by ' + CS.CHANNELS[ch] + ': ' + text.slice(0, 80), dir === 'out'); return { ok: true }; },
    call: (id, i, f) => { const d = gate() || openC(id); if (d) return d; const c = find(id), p = partyOf(c, i); if (!p) return { error: 'Pick who you called.' }; if (!CS.OUTCOMES[f && f.outcome]) return { error: 'Say how the call went.' };
      const mins = Math.max(0, Math.min(180, Math.round(Number(f.mins) || 0))), text = clean(f.text, 800); if (f.outcome === 'reached' && text.length < 5) return { error: 'Write what was said.' };
      addLog(id, { kind: 'call', dir: f.dir === 'in' ? 'in' : 'out', party: p.role, partyName: p.name, channel: 'phone', outcome: f.outcome, mins, text, phone: p.phone || '' }, 'case.call', (f.dir === 'in' ? 'Call from ' : 'Called ') + p.name + ': ' + CS.OUTCOMES[f.outcome], f.dir !== 'in'); return { ok: true }; },
    evidence: (id, f) => { const d = gate() || openC(id); if (d) return d; const label = clean(f && f.label, 80), text = clean(f && f.text, 1500), files = Array.isArray(f && f.files) ? f.files : [];
      if (label.length < 3) return { error: 'Name the evidence, like "Photo of the sealed bag".' }; if (files.length > AT.MAX_COUNT) return { error: 'At most ' + AT.MAX_COUNT + ' files at a time.' };
      const chk = A.evidence.check(files); if (chk.error) return chk;
      const meta = files.length ? A.evidence.keep(files).meta : [];
      addLog(id, { kind: 'evidence', dir: 'internal', text: label + (text ? ': ' + text : ''), party: f.party || '', ...(meta.length ? { files: meta } : {}) }, 'case.evidence', label + (meta.length ? ' (' + meta.length + (meta.length === 1 ? ' file)' : ' files)') : ''), false); return { ok: true, files: meta.length }; },
    /* look up an order or booking number and add the customer, restaurant, courier, chef or caterer on it */
    findParties: (id, ref) => { const d = gate() || openC(id); if (d) return d; const c = find(id), q = clean(ref, 200); if (!q) return { error: 'Type the order or booking number, like FV-1042 or HC-20344.' };
      const det = CS.partiesFrom(S, q); if (!det.links.length) return { error: 'No order or booking found with "' + q + '". Check the number.' };
      const have = new Set((c.parties || []).map(x => x.role + '|' + x.name)), add = det.parties.filter(x => !have.has(x.role + '|' + x.name)), lk = det.links.filter(l => !(c.links || []).some(x => x.ref === l.ref));
      if (add.length || lk.length) putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, parties: [...(k.parties || []), ...add], links: [...(k.links || []), ...lk] }))) }), 'case.parties-found', id, det.links.map(l => l.ref).join(', ') + ': ' + add.map(x => x.name).join(', '));
      return { ok: true, added: add.length, names: add.map(x => x.name), links: det.links.map(l => l.ref) }; },
    timeline: id => { const c = find(id); return c ? CS.timelineOf(S, c) : []; },
    contacts: id => { const c = find(id); return c ? CS.contactState(S, c) : []; },
    refreshParties: id => { const d = gate() || openC(id); if (d) return d; const c = find(id), det = CS.partiesFrom(S, c.subject + ' ' + c.summary + ' ' + (c.links || []).map(l => l.ref).join(' ')); const have = new Set((c.parties || []).map(x => x.role + '|' + x.name)), add = det.parties.filter(x => !have.has(x.role + '|' + x.name)), lk = det.links.filter(l => !(c.links || []).some(x => x.ref === l.ref));
      if (!add.length && !lk.length) return { ok: true, added: 0 }; putC(C => ({ ...C, list: C.list.map(mapCase(id, k => ({ ...k, parties: [...(k.parties || []), ...add], links: [...(k.links || []), ...lk] }))) }), 'case.parties-found', id, add.map(x => x.name).join(', ')); return { ok: true, added: add.length }; },
  });
}
A.refunds = {
  request: f => {
    if (!allow('refunds.request') && !allow('*')) return DENY;
    const o = S.orders.find(x => x.id === f.order); if (!o || o.kind === 'chef') return { error: 'Pick a food order.' };
    if (o.status !== 'delivered') return { error: 'Only delivered orders are refunded here. Cancelled or declined orders were already refunded.' };
    const amount = r2(Number(f.amount)); if (!(amount > 0)) return { error: 'Enter the amount to refund.' };
    const left = RF.refundable(S, o); if (amount > left) return { error: 'At most ' + left + ' can still be refunded on this order.' };
    if (!RF.REASONS[f.reason]) return { error: 'Pick a reason.' }; if (!RF.BEARERS[f.bearer]) return { error: 'Say who bears the cost.' };
    if (!reasonOk(f.note, 8)) return { error: 'Write what happened (at least 8 characters).' };
    let id; putR(R => { id = 'RF-' + String(R.n + 1).padStart(4, '0'); return { ...R, n: R.n + 1, list: [{ id, order: o.id, amount, reason: f.reason, bearer: f.bearer, method: f.method === 'credit' ? 'credit' : 'original', note: String(f.note).trim(), caseId: f.caseId || '', status: 'requested', requestedBy: S.session.email, requestedAt: Date.now() }, ...R.list] }; }, 'refund.requested', o.id, id + ' · ' + amount);
    return { ok: true, id };
  },
  approve: (id, note) => {
    if (!allow('refunds.approve') && !allow('*')) return DENY;
    const r = refundOf(id); if (!r) return { error: 'Refund not found.' }; if (r.status !== 'requested') return { error: 'This refund is not waiting for approval.' };
    const lim = S.admin.cfg.dualAbove == null ? 100000 : S.admin.cfg.dualAbove;
    if (lim > 0 && r.amount >= lim && !isSuper(S.session.email)) return { error: 'Refunds of this size need a Super admin to approve.' };
    let solo = false;
    if (S.session.email === r.requestedBy) { if (othersFor('refunds.approve', [r.requestedBy]).filter(a => !(lim > 0 && r.amount >= lim) || hasPerm(a.adminRole, '*')).length) return { error: 'You asked for this refund, so someone else must approve it.' }; solo = true; }
    putR(R => ({ ...R, list: R.list.map(mapR(id, x => ({ ...x, status: 'approved', approvedBy: S.session.email, approvedAt: Date.now(), approveNote: String(note || '').trim(), soloApprove: solo }))) }), 'refund.approved', r.order, id + (solo ? ' · one person holding two keys' : ''));
    return { ok: true, solo };
  },
  decline: (id, reason) => {
    if (!allow('refunds.approve') && !allow('*')) return DENY; const r = refundOf(id); if (!r) return { error: 'Refund not found.' }; if (r.status !== 'requested') return { error: 'This refund is not waiting for approval.' };
    if (!reasonOk(reason, 8)) return { error: 'Say why it is declined.' };
    putR(R => ({ ...R, list: R.list.map(mapR(id, x => ({ ...x, status: 'declined', declinedBy: S.session.email, declinedAt: Date.now(), declineReason: String(reason).trim() }))) }), 'refund.declined', r.order, id); return { ok: true };
  },
  execute: (id, ref) => {
    if (!allow('refunds.execute') && !allow('*')) return DENY;
    const r = refundOf(id); if (!r) return { error: 'Refund not found.' };
    if (r.status === 'executed') return { error: 'Already paid out. Nothing was done twice.' }; if (r.status !== 'approved') return { error: 'Only an approved refund can be paid out.' };
    const o = S.orders.find(x => x.id === r.order); if (!o) return { error: 'Order not found.' };
    const paid = RF.refundsOf(S).list.filter(x => x.order === r.order && x.status === 'executed').reduce((n, x) => n + x.amount, 0); if (paid + r.amount > o.total) return { error: 'This would refund more than the order cost.' };
    const pr = String(ref || '').trim(); if (pr && RF.refundsOf(S).list.some(x => x.status === 'executed' && x.ref === pr)) return { error: 'That payment reference was already used on another refund.' };
    let solo = false;
    if (S.session.email === r.approvedBy || S.session.email === r.requestedBy) { if (othersFor('refunds.execute', [r.approvedBy, r.requestedBy]).length) return { error: 'Someone who neither asked for nor approved this refund must pay it out.' }; solo = true; }
    putR(R => ({ ...R, list: R.list.map(mapR(id, x => ({ ...x, status: 'executed', executedBy: S.session.email, executedAt: Date.now(), ref: pr, soloExecute: solo }))) }), 'refund.executed', r.order, id + ' · ' + r.amount + (solo ? ' · one person holding two keys' : ''));
    set(s => pushN(s, 'customer', { title: 'Refund on ' + r.order, body: 'A refund of ' + r.amount + ' has been issued ' + (r.method === 'credit' ? 'as FoodVerse credit.' : 'to your original payment.') }));
    return { ok: true, solo };
  },
  reverse: (id, reason) => {
    if (!allow('refunds.execute') && !allow('*')) return DENY; const r = refundOf(id); if (!r || r.status !== 'executed') return { error: 'Only a paid refund can be reversed.' }; if (!reasonOk(reason, 8)) return { error: 'Say why it is reversed.' };
    putR(R => ({ ...R, list: R.list.map(mapR(id, x => ({ ...x, status: 'reversed', reversedBy: S.session.email, reversedAt: Date.now(), reverseReason: String(reason).trim() }))) }), 'refund.reversed', r.order, id); return { ok: true };
  },
  settle: (id, note) => {
    if (!allow('refunds.execute') && !allow('*')) return DENY; const r = refundOf(id); if (!r || r.status !== 'executed' || r.bearer === 'platform') return { error: 'Nothing to recover on this refund.' };
    putR(R => ({ ...R, list: R.list.map(mapR(id, x => ({ ...x, settled: { at: Date.now(), by: S.session.email, note: String(note || '').trim() } }))) }), 'refund.recovered', r.order, id); return { ok: true };
  },
  setSla: h => { if (!allow('*')) return DENY; const n = Math.round(Number(h)); if (!(n >= 0)) return { error: 'Enter hours (0 turns the target off).' }; putR(R => ({ ...R, cfg: { ...R.cfg, slaHours: n } }), 'refund.sla', 'refunds', n + ' hours'); return { ok: true }; },
  closeDay: note => {
    if (!allow('refunds.execute') && !allow('*')) return DENY; const day = RF.todayKey(), R0 = RF.refundsOf(S);
    if (R0.closes.some(c => c.day === day)) return { error: 'Today is already closed.' };
    const open = RF.moneyChecks(S).filter(c => c.sev === 'red'); if (open.length) return { error: 'Fix the red checks first: ' + open[0].text };
    putR(R => ({ ...R, closes: [{ day, by: S.session.email, at: Date.now(), note: String(note || '').trim(), checks: RF.moneyChecks(S).length, paid: R.list.filter(r => r.status === 'executed' && RF.todayKey(r.executedAt) === day).length, countersign: null }, ...R.closes] }), 'day.closed', day, ''); return { ok: true };
  },
  countersign: day => {
    if (!allow('refunds.execute') && !allow('*')) return DENY; const c = RF.refundsOf(S).closes.find(x => x.day === day); if (!c) return { error: 'No close for that day.' }; if (c.countersign) return { error: 'Already countersigned.' };
    let solo = false; if (c.by === S.session.email) { if (othersFor('refunds.execute', [c.by]).length) return { error: 'A different admin must countersign the close.' }; solo = true; }
    putR(R => ({ ...R, closes: R.closes.map(x => x.day === day ? { ...x, countersign: { by: S.session.email, at: Date.now(), solo } } : x) }), 'day.countersigned', day, solo ? 'one person holding both signatures' : ''); return { ok: true, solo };
  },
};
A.trust = {
  open: f => {
    if (!canTrust()) return DENY; if (!f.key) return { error: 'Pick the person or business.' }; if (!TR.KINDS[f.kind]) return { error: 'Pick the kind of concern.' }; if (!TR.SEV[f.sev]) return { error: 'Pick how serious it is.' };
    if (!reasonOk(f.what, 10)) return { error: 'Describe what you saw (at least 10 characters).' };
    let id; putT(T => { id = 'FL-' + String(T.n + 1).padStart(4, '0'); return { ...T, n: T.n + 1, flags: [{ id, key: f.key, name: String(f.name || f.key), kind: f.kind, sev: f.sev, what: String(f.what).trim(), status: 'open', by: S.session.email, at: Date.now(), notes: [] }, ...T.flags] }; }, 'trust.flagged', f.key, id + ' · ' + f.kind); return { ok: true, id };
  },
  note: (id, text) => { if (!canTrust()) return DENY; if (!flagOf(id)) return { error: 'Flag not found.' }; if (!reasonOk(text, 3)) return { error: 'Write a note.' }; putT(T => ({ ...T, flags: T.flags.map(mapT(id, x => ({ ...x, notes: [{ at: Date.now(), by: S.session.email, text: String(text).trim() }, ...x.notes] }))) }), 'trust.note', id, ''); return { ok: true }; },
  recommend: (id, days, reason) => {
    if (!allow('risk') && !allow('*')) return DENY; const f = flagOf(id); if (!f || f.status !== 'open') return { error: 'Only an open flag can have a restriction recommended.' }; if (!reasonOk(reason, 10)) return { error: 'Say why a restriction is needed (at least 10 characters).' };
    const d = days === '' || days == null ? null : Math.round(Number(days)); if (d != null && !(d > 0)) return { error: 'Days must be a number, or blank for no end date.' };
    putT(T => ({ ...T, flags: T.flags.map(mapT(id, x => ({ ...x, status: 'recommended', rec: { by: S.session.email, at: Date.now(), days: d, reason: String(reason).trim() } }))) }), 'trust.recommended', f.key, id); return { ok: true };
  },
  decide: (id, approve, note) => {
    if (!allow('suspend') && !allow('*')) return DENY; const f = flagOf(id); if (!f || f.status !== 'recommended') return { error: 'No restriction is waiting for a decision.' }; if (!reasonOk(note, 5)) return { error: 'Write the reason for your decision.' };
    let solo = false;
    if (S.session.email === f.rec.by) { if (othersFor('suspend', [f.rec.by]).length) return { error: 'You recommended this, so a different admin must decide.' }; solo = true; }
    if (approve) { if (f.key.startsWith('name:')) return { error: 'This person has no account to restrict. Clear the flag or link an account.' }; raw.suspend(f.key, f.name, 'Trust and safety: ' + f.rec.reason, f.rec.days); }
    putT(T => ({ ...T, flags: T.flags.map(mapT(id, x => ({ ...x, status: approve ? 'restricted' : 'declined', decision: { by: S.session.email, at: Date.now(), note: String(note).trim(), solo } }))) }), approve ? 'trust.restricted' : 'trust.declined', f.key, id + (solo ? ' · one person holding both steps' : '')); return { ok: true, solo };
  },
  clear: (id, reason) => { if (!canTrust()) return DENY; const f = flagOf(id); if (!f || !(f.status === 'open' || f.status === 'recommended')) return { error: 'Nothing to clear.' }; if (!reasonOk(reason, 8)) return { error: 'Say why it is cleared.' };
    putT(T => ({ ...T, flags: T.flags.map(mapT(id, x => ({ ...x, status: 'cleared', cleared: { by: S.session.email, at: Date.now(), reason: String(reason).trim() } }))) }), 'trust.cleared', f.key, id); return { ok: true }; },
  setThreshold: n => { if (!allow('*')) return DENY; const v = Math.round(Number(n)); if (!(v >= 0)) return { error: 'Enter a number (0 turns it off).' }; putT(T => ({ ...T, cfg: { ...T.cfg, refundCount: v } }), 'trust.threshold', 'trust', String(v)); return { ok: true }; },
  setPromoUses: n => { if (!allow('*')) return DENY; const v = Math.round(Number(n)); if (!(v >= 0)) return { error: 'Enter a number (0 turns it off).' }; putT(T => ({ ...T, cfg: { ...T.cfg, promoUses: v } }), 'trust.promouses', 'trust', String(v)); return { ok: true }; },
};
A.playbook = {
  tick: (incId, stepId, note) => {
    if (!canPB()) return DENY; const inc = S.admin.incidents.find(x => x.id === incId); if (!inc) return { error: 'Incident not found.' };
    const P = PB.playbooksOf(S); if (!PB.stepsFor(P, inc.kind).some(x => x.id === stepId)) return { error: 'Step not found.' };
    if (((P.runs[incId] || {}).done || {})[stepId]) return { error: 'Already done.' }; if (!reasonOk(note, 3)) return { error: 'Write what was done.' };
    putPB(P => ({ ...P, runs: { ...P.runs, [incId]: { done: { ...((P.runs[incId] || {}).done || {}), [stepId]: { by: S.session.email, at: Date.now(), note: String(note).trim() } } } } }), 'playbook.step', incId, stepId); return { ok: true };
  },
  undo: (incId, stepId, reason) => {
    if (!canPB()) return DENY; const P = PB.playbooksOf(S), d = (P.runs[incId] || {}).done || {}; if (!d[stepId]) return { error: 'That step is not marked done.' }; if (!reasonOk(reason, 8)) return { error: 'Say why it is being reopened.' };
    putPB(P => { const nd = { ...P.runs[incId].done }; delete nd[stepId]; return { ...P, runs: { ...P.runs, [incId]: { done: nd, reopened: [...((P.runs[incId] || {}).reopened || []), { stepId, by: S.session.email, at: Date.now(), reason: String(reason).trim() }] } } }; }, 'playbook.reopened', incId, stepId + ': ' + String(reason).trim()); return { ok: true };
  },
  setSteps: (kind, lines) => {
    if (!allow('foodsafety') && !allow('*')) return DENY; if (!PB.KINDS.includes(kind)) return { error: 'Unknown incident type.' };
    const L = (lines || []).map(x => String(x).trim()).filter(Boolean); if (!L.length) return { error: 'Keep at least one step.' };
    const old = PB.stepsFor(PB.playbooksOf(S), kind), keep = t => (old.find(o => o.text === t) || {}).id;
    let n = old.length; putPB(P => ({ ...P, templates: { ...P.templates, [kind]: L.map(t => ({ id: keep(t) || kind + '-n' + (++n) + '-' + Date.now().toString(36), text: t })) } }), 'playbook.edited', kind, L.length + ' steps'); return { ok: true };
  },
};
A.moderation = {
  report: f => {
    if (!canMod()) return DENY; if (!MD.REASONS[f.reason]) return { error: 'Pick a reason.' }; const rating = Math.round(Number(f.rating)); if (!(rating >= 1 && rating <= 5)) return { error: 'Rating must be 1 to 5.' };
    if (!reasonOk(f.text, 3)) return { error: 'Copy in the review text.' }; if (!reasonOk(f.why, 8)) return { error: 'Say why this review is reported (at least 8 characters).' };
    let id; putM(M => { id = 'RV-' + String(M.n + 1).padStart(4, '0'); return { ...M, n: M.n + 1, items: [{ id, order: String(f.order || '').trim(), business: String(f.business || '').trim(), rating, text: String(f.text).trim(), reason: f.reason, why: String(f.why).trim(), by: S.session.email, at: Date.now(), status: 'reported', log: [] }, ...M.items] }; }, 'review.reported', id, f.reason); return { ok: true, id };
  },
  decide: (id, hide, note) => {
    if (!canMod()) return DENY; const x = itemOf(id); if (!x || x.status !== 'reported') return { error: 'This review is not waiting for a decision.' }; if (!reasonOk(note, 8)) return { error: 'Write the reason for your decision (at least 8 characters).' };
    let solo = false; if (S.session.email === x.by) { if (othersFor('resolve', [x.by]).length || othersFor('risk', [x.by]).length) return { error: 'You reported this, so someone else must decide.' }; solo = true; }
    if (hide && x.rating <= 2 && x.reason === 'other') return { error: 'A low rating alone is not a reason to hide a review. Pick a specific reason.' };
    putM(M => ({ ...M, items: M.items.map(mapM(id, i => ({ ...i, status: hide ? 'hidden' : 'kept', log: [...i.log, { at: Date.now(), by: S.session.email, what: hide ? 'hidden' : 'kept', note: String(note).trim(), solo }] }))) }), hide ? 'review.hidden' : 'review.kept', id, solo ? 'one person holding both steps' : ''); return { ok: true, solo };
  },
  appeal: (id, text) => {
    if (!canMod()) return DENY; const x = itemOf(id); if (!x || x.status !== 'hidden') return { error: 'Only a hidden review can be appealed.' }; if (!reasonOk(text, 8)) return { error: 'Write the business\u2019s reason (at least 8 characters).' };
    putM(M => ({ ...M, items: M.items.map(mapM(id, i => ({ ...i, status: 'appealed', log: [...i.log, { at: Date.now(), by: S.session.email, what: 'appealed', note: String(text).trim() }] }))) }), 'review.appealed', id, ''); return { ok: true };
  },
  decideAppeal: (id, restore, note) => {
    if (!canMod()) return DENY; const x = itemOf(id); if (!x || x.status !== 'appealed') return { error: 'No appeal is waiting.' }; if (!reasonOk(note, 8)) return { error: 'Write the reason for your decision (at least 8 characters).' };
    const prior = x.log.filter(l => l.what === 'hidden').map(l => l.by), ex = [x.by, ...prior]; let solo = false;
    if (ex.includes(S.session.email)) { if (othersFor('resolve', ex).length || othersFor('risk', ex).length) return { error: 'Someone who did not report or hide this review must decide the appeal.' }; solo = true; }
    putM(M => ({ ...M, items: M.items.map(mapM(id, i => ({ ...i, status: restore ? 'restored' : 'upheld', log: [...i.log, { at: Date.now(), by: S.session.email, what: restore ? 'restored' : 'upheld', note: String(note).trim(), solo }] }))) }), restore ? 'review.restored' : 'review.upheld', id, solo ? 'one person holding both steps' : ''); return { ok: true, solo };
  },
};
A.comp = {
  offer: f => {
    if (!allow('resolve') && !allow('cases') && !allow('*')) return DENY; const C = CP.compOf(S), it = C.items.find(x => x.id === f.item); if (!it || !it.on) return { error: 'Pick an offer from the catalogue.' };
    const caseId = String(f.caseId || '').trim(), order = String(f.order || '').trim(); if (!caseId && !order) return { error: 'Link the offer to a case or an order.' };
    if (caseId && !CS.casesOf(S).list.some(c => c.id === caseId)) return { error: 'Case not found.' }; if (order && !S.orders.some(o => o.id === order)) return { error: 'Order not found.' };
    const amount = it.type === 'credit' ? Math.round(Number(f.amount)) : 0; if (it.type === 'credit') { if (!(amount > 0)) return { error: 'Enter the amount.' }; if (amount > it.max) return { error: 'This offer is limited to ' + it.max + '. Anything higher needs a refund through the Refunds screen.' }; if (CP.givenToday(C, S.session.email) + amount > C.cfg.dailyCap) return { error: 'This would pass your daily limit of ' + C.cfg.dailyCap + '.' }; }
    if (C.offers.some(o => o.item === it.id && ((order && o.order === order) || (caseId && o.caseId === caseId)))) return { error: 'This offer was already given for that order or case.' };
    if (!reasonOk(f.note, 8)) return { error: 'Say why (at least 8 characters).' };
    let id; putK(K => { id = 'CO-' + String(K.n + 1).padStart(4, '0'); return { ...K, n: K.n + 1, offers: [{ id, item: it.id, label: it.label, type: it.type, amount, caseId, order, to: String(f.to || '').trim(), note: String(f.note).trim(), by: S.session.email, at: Date.now() }, ...K.offers] }; }, 'compensation.offered', caseId || order, id + ' · ' + it.label + (amount ? ' · ' + amount : ''));
    set(s => pushN(s, 'customer', { title: it.label, body: it.type === 'credit' ? 'We have added ' + amount + ' as FoodVerse credit. We are sorry for the trouble.' : it.type === 'delivery' ? 'Your next order has free delivery. We are sorry for the trouble.' : 'We are sorry for the trouble with your order.' })); return { ok: true, id };
  },
  setItem: (id, patch) => { if (!allow('*')) return DENY; const C = CP.compOf(S), it = C.items.find(x => x.id === id); if (!it) return { error: 'Item not found.' }; const max = patch.max == null ? it.max : Math.round(Number(patch.max)); if (!(max >= 0)) return { error: 'Limit must be a number, 0 or more.' };
    putK(K => ({ ...K, items: K.items.map(x => x.id === id ? { ...x, max, on: patch.on == null ? x.on : !!patch.on } : x) }), 'compensation.item', id, JSON.stringify({ max, on: patch.on })); return { ok: true }; },
  addItem: f => { if (!allow('*')) return DENY; if (!reasonOk(f.label, 3)) return { error: 'Name the offer.' }; if (!CP.TYPES[f.type]) return { error: 'Pick a type.' }; const max = Math.round(Number(f.max) || 0); if (max < 0) return { error: 'Limit must be 0 or more.' };
    putK(K => ({ ...K, items: [...K.items, { id: 'CI-' + (K.items.length + 1) + '-' + Date.now().toString(36), label: String(f.label).trim(), type: f.type, max: f.type === 'credit' ? max : 0, on: true }] }), 'compensation.added', 'catalogue', f.label); return { ok: true }; },
  setCap: n => { if (!allow('*')) return DENY; const v = Math.round(Number(n)); if (!(v >= 0)) return { error: 'Enter a number.' }; putK(K => ({ ...K, cfg: { ...K.cfg, dailyCap: v } }), 'compensation.cap', 'catalogue', String(v)); return { ok: true }; },
  setSla: (kind, hours) => { if (!allow('*')) return DENY; if (!CS.KINDS[kind]) return { error: 'Unknown case kind.' }; const h = Math.round(Number(hours)); if (!(h >= 0)) return { error: 'Enter hours (0 turns it off).' }; putK(K => ({ ...K, sla: { ...K.sla, [kind]: h } }), 'sla.set', kind, h + ' hours'); return { ok: true }; },
};
A.zones = {
  add: f => {
    if (!allow('zones') && !allow('*')) return DENY; const name = String(f.name || '').trim(); if (name.length < 2) return { error: 'Name the zone.' };
    const areas = String(f.areas || '').split(',').map(x => x.trim()).filter(Boolean); if (!areas.length) return { error: 'List at least one area, separated by commas.' };
    const Z = ZN.zonesOf(S); if (Z.list.some(z => z.name.toLowerCase() === name.toLowerCase())) return { error: 'A zone with that name exists.' };
    const clash = ZN.overlaps(Z, areas); if (clash.length) return { error: 'Already in another zone: ' + clash.join(', ') + '.' }; const fee = feeParse(f.fee); if (!fee.ok) return { error: 'Fee must be a number, or blank for the standard fee.' };
    return zGuard('zoneAdd', 'Add delivery zone ' + name, { name, areas, fee: fee.v, note: f.note });
  },
  setFee: (id, fee, reason) => {
    if (!allow('zones') && !allow('*')) return DENY; const z = zoneOf(id); if (!z) return { error: 'Zone not found.' }; const p = feeParse(fee); if (!p.ok) return { error: 'Fee must be a number, or blank for the standard fee.' }; if (!reasonOk(reason, 8)) return { error: 'Say why the fee changes (at least 8 characters).' };
    if (p.v === z.fee) return { error: 'That is already the fee.' }; return zGuard('zoneFee', 'Change ' + z.name + ' delivery fee to ' + (p.v == null ? 'the standard fee' : p.v) + ': ' + String(reason).trim(), { id, fee: p.v });
  },
  setRules: (id, rules, reason) => {
    if (!allow('zones') && !allow('*')) return DENY; const z = zoneOf(id); if (!z) return { error: 'Zone not found.' }; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    const q = {}; for (const d of ZN.RULES) { if (rules[d[0]] === undefined) continue; let v = String(rules[d[0]]).trim().slice(0, 600); if (d[2] === 'number' && v !== '') { const n = Number(v); if (!(n >= 0) || !isFinite(n)) return { error: 'Check: ' + d[1] + '.' }; v = String(Math.round(n * 100) / 100); } q[d[0]] = v; }
    if ((q.peakFrom && !q.peakTo && !(z.rules && z.rules.peakTo)) || (q.peakFee && !(q.peakFrom || (z.rules && z.rules.peakFrom)))) return { error: 'A peak surcharge needs a start and an end time.' };
    const ch = Object.keys(q).filter(k => ((z.rules || {})[k] || '') !== q[k]); if (!ch.length) return { error: 'Nothing to change.' };
    return zGuard('zoneRules', 'Change rules for ' + z.name + ' (' + ch.join(', ') + '): ' + String(reason).trim(), { id, rules: Object.fromEntries(ch.map(k => [k, q[k]])) }); },
  pause: (id, reason, kind) => { if (!allow('zones') && !allow('*')) return DENY; const z = zoneOf(id); if (!z || z.status !== 'active') return { error: 'Zone is not active.' }; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    putZ(Z => ({ ...Z, list: Z.list.map(x => x.id === id ? { ...x, status: 'paused', pausedBy: S.session.email, pausedAt: Date.now(), pauseKind: ['weather', 'safety', 'capacity', 'other'].includes(kind) ? kind : 'other', pauseReason: String(reason).trim() } : x) }), 'zone.paused', z.name, String(reason).trim()); return { ok: true }; },
  resume: (id, reason) => { if (!allow('zones') && !allow('*')) return DENY; const z = zoneOf(id); if (!z || z.status !== 'paused') return { error: 'Zone is not paused.' }; if (!reasonOk(reason, 5)) return { error: 'Say why it resumes.' };
    putZ(Z => ({ ...Z, list: Z.list.map(x => x.id === id ? { ...x, status: 'active', pausedBy: null, pausedAt: null, pauseKind: null, pauseReason: '' } : x) }), 'zone.resumed', z.name, String(reason).trim()); return { ok: true }; },
};
A.register = {
  edit: (id, patch, reason) => {
    if (!allow('register') && !allow('*')) return DENY; const base = RG.BASE.find(r => r.id === id); if (!base) return { error: 'Field not found.' };
    if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' }; const q = {};
    for (const k of ['desc', 'access', 'verify', 'retention', 'dept', 'source', 'basis']) if (patch[k] !== undefined) q[k] = String(patch[k]).trim().slice(0, 300);
    for (const k of ['mand', 'prio', 'sens']) if (patch[k] !== undefined) { if (!RGF[k](patch[k])) return { error: 'That ' + k + ' value is not allowed.' }; q[k] = k === 'sens' ? Number(patch[k]) : patch[k]; }
    if (!Object.keys(q).length) return { error: 'Nothing to change.' };
    set(s => { const R = RG.registerOf(s), old = R.edits[id], hist = [...(old ? old.hist : []), { at: Date.now(), by: s.session.email, reason: String(reason).trim(), patch: q }].slice(-20);
      return admLog({ ...s, register: { n: R.n + 1, edits: { ...R.edits, [id]: { patch: { ...(old ? old.patch : {}), ...q }, hist, by: s.session.email, at: Date.now() } } } }, 'register.edit', id + ' ' + base.name, Object.keys(q).join(', ') + ': ' + String(reason).trim(), Object.keys(q).map(k => ({ k, from: old && old.patch[k] !== undefined ? old.patch[k] : base[k], to: q[k] }))); });
    return { ok: true };
  },
};
A.branchmenu = {
  /* The restaurant chooses which branches sell a dish (none chosen = all) and which branch a staff member works at. */
  setDish: (dishId, ids) => { if (S.session.role !== 'restaurant') return { error: 'Only the restaurant sets this.' }; const d = S.menu.find(x => x.id === dishId); if (!d) return { error: 'Dish not found.' };
    const valid = OP.branchesOf(S, (S.rest && S.rest.id) || 'royal').map(b => b.id), list = (ids || []).filter(x => valid.includes(x)); set(s => ({ ...s, menu: s.menu.map(x => (x.id === dishId ? { ...x, branches: list } : x)) })); return { ok: true }; },
  setStaff: (memberId, branchId) => { if (S.session.role !== 'restaurant') return { error: 'Only the restaurant sets this.' }; const m = (S.rest.team || []).find(x => x.id === memberId); if (!m) return { error: 'Team member not found.' };
    if (branchId && !OP.branchesOf(S, (S.rest && S.rest.id) || 'royal').some(b => b.id === branchId)) return { error: 'That branch does not exist.' }; set(s => ({ ...s, rest: { ...s.rest, team: s.rest.team.map(x => (x.id === memberId ? { ...x, branch: branchId || '' } : x)) } })); return { ok: true }; },
  staffAt: branchId => (S.rest.team || []).filter(m => (m.branch || '') === (branchId || '')),
};
A.ops = {
  setSection: (restId, section, patch, reason) => {
    if (!canOps()) return DENY; if (!restOf(restId)) return { error: 'Restaurant not found.' }; if (!['profile', 'kitchen', 'commercial'].includes(section)) return { error: 'Unknown section.' };
    if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' }; const { q, bad } = clean(OPSEC[section], patch); if (bad.length) return { error: 'Check: ' + bad.join(', ') + '.' }; if (!Object.keys(q).length) return { error: 'Nothing to change.' };
    putOps(O => { const r = OP.restRec({ restOps: O }, restId); return { ...O, rest: { ...O.rest, [restId]: { ...r, [section]: { ...r[section], ...q }, log: [...(r.log || []), { at: Date.now(), by: S.session.email, section, reason: String(reason).trim(), keys: Object.keys(q) }].slice(-30) } } }; }, 'restops.' + section, restId, Object.keys(q).join(', ') + ': ' + String(reason).trim(), Object.keys(q).map(k => ({ k, from: (OP.restRec(S, restId)[section] || {})[k], to: q[k] }))); return { ok: true };
  },
  saveBranch: (restId, branchIdIn, patch, reason) => {
    if (!canOps()) return DENY; if (!restOf(restId)) return { error: 'Restaurant not found.' }; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    const { q, bad } = clean(OP.BRANCH, patch); if (bad.length) return { error: 'Check: ' + bad.join(', ') + '.' }; if (!branchIdIn && !(q.name && q.addr)) return { error: 'A branch needs a name and an address.' };
    let id = branchIdIn; putOps(O => { const r = OP.restRec({ restOps: O }, restId); let list = r.branches; if (!id) { id = OP.branchId(restId, list.length + 1); list = [...list, { id, ...q }]; } else list = list.map(b => b.id === id ? { ...b, ...q } : b); return { ...O, rest: { ...O.rest, [restId]: { ...r, branches: list } } }; }, 'restops.branch', restId + ' ' + id, String(reason).trim()); return { ok: true, id };
  },
  /* The restaurant manages its own branches. A new branch waits for admin approval; changing an existing one is logged. */
  saveOwnBranch: (branchIdIn, patch) => {
    if (S.session.role !== 'restaurant' || !restCan(S, 'team')) return DENY; const restId = (S.rest && S.rest.id) || 'royal';
    const { q, bad } = clean(OP.BRANCH, patch); if (bad.length) return { error: 'Check: ' + bad.join(', ') + '.' }; if (!branchIdIn && !(q.name && q.addr)) return { error: 'A branch needs a name and an address.' };
    if (q.lat && q.lng && !GEO.gpsOk(Number(q.lat), Number(q.lng))) return { error: 'Those GPS numbers are not a real place.' };
    let id = branchIdIn; putOps(O => { const r = OP.restRec({ restOps: O }, restId); let list = r.branches; if (!id) { id = OP.branchId(restId, list.length + 1); list = [...list, { id, ...q, status: 'pending', by: S.session.email, at: Date.now() }]; } else list = list.map(b => b.id === id ? { ...b, ...q } : b); return { ...O, rest: { ...O.rest, [restId]: { ...r, branches: list } } }; }, 'restops.branch', restId + ' ' + id, branchIdIn ? 'Edited by the restaurant' : 'Added by the restaurant, waiting for approval'); return { ok: true, id };
  },
  /* Restaurants pause and resume their own branches. Admins can also approve, suspend and lift a suspension. */
  setBranchStatus: (restId, id, status, reason) => {
    const admin = canOps(), own = S.session.role === 'restaurant' && restCan(S, 'team') && restId === ((S.rest && S.rest.id) || 'royal'); if (!admin && !own) return DENY;
    const b = OP.branchesOf(S, restId).find(x => x.id === id); if (!b) return { error: 'Branch not found.' }; const cur = OP.bstat(b);
    if (!['active', 'paused', 'suspended'].includes(status)) return { error: 'Unknown status.' }; if (cur === status) return { error: 'Already ' + status + '.' };
    if (!admin && (status === 'suspended' || cur === 'suspended' || cur === 'pending')) return { error: cur === 'pending' ? 'Waiting for admin approval.' : 'Only FoodVerse can change a suspended branch.' };
    if (admin && !reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    putOps(O => { const r = OP.restRec({ restOps: O }, restId); return { ...O, rest: { ...O.rest, [restId]: { ...r, branches: r.branches.map(x => x.id === id ? { ...x, status, statusWhy: String(reason || '').trim(), statusAt: Date.now(), statusBy: S.session.email } : x) } } }; }, 'restops.branchstatus', restId + ' ' + id, cur + ' → ' + status + (reason ? ': ' + String(reason).trim() : ''));
    return { ok: true };
  },
  saveDish: (dishId, patch, reason) => {
    if (!canOps()) return DENY; if (!S.menu.some(d => d.id === dishId)) return { error: 'Dish not found.' }; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    const { q, bad } = clean(OP.MENUX, patch); if (bad.length) return { error: 'Check: ' + bad.join(', ') + '.' }; const cur = OP.dishRec(S, dishId).x, ch = Object.keys(q).filter(k => (cur[k] || '') !== q[k]); if (!ch.length) return { error: 'Nothing to change.' };
    putOps(O => { const d = (O.dish[dishId]) || { x: {}, hist: [] }; return { ...O, dish: { ...O.dish, [dishId]: { x: { ...d.x, ...q }, hist: [...d.hist, { v: d.hist.length + 1, at: Date.now(), by: S.session.email, reason: String(reason).trim(), changes: ch.map(k => ({ k, from: d.x[k] || '', to: q[k] })) }].slice(-40) } } }; }, 'restops.dish', dishId, ch.join(', ') + ': ' + String(reason).trim(), ch.map(k => ({ k, from: cur[k] || '', to: q[k] })));
    if (q.recall === 'recalled' && cur.recall !== 'recalled') set(s => ({ ...s, menu: s.menu.map(d => d.id === dishId ? { ...d, on: false } : d) })); return { ok: true };
  },
};

/* ---------- order limits, maintenance pause, recalled dishes, order source and branch, sign-in record ---------- */
{ const po = A.placeOrder; A.placeOrder = a => {
  const c = S.admin.cfg || {}, t = cartTotals(S);
  if (c.maintenance && c.maintenance.on) return { error: c.maintenance.msg || 'Ordering is paused for maintenance. Please try again soon.' };
  { const sr = S.srv && S.srv.on && S.srv.rules; const blk = OP.orderingBlock(sr ? { ...c, operatingHours: sr.operatingHours || c.operatingHours, maintWindow: sr.maintWindow || c.maintWindow } : c); if (blk) return { error: blk }; }
  if (t.count) {
    const rc = S.cart.lines.find(l => OP.recalled(S, l.id)); if (rc) { set(x => ({ ...x, cart: { ...x.cart, lines: x.cart.lines.filter(l => !OP.recalled(x, l.id)) } })); return { error: 'A dish in your cart has been withdrawn and was removed.' }; }
    const ad = S.user.addresses.find(x => x.id === (a && a.addressId)) || S.user.addresses[0], zn = ad && ZN.zoneFor(S, ad.line);
    if (zn) { if (zn.status === 'paused') return { error: 'We are not delivering to ' + zn.name + ' right now' + (zn.pauseReason ? ' (' + (zn.pauseKind === 'weather' ? 'weather: ' : '') + zn.pauseReason + ')' : '') + '. Please try again later.' }; const bp = ZN.blockedPlace(zn, ad.line); if (bp) return { error: 'We cannot deliver to ' + bp + '.' }; const mk = Number(zn.rules && zn.rules.maxKm), dd = distFor(S, S.cart.rest, ad); if (mk > 0 && dd.distKind !== 'estimate' && dd.dist > mk) return { error: 'This address is ' + dd.dist + ' km away, further than ' + zn.name + ' allows (' + mk + ' km).' }; const zm = Number(zn.rules && zn.rules.minOrder); if (zm > 0 && t.sub < zm) return { error: 'The minimum order for ' + zn.name + ' is ' + naira(zm) + '.' }; }
    { const rr = OP.restRec(S, S.cart.rest).kitchen, mn = Number(rr.maxNow), md = Number(rr.maxDaily), mine = S.orders.filter(o => o.rest === S.cart.rest && o.kind !== 'chef');
      if (mn > 0 && mine.filter(o => o.status === 'new' || o.status === 'prep').length >= mn) return { error: 'This kitchen is at capacity right now. Please try again in a few minutes.' };
      const d0 = new Date(); d0.setHours(0, 0, 0, 0); if (md > 0 && mine.filter(o => (o.t0 || o.createdAt || 0) >= d0.getTime() && o.status !== 'declined' && o.status !== 'cancelled').length >= md) return { error: 'This restaurant is not taking more orders today.' }; }
    if (c.minOrder > 0 && t.sub < c.minOrder) return { error: 'The minimum order is ' + naira(c.minOrder) + '.' };
    if (c.maxOrder > 0 && t.sub > c.maxOrder) return { error: 'The maximum order is ' + naira(c.maxOrder) + '. Please split it into more than one order.' };
  }
  const rest = S.cart.rest, pk = OP.pickBranch(S, rest, a && a.mode, S.user.addresses.find(x => x.id === (a && a.addressId)) || S.user.addresses[0], a && a.branch, (S.cart.lines || []).map(i => S.menu.find(d => d.id === i.id)).filter(Boolean)); if (pk.error) return { error: pk.error }; set(s => ({ ...s, ui: { ...s.ui, pendingBranch: pk.branch ? pk.branch.id : null } })); let r; try { r = po(a); } finally { set(s => ({ ...s, ui: { ...s.ui, pendingBranch: null } })); }
  if (r && r.ok) set(s => { const b = pk.branch; return { ...s, orders: s.orders.map(o => o.id === r.id ? { ...o, cpin: o.server || o.auto || o.kind === 'chef' ? undefined : String(1000 + Math.floor(Math.random() * 9000)), branch: b ? b.id : null, outstanding: /cash/i.test(o.pay || '') ? o.total : 0 } : o) }; });
  return r; }; }
{ const td = A.toggleDish; A.toggleDish = (id, on) => { if (on && OP.recalled(S, id)) return { error: 'This dish is recalled. Clear the recall in the restaurant profile first.' }; return td(id, on); }; }
{ const li = A.login; A.login = (email, password, code) => { const em0 = String(email || '').trim().toLowerCase(), recent = ((S.admin && S.admin.sessions) || []).filter(x => x.email === em0 && Date.now() - x.at < 15 * 60 * 1000); const lastOk = recent.findIndex(x => x.event === 'login'), fails = (lastOk < 0 ? recent : recent.slice(0, lastOk)).filter(x => x.event === 'failed').length;
    if (fails >= 5) { sessLog(em0, '', 'locked'); return { error: 'Too many wrong passwords. This account is locked for 15 minutes. Try again later or ask the Super Admin.' }; }
    { const ac = S.accounts.find(x => x.email === em0);
      if (ac && (ac.role === 'admin' || ac.role === 'restaurant') && ac.mfa && ac.mfa.on && ac.pw === pw(password)) {
        if (!code) return { error: 'Enter the 6-digit code from your authenticator app.', need2fa: true };
        const st = TP.check(ac.mfa.secret, code); if (st < 0 || st <= (ac.mfa.last || 0)) { sessLog(em0, ac.role, 'failed'); return { error: 'That code is not right or was already used. Wait for the next code and try again.', need2fa: true }; }
        set(s => ({ ...s, accounts: s.accounts.map(x => x.email === em0 ? { ...x, mfa: { ...x.mfa, last: st } } : x) })); } }
    const r = li(email, password); if (r && r.ok) { if (r.role === 'admin' || r.role === 'restaurant') sessLog(email, r.role, 'login', (S.accounts.find(x => x.email === em0) || {}).mfa && S.accounts.find(x => x.email === em0).mfa.on ? 'on' : 'off'); } else if (/@/.test(email || '')) { const a = S.accounts.find(x => x.email === String(email).trim().toLowerCase()); if (a && (a.role === 'admin' || a.role === 'restaurant')) sessLog(email, a.role, 'failed'); } return r; };
  const lo = A.logout; A.logout = () => { const e = S.session.email, ro = S.session.role; if (e && (ro === 'admin' || ro === 'restaurant')) sessLog(e, ro, 'logout'); return lo(); }; }
const ROADS = new Map();
A.locperm = {
  list: () => LP.grantsOf(S),
  grant: (kind, value, reason) => { if (S.session.role !== 'admin') return { error: 'Only an admin can give this choice.' }; value = String(value || '').trim(); if (!LP.KINDS.some(k => k[0] === kind)) return { error: 'Pick who the choice is for.' }; if (value.length < 2) return { error: 'Say which rider, fleet or zone.' }; if (String(reason || '').trim().length < 12) return { error: 'Say why, at least 12 characters. It is recorded.' };
    if (LP.grantsOf(S).some(g => g.kind === kind && g.value.toLowerCase() === value.toLowerCase())) return { error: 'They already have the choice.' };
    set(s => admLog({ ...s, admin: { ...s.admin, locGrants: [{ id: 'LG-' + (LP.grantsOf(s).length + 1) + '-' + Date.now().toString(36), kind, value, reason: String(reason).trim(), by: s.session.email, at: Date.now() }, ...LP.grantsOf(s)] } }, 'Location choice given', kind + ':' + value, String(reason).trim())); return { ok: true }; },
  revoke: (id, reason) => { if (S.session.role !== 'admin') return { error: 'Only an admin can take this back.' }; const g = LP.grantsOf(S).find(x => x.id === id); if (!g) return { error: 'No such permission.' }; if (String(reason || '').trim().length < 8) return { error: 'Say why, at least 8 characters.' };
    set(s => admLog({ ...s, admin: { ...s.admin, locGrants: LP.grantsOf(s).filter(x => x.id !== id) } }, 'Location choice taken back', g.kind + ':' + g.value, String(reason).trim())); return { ok: true }; },
  mine: () => { const w = LP_WHO(S); const g = LP.grantFor(S, w); return { may: !!g, why: g ? g.kind + ' ' + g.value : '', sharing: LP.sharing(S, w, S.courier.live) }; },
};
A.live = {
  grants: () => LP.grantsOf(S),
  setOn: v => { if (!LP.mayChoose(S, LP_WHO(S))) return { error: 'Location sharing is on for all deliveries. Only FoodVerse can give you the choice.' }; set(s => ({ ...s, courier: { ...s.courier, live: !!v } })); return { ok: true }; },
  setCustShare: v => set(s => ({ ...s, courier: { ...s.courier, custShare: !!v } })),
  beacon: p => { const la = Number(p && p.lat), lo = Number(p && p.lng); if (!GEO.gpsOk(la, lo) || !S.courier.online || !srvOn() || !tokenOf('courier')) return { skipped: true }; const now = Date.now(); if (A.live._b && now - A.live._b < 25000) return { skipped: true }; A.live._b = now; req('POST', '/courier/ping', { lat: la, lng: lo, acc: Number(p.acc) || 0, ts: Number(p.ts) || undefined }, 'courier').catch(() => {}); return { ok: true }; },
  access: () => (srvOn() && tokenOf('courier') ? req('GET', '/courier/location-access', null, 'courier').catch(() => null) : Promise.resolve(null)),
  point: (orderId, p) => {
    const la = Number(p && p.lat), lo = Number(p && p.lng); if (!GEO.gpsOk(la, lo)) return { error: 'That location does not look right.' };
    const o = S.orders.find(x => x.id === orderId); if (!o || !o.courier || o.status === 'delivered' || !S.courier.online) return { error: 'No delivery in progress.' };
    if (S.courier.custShare === false) { A.live.beacon(p); return { ok: true, hidden: true }; }   // hidden from the customer; FoodVerse operations still see it while on shift
    const last = o.trail && o.trail[o.trail.length - 1], now = Date.now(), pt = { lat: +la.toFixed(5), lng: +lo.toFixed(5), ts: now, acc: Math.round(Number(p.acc) || 0) };
    if (last && now - last.ts < 8000) return { ok: true, skipped: true };
    const moved = last ? GEO.km(last, pt) * 1000 : 999;
    set(s => patchLocal(s, orderId, x => ({ ...x, courierLoc: pt, trail: moved < 8 && last ? x.trail : [...(x.trail || []), pt].slice(-TRAIL_MAX), tripKm: +((x.tripKm || 0) + (last && moved < 2000 ? moved / 1000 : 0)).toFixed(2) })));
    set(s => ({ ...s, courier: { ...s.courier, loc: pt, share: true } })); if (o.server && srvOn() && tokenOf('courier')) req('POST', '/orders/' + orderId + '/location', { lat: pt.lat, lng: pt.lng, acc: pt.acc }, 'courier').catch(() => {}); return { ok: true };
  },
  /* Road time from the server's routing service when one is set up; otherwise a labelled estimate (distance x 1.3, 22 km/h). */
  etaMin: o => { if (!o || !o.courierLoc || !o.dropGps) return null; const d = GEO.km(o.courierLoc, o.dropGps); if (d == null) return null;
    const hit = ROADS.get(o.id); if (srvOn() && tokenOf('customer') && (!hit || Date.now() - hit.at > 30000) && !(hit && hit.busy)) { ROADS.set(o.id, { ...(hit || {}), busy: true, at: hit ? hit.at : 0 }); req('GET', '/route?fromLat=' + o.courierLoc.lat + '&fromLng=' + o.courierLoc.lng + '&toLat=' + o.dropGps.lat + '&toLng=' + o.dropGps.lng, null, 'customer').then(r => { ROADS.set(o.id, { at: Date.now(), r }); set(s => ({ ...s, roadTick: Date.now() })); }).catch(() => ROADS.set(o.id, { at: Date.now(), r: null })); }
    const h2 = ROADS.get(o.id); if (h2 && h2.r && h2.r.source === 'road') return { km: h2.r.km, min: h2.r.mins, road: true };
    return { km: d, min: ETA.minsFor(d), estimate: true }; },
};
A.pod = {
  set: (orderId, dataUrl) => {
    const o = S.orders.find(x => x.id === orderId); if (!o || !o.courier) return { error: 'No delivery in progress.' }; if (o.status === 'delivered') return { error: 'This delivery is already complete.' };
    if (typeof dataUrl !== 'string' || !/^data:image\/jpeg;base64,/.test(dataUrl)) return { error: 'Use a photo (JPEG).' }; if (dataUrl.length > POD_MAX) return { error: 'That photo is too large. Take it again.' };
    if (o.server && srvOn() && tokenOf('courier')) req('POST', '/orders/' + orderId + '/photo', { img: dataUrl }, 'courier').catch(() => {});
    set(s => { let n = patchLocal(s, orderId, x => ({ ...x, pod: { img: dataUrl, at: Date.now(), by: s.courier.name } })); const withPod = n.orders.filter(x => x.pod).sort((a, b) => b.pod.at - a.pod.at); const drop = new Set(withPod.slice(POD_KEEP).map(x => x.id)); return drop.size ? { ...n, orders: n.orders.map(x => drop.has(x.id) ? { ...x, pod: { ...x.pod, img: null, pruned: true } } : x) } : n; }); return { ok: true };
  },
  clear: orderId => { set(s => patchLocal(s, orderId, x => { const { pod, ...r } = x; return r; })); return { ok: true }; },
};
{ const cd = A.completeDelivery, fin = r => { if (r && !r.error) set(s => patchLocal(s, id0, x => ({ ...x, courierLoc: null, trailEnd: Date.now() }))); return r; }; let id0; A.completeDelivery = (id, pin) => { id0 = id; const r = cd(id, pin); return r && typeof r.then === 'function' ? r.then(fin) : fin(r); }; }
A.mfa = {
  status: () => { const a = meAcct(); return { on: !!(a && a.mfa && a.mfa.on), pending: !!(a && a.mfa && a.mfa.pending) }; },
  begin: () => { const a = meAcct(); if (!a || !(a.role === 'admin' || a.role === 'restaurant')) return { error: 'Two-step sign-in is for admin and restaurant accounts.' }; if (a.mfa && a.mfa.on) return { error: 'Two-step sign-in is already on.' };
    const secret = TP.newSecret(); set(s => ({ ...s, accounts: s.accounts.map(x => x.email === a.email ? { ...x, mfa: { on: false, pending: secret } } : x) })); return { ok: true, secret, uri: TP.uri(a.email, secret) }; },
  confirm: code => { const a = meAcct(); if (!a || !a.mfa || !a.mfa.pending) return { error: 'Start the setup first.' }; const st = TP.check(a.mfa.pending, code); if (st < 0) return { error: 'That code is not right. Check the time on your phone and try the next code.' };
    set(s => admLog({ ...s, accounts: s.accounts.map(x => x.email === a.email ? { ...x, mfa: { on: true, secret: a.mfa.pending, last: st, since: Date.now() } } : x) }, 'mfa.on', a.email, 'Two-step sign-in turned on')); return { ok: true }; },
  cancel: () => { const a = meAcct(); if (a && a.mfa && a.mfa.pending) set(s => ({ ...s, accounts: s.accounts.map(x => x.email === a.email ? { ...x, mfa: undefined } : x) })); return { ok: true }; },
  disable: (password, code) => { const a = meAcct(); if (!a || !a.mfa || !a.mfa.on) return { error: 'Two-step sign-in is not on.' }; if (a.pw !== pw(password)) return { error: 'Password is not right.' }; const st = TP.check(a.mfa.secret, code); if (st < 0 || st <= (a.mfa.last || 0)) return { error: 'That code is not right or was already used.' };
    set(s => admLog({ ...s, accounts: s.accounts.map(x => x.email === a.email ? { ...x, mfa: undefined } : x) }, 'mfa.off', a.email, 'Two-step sign-in turned off by the account holder')); return { ok: true }; },
  /* lost phone: only the Super admin, with a reason, and it is in the audit log */
  reset: (email, reason) => { if (!allow('*')) return DENY; const em = String(email || '').trim().toLowerCase(), a = S.accounts.find(x => x.email === em); if (!a || !(a.mfa && a.mfa.on)) return { error: 'That account has no two-step sign-in.' }; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' }; if (em === S.session.email) return { error: 'Use Turn off for your own account.' };
    set(s => admLog({ ...s, accounts: s.accounts.map(x => x.email === em ? { ...x, mfa: undefined } : x) }, 'mfa.reset', em, String(reason).trim())); return { ok: true }; },
  list: () => S.accounts.filter(a => a.role === 'admin' || a.role === 'restaurant').map(a => ({ email: a.email, role: a.role, on: !!(a.mfa && a.mfa.on), since: a.mfa && a.mfa.since })),
};

/* ---------- record books: add, change and void rows; every action signed, nothing deleted ---------- */
A.recbooks = {
  /* add evidence files (picture, PDF, recording, video, document) to a row that already exists; rows stay append-only, so this is kept in the history */
  evidence: (book, id, files, reason) => {
    const B = BK.BOOKS[book]; if (!B) return { error: 'Unknown book.' }; if (!allow(B.perm) && !allow('*')) return DENY; if (!reasonOk(reason, 8)) return { error: 'Say what this evidence is (at least 8 characters).' };
    const row = BK.rowsOf(S, book).find(r => r.id === id); if (!row) return { error: 'Row not found.' }; if (row.status === 'void') return { error: 'A voided row cannot be changed.' };
    if (!files || !files.length) return { error: 'Attach at least one file.' }; if ((row.files || []).length + files.length > 20) return { error: 'A row can hold up to 20 files.' };
    const k = A.evidence.keep(files); if (k.error) return k;
    set(s => { const b = BK.booksOf(s); return admLog({ ...s, books: { n: b.n + 1, rows: { ...b.rows, [book]: b.rows[book].map(r => r.id === id ? { ...r, files: [...(r.files || []), ...k.meta], hist: [...r.hist, { at: Date.now(), by: s.session.email, reason: 'Evidence added: ' + String(reason).trim().slice(0, 300), changes: [{ k: 'evidence', from: '', to: k.meta.length + (k.meta.length === 1 ? ' file' : ' files') }] }] } : r) } } }, 'book.evidence', B.title + ' ' + id, k.meta.length + ' file(s)'); }); return { ok: true, files: k.meta.length };
  },
  add: (book, vals, files) => {
    const B = BK.BOOKS[book]; if (!B) return { error: 'Unknown book.' }; if (!allow(B.perm) && !allow('*')) return DENY;
    const { v, bad } = BK.clean(book, vals || {}); if (bad.length) return { error: 'Check: ' + bad.join(', ') + '.' }; const chk = A.evidence.check(files || []); if (chk.error) return chk; const meta = (files && files.length) ? A.evidence.keep(files).meta : [];
    const n = BK.rowsOf(S, book).length + 1, id = B.prefix + '-' + String(n).padStart(4, '0'), me = S.session.email;
    set(s => { const b = BK.booksOf(s); return admLog({ ...s, books: { n: b.n + 1, rows: { ...b.rows, [book]: [...(b.rows[book] || []), { id, at: Date.now(), by: me, v, status: 'active', hist: [], files: meta }] } } }, 'book.add', B.title + ' ' + id, Object.values(v).slice(0, 2).join(' · ')); }); return { ok: true, id };
  },
  edit: (book, id, patch, reason) => {
    const B = BK.BOOKS[book]; if (!B) return { error: 'Unknown book.' }; if (!allow(B.perm) && !allow('*')) return DENY; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    const row = BK.rowsOf(S, book).find(r => r.id === id); if (!row) return { error: 'Row not found.' }; if (row.status === 'void') return { error: 'A voided row cannot be changed.' };
    const { v, bad } = BK.clean(book, patch || {}, true); bad.push(...BK.readingBad(book, { ...row.v, ...v })); if (bad.length) return { error: 'Check: ' + bad.join(', ') + '.' }; const ch = Object.keys(v).filter(k => (row.v[k] || '') !== v[k]); if (!ch.length) return { error: 'Nothing to change.' };
    set(s => { const b = BK.booksOf(s); return admLog({ ...s, books: { n: b.n + 1, rows: { ...b.rows, [book]: b.rows[book].map(r => r.id === id ? { ...r, v: { ...r.v, ...v }, hist: [...r.hist, { at: Date.now(), by: s.session.email, reason: String(reason).trim(), changes: ch.map(k => ({ k, from: r.v[k] || '', to: v[k] })) }].slice(-30) } : r) } } }, 'book.edit', B.title + ' ' + id, ch.join(', ') + ': ' + String(reason).trim(), ch.map(k => ({ k, from: b.rows[book].find(r => r.id === id).v[k] || '', to: v[k] }))); }); return { ok: true };
  },
  void: (book, id, reason) => {
    const B = BK.BOOKS[book]; if (!B) return { error: 'Unknown book.' }; if (!allow(B.perm) && !allow('*')) return DENY; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    const row = BK.rowsOf(S, book).find(r => r.id === id); if (!row) return { error: 'Row not found.' }; if (row.status === 'void') return { error: 'Already voided.' };
    set(s => { const b = BK.booksOf(s); return admLog({ ...s, books: { n: b.n + 1, rows: { ...b.rows, [book]: b.rows[book].map(r => r.id === id ? { ...r, status: 'void', hist: [...r.hist, { at: Date.now(), by: s.session.email, reason: String(reason).trim(), changes: [{ k: 'status', from: 'active', to: 'void' }] }].slice(-30) } : r) } } }, 'book.void', B.title + ' ' + id, String(reason).trim()); }); return { ok: true };
  },
};
/* a sensitive export leaves a signed line in the audit log: who, what, how many rows */
A.exportLog = (what, count) => { set(s => admLog(s, 'export', what, count + ' rows exported')); return { ok: true }; };
A.fleet = {
  report: f => {
    if (!canFleet()) return DENY; if (!f.key) return { error: 'Pick the courier.' }; if (!FL.KINDS[f.kind]) return { error: 'Pick what happened.' }; if (!FL.SEV[f.sev]) return { error: 'Pick how serious it is.' }; if (!reasonOk(f.what, 10)) return { error: 'Describe what happened (at least 10 characters).' };
    let id; putF(F => { id = 'CW-' + String(F.n + 1).padStart(4, '0'); return { ...F, n: F.n + 1, reports: [{ id, key: f.key, name: String(f.name || f.key), kind: f.kind, sev: f.sev, what: String(f.what).trim(), order: String(f.order || '').trim(), status: 'open', by: S.session.email, at: Date.now(), checkin: null, notes: [] }, ...F.reports] }; }, 'welfare.reported', f.key, id + ' · ' + f.kind + ' · ' + f.sev); return { ok: true, id };
  },
  checkin: (id, note) => { if (!canFleet()) return DENY; const r = repOf(id); if (!r || r.status === 'closed') return { error: 'Report not open.' }; if (!reasonOk(note, 8)) return { error: 'Write how the courier is and what was said (at least 8 characters).' };
    putF(F => ({ ...F, reports: F.reports.map(mapF(id, x => ({ ...x, status: 'following', checkin: { by: S.session.email, at: Date.now(), note: String(note).trim() } }))) }), 'welfare.checkin', r.key, id); return { ok: true }; },
  note: (id, text) => { if (!canFleet()) return DENY; const r = repOf(id); if (!r) return { error: 'Report not found.' }; if (!reasonOk(text, 3)) return { error: 'Write a note.' };
    putF(F => ({ ...F, reports: F.reports.map(mapF(id, x => ({ ...x, notes: [{ at: Date.now(), by: S.session.email, text: String(text).trim() }, ...x.notes] }))) }), 'welfare.note', r.key, id); return { ok: true }; },
  close: (id, outcome) => { if (!canFleet()) return DENY; const r = repOf(id); if (!r || r.status === 'closed') return { error: 'Report not open.' }; if (!reasonOk(outcome, 8)) return { error: 'Write the outcome (at least 8 characters).' };
    if (FL.needsCheckin(r) && !r.checkin) return { error: 'Check in with the courier and record it before closing this report.' };
    putF(F => ({ ...F, reports: F.reports.map(mapF(id, x => ({ ...x, status: 'closed', closed: { by: S.session.email, at: Date.now(), outcome: String(outcome).trim() } }))) }), 'welfare.closed', r.key, id); return { ok: true }; },
  setCfg: f => { if (!allow('*')) return DENY; const a = Math.round(Number(f.maxShiftHours)), b = Math.round(Number(f.maxActiveOrders)); if (!(a >= 0) || !(b >= 0)) return { error: 'Enter whole numbers (0 turns a rule off).' };
    putF(F => ({ ...F, cfg: { maxShiftHours: a, maxActiveOrders: b } }), 'fleet.rules', 'fleet', a + ' hours, ' + b + ' orders'); return { ok: true }; },
};
A.menumod = {
  flag: f => {
    if (!canMM()) return DENY; const d = S.menu.find(x => x.id === f.dish); if (!d) return { error: 'Pick a dish.' }; if (!MM.REASONS[f.reason]) return { error: 'Pick a reason.' }; if (!reasonOk(f.note, 8)) return { error: 'Say what is wrong (at least 8 characters).' };
    if (MM.menuModOf(S).items.some(i => i.dish === d.id && i.status === 'open')) return { error: 'This dish already has an open flag.' };
    let id; putMM(M => { id = 'MM-' + String(M.n + 1).padStart(4, '0'); return { ...M, n: M.n + 1, items: [{ id, dish: d.id, name: d.name, rest: d.rest, reason: f.reason, note: String(f.note).trim(), status: 'open', by: S.session.email, at: Date.now() }, ...M.items] }; }, 'menu.flagged', d.id, id + ' · ' + f.reason); return { ok: true, id };
  },
  takeDown: (id, note) => {
    if (!canMM()) return DENY; const x = mmOf(id); if (!x || x.status !== 'open') return { error: 'Only an open flag can lead to a takedown.' }; if (!reasonOk(note, 8)) return { error: 'Write why it comes off sale (at least 8 characters).' };
    set(s => ({ ...s, menu: s.menu.map(d => d.id === x.dish ? { ...d, on: false, modDown: true } : d) }));
    putMM(M => ({ ...M, items: M.items.map(mapMM(id, i => ({ ...i, status: 'down', down: { by: S.session.email, at: Date.now(), note: String(note).trim() } }))) }), 'menu.takedown', x.dish, id); return { ok: true };
  },
  restore: (id, note) => {
    if (!canMM()) return DENY; const x = mmOf(id); if (!x || x.status !== 'down') return { error: 'This dish is not taken off sale.' }; if (!reasonOk(note, 8)) return { error: 'Write why it goes back on sale (at least 8 characters).' };
    let solo = false; if (x.down.by === S.session.email) { const o = S.accounts.filter(a => a.role === 'admin' && !a.revoked && !(a.expires && a.expires < Date.now()) && a.email !== x.down.by && (hasPerm(a.adminRole, 'merchant') || hasPerm(a.adminRole, 'risk') || hasPerm(a.adminRole, 'foodsafety') || hasPerm(a.adminRole, 'resolve') || hasPerm(a.adminRole, '*'))); if (o.length) return { error: 'You took this off sale, so someone else must put it back.' }; solo = true; }
    set(s => ({ ...s, menu: s.menu.map(d => d.id === x.dish ? { ...d, on: true, modDown: false } : d) }));
    putMM(M => ({ ...M, items: M.items.map(mapMM(id, i => ({ ...i, status: 'restored', restored: { by: S.session.email, at: Date.now(), note: String(note).trim(), solo } }))) }), 'menu.restored', x.dish, id + (solo ? ' · one person holding both steps' : '')); return { ok: true, solo };
  },
  dismiss: (id, note) => { if (!canMM()) return DENY; const x = mmOf(id); if (!x || x.status !== 'open') return { error: 'Flag is not open.' }; if (!reasonOk(note, 8)) return { error: 'Say why it is dismissed (at least 8 characters).' };
    putMM(M => ({ ...M, items: M.items.map(mapMM(id, i => ({ ...i, status: 'dismissed', dismissed: { by: S.session.email, at: Date.now(), note: String(note).trim() } }))) }), 'menu.dismissed', x.dish, id); return { ok: true }; },
  setFactor: n => { if (!allow('*')) return DENY; const v = Number(n); if (!(v >= 0)) return { error: 'Enter a number (0 turns it off).' }; putMM(M => ({ ...M, cfg: { ...M.cfg, priceFactor: v } }), 'menu.factor', 'menu', String(v)); return { ok: true }; },
  setStep: n => { if (!allow('*')) return DENY; const v = Number(n); if (!(v >= 0)) return { error: 'Enter a number (0 turns it off).' }; putMM(M => ({ ...M, cfg: { ...M.cfg, priceStepPct: v } }), 'menu.step', 'menu', String(v)); return { ok: true }; },
  /* a person looked at the picture and says whether it matches the dish. There is no automatic image analysis. */
  photo: (dishId, ok, note) => { if (!canMM()) return DENY; const d = S.menu.find(x => x.id === dishId); if (!d) return { error: 'Dish not found.' }; if (!ok && !reasonOk(note, 8)) return { error: 'Say what is wrong with the picture (at least 8 characters).' };
    putMM(M => ({ ...M, photos: { ...(M.photos || {}), [dishId]: { ok: !!ok, by: S.session.email, at: Date.now(), note: String(note || '').trim() } } }), 'menu.photo', dishId, ok ? 'matches' : 'does not match');
    if (!ok && !MM.menuModOf(S).items.some(i => i.dish === dishId && i.status === 'open')) A.menumod.flag({ dish: dishId, reason: 'misleading', note: 'Picture check: ' + String(note).trim() }); return { ok: true }; },
};
A.pricing = {
  propose: (patch, reason, ack, effective) => {
    if (!allow('*')) return DENY; const cur = { ...PR.CANCEL_DEF, ...S.admin.cfg }, P = PR.pricingOf(S), diff = {};
    for (const k of Object.keys(patch || {})) { const f = PR.FIELDS[k]; if (!f) return { error: 'That setting is not part of pricing.' }; const v = Number(patch[k]); if (patch[k] === '' || patch[k] == null || Number.isNaN(v) || v < 0 || (f.pct && v > 100)) return { error: f.label + ' must be a number' + (f.pct ? ' from 0 to 100.' : ', 0 or more.') }; if (v !== cur[k]) diff[k] = v; }
    if (!Object.keys(diff).length) return { error: 'Nothing is different from today.' };
    if (Object.keys(diff).some(k => k in PR.CANCEL_DEF)) { const bad = PR.checkCancel({ ...cur, ...diff }); if (bad) return { error: bad }; } if (!reasonOk(reason, 8)) return { error: 'Say why prices change (at least 8 characters).' };
    const eff = String(effective || '').trim(); if (eff && (!/^\d{4}-\d{2}-\d{2}$/.test(eff) || Number.isNaN(Date.parse(eff)))) return { error: 'Start date must look like 2026-12-01.' }; if (eff && eff <= PR.todayKey()) return { error: 'A start date must be after today. Leave it blank to apply on approval.' };
    const big = Object.keys(diff).filter(k => P.guard.maxStepPct > 0 && PR.stepPct(cur[k], diff[k]) > P.guard.maxStepPct);
    if (big.length && !ack) return { error: 'This moves ' + big.map(k => PR.FIELDS[k].label).join(', ') + ' by more than the guardrail of ' + P.guard.maxStepPct + '%. Tick the box to confirm it is intended.', exceeds: true };
    const pid = 'PP-' + String(P.n + 1).padStart(3, '0');
    if (eff) {
      const r = gate('priceSchedule', 'Schedule from ' + eff + ': ' + Object.entries(diff).map(([k, v]) => `${k} ${cur[k]} \u2192 ${v}`).join(', ') + ' \u00b7 ' + String(reason).trim(), { pid, patch: diff, reason: String(reason).trim(), by: S.session.email, exceeded: big, effective: eff }, 'fees'); if (r && r.error) return r;
      putPR(Q => ({ ...Q, n: Q.n + 1, proposals: Q.proposals.some(x => x.id === pid) ? Q.proposals : [{ id: pid, patch: diff, reason: String(reason).trim(), by: S.session.email, at: Date.now(), exceeded: big, effective: eff, result: 'waiting for approval' }, ...Q.proposals] }), 'pricing.proposed', Object.keys(diff).join(', '), 'from ' + eff + ' \u00b7 ' + String(reason).trim() + (big.length ? ' \u00b7 over guardrail' : '')); return r;
    }
    const r = A.adm.setCfg(diff, reason); if (r && r.error) return r;
    putPR(Q => ({ ...Q, n: Q.n + 1, proposals: [{ id: pid, patch: diff, reason: String(reason).trim(), by: S.session.email, at: Date.now(), exceeded: big, result: r && r.pending ? 'sent for approval' : 'applied' }, ...Q.proposals] }), 'pricing.proposed', Object.keys(diff).join(', '), String(reason).trim() + (big.length ? ' \u00b7 over guardrail' : '')); return r;
  },
  /* applies approved changes whose start date has come. Approval already happened, so it applies the settings directly. */
  applyDue: () => { const due = PR.dueNow(PR.pricingOf(S)); due.forEach(p => { raw.setCfg(p.patch, p.reason + ' (scheduled for ' + p.effective + ')'); putPR(Q => ({ ...Q, proposals: Q.proposals.map(x => x.id === p.id ? { ...x, result: 'applied ' + p.effective } : x) }), 'pricing.applied', p.id, p.effective); }); return { applied: due.length }; },
  cancel: (id, reason) => { if (!allow('*')) return DENY; const p = PR.pricingOf(S).proposals.find(x => x.id === id); if (!p || !['scheduled', 'waiting for approval'].includes(p.result)) return { error: 'Only a waiting or scheduled change can be cancelled.' }; if (!reasonOk(reason, 8)) return { error: 'Say why (at least 8 characters).' };
    putPR(Q => ({ ...Q, proposals: Q.proposals.map(x => x.id === id ? { ...x, result: 'cancelled' } : x) }), 'pricing.cancelled', id, String(reason).trim()); return { ok: true }; },
  setGuard: n => { if (!allow('*')) return DENY; const v = Number(n); if (!(v >= 0)) return { error: 'Enter a number (0 turns the guardrail off).' }; putPR(Q => ({ ...Q, guard: { ...Q.guard, maxStepPct: v } }), 'pricing.guard', 'pricing', String(v)); return { ok: true }; },
};

if (typeof window !== 'undefined') { setInterval(() => { try { A.pricing.applyDue(); } catch (e) { /* */ } }, 60000); setTimeout(() => { try { A.pricing.applyDue(); } catch (e) { /* */ } }, 1500); }
{ const aj = A.acceptJob; A.acceptJob = id => { const r = aj(id); set(s => patchLocal(s, id, x => x.courier && !x.tAssign ? { ...x, tAssign: T() } : x)); return r; }; }
A.delivery = {
  release: (id, reason) => { const o = S.orders.find(x => x.id === id); if (!o || !o.courier) return { error: 'No delivery to release.' }; if (o.courier.name !== S.courier.name) return { error: 'This delivery is not yours.' }; if ((o.cstep || 0) > 1 || o.status === 'pickedup' || o.status === 'delivered') return { error: 'You have already collected this order. Report a failed delivery instead.' };
    if (String(reason || '').trim().length < 8) return { error: 'Say why you are releasing it (at least 8 characters).' };
    set(s => { let n = patchLocal(s, id, x => { const { courier, tAssign, ...r } = x; return { ...r, cstep: undefined, releases: [...(x.releases || []), { at: T(), by: s.courier.name, reason: String(reason).trim() }] }; }); return { ...n, courier: { ...n.courier, active: n.courier.active === id ? null : n.courier.active } }; }); return { ok: true }; },
  resolve: (id, note) => { const o = S.orders.find(x => x.id === id); if (!o || !o.failed) return { error: 'No failed delivery on this order.' }; if (!allow('orders')) return DENY; if (String(note || '').trim().length < 8) return { error: 'Say how it was resolved (at least 8 characters).' }; set(s => admLog(patchLocal(s, id, x => ({ ...x, failed: { ...x.failed, resolved: { at: T(), by: s.session.email, note: String(note).trim() } } })), 'delivery.resolve', id, String(note).trim())); return { ok: true }; },
  fail: (id, kind, note) => { const o = S.orders.find(x => x.id === id); if (!o || !o.courier) return { error: 'No delivery in progress.' }; if (o.status === 'delivered') return { error: 'This delivery is already complete.' }; if (o.failed) return { error: 'A failure is already reported for this order.' };
    const k = FAIL_REASONS.find(r => r[0] === kind); if (!k) return { error: 'Choose a reason.' }; if (kind === 'other' && String(note || '').trim().length < 8) return { error: 'Describe what happened (at least 8 characters).' };
    set(s => { let n = patchLocal(s, id, x => ({ ...x, failed: { kind, label: k[1], note: String(note || '').trim(), at: T(), by: s.courier.name, photo: !!(x.pod && x.pod.img) } })); n = { ...n, courier: { ...n.courier, active: n.courier.active === id ? null : n.courier.active } };
      if (o.mine) n = pushN(n, 'customer', { title: 'Delivery could not be completed', body: `${k[1]}. Support will contact you about ${id}.`, icon: 'alert', screen: 'tracking', params: { order: id } }); return n; }); return { ok: true }; },
};
__onExport((name, text) => { if (S.session && S.session.role === 'admin' && !/^foodverse-data/.test(name)) { const rows = Math.max(0, String(text).split('\n').length - 1); set(s => admLog(s, 'export', name, rows + ' rows · ' + Math.round(String(text).length / 1024 * 10) / 10 + ' KB')); } });

A.delivery.collect = (id, code) => { const o = S.orders.find(x => x.id === id); if (!o || !o.courier) return { error: 'No delivery in progress.' }; if (!o.cpin) return { ok: true }; if (o.cpinOk) return { ok: true };
  if ((o.cpinTries || 0) >= 5) return { error: 'Too many wrong codes. Ask support to help.' };
  if (String(code) !== String(o.cpin)) { set(s => patchLocal(s, id, x => ({ ...x, cpinTries: (x.cpinTries || 0) + 1 }))); return { error: 'That code is not right. Ask the restaurant staff.' }; }
  set(s => patchLocal(s, id, x => ({ ...x, cpinOk: T() }))); return { ok: true }; };

/* first response time on a case: stamped the first time anyone takes, routes or finishes a step */
['take', 'finish', 'route'].forEach(k => { const f = A.cases[k]; A.cases[k] = (id, ...r) => { const x = f(id, ...r); if (x && x.ok) set(s => ({ ...s, cases: { ...CS.casesOf(s), list: CS.casesOf(s).list.map(c => c.id === id && !c.firstResponse ? { ...c, firstResponse: Date.now() } : c) } })); return x; }; });

/* a restaurant may answer a customer's review once; the reply is public to that customer and kept with the rating */
A.respondReview = (orderId, text) => { const o = S.orders.find(x => x.id === orderId); if (S.session.role !== 'restaurant') return DENY; if (!o || o.rest !== restId(S)) return { error: 'That order is not yours.' }; if (!o.rating || typeof o.rating !== 'object') return { error: 'There is no review to answer.' }; if (o.rating.reply) return { error: 'You have already replied to this review.' };
  const t = String(text || '').trim(); if (t.length < 5) return { error: 'Write a reply of at least 5 characters.' }; if (t.length > 400) return { error: 'Keep the reply under 400 characters.' };
  set(s => { let n = patchLocal(s, orderId, x => ({ ...x, rating: { ...x.rating, reply: { text: t, at: Date.now(), by: s.session.email } } })); if (o.mine) n = pushN(n, 'customer', { title: 'The restaurant replied to your review', body: t.slice(0, 80), icon: 'star', screen: 'orderdetail', params: { order: orderId } }); return n; }); return { ok: true }; };

/* customer food and contact preferences, kept on the customer's own account */
A.prefs = { set: patch => { if (S.session.role !== 'customer') return DENY; const q = {}; for (const [k, , opts] of PF.PREF_FIELDS) { if (patch[k] === undefined) continue; const v = String(patch[k]).trim().slice(0, 160); if (opts && v && !opts.includes(v)) return { error: 'Choose one of the options for ' + k + '.' }; q[k] = v; } set(s => ({ ...s, user: { ...s.user, prefs: { ...(s.user.prefs || {}), ...q } } })); return { ok: true }; } };

/* delivery exceptions on server orders: the server checks every rule; this phone only shows the result */
['collect', 'release', 'fail', 'resolve'].forEach(k => { const f = A.delivery[k], role = k === 'resolve' ? 'admin' : 'courier', body = { collect: (id, code) => ({ pin: code }), release: (id, reason) => ({ reason }), fail: (id, kind, note) => ({ kind, note }), resolve: (id, note) => ({ note }) }[k];
  A.delivery[k] = (...a) => { const o = S.orders.find(x => x.id === a[0]); if (!(o && o.server && srvOn() && tokenOf(role))) return f(...a);
    if (k === 'resolve' && !allow('orders')) return DENY;
    return req('POST', `/orders/${a[0]}/${k}`, body(...a), role).then(r => { mergeOrders([r.order], role); return { ok: true }; }).catch(e => ({ error: e.message })); }; });

/* shifts, preferences, ratings, replies and anonymisation are kept on the live server when it is connected */
{ const so = A.setOnline; A.setOnline = v => { const r = so(v); if (srvOn() && tokenOf('courier')) req('POST', '/courier/shift', { on: !!v }, 'courier').then(x => set(s => ({ ...s, courier: { ...s.courier, shifts: x.shifts } }))).catch(() => {}); return r; }; }
{ const ps = A.prefs.set; A.prefs.set = patch => { const r = ps(patch); if (r && r.ok && srvOn() && tokenOf('customer')) req('POST', '/me/prefs', patch, 'customer').catch(e => srvHooks.error('The server did not take your preferences (' + e.message + ').')); return r; }; }
{ const ro = A.rateOrder; A.rateOrder = (id, r) => { const o = S.orders.find(x => x.id === id), res = ro(id, r); if (o && o.server && srvOn() && tokenOf('customer')) srvOrd('customer', id, 'rate', { stars: r.stars, text: r.text, aspects: r.aspects, courier: r.courier, platform: r.platform }); return res; }; }
{ const rr = A.respondReview; A.respondReview = (id, text) => { const o = S.orders.find(x => x.id === id), res = rr(id, text); if (res && res.ok && o && o.server && srvOn() && tokenOf('restaurant')) srvOrd('restaurant', id, 'reply', { text }); return res; }; }
{ const an = A.privacy.anonymise; A.privacy.anonymise = (id, f) => { const rq = LG.privacyOf(S).requests.find(x => x.id === id), r = an(id, f); const em = rq && String(rq.subject || '').trim();
    if (r && r.ok && em && /^\S+@\S+\.\S+$/.test(em) && srvOn() && tokenOf('admin')) req('POST', '/admin/anonymise', { email: em, holdChecked: true, holdNote: f.holdNote }, 'admin').catch(e => srvHooks.error('The server did not anonymise the orders it holds (' + e.message + ').')); return r; }; }
/* admin reads of what the server holds */
A.storage = { /* registered with core below */
  info: () => { let n = storeChars; if (!n) { try { n = (localStorage.getItem(KEY) || '').length; } catch (e) { n = 0; } } if (!n) { try { n = JSON.stringify(S).length; } catch (e) { n = 0; } } const si = storeInfo(); return { chars: n, pct: Math.min(1, n / si.cap), mb: +(n / 1e6).toFixed(2), capMb: Math.round(si.cap / 1e6), idb: si.idb }; },
  /* Frees space without touching money records or the audit log: photos on orders and bookings older than 30 days, old notifications, old chat, and the oldest finished orders beyond the latest 150. */
  tidy: () => { const before = JSON.stringify(S).length, cut = Date.now() - 30 * 864e5, old = t => (t || 0) < cut, strip = o => (o && o.photo && old(o.t0 || o.createdAt || o.ts) ? { ...o, photo: null } : o);
    set(s => { const fin = s.orders.filter(o => ['delivered', 'declined', 'rejected', 'cancelled'].includes(o.status)).sort((a, b) => b.t0 - a.t0), drop = new Set(fin.slice(150).map(o => o.id));
      return { ...s, orders: s.orders.filter(o => !drop.has(o.id)).map(o => { const x = strip(o); return x && x.evidence ? { ...x, evidence: x.evidence.map(e => (e.photo && old(e.ts) ? { ...e, photo: null } : e)) } : x; }), bookings: (s.bookings || []).map(strip), caterings: (s.caterings || []).map(strip), notifs: s.notifs ? Object.fromEntries(Object.entries(s.notifs).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 100) : v])) : s.notifs, commLog: (s.commLog || []).slice(0, 300) }; });
    const after = JSON.stringify(S).length; return { freed: Math.max(0, before - after), mb: +(Math.max(0, before - after) / 1e6).toFixed(2) }; } };
hooks.tidy = () => A.storage.tidy(); A.siteCode = async () => { const g = S.rest && S.rest.geo; if (!g || !g.siteCode) return null; if (srvOn() && tokenOf('restaurant')) { try { const r = await req('GET', '/restaurant/sitecode', null, 'restaurant'); return { code: r.code, left: r.expiresIn, live: true }; } catch (e) { return { error: e.message }; } } return g.seed ? { code: GEO.siteCodeLocal(g.seed), left: 60 - Math.floor((Date.now() % 60000) / 1000) } : null; }; A.srvPost = (path, body) => (srvOn() && tokenOf('admin') ? req('POST', path, body, 'admin').catch(e => ({ error: e.message })) : Promise.resolve({ error: 'Connect the live server first.' }));
A.srvRead = path => (srvOn() && tokenOf('admin') ? req('GET', path, null, 'admin').catch(() => null) : Promise.resolve(null));
}

export { accOf, putC, caseOf, mapCase, putR, refundOf, mapR, othersFor, isSuper, putT, flagOf, mapT, canTrust, putPB, canPB, putM, itemOf, mapM, canMod, putK, putZ, zoneOf, zRaw, zGuard, feeParse, RGF, OPSEC, canOps, clean, putOps, devOf, sessLog, TRAIL_MAX, POD_KEEP, POD_MAX, patchLocal, meAcct, putF, repOf, mapF, canFleet, putMM, mmOf, mapMM, canMM, putPR, FAIL_REASONS, pushRules, reportComm };
