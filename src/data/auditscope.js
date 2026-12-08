/* Each admin sees the log lines that concern their own sections, plus everything they did themselves. Oversight roles (super admin,
   executive, auditor, compliance, technical) see the whole record: that is their job. */
export const AREA_RULES = [
  ['hr', /^hr[.:]|^hr\b|payroll|leave|attendance|staff record|hiring|candidate/i],
  ['money', /refund|payout|settle|wallet|escrow|fee|chargeback|ledger|reconcil|payment|invoice|commission|pickup credit/i],
  ['fleet', /courier|rider|fleet|dispatch|zone|delivery|location choice|shift/i],
  ['food', /allerg|recall|food safety|hygiene|incident|menu|dish|moderation/i],
  ['verify', /document|docs\.|application|verif|licence|onboard/i],
  ['people', /suspend|restrict|warn|account|sign.?in|password|flag|trust|risk|appeal|dispute|support|case|message/i],
  ['growth', /promo|broadcast|notice|campaign|loyalty|offer/i],
  ['restaurants', /restaurant|branch|merchant|stock|kitchen|caterer|chef|hire|plan/i],
  ['orders', /order|booking|handover|cancel|decline/i],
  ['system', /config|setting|integration|server|backup|export|import|access|role|team|permission|security|audit/i],
];
export const areaOf = a => { const t = `${a.action || ''} ${a.target || ''}`; const r = AREA_RULES.find(([, re]) => re.test(t)); return r ? r[0] : 'other'; };
export const ROLE_AREAS = {
  ops: ['orders', 'fleet', 'food', 'restaurants'], onboard: ['verify', 'restaurants'], success: ['restaurants', 'orders'], fleet: ['fleet', 'verify', 'people'],
  foodsafety: ['food', 'verify'], finance: ['money', 'orders'], support: ['people', 'orders', 'money'], lead: ['people', 'orders', 'money'],
  trust: ['people', 'money'], marketing: ['growth'], product: [], hr: ['hr'],
};
export const SEES_ALL = ['super', 'exec', 'audit', 'compliance', 'tech'];
export const scopeAudit = (audit, role, email) => {
  if (!role || SEES_ALL.includes(role)) return { rows: audit, hidden: 0, all: true };
  const areas = ROLE_AREAS[role] || [], rows = audit.filter(a => a.who === email || areas.includes(areaOf(a)));
  return { rows, hidden: audit.length - rows.length, all: false, areas };
};
