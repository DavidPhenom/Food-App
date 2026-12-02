import { CATERERS } from './catering.js';
/* People and HR: one record per person, drawn from the teams the app already has, plus what HR adds on top
   (contract, leave, attendance, pay, reviews, training). Pure functions: the store applies the changes.
   Policy numbers here are editable defaults, not legal advice. Statutory pay rates are never filled in for you. */
export const KINDS = { staff: 'FoodVerse staff', restaurant: 'Restaurant staff', courier: 'Courier', chef: 'Chef', caterer: 'Caterer' };
export const STATUS = { onboarding: 'Onboarding', active: 'Active', leave: 'On leave', suspended: 'Suspended', offboarded: 'Left' };
export const CONTRACTS = { permanent: 'Permanent', fixed: 'Fixed term', probation: 'Probation', casual: 'Casual', gig: 'Self-employed (gig)' };
export const BASIS = { monthly: 'Monthly salary', hourly: 'Hourly', task: 'Paid per delivery or job' };
export const LEAVE_TYPES = { annual: { l: 'Annual leave', paid: true }, sick: { l: 'Sick leave', paid: true }, casual: { l: 'Casual leave', paid: true }, parental: { l: 'Maternity or paternity', paid: true }, unpaid: { l: 'Unpaid leave', paid: false } };
export const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
export const GOAL_STATUS = { open: 'In progress', done: 'Done', dropped: 'Dropped' };

const T = (id, t) => ({ id, t, done: false });
export const ONBOARD = {
  staff: [T('id', 'Government ID checked'), T('contract', 'Contract signed'), T('bank', 'Bank details received'), T('emerg', 'Emergency contact recorded'), T('access', 'Admin account created with the right role'), T('policy', 'Read and accepted the policies'), T('train', 'Mandatory training done')],
  restaurant: [T('id', 'Government ID checked'), T('contract', 'Agreement signed'), T('food', 'Food handler certificate seen'), T('guar', 'Guarantor form received'), T('bank', 'Bank details received'), T('train', 'Mandatory training done')],
  courier: [T('id', 'National ID verified'), T('dl', "Driver's licence verified"), T('veh', 'Vehicle papers verified'), T('guar', 'Guarantor form received'), T('bank', 'Payout account added'), T('train', 'Safe riding training done')],
  caterer: [T('id', 'Owner ID verified'), T('biz', 'Business registration seen'), T('food', 'Food handler certificate verified'), T('allergen', 'Allergen safety certificate verified'), T('kitchen', 'Kitchen inspection passed'), T('bank', 'Payout account added'), T('train', 'Allergen and event food-safety training done')],
  chef: [T('id', 'National ID verified'), T('food', 'Food handler certificate verified'), T('allergen', 'Allergen safety certificate verified'), T('kitchen', 'Kitchen inspection passed'), T('bank', 'Payout account added'), T('train', 'Allergen training done')],
};
export const OFFBOARD = [T('equip', 'Equipment and keys returned'), T('access', 'Access removed'), T('final', 'Final pay worked out'), T('exit', 'Exit conversation held'), T('docs', 'Records kept as required')];

