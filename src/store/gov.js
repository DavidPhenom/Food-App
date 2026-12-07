import { sha256 } from '../core/sha256';
import * as C from '../engine/contract';
import * as RL from '../data/roles';
import { uid, isoDay, addDays, DAYS, serviceTs, naira, setDisplay, VAT } from '../core/format';
import { S, T, getBackup, persist, putBackup, set, setS, subs } from './core';
import { admLog, by, cateringOf, cur, ev, patchBooking, patchCat, pushN } from './selectors';
import { pushRules, putPR, zRaw } from './access';
import { chatSystem, partRaw, teamNameOf } from './partners';
import { docsWaiveApply } from './verif';
import { A } from './actions';



/* ================= governance: role enforcement, two-person approval, case ownership, appeals, food-safety incidents ================= */
const PERMS = RL.PERMS;   // one shared table: src/data/roles.js
const adminRole = s => { const a = s.accounts.find(x => x.email === s.session.email); return (a && a.adminRole) || 'super'; };
const allow = perm => { if (S.session.role !== 'admin') return false; const me = S.accounts.find(x => x.email === S.session.email); if (me && (me.revoked || (me.expires && me.expires < Date.now()))) return false; const p = PERMS[adminRole(S)] || []; return p.includes('*') || p.includes(perm); };
const dualOn = s => s.accounts.filter(a => a.role === 'admin').length > 1;
const roleOfKey = k => (k.startsWith('rest:') ? 'restaurant' : k.startsWith('chef:') ? 'chef' : k.startsWith('courier') ? 'courier' : k.startsWith('acct:') ? null : 'customer');
let raw;
const GUARD = { suspend: 'suspend', restore: 'suspend', warn: 'warn', verifyDoc: 'verify', approve: 'approve', reject: 'approve', requestInfo: 'approve', setPayoutHold: 'payouts', setPayout: 'payouts', resolve: 'resolve', broadcast: 'broadcast', savePromo: 'promos', togglePromo: 'promos', deletePromo: 'promos', setCfg: '*', addAdmin: '*', setAdminRole: '*', removeAdmin: '*', cancelOrder: 'resolve', caseNote: 'resolve', messageParties: 'resolve', flag: 'resolve', markReviewed: 'resolve' };
const DENY = { error: 'Your admin role is not allowed to do this.' };
const heldOf = (kind, id) => { const b = kind === 'chef' ? S.bookings.find(x => x.id === id) : cateringOf(S, id); return b && b.escrow ? b.escrow.held : 0; };
/* a sensitive change either runs now (sole admin) or becomes a request a second admin must approve */
const hasPerm = (role, perm) => { const p = PERMS[role || 'super'] || []; return p.includes('*') || p.includes(perm); };
/* Is there another admin, besides the person asking, who is allowed to approve this? */
const approversFor = (s, perm) => s.accounts.filter(a => a.role === 'admin' && !a.revoked && !(a.expires && a.expires < Date.now()) && a.email !== s.session.email && hasPerm(a.adminRole, perm));
const NO_GLASS = ['resolve', 'chargeback', 'partnerPayout'];   // money movements never use emergency access
const bind = (type, payload) => sha256(JSON.stringify([type, payload]));
const gate = (type, summary, payload, perm) => {
  if (!approversFor(S, perm).length) {
    const g = S.admin.glass;
    if (NO_GLASS.includes(type)) return { error: 'No other admin can approve this, and money movements cannot use emergency access. Add a second admin first.', blocked: true };
    if (g && g.until > Date.now() && g.by === S.session.email) {
      EXEC[type](payload);
      const id = 'BG-' + Date.now().toString(36).toUpperCase();
      set(s => admLog({ ...s, admin: { ...s.admin, reviews: [{ id, ts: Date.now(), by: s.session.email, type, summary, reason: g.reason, status: 'open' }, ...(s.admin.reviews || [])] } }, 'Emergency-access action', summary, g.reason));
      return { ok: true, glass: true };
    }
    return { error: 'No independent admin can approve this, so it is blocked. Add a second admin, or open emergency access (super admin only).', blocked: true };
  }
  const id = 'AP-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90);
  set(s => admLog({ ...s, admin: { ...s.admin, approvals: [{ id, type, summary, by: s.session.email, ts: Date.now(), status: 'pending', payload, perm, bound: bind(type, payload) }, ...s.admin.approvals] } }, 'Approval requested', id, summary));
  return { pending: true, id };
};
const EXEC = {
  priceSchedule: p => putPR(Q => ({ ...Q, proposals: Q.proposals.some(x => x.id === p.pid) ? Q.proposals.map(x => x.id === p.pid ? { ...x, result: 'scheduled' } : x) : [{ id: p.pid, patch: p.patch, reason: p.reason, by: p.by, at: Date.now(), exceeded: p.exceeded || [], effective: p.effective, result: 'scheduled' }, ...Q.proposals] }), 'pricing.scheduled', p.pid, p.effective),
  zoneAdd: p => zRaw.add(p),
  zoneFee: p => zRaw.fee(p.id, p.fee),
  zoneRules: p => zRaw.rules(p.id, p.rules),
  resolve: p => raw.resolve(p.kind, p.id, p.opts),
  cfg: p => { const r = raw.setCfg(p.patch, p.reason); pushRules(p.patch, p.reason); return r; },
  addAdmin: p => raw.addAdmin(p),
  removeAdmin: p => raw.removeAdmin(p.id),
  setAdminRole: p => raw.setAdminRole(p.id, p.role),
  chargeback: p => cbApply(p.id, p.outcome, p.note),
  partnerTerms: p => partRaw.terms(p.id, p.terms),
  partnerPayout: p => partRaw.payout(p.id, p.amount, p.note),
  docsWaive: p => docsWaiveApply(p),
};
const incLog = (id, status, note, autoClaim) => set(s => { const me = s.session.email, nm = teamNameOf(s, me), owners = autoClaim ? { ...s.admin.owners, [id]: { email: me, name: nm, ts: Date.now() } } : s.admin.owners;
  return admLog({ ...s, admin: { ...s.admin, owners, incidents: s.admin.incidents.map(y => y.id === id ? { ...y, status, log: [...y.log, { ts: Date.now(), who: me, name: nm, status, note: note || '' }] } : y) } }, 'Incident ' + status + ' by ' + nm, id, note || ''); });

