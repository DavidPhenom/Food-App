/* Legal and compliance records, and data protection records. Pure functions.
   Nothing here states what the law requires. Periods and due dates are starting values "set by you or your adviser",
   and every obligation carries the authority that would confirm it. */
import { subjectsOf } from './docs.js';

export const AGREEMENTS = [
  { id: 'agr-courier', label: 'Courier agreement', audience: ['courier'] },
  { id: 'agr-merchant', label: 'Merchant and settlement agreement', audience: ['restaurant'] },
  { id: 'agr-chef', label: 'Chef and caterer terms', audience: ['chef', 'caterer'] },
  { id: 'agr-partner', label: 'Partner agreement', audience: ['partner'] },
  { id: 'agr-customer', label: 'Customer terms', audience: ['customer'] },
  { id: 'agr-privacy', label: 'Privacy notice', audience: ['customer', 'courier', 'restaurant', 'chef', 'caterer', 'partner'] },
  { id: 'agr-safety', label: 'Rider safety acknowledgement', audience: ['courier'] },
];
export const RELATIONS = { employee: 'Employee', contractor: 'Independent contractor', other: 'Other arrangement', undecided: 'Not decided yet' };
export const OB_STATUS = { open: 'Open', ok: 'In order', due: 'Review due', na: 'Not applicable' };
export const POLICY_STATUS = { draft: 'Draft', live: 'In force', review: 'Under review', retired: 'Retired' };

export const defLegal = () => ({
  n: 0,
  agreements: AGREEMENTS.map(a => ({ ...a, version: '', effective: '', note: 'Not published yet. Have your legal adviser supply the text.' })),
  accepts: [],            // { id, agreement, version, subject, at, by }
  policies: [],           // { id, name, owner, review, status, note }
  obligations: [
    { id: 'OB-1', demo: true, item: 'Register as a data controller or processor, if required for your size', basis: 'confirm', authority: 'Data protection regulator', owner: '', next: '', status: 'open', note: 'Demo item. Verify with the authority.' },
    { id: 'OB-2', demo: true, item: 'Food business and premises approvals for each merchant', basis: 'confirm', authority: 'State or local health authority', owner: '', next: '', status: 'open', note: 'Demo item. Verify with the authority.' },
    { id: 'OB-3', demo: true, item: 'Consumer pricing, complaints and records rules', basis: 'confirm', authority: 'Consumer protection regulator', owner: '', next: '', status: 'open', note: 'Demo item. Verify with the authority.' },
  ],
  relations: {},          // { 'courier:me': { kind, decidedBy, at, note } }
});
export const legalOf = s => s.legal || defLegal();

export const currentAgreement = (L, id) => L.agreements.find(a => a.id === id);
export const acceptedBy = (L, agrId, subjectKey) => { const a = currentAgreement(L, agrId); if (!a || !a.version) return null; return L.accepts.find(x => x.agreement === agrId && x.subject === subjectKey && x.version === a.version) || null; };
/* who has not accepted the version now in force */
export const awaiting = (s, agrId) => {
  const L = legalOf(s), a = currentAgreement(L, agrId); if (!a || !a.version) return [];
  return subjectsOf(s).filter(x => a.audience.includes(x.type) && !acceptedBy(L, agrId, x.key));
};
export const relationOf = (L, key) => L.relations[key] || { kind: 'undecided' };
export const needsAdviser = (s) => subjectsOf(s).filter(x => (x.type === 'courier' || x.type === 'chef') && relationOf(legalOf(s), x.key).kind === 'undecided');

/* ---------- data protection ---------- */
export const REQ_TYPES = { access: 'Access to my data', correction: 'Correct my data', deletion: 'Delete my data', objection: 'Object to processing', portability: 'Copy of my data' };
export const REQ_STATUS = { received: 'Received', verifying: 'Checking identity', working: 'In progress', done: 'Completed', refused: 'Declined with reason' };
export const BREACH_STATUS = { open: 'Open', contained: 'Contained', closed: 'Closed' };

export const defPrivacy = () => ({
  n: 0,
  cfg: { requestDays: null },       // due date length in days: blank until set by you or your adviser
  consents: [],                     // { id, subject, purpose, channel, state:'given'|'withdrawn', version, at }
  requests: [],                     // { id, type, subject, received, due, owner, status, note, closedAt }
  retention: [
    { id: 'RT-1', data: 'Order records', days: null, basis: '', note: 'Set by you or your adviser.' },
    { id: 'RT-2', data: 'Identity documents', days: null, basis: '', note: 'Set by you or your adviser.' },
    { id: 'RT-3', data: 'Food-handler fitness records', days: null, basis: '', note: 'Set by you or your adviser.' },
    { id: 'RT-4', data: 'Support conversations', days: null, basis: '', note: 'Set by you or your adviser.' },
    { id: 'RT-5', data: 'Audit log', days: null, basis: '', note: 'Set by you or your adviser.' },
  ],
  breaches: [],                     // { id, ts, severity, group, what, containment, notifyDecision, decidedBy, status, timeline:[{at,by,text}] }
  vendors: [],                      // { id, name, data, agreement:'none'|'draft'|'signed', note }
  activities: [],                   // { id, purpose, data, who, basis, note }
});
export const privacyOf = s => s.privacy || defPrivacy();
export const dueOf = (P, received) => (P.cfg.requestDays > 0 ? received + P.cfg.requestDays * 864e5 : null);
export const requestState = (r, now = Date.now()) => r.status === 'done' || r.status === 'refused' ? 'closed' : r.due == null ? 'no-due' : r.due < now ? 'overdue' : r.due - now < 3 * 864e5 ? 'soon' : 'ok';
export const consentNow = (P, subject, purpose) => { const l = P.consents.filter(c => c.subject === subject && c.purpose === purpose).sort((a, b) => b.at - a.at); return l[0] ? l[0].state : null; };