export const defHr = () => ({
  rec: {}, people: [], att: [], leave: [], runs: [], adj: [], perf: [], goals: [], jobs: [], cands: [], done: [], acks: [],
  hol: [['01-01', "New Year's Day"], ['05-01', "Workers' Day"], ['06-12', 'Democracy Day'], ['10-01', 'Independence Day'], ['12-25', 'Christmas Day'], ['12-26', 'Boxing Day']].flatMap(([d, n]) => [2026, 2027].map(y => ({ id: 'H' + y + d, date: y + '-' + d, name: n, fixed: true }))).concat([{ id: 'H2026-04-03', date: '2026-04-03', name: 'Good Friday', fixed: true }, { id: 'H2026-04-06', date: '2026-04-06', name: 'Easter Monday', fixed: true }, { id: 'H2027-03-26', date: '2027-03-26', name: 'Good Friday', fixed: true }, { id: 'H2027-03-29', date: '2027-03-29', name: 'Easter Monday', fixed: true }]),
  cfg: { leave: { annual: 15, sick: 12, casual: 3, parental: 84, unpaid: 0 }, workWeek: [1, 2, 3, 4, 5], stdHours: 8, otMult: 1.5, lateGrace: 15, probationDays: 90, pension: { emp: null, er: null, ver: false }, reliefAnnual: 0, bands: [], statVer: false, dedCapPct: 50 },
  courses: [
    { id: 'food', title: 'Food safety and hygiene', kinds: ['restaurant', 'chef', 'caterer'], must: true, months: 12 },
    { id: 'allergen', title: 'Allergen awareness', kinds: ['restaurant', 'chef', 'caterer', 'courier', 'staff'], must: true, months: 12 },
    { id: 'ride', title: 'Safe riding and delivery', kinds: ['courier'], must: true, months: 12 },
    { id: 'data', title: 'Data protection and privacy', kinds: ['staff'], must: true, months: 12 },
    { id: 'cs', title: 'Customer service', kinds: ['staff', 'restaurant', 'courier'], must: false, months: 0 },
    { id: 'fire', title: 'Fire safety', kinds: ['restaurant', 'staff'], must: false, months: 24 },
  ],
  policies: [
    { id: 'conduct', title: 'Code of conduct', v: 1, body: 'How we treat customers, colleagues and partners. Replace this with your own policy text before you rely on it.' },
    { id: 'privacy', title: 'Data protection and privacy', v: 1, body: 'How customer and staff data may be used and kept safe. Replace this with your own policy text before you rely on it.' },
    { id: 'safety', title: 'Health, safety and allergens', v: 1, body: 'Allergy rules, food safety and safe working. Replace this with your own policy text before you rely on it.' },
  ],
});
export const hrOf = s => s.hr || defHr();

/* ---------- dates ---------- */
export const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const dayMs = 864e5, parse = d => { const [y, m, dd] = String(d).split('-').map(Number); return new Date(y, m - 1, dd, 12); };
/* working days from..to inclusive, skipping the weekly days off and public holidays */
export function workDays(from, to, hr) {
  if (!from || !to || to < from) return 0; const hol = new Set((hr.hol || []).map(h => h.date)), wk = new Set(hr.cfg.workWeek); let n = 0;
  for (let d = parse(from); iso(d) <= to; d = new Date(d.getTime() + dayMs)) if (wk.has(d.getDay()) && !hol.has(iso(d))) n++;
  return n;
}
export const daysUntil = (d, now = Date.now()) => Math.ceil((parse(d).getTime() - now) / dayMs);