/* ---- chargebacks: the customer's bank reverses a payment. Held money is frozen, then either won back or lost. ---- */
const cbApply = (id, outcome, note) => {
  const cb = S.admin.chargebacks.find(x => x.id === id); if (!cb || cb.state !== 'open') return { error: 'This chargeback is already closed.' };
  set(s => {
    let n = s;
    const contract = cb.kind === 'chef' ? s.bookings.find(x => x.id === cb.ref) : cb.kind === 'cater' ? cateringOf(s, cb.ref) : null;
    if (contract) {
      const patch = cb.kind === 'chef' ? patchBooking : patchCat, addEv = cb.kind === 'chef' ? ev : C.addEvent;
      if (outcome === 'won') n = patch(n, cb.ref, x => addEv({ ...x, escrow: { ...x.escrow, frozen: x.status === 'disputed' } }, 'CHARGEBACK_WON', 'admin', { id }));
      else { const held = contract.escrow.held || 0; n = patch(n, cb.ref, x => addEv({ ...x, status: x.status === 'completed' ? x.status : 'cancelled', escrow: { ...x.escrow, frozen: false, held: 0, refunded: x.escrow.refunded + held } }, 'CHARGEBACK_LOST', 'admin', { id, recovered: held })); cb.recovered = held; }
    } else if (cb.kind === 'order') n = { ...n, orders: n.orders.map(o => (o.id === cb.ref ? { ...o, chargeback: outcome } : o)) };
    const loss = outcome === 'lost' ? Math.max(0, cb.amount - (cb.recovered || 0)) : 0;
    n = { ...n, admin: { ...n.admin, chargebacks: n.admin.chargebacks.map(x => (x.id === id ? { ...x, state: outcome, ts2: Date.now(), by2: s.session.email, note: note || '', loss } : x)) } };
    return admLog(n, outcome === 'won' ? 'Chargeback won' : 'Chargeback lost', cb.ref, `${id} · ${naira(cb.amount)}${loss ? ' · unrecovered ' + naira(loss) : ''}${note ? ' · ' + note : ''}`);
  });
  return { ok: true };
};

