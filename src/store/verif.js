import * as DX from '../data/docs';
import * as LG from '../data/legal';
import { S, set, sub } from './core';
import { admLog, by, cur, pushN } from './selectors';
import { req } from './server';
import { A } from './actions';
import { DENY, allow, approversFor, gate } from './gov';



/* ============ Verification and Document Centre, Legal, Data protection (browser-held; see NOTES) ============ */
const putD = (fn, action, target, detail) => set(s => { const n = { ...s, docs: fn(DX.docsOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const putL = (fn, action, target, detail) => set(s => { const n = { ...s, legal: fn(LG.legalOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const putP = (fn, action, target, detail) => set(s => { const n = { ...s, privacy: fn(LG.privacyOf(s)) }; return action ? admLog(n, action, target, detail) : n; });
const reasonOk = (v, n = 3) => String(v || '').trim().length >= n;
const dxFind = (key, reqId) => { const sub = DX.subjectByKey(S, key); if (!sub) return { error: 'Person or business not found.' }; const req = DX.reqsFor(S, sub).find(r => r.id === reqId); if (!req) return { error: 'That requirement does not apply to this one.' }; return { sub, req }; };
const dxNotify = (n, key, title, body) => { const role = key === 'courier:me' ? 'courier' : key === 'chef:me' ? 'chef' : key === 'restaurant:me' ? 'restaurant' : null; return role ? pushN(n, role, { title, body, icon: 'file' }) : n; };
const dxHist = r => (r ? [...(r.history || []), { status: r.status, ref: r.ref, issuer: r.issuer, issued: r.issued, expires: r.expires, reviewer: r.reviewer, at: r.reviewed || r.uploaded || null }].filter(h => h.at || h.expires) : []).slice(-12);
function docsWaiveApply(p) {
  const me = S.session.email;
  set(s => { const d = DX.docsOf(s), k = DX.recKey(p.subject, p.req), old = DX.recOf(s, DX.subjectByKey(s, p.subject) || { key: p.subject, legacy: [] }, p.req);
    const rec = { id: 'DOC-' + String(d.n + 1).padStart(4, '0'), subject: p.subject, req: p.req, status: 'waived', reason: p.reason, by: p.by, reviewer: me, method: 'waiver', reviewed: Date.now(), history: dxHist(old), uploaded: Date.now() };
    return admLog({ ...s, docs: DX.evt({ ...d, n: d.n + 1, recs: { ...d.recs, [k]: rec } }, 'document.waived', rec.id, me) }, 'docs.waive', p.subject + ' / ' + p.req, `${p.reason} · requested by ${p.by}, approved by ${me}`); });
}
const lgId = (L, p) => p + '-' + (L.n + 1);
const docsActivation = (s, key) => { const sub = DX.subjectByKey(s, key); return sub ? DX.activationOf(s, sub) : null; };
export function install_verif_0() {
A.docs = {
  submit: (key, reqId, f = {}) => {
    if (!allow('docs')) return DENY; const x = dxFind(key, reqId); if (x.error) return x;
    const bad = DX.checkSubmission(x.req, f); if (bad) return { error: bad };
    const me = S.session.email, old = DX.recOf(S, x.sub, reqId); let id;
    putD(d => { id = 'DOC-' + String(d.n + 1).padStart(4, '0'); const rec = { id, subject: key, req: reqId, status: 'review', ref: String(f.ref || '').trim(), issuer: String(f.issuer || '').trim(), issued: f.issued || '', expires: f.expires || '', fitness: f.fitness || '', note: String(f.note || '').trim(), evidence: String(f.evidence || '').trim(), uploaded: Date.now(), by: me, history: dxHist(old) };
      return DX.evt({ ...d, n: d.n + 1, recs: { ...d.recs, [DX.recKey(key, reqId)]: rec } }, 'document.submitted', id, me); }, 'docs.submit', key + ' / ' + x.req.label, f.expires ? 'expires ' + f.expires : '');
    return { ok: true, id };
  },
  review: (key, reqId, decision, f = {}) => {
    if (!allow('docs')) return DENY; const x = dxFind(key, reqId); if (x.error) return x;
    if (!['verified', 'rejected', 'info'].includes(decision)) return { error: 'Choose verify, reject or ask for more information.' };
    const cur = DX.recOf(S, x.sub, reqId), st = cur ? cur.status : 'none';
    if (!cur || (st !== 'review' && st !== 'info' && !(decision === 'info' && st === 'verified'))) return { error: 'Nothing is waiting for review here. Record the submission first.' };
    if (!DX.canMove(st, decision)) return { error: 'That change is not allowed from "' + DX.STATUS[st] + '".' };
    const me = S.session.email;
    if (decision === 'verified') {
      if (!DX.METHODS.some(m => m[0] === f.method)) return { error: 'Say how you checked it (method).' };
      if (!cur.legacy && cur.by === me && approversFor(S, 'docs').length) return { error: 'You recorded this one. A different person must verify it.' };
      if (cur.expires && DX.daysLeft(cur.expires) < 0) return { error: 'This document has already expired. Ask for a current one.' };
    } else if (!reasonOk(f.reason)) return { error: 'Give the reason. The applicant will see it.' };
    putD(d => { const k = DX.recKey(key, reqId), base = cur.legacy ? { ...cur, id: 'DOC-' + String(d.n + 1).padStart(4, '0'), legacy: false, history: [] } : cur;
      const rec = { ...base, status: decision, method: decision === 'verified' ? f.method : base.method, reason: decision === 'verified' ? '' : String(f.reason).trim(), evidence: String(f.evidence || base.evidence || '').trim(), reviewer: me, reviewed: Date.now() };
      return DX.evt({ ...d, n: cur.legacy ? d.n + 1 : d.n, recs: { ...d.recs, [k]: rec } }, 'document.' + (decision === 'verified' ? 'verified' : decision === 'rejected' ? 'rejected' : 'info'), rec.id, me); }, 'docs.' + (decision === 'verified' ? 'verify' : decision === 'rejected' ? 'reject' : 'ask-more'), key + ' / ' + x.req.label, decision === 'verified' ? 'method: ' + f.method : String(f.reason).trim());
    set(s => dxNotify(s, key, decision === 'verified' ? 'Document verified' : decision === 'rejected' ? 'Document rejected' : 'More information needed', x.req.label + (decision === 'verified' ? ' was verified.' : ': ' + String(f.reason).trim())));
    return { ok: true };
  },
  waive: (key, reqId, reason) => {
    if (!allow('docs')) return DENY; const x = dxFind(key, reqId); if (x.error) return x;
    if (!reasonOk(reason, 8)) return { error: 'A waiver needs a clear reason (at least 8 characters).' };
    const p = { subject: key, req: reqId, reason: String(reason).trim(), by: S.session.email };
    if (x.req.level === 'core') return gate('docsWaive', `Waive core requirement "${x.req.label}" for ${x.sub.name}`, p, 'docs');
    docsWaiveApply(p); return { ok: true };
  },
  /* showing an identity or health document is a permission and an audit event; refusing logs nothing as "viewed" */
  reveal: (key, reqId) => {
    const x = dxFind(key, reqId); if (x.error) return x; const c = x.req.access;
    const need = c === 'health' ? 'docs.health' : c === 'identity' || c === 'financial' ? 'docs.identity' : c === 'legal' ? 'docs' : null;
    if (need && !allow(need)) return DENY;
    if (need) set(s => admLog(s, 'docs.view.' + c, key + ' / ' + x.req.label, 'opened by ' + s.session.email));
    return { ok: true };
  },
  requestRenewal: (key, reqId) => {
    if (!allow('docs')) return DENY; const x = dxFind(key, reqId); if (x.error) return x;
    set(s => dxNotify(admLog(s, 'docs.renewal-requested', key + ' / ' + x.req.label, ''), key, 'Please renew a document', x.req.label + ' is due for renewal. Upload the new one.')); return { ok: true };
  },
  setCfg: patch => {
    if (!allow('docs.config')) return DENY; const c = {};
    if (patch.graceDays != null) { const g = Number(patch.graceDays); if (!(g >= 0 && g <= 365)) return { error: 'Grace period must be 0 to 365 days.' }; c.graceDays = Math.round(g); }
    if (patch.reminders) { const r = patch.reminders.map(Number).filter(n => n > 0).sort((a, b) => b - a); if (!r.length) return { error: 'Give at least one reminder day.' }; c.reminders = r; }
    if (patch.enforce != null) c.enforce = !!patch.enforce;
    putD(d => ({ ...d, cfg: { ...DX.cfgOf({ docs: d }), ...c } }), 'docs.config', 'Verification settings', Object.keys(c).join(', ')); return { ok: true };
  },
  addReq: (type, f) => {
    if (!allow('docs.config')) return DENY; if (!DX.TEMPLATES[type]) return { error: 'Unknown type.' };
    const label = String(f.label || '').trim(); if (label.length < 3) return { error: 'Name the requirement.' };
    const bad = DX.neverCollect(label, f.cond); if (bad) return { error: bad };
    if (!DX.LEVELS[f.level]) return { error: 'Pick core, conditional, optional or risk-based.' };
    putD(d => ({ ...d, n: d.n, cfg: { ...DX.cfgOf({ docs: d }), custom: [...(DX.cfgOf({ docs: d }).custom || []), { id: 'x' + (Date.now() % 1e7), type, label, level: f.level, cond: String(f.cond || ''), basis: f.basis || 'confirm', authority: String(f.authority || ''), expires: !!f.expires, method: f.method || 'manual', access: f.access || 'general' }] } }), 'docs.requirement-added', type + ' / ' + label, f.level); return { ok: true };
  },
  setReq: (type, reqId, f) => {
    if (!allow('docs.config')) return DENY; const k = reqId + '@' + type;
    putD(d => { const c = DX.cfgOf({ docs: d }); return { ...d, cfg: { ...c, off: f.off == null ? c.off : { ...c.off, [k]: !!f.off }, level: f.level ? { ...c.level, [k]: f.level } : c.level } }; }, 'docs.requirement-changed', type + ' / ' + reqId, JSON.stringify(f)); return { ok: true };
  },
  /* demo helper: change a courier's vehicle so the requirements follow it */
  setVehicle: (key, label) => {
    if (!allow('docs')) return DENY;
    if (key === 'courier:me') set(s => admLog({ ...s, courier: { ...s.courier, vehicle: { ...(s.courier.vehicle || {}), type: label } } }, 'docs.vehicle-changed', key, label));
    else if (key.startsWith('app:')) set(s => admLog({ ...s, applications: s.applications.map(a => a.ref === key.slice(4) ? { ...a, vehicle: label } : a) }, 'docs.vehicle-changed', key, label));
    else return { error: 'Only couriers have a vehicle.' };
    return { ok: true };
  },
};
A.legal = {
  publish: (agrId, version, effective, note) => {
    if (!allow('legal')) return DENY; version = String(version || '').trim(); if (!version) return { error: 'Give the version (for example 1.0).' };
    const a = LG.currentAgreement(LG.legalOf(S), agrId); if (!a) return { error: 'Unknown agreement.' }; if (a.version === version) return { error: 'That version is already in force.' };
    putL(L => ({ ...L, agreements: L.agreements.map(x => x.id === agrId ? { ...x, version, effective: effective || '', note: String(note || '') } : x) }), 'legal.publish', a.label, 'version ' + version);
    return { ok: true, awaiting: LG.awaiting(S, agrId).length };
  },
  accept: (agrId, key) => {
    if (!allow('legal')) return DENY; const L = LG.legalOf(S), a = LG.currentAgreement(L, agrId), sub = DX.subjectByKey(S, key);
    if (!a || !a.version) return { error: 'No version of this agreement has been published yet.' }; if (!sub || !a.audience.includes(sub.type)) return { error: 'This agreement is not for that kind of account.' };
    if (LG.acceptedBy(L, agrId, key)) return { error: 'Already accepted this version.' };
    putL(l => ({ ...l, n: l.n + 1, accepts: [{ id: lgId(l, 'AC'), agreement: agrId, version: a.version, subject: key, at: Date.now(), by: S.session.email }, ...l.accepts] }), 'legal.accept-recorded', key, a.label + ' v' + a.version); return { ok: true };
  },
  addPolicy: f => { if (!allow('legal')) return DENY; const name = String(f.name || '').trim(); if (name.length < 3) return { error: 'Name the policy.' }; putL(L => ({ ...L, n: L.n + 1, policies: [...L.policies, { id: lgId(L, 'PO'), name, owner: String(f.owner || ''), review: f.review || '', status: f.status || 'draft', note: String(f.note || '') }] }), 'legal.policy-added', name, ''); return { ok: true }; },
  setPolicy: (id, patch) => { if (!allow('legal')) return DENY; putL(L => ({ ...L, policies: L.policies.map(p => p.id === id ? { ...p, ...patch } : p) }), 'legal.policy-changed', id, Object.keys(patch).join(', ')); return { ok: true }; },
  addObligation: f => { if (!allow('legal')) return DENY; const item = String(f.item || '').trim(); if (item.length < 5) return { error: 'Describe the obligation.' }; putL(L => ({ ...L, n: L.n + 1, obligations: [...L.obligations, { id: lgId(L, 'OB'), item, basis: f.basis || 'confirm', authority: String(f.authority || ''), owner: String(f.owner || ''), next: f.next || '', status: 'open', note: String(f.note || '') }] }), 'legal.obligation-added', item, ''); return { ok: true }; },
  setObligation: (id, patch) => { if (!allow('legal')) return DENY; putL(L => ({ ...L, obligations: L.obligations.map(o => o.id === id ? { ...o, ...patch } : o) }), 'legal.obligation-changed', id, Object.keys(patch).join(', ')); return { ok: true }; },
  setRelation: (key, kind, note) => {
    if (!allow('legal')) return DENY; if (!LG.RELATIONS[kind]) return { error: 'Pick a type.' };
    if (kind !== 'undecided' && !reasonOk(note, 5)) return { error: 'Record who decided this (for example your legal adviser) and when.' };
    putL(L => ({ ...L, relations: { ...L.relations, [key]: { kind, note: String(note || ''), by: S.session.email, at: Date.now() } } }), 'legal.relationship-set', key, kind); return { ok: true };
  },
};
A.privacy = {
  setCfg: patch => { if (!allow('privacy')) return DENY; const d = patch.requestDays === '' || patch.requestDays == null ? null : Number(patch.requestDays); if (d != null && !(d > 0 && d <= 365)) return { error: 'Days must be 1 to 365, or empty.' }; putP(P => ({ ...P, cfg: { ...P.cfg, requestDays: d } }), 'privacy.config', 'Request due time', d == null ? 'cleared' : d + ' days'); return { ok: true }; },
  addConsent: f => { if (!allow('privacy')) return DENY; if (!f.subject || !String(f.purpose || '').trim()) return { error: 'Say who and what for.' }; putP(P => ({ ...P, n: P.n + 1, consents: [{ id: 'CN-' + (P.n + 1), subject: f.subject, purpose: String(f.purpose).trim(), channel: f.channel || 'app', state: f.state === 'withdrawn' ? 'withdrawn' : 'given', version: f.version || '', at: Date.now() }, ...P.consents] }), 'privacy.consent', f.subject, (f.state || 'given') + ': ' + f.purpose); return { ok: true }; },
  openRequest: f => { if (!allow('privacy.requests') && !allow('privacy')) return DENY; if (!LG.REQ_TYPES[f.type]) return { error: 'Pick the request type.' }; if (!String(f.subject || '').trim()) return { error: 'Who is asking?' }; let id; putP(P => { id = 'DSR-' + (P.n + 1); const rc = Date.now(); return { ...P, n: P.n + 1, requests: [{ id, type: f.type, subject: String(f.subject).trim(), received: rc, due: LG.dueOf(P, rc), owner: S.session.email, status: 'received', note: '' }, ...P.requests] }; }, 'privacy.request-opened', f.subject, f.type); return { ok: true, id }; },
  updateRequest: (id, patch) => { if (!allow('privacy.requests') && !allow('privacy')) return DENY; if ((patch.status === 'done' || patch.status === 'refused') && !reasonOk(patch.note, 5)) return { error: 'Write the outcome before closing.' }; putP(P => ({ ...P, requests: P.requests.map(r => r.id === id ? { ...r, ...patch, closedAt: patch.status === 'done' || patch.status === 'refused' ? Date.now() : r.closedAt } : r) }), 'privacy.request-updated', id, patch.status || ''); return { ok: true }; },
  anonymise: (id, f) => { if (!allow('privacy.requests') && !allow('privacy')) return DENY; const r = LG.privacyOf(S).requests.find(x => x.id === id); if (!r) return { error: 'Request not found.' }; if (r.type !== 'deletion') return { error: 'Only a deletion request can be anonymised.' }; if (r.anon) return { error: 'Already anonymised on ' + new Date(r.anon.at).toLocaleDateString() + '.' };
    if (!f || f.holdChecked !== true) return { error: 'Confirm you checked for legal holds, open disputes and records that must be kept.' }; if (String(f.holdNote || '').trim().length < 8) return { error: 'Write what you checked (at least 8 characters).' };
    const who = String(r.subject || '').trim().toLowerCase(); let hit = 0;
    set(s => { const acct = s.accounts.find(a => String(a.email || '').toLowerCase() === who || String(a.phone || '').toLowerCase() === who), nm = acct && acct.name ? acct.name.toLowerCase() : null;
      const orders = s.orders.map(o => { const mine = (nm && String(o.cust || '').toLowerCase() === nm) || (acct && o.mine && s.session.email === acct.email); if (!mine || o.anon) return o; hit++; return { ...o, cust: 'Former customer', drop: 'Removed', dropArea: o.dropArea, dropNote: '', allergy: o.allergy ? 'recorded' : o.allergy, pod: undefined, anon: Date.now() }; });
      return { ...s, orders }; });
    putP(P => ({ ...P, requests: P.requests.map(x => x.id === id ? { ...x, anon: { at: Date.now(), by: S.session.email, orders: hit, hold: String(f.holdNote).trim() } } : x) }), 'privacy.anonymised', id, hit + ' orders anonymised · ' + String(f.holdNote).trim()); return { ok: true, orders: hit }; },
  setRetention: (id, days, basis) => { if (!allow('privacy')) return DENY; const d = days === '' || days == null ? null : Number(days); if (d != null && !(d > 0)) return { error: 'Days must be above 0, or empty.' }; putP(P => ({ ...P, retention: P.retention.map(r => r.id === id ? { ...r, days: d, basis: String(basis || r.basis) } : r) }), 'privacy.retention', id, d == null ? 'cleared' : d + ' days'); return { ok: true }; },
  addBreach: f => { if (!allow('privacy')) return DENY; if (!String(f.what || '').trim()) return { error: 'Say what happened.' }; let id; putP(P => { id = 'BR-' + (P.n + 1); return { ...P, n: P.n + 1, breaches: [{ id, ts: Date.now(), severity: f.severity || 'medium', group: String(f.group || ''), what: String(f.what).trim(), containment: '', notifyDecision: '', decidedBy: '', status: 'open', timeline: [{ at: Date.now(), by: S.session.email, text: 'Logged.' }] }, ...P.breaches] }; }, 'privacy.breach-logged', f.what, f.severity || 'medium'); return { ok: true, id }; },
  updateBreach: (id, patch) => { if (!allow('privacy')) return DENY; if (patch.notifyDecision && !reasonOk(patch.notifyDecision, 5)) return { error: 'Write the decision about notifying people and the regulator.' }; if (patch.status === 'closed' && !(LG.privacyOf(S).breaches.find(b => b.id === id) || {}).notifyDecision && !patch.notifyDecision) return { error: 'Record the notification decision before closing.' }; putP(P => ({ ...P, breaches: P.breaches.map(b => b.id === id ? { ...b, ...patch, decidedBy: patch.notifyDecision ? S.session.email : b.decidedBy, timeline: [{ at: Date.now(), by: S.session.email, text: patch.text || ('Updated: ' + Object.keys(patch).filter(k => k !== 'text').join(', ')) }, ...b.timeline] } : b) }), 'privacy.breach-updated', id, patch.status || ''); return { ok: true }; },
  addVendor: f => { if (!allow('privacy')) return DENY; const name = String(f.name || '').trim(); if (name.length < 2) return { error: 'Name the vendor.' }; putP(P => ({ ...P, n: P.n + 1, vendors: [...P.vendors, { id: 'VN-' + (P.n + 1), name, data: String(f.data || ''), agreement: f.agreement || 'none', note: String(f.note || '') }] }), 'privacy.vendor-added', name, ''); return { ok: true }; },
  setVendor: (id, patch) => { if (!allow('privacy')) return DENY; putP(P => ({ ...P, vendors: P.vendors.map(v => v.id === id ? { ...v, ...patch } : v) }), 'privacy.vendor-changed', id, Object.keys(patch).join(', ')); return { ok: true }; },
  addActivity: f => { if (!allow('privacy')) return DENY; const purpose = String(f.purpose || '').trim(); if (purpose.length < 3) return { error: 'Describe the purpose.' }; putP(P => ({ ...P, n: P.n + 1, activities: [...P.activities, { id: 'PA-' + (P.n + 1), purpose, data: String(f.data || ''), who: String(f.who || ''), basis: String(f.basis || ''), note: String(f.note || '') }] }), 'privacy.activity-added', purpose, ''); return { ok: true }; },
};
}

export { putD, putL, putP, reasonOk, dxFind, dxNotify, dxHist, docsWaiveApply, lgId, docsActivation };