/* ---------- the directory: everyone, from the teams the app already holds ---------- */
export function directory(s) {
  if (s.__dir) return s.__dir.map(p => ({ status: 'active', ...p, contract: { type: 'permanent', basis: 'monthly', rate: 0, ...(p.contract || {}) }, pay: { allow: [], ded: [] } })); /* the server works from the index the admin console publishes */
  const hr = hrOf(s), out = [];
  const push = p => { const o = hr.rec[p.key] || {}; out.push({ status: 'active', ...p, ...o, contract: { ...(p.kind === 'courier' || p.kind === 'chef' || p.kind === 'caterer' ? { type: 'gig', basis: 'task', rate: 0 } : { type: 'permanent', basis: 'monthly', rate: 0 }), ...(o.contract || {}) }, pay: { allow: [], ded: [], ...(o.pay || {}) } }); };
  ((s.admin && s.admin.team) || []).forEach(m => push({ key: 'st:' + m.id, kind: 'staff', name: m.name, email: m.email, title: ({ super: 'Super admin', support: 'Support', lead: 'Support lead', finance: 'Finance', hr: 'HR manager' })[m.role] || m.role, org: 'fv', orgName: 'FoodVerse', ref: m.id }));
  const rests = [[s.rest && s.rest.id || 'royal', s.rest], ...Object.entries(s.restBank || {}).map(([id, b]) => [id, b.rest])];
  rests.forEach(([rid, r]) => (r && r.team || []).forEach(m => push({ key: 'rt:' + rid + ':' + m.id, kind: 'restaurant', name: m.name, email: /@/.test(m.contact || '') ? m.contact.trim().toLowerCase() : '', phone: /@/.test(m.contact || '') ? '' : m.contact || '', title: m.role, org: rid, orgName: (r.profile && r.profile.name) || rid, ref: m.id })));
  if (s.courier) push({ key: 'cr:main', kind: 'courier', name: s.courier.name, email: 'david@foodverse.app', title: s.courier.vehicle ? s.courier.vehicle.type + ' · ' + s.courier.vehicle.plate : 'Courier', org: 'fv', orgName: 'FoodVerse couriers', ref: 'main', docs: s.courier.docs || [], bank: s.courier.payout ? { name: s.courier.payout.bank, acct: s.courier.payout.acct } : null });
  (s.chefs || []).filter(c => !c.hidden && !String(c.id).startsWith('kit:') && c.id !== 'royalkit').forEach(c => push({ key: 'ch:' + c.id, kind: 'chef', name: c.name, email: c.id === 'amaka' ? 'amaka@foodverse.app' : '', title: (c.cuisine || []).join(', '), org: 'fv', orgName: 'FoodVerse chefs', ref: c.id, ...(c.id === 'amaka' && s.chefAcct ? { docs: s.chefAcct.docs || [], bank: s.chefAcct.bank ? { name: s.chefAcct.bank.bank, acct: s.chefAcct.bank.acct } : null } : {}) }));
  /* Independent caterers are partners, not employees: one record each, from the partner list, with their documents and payout account. */
  const inds = new Map(); CATERERS.filter(c => !c.rest).forEach(c => inds.set(c.id, c)); (s.extraCaterers || []).forEach(c => inds.set(c.id, { ...(inds.get(c.id) || {}), ...c }));
  [...inds.values()].forEach(c => push({ key: 'ca:' + c.id, kind: 'caterer', name: c.name, email: c.email || '', title: [c.area, c.cuisine].filter(Boolean).join(' · ') || 'Event caterer', org: 'fv', orgName: 'FoodVerse caterers', ref: c.id, docs: (s.catAcct && s.catAcct.docs) || [], bank: s.catAcct && s.catAcct.bank ? { name: s.catAcct.bank.bank || s.catAcct.bank.name, acct: s.catAcct.bank.acct } : null }));
  (s.catTeam || []).forEach(m => push({ key: 'cs:' + m.id, kind: 'caterer', name: m.name, email: /@/.test(m.contact || '') ? m.contact.trim().toLowerCase() : '', phone: /@/.test(m.contact || '') ? '' : m.contact || '', title: 'Caterer team · ' + m.role, org: 'fv', orgName: 'Caterer teams', ref: m.id }));
  (hr.people || []).forEach(p => push({ ...p, key: 'hx:' + p.id }));
  return out;
}
export const personOf = (s, key) => directory(s).find(p => p.key === key) || null;
/* which record belongs to the person signed in, matched by account email (couriers and chefs by their demo accounts) */
export function selfKey(s) {
  const r = s.session && s.session.role, em = String((s.session && s.session.email) || '').toLowerCase(); if (!r) return null;
  const d = directory(s); const byEmail = d.find(p => p.email && p.email.toLowerCase() === em && (r === 'admin' ? p.kind === 'staff' : r === 'restaurant' ? p.kind === 'restaurant' : p.kind === r));
  if (byEmail) return byEmail.key; if (r === 'courier') return 'cr:main'; if (r === 'chef') return 'ch:amaka'; if (r === 'caterer') return 'ca:bellfield'; return null;
}

/* ---------- onboarding and documents ---------- */
export function tasksOf(p) { return (p.tasks && p.tasks.length ? p.tasks : (ONBOARD[p.kind] || []).map(t => ({ ...t }))); }
/* documents come from the live records for couriers and chefs, so there is one place to verify them */
export const docsOf = p => [...(p.docs || []).map(d => ({ ...d, linked: true })), ...((p.hrDocs || []).map(d => ({ ...d })))];
export const DOC_STATE = d => (d.status === 'missing' ? 'missing' : d.exp && daysUntil(d.exp) < 0 ? 'expired' : d.exp && daysUntil(d.exp) <= 30 ? 'expiring' : d.status === 'review' || d.status === 'submitted' ? 'review' : 'ok');