/* ---- restaurant staff roles: owner does everything; managers run the day; kitchen and cashier work orders ---- */
const RP = { owner: ['*'], manager: ['orders', 'menu', 'analytics', 'offers'], kitchen: ['orders', 'menu'], cashier: ['orders'] };
const staffRoleOf = s => { const a = s.accounts.find(x => x.email === s.session.email); return (a && a.staffRole) || 'owner'; };
function restCan(s, perm) { if (s.session.role !== 'restaurant') return true; const p = RP[staffRoleOf(s)] || []; return p.includes('*') || p.includes(perm); }
const RDENY = { error: 'Your role at this restaurant cannot do this.' };
export function install_gov_0() {
raw = { ...A.adm };
Object.keys(GUARD).forEach(k => { A.adm[k] = (...a) => (allow(GUARD[k]) ? raw[k](...a) : DENY); });
A.adm.resolve = (kind, id, opts) => {
  if (!allow('resolve')) return DENY;
  opts = opts || {};
  if (kind !== 'chef' && kind !== 'cater') return { error: 'Unknown kind of case.' };
  const bk = kind === 'chef' ? S.bookings.find(x => x.id === id) : cateringOf(S, id);
  if (!bk) return { error: 'Case not found.' };
  if (bk.status !== 'disputed') return { error: 'This case is not open for a decision.' };
  if (!['refund', 'pay', 'split'].includes(opts.outcome)) return { error: 'Pick an outcome: refund, pay the provider, or split.' };
  if (opts.outcome === 'split') { const a = Number(opts.amount); if (!Number.isFinite(a) || a <= 0) return { error: 'Enter the amount to refund (more than zero).' }; if (Math.round(a) >= heldOf(kind, id)) return { error: 'A split must refund less than the whole amount held. Choose full refund instead.' }; }
  const amt = opts.outcome === 'refund' ? heldOf(kind, id) : opts.outcome === 'split' ? Math.round(opts.amount || 0) : 0, lim = S.admin.cfg.dualAbove == null ? 100000 : S.admin.cfg.dualAbove;
  if (amt >= lim && lim > 0) return gate('resolve', `${opts.outcome === 'refund' ? 'Full refund' : 'Split: refund'} of ${naira(amt)} on ${id}`, { kind, id, opts }, 'resolve');
  raw.resolve(kind, id, opts); return { ok: true };
};
A.adm.setCfg = (patch, reason) => {
  if (!allow('*')) return DENY;
  const cur = S.admin.cfg, diff = Object.fromEntries(Object.entries(patch).filter(([k, v]) => JSON.stringify(cur[k]) !== JSON.stringify(v)));
  if (!Object.keys(diff).length) return { ok: true };
  if (String(reason || '').trim().length < 5) return { error: 'Say why you are changing this (a short reason is kept with the change).' };
  return gate('cfg', 'Change settings: ' + Object.entries(diff).map(([k, v]) => `${k} ${JSON.stringify(cur[k])} → ${JSON.stringify(v)}`).join(', ') + ' · ' + reason.trim(), { patch: diff, reason: reason.trim() }, 'fees');
};
/* Data safety: a reset keeps the audit log, saves a restorable backup first, and needs the word RESET typed. */
A.adm.resetDemo = confirm => {
  if (!allow('*')) return DENY; if (S.srv && S.srv.on) return { error: 'Reset is for the demo only. It is switched off while this console is connected to the live server.' }; if (confirm !== 'RESET') return { error: 'Type RESET to confirm.' };
  const who = S.session.email, keep = S.admin.audit, exp = S.admin.exports || [];
  const bk = { ts: Date.now(), by: who, state: JSON.parse(JSON.stringify(S)) }; putBackup(bk).then(ok => { if (!ok) try { window.dispatchEvent(new CustomEvent('fv-quota')); } catch (e) { /* */ } });
  A.reset();
  set(s => { const n = admLog({ ...s, session: { ...s.session, email: who }, admin: { ...s.admin, audit: keep, exports: exp } }, 'Demo data reset', 'All data', 'Audit log kept. A backup was saved and can be restored.'); return { ...n, session: s.session }; });
  return { ok: true };
};
A.adm.backupInfo = () => { try { const b = getBackup() || JSON.parse(localStorage.getItem('fv.backup') || 'null'); return b ? { ts: b.ts, by: b.by } : null; } catch (e) { return null; } };
A.adm.restoreBackup = () => { if (!allow('*')) return DENY; try { const b = getBackup() || JSON.parse(localStorage.getItem('fv.backup') || 'null'); if (!b || !b.state) return { error: 'There is no backup to restore.' }; setS({ ...b.state, session: { role: null, email: null } }); subs.forEach(f => f()); persist(); return { ok: true }; } catch (e) { return { error: 'The backup could not be read.' }; } };
A.adm.logExport = (scope, masked, rows) => { if (S.session.role !== 'admin') return DENY; set(s => admLog({ ...s, admin: { ...s.admin, exports: [{ id: 'EX-' + Date.now().toString(36).toUpperCase(), ts: Date.now(), by: s.session.email, scope, masked, rows }, ...(s.admin.exports || [])].slice(0, 50) } }, masked ? 'Data exported (personal details masked)' : 'Data exported WITH personal details', scope, rows + ' rows')); return { ok: true }; };
A.adm.addAdmin = o => { if (!allow('*')) return DENY; o = o || {}; const e = String(o.email || '').trim().toLowerCase(), nm = String(o.name || '').trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return { error: 'Enter a valid email address.' }; if (nm.length < 2) return { error: 'Enter the admin\u2019s name.' }; if (!RL.ROLES[o.role]) return { error: 'Pick one of the admin roles.' }; if (S.accounts.some(a => a.email === e)) return { error: 'That email already has an account.' }; if (S.admin.approvals.some(x => x.status === 'pending' && x.type === 'addAdmin' && (x.payload || {}).email === e)) return { error: 'This admin is already waiting for approval.' }; return gate('addAdmin', `Add admin ${nm} (${e}) as ${o.role}`, { email: e, name: nm, role: o.role }, 'team2'); };
A.adm.removeAdmin = id => { if (!allow('*')) return DENY; const m = S.admin.team.find(x => x.id === id); if (!m) return { error: 'Not found.' }; if (m.email === S.session.email) return { error: 'You cannot remove yourself. Ask another admin.' }; if (m.role === 'super' && S.admin.team.filter(x => x.role === 'super').length < 2) return { error: 'This is the only Super admin, so it cannot be removed.' }; return gate('removeAdmin', `Remove admin ${m.name}`, { id }, 'team2'); };
A.adm.setAdminRole = (id, role) => { if (!allow('*')) return DENY; const m = S.admin.team.find(x => x.id === id); if (!m) return { error: 'Not found.' }; if (!RL.ROLES[role]) return { error: 'Pick one of the admin roles.' }; if (m.role === 'super' && role !== 'super' && S.admin.team.filter(x => x.role === 'super').length < 2) return { error: 'This is the only Super admin. Make someone else Super admin first.' }; return gate('setAdminRole', `Change ${m.name} to ${role}`, { id, role }, 'team2'); };

A.gov = {
  glass: {
    open: reason => { if (!allow('*')) return DENY; if (String(reason || '').trim().length < 12) return { error: 'Explain the emergency in a sentence (at least 12 characters).' }; if (['fees', 'team2'].every(x => approversFor(S, x).length)) return { error: 'Emergency access is only for when no other admin can approve. Ask another admin instead.' }; set(s => admLog({ ...s, admin: { ...s.admin, glass: { by: s.session.email, reason: reason.trim(), until: Date.now() + 15 * 60000, ts: Date.now() } } }, 'Emergency access opened', s.session.email, reason.trim())); return { ok: true }; },
    close: () => { if (!allow('*')) return DENY; set(s => admLog({ ...s, admin: { ...s.admin, glass: null } }, 'Emergency access closed', s.session.email, '')); return { ok: true }; },
    review: (id, note) => { if (S.session.role !== 'admin') return DENY; const r = (S.admin.reviews || []).find(x => x.id === id); if (!r || r.status !== 'open') return { error: 'Already reviewed.' }; if (!String(note || '').trim()) return { error: 'Write your finding.' }; if (r.by === S.session.email) return { error: 'You took this action. A different admin must review it.' }; set(s => admLog({ ...s, admin: { ...s.admin, reviews: s.admin.reviews.map(x => x.id === id ? { ...x, status: 'reviewed', note: note.trim(), by2: s.session.email, ts2: Date.now() } : x) } }, 'Emergency action reviewed', id, note.trim())); return { ok: true }; },
  },
  decide: (id, ok, note) => {
    const ap = S.admin.approvals.find(x => x.id === id), me = S.session.email;
    if (!ap || ap.status !== 'pending') return { error: 'This request is no longer pending.' };
    if (S.session.role !== 'admin' || !allow(ap.perm)) return DENY;
    if (ap.by === me) return { error: 'You made this request. A different admin must decide it.' };
    if (ok && ap.bound && ap.bound !== bind(ap.type, ap.payload)) { set(s => admLog({ ...s, admin: { ...s.admin, approvals: s.admin.approvals.map(x => x.id === id ? { ...x, status: 'void', ts2: Date.now(), note: 'Changed after it was requested' } : x) } }, 'Approval voided', id, 'The request no longer matches what was asked for')); return { error: 'This request changed after it was made, so the approval is void. Ask for it again.' }; }
    if (ok) EXEC[ap.type](ap.payload);
    set(s => admLog({ ...s, admin: { ...s.admin, approvals: s.admin.approvals.map(x => x.id === id ? { ...x, status: ok ? 'approved' : 'declined', by2: me, ts2: Date.now(), note: note || '' } : x) } }, ok ? 'Approval granted' : 'Approval declined', id, `${ap.summary}${note ? ' · ' + note : ''} · requested by ${ap.by}`));
    return { ok: true };
  },
  withdraw: id => { const ap = S.admin.approvals.find(x => x.id === id); if (!ap || ap.status !== 'pending' || ap.by !== S.session.email) return { error: 'Only the requester can withdraw this.' }; set(s => admLog({ ...s, admin: { ...s.admin, approvals: s.admin.approvals.map(x => x.id === id ? { ...x, status: 'withdrawn', ts2: Date.now() } : x) } }, 'Approval withdrawn', id, ap.summary)); return { ok: true }; },
  /* case ownership: who is working a dispute, appeal or incident */
  claim: (caseId, email) => {
    if (S.session.role !== 'admin') return DENY; if (email === null) return { error: 'To let go of a case, add a hand-over note.' };
    if (email !== undefined && email !== S.session.email && !allow('*') && !allow('assign')) return { error: 'Only a super admin or support lead can assign cases to someone else.' };
    const to = email === undefined ? S.session.email : email, m = to && S.admin.team.find(x => x.email === to);
    if (to !== S.session.email) chatSystem(to, `${teamNameOf(S, S.session.email)} assigned you case ${caseId}.`, true);
    set(s => admLog({ ...s, admin: { ...s.admin, owners: to ? { ...s.admin.owners, [caseId]: { email: to, name: m ? m.name : to, ts: Date.now() } } : Object.fromEntries(Object.entries(s.admin.owners).filter(([k]) => k !== caseId)) } }, to ? 'Case assigned' : 'Case released', caseId, to || ''));
    if (to && /^FS-/.test(caseId)) { const x = S.admin.incidents.find(y => y.id === caseId); if (x && x.status === 'open') incLog(caseId, 'investigating', to === S.session.email ? 'Took the incident and started investigating' : 'Assigned to ' + teamNameOf(S, to) + ' by ' + teamNameOf(S, S.session.email), false); }
    return { ok: true };
  },
  release: (caseId, note) => {
    if (S.session.role !== 'admin') return DENY; const n = String(note || '').trim(); if (n.length < 15) return { error: 'Write a hand-over note (at least a sentence): what you did, what is left, what to avoid repeating.' };
    set(s => admLog({ ...s, admin: { ...s.admin, owners: Object.fromEntries(Object.entries(s.admin.owners).filter(([k]) => k !== caseId)), caseNotes: { ...s.admin.caseNotes, [caseId]: [...(s.admin.caseNotes[caseId] || []), { id: uid('CN'), ts: T(), who: s.session.email, tag: 'follow', text: 'Hand-over: ' + n }] }, handoffs: [{ id: uid('HO'), ts: Date.now(), by: s.session.email, key: caseId, text: n }, ...(s.admin.handoffs || [])].slice(0, 300) } }, 'Case released with hand-over note', caseId, n)); if (/^FS-/.test(caseId)) { const x = S.admin.incidents.find(y => y.id === caseId); if (x && x.status === 'investigating') incLog(caseId, 'open', 'Released by ' + teamNameOf(S, S.session.email) + ': ' + n, false); } return { ok: true }; },
  appeal: {
    log: ({ key, label, kind = 'suspension', text }) => { if (!allow('suspend')) return DENY; if (!String(text || '').trim()) return { error: 'Write what the party says.' }; const id = 'APL-' + Date.now().toString(36).toUpperCase(); set(s => admLog({ ...s, admin: { ...s.admin, appeals: [{ id, key, label, kind, text: text.trim(), ts: Date.now(), status: 'open', against: (s.admin.suspended[key] || {}).by || null, reasonWas: (s.admin.suspended[key] || {}).reason || '' }, ...s.admin.appeals] } }, 'Appeal received', label, text.trim())); return { ok: true, id }; },
    decide: (id, outcome, note) => {
      if (!allow('suspend')) return DENY;
      const ap = S.admin.appeals.find(x => x.id === id); if (!ap || ap.status !== 'open') return { error: 'Already decided.' };
      if (!String(note || '').trim()) return { error: 'A decision needs a written reason.' };
      if (dualOn(S) && ap.against && ap.against === S.session.email) return { error: 'You made the original decision. A different admin must review the appeal.' };
      if (outcome === 'overturn') raw.restore(ap.key, ap.label);
      set(s => { let n = { ...s, admin: { ...s.admin, appeals: s.admin.appeals.map(x => x.id === id ? { ...x, status: outcome === 'overturn' ? 'overturned' : 'upheld', note, by2: s.session.email, ts2: Date.now() } : x) } }; const r = roleOfKey(ap.key); if (r) n = pushN(n, r, { title: outcome === 'overturn' ? 'Appeal accepted' : 'Appeal decision', body: outcome === 'overturn' ? 'Your account access was restored.' : 'We reviewed your appeal and the decision stands. ' + note, icon: 'shield' }); return admLog(n, outcome === 'overturn' ? 'Appeal overturned' : 'Appeal upheld', ap.label, note); });
      return { ok: true };
    },
  },
  incident: {
    open: ({ kind, severity, party, partyLabel, ref, text }) => { if (!allow('resolve')) return DENY; if (!String(text || '').trim()) return { error: 'Describe what happened.' }; const id = 'FS-' + Date.now().toString(36).toUpperCase(); set(s => admLog({ ...s, admin: { ...s.admin, incidents: [{ id, kind, severity, party: party || '', partyLabel: partyLabel || '', ref: ref || '', text: text.trim(), ts: Date.now(), status: 'open', log: [] }, ...s.admin.incidents] } }, 'Food-safety incident opened', id, `${kind} · ${severity}${ref ? ' · ' + ref : ''}`)); return { ok: true, id }; },
    update: (id, status, note) => {
      if (!allow('resolve')) return DENY; const x = S.admin.incidents.find(y => y.id === id); if (!x) return { error: 'Not found.' };
      const me = S.session.email, ow = S.admin.owners[id];
      if (status === 'closed' && !String(note || '').trim()) return { error: 'Closing needs a finding.' };
      if (ow && ow.email !== me && !allow('*')) return { error: `${ow.name || ow.email} owns this incident. Take it over (with their hand-over) before you ${status === 'closed' ? 'close' : 'investigate'} it.` };
      incLog(id, status, note || (status === 'investigating' ? 'Investigation started' : ''), !ow);
      return { ok: true };
    },
  },
};
A.gov.chargeback = {
  open: ({ kind, ref, reason }) => {
    if (!allow('refund')) return DENY; if (!String(reason || '').trim()) return { error: 'Record the reason the bank gave.' };
    if (S.admin.chargebacks.some(x => x.ref === ref && x.state === 'open')) return { error: 'A chargeback is already open on this.' };
    const c = kind === 'chef' ? S.bookings.find(x => x.id === ref) : kind === 'cater' ? cateringOf(S, ref) : S.orders.find(x => x.id === ref); if (!c) return { error: 'Nothing to charge back.' };
    const amount = kind === 'order' ? c.total : c.price.total, id = 'CB-' + Date.now().toString(36).toUpperCase();
    set(s => { let n = s; const hasHeld = kind !== 'order' && (c.escrow.held || 0) > 0;
      if (hasHeld) n = (kind === 'chef' ? patchBooking : patchCat)(n, ref, x => ({ ...x, escrow: { ...x.escrow, frozen: true } }));
      return admLog({ ...n, admin: { ...n.admin, chargebacks: [{ id, kind, ref, amount, reason: reason.trim(), ts: Date.now(), state: 'open', by: s.session.email, frozen: hasHeld }, ...n.admin.chargebacks] } }, 'Chargeback opened', ref, `${id} · ${naira(amount)} · ${reason.trim()}`); });
    return { ok: true, id };
  },
  decide: (id, outcome, note) => {
    if (!allow('refund')) return DENY; const cb = S.admin.chargebacks.find(x => x.id === id); if (!cb || cb.state !== 'open') return { error: 'This chargeback is already closed.' };
    if (!['won', 'lost'].includes(outcome) || !String(note || '').trim()) return { error: 'A decision needs an outcome and a note.' };
    const lim = S.admin.cfg.dualAbove == null ? 100000 : S.admin.cfg.dualAbove;
    if (outcome === 'lost' && lim > 0 && cb.amount >= lim) return gate('chargeback', `Accept chargeback ${id} (${naira(cb.amount)}) on ${cb.ref}`, { id, outcome, note }, 'refund');
    return cbApply(id, outcome, note);
  },
};
{ const w = A.withdrawRest; A.withdrawRest = (...a) => (restCan(S, 'money') ? w(...a) : RDENY); }
['save', 'toggle', 'remove'].forEach(k => { const f = A.offer[k]; A.offer[k] = (...a) => (S.session.role === 'restaurant' && !restCan(S, 'offers') ? RDENY : f(...a)); });
}

export { PERMS, adminRole, allow, dualOn, roleOfKey, raw, GUARD, DENY, heldOf, hasPerm, approversFor, NO_GLASS, bind, gate, EXEC, incLog, cbApply, RP, staffRoleOf, restCan, RDENY };
