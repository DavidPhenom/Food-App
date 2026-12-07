/* Accountability: who did what, why, who approved it, and whether it was later reversed.
   Pure functions over the audit log, the approvals list and the admin accounts. */
import { PERMS, CONFLICTS, ROLES, hasRolePerm } from './roles.js';

/* an action and the action that undoes it, matched on the same target */
export const REVERSALS = { Suspended: 'Restored', 'Payouts held': 'Payouts resumed', 'Promo paused': 'Promo resumed', 'Offer paused': 'Offer resumed', 'Flagged for review': 'Flag cleared', 'Admin added': 'Admin removed', 'access.revoked': 'access.restored', 'docs.verify': 'docs.reject', 'docs.requirement-added': 'docs.requirement-changed' };
export const CATS = { money: 'Money', access: 'Access and team', people: 'People and accounts', docs: 'Documents and legal', approvals: 'Approvals', ops: 'Operations', other: 'Other' };
export const catOf = a => {
  const x = String(a || '');
  if (/^(Payout|Partner payout|Settings|Refund|Purchase|Service levels)|chargeback/i.test(x)) return 'money';
  if (/^(Admin|access\.|Emergency|Session)/i.test(x)) return 'access';
  if (/^(Suspended|Restored|Warning|Person|Flag|Reviewed)/i.test(x)) return 'people';
  if (/^(docs\.|legal\.|privacy\.|Partner document|Partner terms|Partner added)/i.test(x)) return 'docs';
  if (/^Approval/i.test(x)) return 'approvals';
  if (/^(Order|Ticket|Food-safety|Incident|Message|Reply|Team|Promo|Offer)/i.test(x)) return 'ops';
  return 'other';
};
/* newest first, as stored */
export const ledger = (s) => {
  const a = (s.admin && s.admin.audit) || [];
  return a.map((e, i) => {
    const rev = REVERSALS[e.action];
    const later = rev ? a.slice(0, i).reverse().find(x => x.action === rev && x.target === e.target) : null;
    return { ...e, cat: catOf(e.action), reversedBy: later ? { who: later.who, ts: later.ts, action: later.action } : null, reversible: !!rev };
  });
};
/* approvals as a ledger: asked by, decided by, reason, outcome */
export const approvalLedger = s => ((s.admin && s.admin.approvals) || []).map(x => ({ id: x.id, summary: x.summary, type: x.type, askedBy: x.by, askedAt: x.ts, decidedBy: x.by2 || null, decidedAt: x.ts2 || null, status: x.status, note: x.note || '' }));
/* who holds a conflicting pair of powers. The Super Admin holds everything by design and is listed separately. */
export const dutyConflicts = s => {
  const out = [], admins = (s.accounts || []).filter(a => a.role === 'admin' && !a.revoked);
  admins.forEach(a => {
    const role = a.adminRole || 'super', p = PERMS[role] || [];
    if (p.includes('*')) return;
    CONFLICTS.forEach(([x, y, why]) => { if (hasRolePerm(role, x) && hasRolePerm(role, y)) out.push({ email: a.email, name: a.name, role: ROLES[role] ? ROLES[role].label : role, why }); });
  });
  return out;
};
export const supers = s => (s.accounts || []).filter(a => a.role === 'admin' && !a.revoked && (a.adminRole || 'super') === 'super');
/* access review: one row per admin */
export const accessReview = (s, now = Date.now()) => {
  const audit = (s.admin && s.admin.audit) || [], dir = ((s.hr && s.hr.people) || []);
  return (s.accounts || []).filter(a => a.role === 'admin').map(a => {
    const last = audit.find(e => e.who === a.email), role = a.adminRole || 'super', r = ROLES[role] || { label: role, seat: '' };
    const hp = dir.find(p => p.email && p.email.toLowerCase() === a.email), flags = [];
    if (a.revoked) flags.push('Access ended');
    else {
      if (a.expires && a.expires < now) flags.push('Time limit passed');
      if (hp && (hp.status === 'offboarded' || hp.status === 'suspended')) flags.push('Staff record says ' + hp.status);
      if (!last || now - last.ts > 30 * 864e5) flags.push('No activity in 30 days');
      if (!(a.mfa && a.mfa.on) && !s.__srvMfa) flags.push('No two-step sign-in recorded');
    }
    return { email: a.email, name: a.name, role, label: r.label, seat: r.seat, last: last ? last.ts : null, expires: a.expires || null, revoked: !!a.revoked, flags };
  });
};