/* ---------- leave ---------- */
export const eligibleForLeave = p => p.contract.type !== 'gig' && p.status !== 'offboarded';
export function leaveBalance(s, key, year = new Date().getFullYear()) {
  const hr = hrOf(s), mine = hr.leave.filter(l => l.key === key && l.from.slice(0, 4) === String(year));
  return Object.entries(LEAVE_TYPES).map(([t, m]) => { const ent = hr.cfg.leave[t] || 0, taken = mine.filter(l => l.type === t && l.status === 'approved').reduce((x, l) => x + l.days, 0), pend = mine.filter(l => l.type === t && l.status === 'pending').reduce((x, l) => x + l.days, 0); return { t, l: m.l, ent, taken, pend, left: ent - taken - pend, paid: m.paid }; });
}
export function leaveProblem(s, key, r) {
  const hr = hrOf(s), p = personOf(s, key); if (!p) return 'Person not found.'; if (!eligibleForLeave(p)) return 'Time off is not tracked for self-employed workers. Set availability instead.';
  if (!LEAVE_TYPES[r.type]) return 'Pick a leave type.'; if (!r.from || !r.to) return 'Pick the first and last day.'; if (r.to < r.from) return 'The last day is before the first day.';
  const days = workDays(r.from, r.to, hr); if (!days) return 'Those dates have no working days.';
  if (hr.leave.some(l => l.key === key && ['pending', 'approved'].includes(l.status) && !(r.to < l.from || r.from > l.to))) return 'You already have leave that overlaps these dates.';
  const b = leaveBalance(s, key, +r.from.slice(0, 4)).find(x => x.t === r.type); if (LEAVE_TYPES[r.type].paid && b && days > b.left) return `Only ${Math.max(0, b.left)} ${b.l.toLowerCase()} days left and this needs ${days}.`;
  return null;
}
export const onLeaveToday = (s, key, today = iso(Date.now())) => hrOf(s).leave.some(l => l.key === key && l.status === 'approved' && l.from <= today && l.to >= today);

/* ---------- attendance ---------- */
/* Breaks are taken off the hours worked. An open break counts up to now (or to the clock-out). */
export const breakMs = (a, now = Date.now()) => (a.breaks || []).reduce((t, b) => t + Math.max(0, (b.e || a.out || now) - b.s), 0);
export const onBreak = a => !!(a && !a.out && (a.breaks || []).some(b => !b.e));
export const stamps = a => [{ k: 'in', l: 'Clocked in', t: a.in }, ...(a.breaks || []).flatMap(b => [{ k: 'bs', l: 'Break started', t: b.s }, ...(b.e ? [{ k: 'be', l: 'Break ended', t: b.e }] : [])]), ...(a.out ? [{ k: 'out', l: 'Clocked out', t: a.out }] : [])];
export const hoursOf = a => (a.out ? Math.max(0, (a.out - a.in - breakMs(a)) / 36e5) : 0);
export function attendanceStats(s, key, from, to) {
  const hr = hrOf(s), rows = hr.att.filter(a => a.key === key && a.date >= from && a.date <= to), h = rows.reduce((t, a) => t + hoursOf(a), 0), std = hr.cfg.stdHours;
  const ot = rows.reduce((t, a) => t + Math.max(0, hoursOf(a) - std), 0), late = rows.filter(a => a.late).length;
  return { days: new Set(rows.map(a => a.date)).size, hours: h, ot, late, open: rows.filter(a => !a.out).length };
}

/* ---------- payroll (a record of what is owed, not a bank transfer) ---------- */
const monthEnd = p => { const [y, m] = p.split('-').map(Number); return iso(new Date(y, m, 0, 12)); };
export const bandTax = (annual, bands) => { let tax = 0, lo = 0; for (const b of bands || []) { const hi = b.upTo == null ? Infinity : b.upTo; if (annual > lo) tax += (Math.min(annual, hi) - lo) * (b.pct || 0) / 100; lo = hi; if (annual <= hi) break; } return tax; };
export function payLine(s, p, period) {
  const hr = hrOf(s), c = hr.cfg, from = period + '-01', to = monthEnd(period), flags = [];
  const att = attendanceStats(s, p.key, from, to), allow = (p.pay.allow || []).reduce((t, a) => t + (+a.amt || 0), 0), other = (p.pay.ded || []).reduce((t, a) => t + (+a.amt || 0), 0);
  let basic = 0, ot = 0, unpaid = 0, units = 0;
  if (p.contract.basis === 'hourly') { const reg = Math.min(att.hours, att.hours - att.ot), rate = +p.contract.rate || 0; basic = reg * rate; ot = att.ot * rate * (c.otMult || 1); units = att.hours; if (!att.hours) flags.push('No attendance recorded'); }
  else { basic = +p.contract.rate || 0; const wd = workDays(from, to, hr); const ul = hr.leave.filter(l => l.key === p.key && l.status === 'approved' && !LEAVE_TYPES[l.type].paid && l.from <= to && l.to >= from).reduce((t, l) => t + workDays(l.from < from ? from : l.from, l.to > to ? to : l.to, hr), 0); unpaid = wd ? basic / wd * ul : 0; units = ul; }
  if (!(+p.contract.rate > 0)) flags.push('No pay rate set');
  /* One-off bonuses for this month, and a bonus tied to the latest review score (both set by HR, shown on the payslip) */
  const bonusRows = (hr.adj || []).filter(a => a.key === p.key && a.kind === 'bonus' && a.status === 'open' && a.period === period);
  const bonus = bonusRows.reduce((t, a) => t + (+a.amt || 0), 0), kr = p.pay.kpi || null, rev = hr.perf.filter(x => x.key === p.key).sort((a, b) => (String(b.period) > String(a.period) ? 1 : -1))[0];
  const kpiBonus = kr && +kr.amt > 0 && rev && +rev.rating >= (+kr.min || 0) ? +kr.amt : 0;
  if (kr && +kr.amt > 0 && !rev) flags.push('KPI bonus not paid: no review score yet');
  const gross = Math.max(0, basic + ot + allow + bonus + kpiBonus - unpaid);
  const pe = c.pension.emp == null ? 0 : gross * c.pension.emp / 100, pr = c.pension.er == null ? 0 : gross * c.pension.er / 100;
  if (c.pension.emp == null) flags.push('Pension rate not entered');
  if (!(c.bands || []).length) flags.push('No tax bands entered, so tax is 0');
  const tax = (c.bands || []).length ? bandTax(Math.max(0, (gross - pe) * 12 - (c.reliefAnnual || 0)), c.bands) / 12 : 0;
  if (!p.bank || !p.bank.acct) flags.push('No bank details');
  const take0 = gross - pe - tax;
  if (other > take0 + 0.5) flags.push('Fixed deductions are more than the take-home pay');
  const net0 = Math.max(0, take0 - other);
  /* One-off deductions come out of what is left, never more than the cap, and never below zero. What cannot be taken is carried to the next run. */
  const capPct = c.dedCapPct == null ? 50 : c.dedCapPct, room = Math.floor(net0 * capPct / 100), owed = (hr.adj || []).filter(a => a.key === p.key && a.kind === 'deduct' && a.status === 'open' && a.period <= period && a.rem > 0).sort((a, b) => a.at - b.at);
  let left = room; const alloc = []; for (const a of owed) { const t = Math.min(left, a.rem); if (t > 0) { alloc.push({ id: a.id, label: a.label, take: t, rem: a.rem - t }); left -= t; } }
  const dedTake = alloc.reduce((t, a) => t + a.take, 0), dedAsk = owed.reduce((t, a) => t + a.rem, 0), carry = dedAsk - dedTake;
  if (carry > 0) flags.push('Deduction of ' + N(carry) + ' carried to the next run');
  const net = Math.max(0, net0 - dedTake);
  return { key: p.key, name: p.name, org: p.org, basic: Math.round(basic), ot: Math.round(ot), allow: Math.round(allow), bonus: Math.round(bonus + kpiBonus), kpiBonus: Math.round(kpiBonus), unpaid: Math.round(unpaid), gross: Math.round(gross), pensionEmp: Math.round(pe), pensionEr: Math.round(pr), tax: Math.round(tax), other: Math.round(other), oneOff: Math.round(dedTake), carry: Math.round(carry), alloc, bonusIds: bonusRows.map(a => a.id), net: Math.round(net), cost: Math.round(gross + pr), flags, bank: p.bank || null };
}
export const owedOf = (hr, key) => (hr.adj || []).filter(a => a.key === key && a.kind === 'deduct' && a.status === 'open').reduce((t, a) => t + (a.rem || 0), 0);
export const payable = (p, employer) => p.org === employer && ['staff', 'restaurant'].includes(p.kind) && ['active', 'leave'].includes(p.status) && p.contract.basis !== 'task';
export function runTotals(lines) { const t = k => lines.reduce((a, l) => a + (l[k] || 0), 0); return { gross: t('gross'), bonus: t('bonus'), deducted: t('oneOff'), carry: t('carry'), net: t('net'), tax: t('tax'), pension: t('pensionEmp') + t('pensionEr'), cost: t('cost'), n: lines.length }; }

/* ---------- training ---------- */
export function trainingOf(s, p) {
  const hr = hrOf(s), now = Date.now();
  return hr.courses.filter(c => c.kinds.includes(p.kind)).map(c => { const d = hr.done.filter(x => x.key === p.key && x.course === c.id).sort((a, b) => (b.date > a.date ? 1 : -1))[0]; let st = 'todo', exp = null; if (d) { exp = c.months ? iso(new Date(parse(d.date).getTime() + c.months * 30.4 * dayMs)) : null; st = exp && exp < iso(now) ? 'expired' : exp && daysUntil(exp) <= 30 ? 'expiring' : 'done'; } return { ...c, st, exp, date: d ? d.date : null }; });
}

/* ---------- performance ---------- */
export function appMetrics(s, p) {
  const now = Date.now(), from = now - 30 * dayMs;
  if (p.kind === 'courier' && s.courier) { const h = (s.courier.history || []).filter(x => x.ts >= from); return [['Deliveries, 30 days', String(h.length)], ['Earned, 30 days', '₦' + h.reduce((t, x) => t + x.payout, 0).toLocaleString('en-NG')]]; }
  if (p.kind === 'caterer') { const b = (s.caterings || []).filter(x => x.catererId === p.ref), done = b.filter(x => x.status === 'completed'); return [['Events completed', String(done.length)], ['Disputes', String(b.filter(x => x.dispute).length)], ['Enquiries', String(b.length)]]; }
  if (p.kind === 'chef') { const b = (s.bookings || []).filter(x => x.chefId === p.ref), done = b.filter(x => x.status === 'completed'), rated = b.filter(x => x.review).map(x => x.review.stars || x.review.rating).filter(Boolean); return [['Jobs completed', String(done.length)], ['Disputes', String(b.filter(x => x.dispute).length)], ['Average review', rated.length ? (rated.reduce((a, c) => a + c, 0) / rated.length).toFixed(1) : '—']]; }
  return [];
}

/* ---------- alerts HR should see ---------- */
export function hrAlerts(s) {
  const hr = hrOf(s), d = directory(s).filter(p => p.status !== 'offboarded'), out = [], today = iso(Date.now());
  d.forEach(p => {
    docsOf(p).forEach(x => { const st = DOC_STATE(x); if (st === 'expired' || st === 'expiring') out.push({ k: 'doc' + p.key + x.id, who: p.key, t: `${p.name}: ${x.name} ${st === 'expired' ? 'has expired' : 'expires ' + x.exp}`, sev: st === 'expired' ? 'high' : 'med' }); });
    trainingOf(s, p).filter(c => c.must && ['expired', 'expiring', 'todo'].includes(c.st) && p.status === 'active').forEach(c => { if (c.st !== 'todo' || p.contract.type !== 'gig') out.push({ k: 'trn' + p.key + c.id, who: p.key, t: `${p.name}: ${c.title} ${c.st === 'todo' ? 'not done' : c.st === 'expired' ? 'has expired' : 'expires ' + c.exp}`, sev: c.st === 'expired' ? 'high' : 'med' }); });
    const c = p.contract; if (c.type === 'fixed' && c.end && daysUntil(c.end) >= 0 && daysUntil(c.end) <= 30) out.push({ k: 'end' + p.key, who: p.key, t: `${p.name}: fixed-term contract ends ${c.end}`, sev: 'med' });
    if (p.probationEnd && daysUntil(p.probationEnd) >= 0 && daysUntil(p.probationEnd) <= 14) out.push({ k: 'prob' + p.key, who: p.key, t: `${p.name}: probation ends ${p.probationEnd}`, sev: 'med' });
  });
  hr.leave.filter(l => l.status === 'pending').forEach(l => out.push({ k: 'lv' + l.id, who: l.key, t: `Leave request waiting: ${(d.find(p => p.key === l.key) || {}).name || l.key}, ${l.from} to ${l.to}`, sev: 'med' }));
  hr.att.filter(a => !a.out && a.date < today).forEach(a => out.push({ k: 'att' + a.id, who: a.key, t: `${(d.find(p => p.key === a.key) || {}).name || a.key} clocked in on ${a.date} and never clocked out`, sev: 'med' }));
  return out;
}

/* ---------- headcount and reports ---------- */
export function headcount(s) {
  const d = directory(s), by = {}; Object.keys(KINDS).forEach(k => { by[k] = { total: 0, active: 0, onboarding: 0, leave: 0, left: 0 }; });
  d.forEach(p => { const b = by[p.kind]; if (!b) return; b.total++; if (p.status === 'active') b.active++; else if (p.status === 'onboarding') b.onboarding++; else if (p.status === 'leave') b.leave++; else if (p.status === 'offboarded') b.left++; });
  const live = d.filter(p => p.status !== 'offboarded').length, exits12 = d.filter(p => p.status === 'offboarded' && p.end && daysUntil(p.end) >= -365).length;
  return { by, live, exits12, turnover: live + exits12 ? exits12 / ((live + live + exits12) / 2) : null };
}
export const csv = rows => rows.map(r => r.map(v => { const x = String(v == null ? '' : v); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(',')).join('\n');

/* A payslip as a small self-contained page the worker can save or print. */
const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const N = v => '\u20A6' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(v || 0).toFixed(2));
export function payslipHtml(run, l, employer) {
  const rows = [['Basic pay', l.basic], ['Overtime', l.ot], ['Allowances', l.allow], ['Bonus', l.bonus || 0], ['Unpaid leave', -l.unpaid]].filter(r => r[1]);
  const ded = [['Pension (your share)', l.pensionEmp], ['Tax', l.tax], ['Other deductions', l.other], ['One-off deduction: ' + ((l.alloc || []).map(a => a.label).join(', ') || 'recovery'), l.oneOff || 0]].filter(r => r[1]);
  const t = r => '<tr><td>' + esc(r[0]) + '</td><td style="text-align:right">' + N(r[1]) + '</td></tr>';
  return '<!doctype html><meta charset="utf-8"><title>Payslip ' + esc(run.period) + '</title><body style="font:15px system-ui,sans-serif;max-width:520px;margin:32px auto;padding:0 16px;color:#1a1a1a"><h2 style="margin:0">Payslip, ' + esc(run.period) + '</h2><p style="color:#666;margin:4px 0 18px">' + esc(employer) + '<br><b>' + esc(l.name) + '</b></p><table style="width:100%;border-collapse:collapse" cellpadding="6">' + rows.map(t).join('') + '<tr style="border-top:1px solid #ccc"><td><b>Gross pay</b></td><td style="text-align:right"><b>' + N(l.gross) + '</b></td></tr>' + ded.map(r => '<tr><td>\u2212 ' + esc(r[0]) + '</td><td style="text-align:right">' + N(r[1]) + '</td></tr>').join('') + '<tr style="border-top:2px solid #333"><td><b>Net pay</b></td><td style="text-align:right"><b>' + N(l.net) + '</b></td></tr></table>' + (l.carry ? '<p style="color:#a15c00">Still to be recovered later: ' + N(l.carry) + '</p>' : '') + '<p style="color:#666;font-size:12px;margin-top:18px">Status: ' + esc(run.status) + (run.payRef ? ' \u00b7 payment reference ' + esc(run.payRef) + ' on ' + esc(run.payDate) : '') + '. A record of what is owed, prepared in FoodVerse. Not a tax document.</p></body>';
}
export function saveFile(name, html, type = 'text/html') { try { const b = new Blob([html], { type }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return true; } catch (e) { return false; } }
export const statMissing = lines => lines.some(l => l.flags.some(f => /Pension rate|tax bands/.test(f)));

/* what the server needs to know about each person to check who may act for whom */
export const dirIndex = s => directory(s).map(p => ({ key: p.key, kind: p.kind, name: p.name, email: (p.email || '').toLowerCase(), org: p.org, status: p.status, contract: { type: p.contract.type } }));
