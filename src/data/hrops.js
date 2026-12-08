/* HR operations: weekly roster with conflict checks and shift swaps, labour forecast, tip and service-charge pools, statutory remittance calendar,
   grievances and incidents, personal-data register with requests, payroll sign-off pack, and one work queue that gathers what needs a person.
   Pure functions over the HR record. Limits (longest week, rest between shifts, deadlines) are starting values an admin sets; none is a legal figure. */
import { hrOf, directory, iso, daysUntil, onLeaveToday, hoursOf, hrAlerts, payLine, statMissing } from './hr.js';

export const SHIFTS = { M: { l: 'Morning', from: 8, to: 16 }, E: { l: 'Evening', from: 14, to: 22 }, N: { l: 'Night', from: 22, to: 30 }, O: { l: 'Off', from: 0, to: 0 } };
export const SHIFT_CODES = ['M', 'E', 'N', 'O'];
export const defOps = () => ({ roster: {}, swaps: [], tips: [], remit: [], griev: [], dp: { rows: DP_ROWS.map(r => ({ ...r })), reqs: [] }, cfg: { maxWeekHours: 48, minRest: 11, maxStreak: 6, opsPerShift: 25, grievAckDays: 5, dpDays: 30, varyPct: 10 } });
const DP_ROWS = [
  { id: 'dp1', data: 'Name, contact details, date of birth', purpose: 'Employment records and contact', basis: '', keepMonths: null, who: 'HR' },
  { id: 'dp2', data: 'Contract, pay rate, bank details', purpose: 'Paying people', basis: '', keepMonths: null, who: 'HR and Finance' },
  { id: 'dp3', data: 'Clock-in times and, if switched on, the place of clock-in', purpose: 'Attendance and pay', basis: '', keepMonths: null, who: 'HR and managers' },
  { id: 'dp4', data: 'Identity and right-to-work documents, certificates', purpose: 'Checking people may work and are qualified', basis: '', keepMonths: null, who: 'HR' },
  { id: 'dp5', data: 'Performance reviews, goals, grievances', purpose: 'Managing and supporting people', basis: '', keepMonths: null, who: 'HR and line manager' },
];
export const opsOf = s => { const d = defOps(), o = hrOf(s).ops || {}; return { ...d, ...o, cfg: { ...d.cfg, ...(o.cfg || {}) }, dp: { rows: (o.dp && o.dp.rows) || d.dp.rows, reqs: (o.dp && o.dp.reqs) || [] } }; };
const dayMs = 864e5, parse = d => new Date(d + 'T12:00:00');
export const addDay = (d, n) => iso(new Date(parse(d).getTime() + n * dayMs));
export const monday = d => { const x = parse(d), k = (x.getDay() + 6) % 7; return addDay(d, -k); };
export const weekDays = w => [0, 1, 2, 3, 4, 5, 6].map(i => addDay(w, i));
export const rosterable = s => directory(s).filter(p => ['staff', 'restaurant'].includes(p.kind) && p.status !== 'offboarded');
export const cellOf = (ops, key, day) => ((ops.roster[monday(day)] || {})[key] || {})[day] || '';
const startAt = (code, day) => (SHIFTS[code] && code !== 'O' ? parse(day).getTime() - 12 * 36e5 + SHIFTS[code].from * 36e5 : null);
const endAt = (code, day) => (SHIFTS[code] && code !== 'O' ? parse(day).getTime() - 12 * 36e5 + SHIFTS[code].to * 36e5 : null);
const worked = c => !!c && c !== 'O';
/* Problems in one week of the roster. A person can still be rostered over a problem, but it is shown until someone resolves it. */
export function conflicts(s, week) {
  const ops = opsOf(s), c = ops.cfg, out = [], days = weekDays(week);
  for (const p of rosterable(s)) {
    let hours = 0, streak = 0;
    for (let i = 1; i <= 7; i++) { const dprev = addDay(week, -i); if (worked(cellOf(ops, p.key, dprev))) streak++; else break; }
    days.forEach(d => {
      const code = cellOf(ops, p.key, d), prev = cellOf(ops, p.key, addDay(d, -1));
      if (!worked(code)) { streak = 0; return; }
      streak++; hours += SHIFTS[code].to - SHIFTS[code].from;
      if (onLeaveToday(s, p.key, d)) out.push({ key: p.key, name: p.name, day: d, kind: 'leave', sev: 'high', text: `${p.name} is on approved leave on ${d} but is rostered` });
      if (['suspended', 'onboarding'].includes(p.status) && p.status === 'suspended') out.push({ key: p.key, name: p.name, day: d, kind: 'status', sev: 'high', text: `${p.name} is suspended but is rostered on ${d}` });
      if (worked(prev)) { const gap = (startAt(code, d) - endAt(prev, addDay(d, -1))) / 36e5; if (gap < c.minRest) out.push({ key: p.key, name: p.name, day: d, kind: 'rest', sev: 'med', text: `${p.name}: only ${Math.max(0, Math.round(gap))} hours of rest before ${d} (at least ${c.minRest} set)` }); }
      if (streak > c.maxStreak) out.push({ key: p.key, name: p.name, day: d, kind: 'streak', sev: 'med', text: `${p.name}: ${streak} days in a row on ${d} (most ${c.maxStreak} set)` });
    });
    if (hours > c.maxWeekHours) out.push({ key: p.key, name: p.name, day: week, kind: 'hours', sev: 'med', text: `${p.name}: ${hours} hours this week (most ${c.maxWeekHours} set)` });
  }
  return out;
}
export const weekHours = (ops, key, week) => weekDays(week).reduce((t, d) => { const c = cellOf(ops, key, d); return t + (worked(c) ? SHIFTS[c].to - SHIFTS[c].from : 0); }, 0);
/* Swaps: a person asks to give a shift to a colleague who is free that day. HR approves; approving changes both cells. */
export function swapProblem(s, sw) {
  const ops = opsOf(s), a = cellOf(ops, sw.from, sw.day);
  if (!worked(a)) return 'The person giving the shift is not rostered that day.';
  if (sw.to === sw.from) return 'Choose a colleague.';
  if (worked(cellOf(ops, sw.to, sw.day))) return 'That colleague already works that day.';
  const to = rosterable(s).find(p => p.key === sw.to); if (!to || to.status === 'suspended') return 'That colleague cannot take the shift.';
  if (onLeaveToday(s, sw.to, sw.day)) return 'That colleague is on leave that day.';
  return '';
}
/* Labour forecast: average orders per weekday over the last 4 weeks, staff needed at the set rate, against who is rostered. Order counts are real; pay uses each person's own rate. */
export function forecast(s, week, orders, now = Date.now()) {
  const ops = opsOf(s), c = ops.cfg, since = now - 28 * dayMs, per = [0, 0, 0, 0, 0, 0, 0], n = [0, 0, 0, 0, 0, 0, 0], seen = new Set();
  const live = (orders || []).filter(o => !['cancelled', 'declined', 'rejected', 'unpaid'].includes(o.status) && (o.t0 || 0) >= since && (o.t0 || 0) <= now);
  for (let i = 0; i < 28; i++) { const d = new Date(now - i * dayMs); n[(d.getDay() + 6) % 7]++; }
  live.forEach(o => { per[(new Date(o.t0).getDay() + 6) % 7]++; });
  const sales = live.reduce((t, o) => t + (o.sub || o.total || 0), 0), aov = live.length ? sales / live.length : 0, people = rosterable(s).filter(p => p.status === 'active');
  const dayCost = p => (p.contract.basis === 'hourly' ? (+p.contract.rate || 0) * 8 : (+p.contract.rate || 0) / 22);
  const rows = weekDays(week).map((d, i) => { const exp = n[i] ? per[i] / n[i] : 0, need = Math.ceil(exp / (c.opsPerShift || 25)); let have = 0, cost = 0;
    people.forEach(p => { const cd = cellOf(ops, p.key, d); if (worked(cd) && !onLeaveToday(s, p.key, d)) { have++; cost += dayCost(p); } });
    return { day: d, orders: Math.round(exp * 10) / 10, need, have, gap: have - need, cost: Math.round(cost), pct: exp && aov ? Math.round(cost / (exp * aov) * 1000) / 10 : null }; });
  return { rows, aov: Math.round(aov), basis: live.length, total: { need: rows.reduce((t, r) => t + r.need, 0), have: rows.reduce((t, r) => t + r.have, 0), cost: rows.reduce((t, r) => t + r.cost, 0) } };
}
/* Tip and service-charge pools: split what was collected among the people who worked in the period, equally or by hours. Shares add up to the exact amount. */
export function poolShares(s, pool) {
  const from = pool.period + '-01', to = pool.period + '-31', hrs = {};
  hrOf(s).att.filter(a => a.date >= from && a.date <= to && a.out).forEach(a => { if (pool.org && !String(a.key).includes(':' + pool.org + ':')) return; hrs[a.key] = (hrs[a.key] || 0) + hoursOf(a); });
  const keys = Object.keys(hrs).filter(k => hrs[k] > 0), amt = Math.max(0, Math.round(+pool.amount || 0)); if (!keys.length || !amt) return [];
  const tot = keys.reduce((t, k) => t + (pool.rule === 'hours' ? hrs[k] : 1), 0); let left = amt;
  const out = keys.map(k => { const sh = Math.floor(amt * (pool.rule === 'hours' ? hrs[k] : 1) / tot); left -= sh; return { key: k, hours: Math.round(hrs[k] * 10) / 10, amount: sh }; });
  out.sort((a, b) => b.hours - a.hours || a.key.localeCompare(b.key)); for (let i = 0; left > 0; i = (i + 1) % out.length, left--) out[i].amount++; return out;
}
/* Remittances: what is owed to an authority and when. The amount is entered by Finance from the payroll run; nothing here knows a rate. */
export const remitState = (r, period, now = Date.now()) => { const paid = (r.paid || {})[period]; if (paid) return 'paid'; const due = dueDate(r, period), d = Math.ceil((parse(due).getTime() - now) / dayMs); return d < 0 ? 'overdue' : d <= 7 ? 'soon' : 'upcoming'; };
export const dueDate = (r, period) => { const [y, m] = period.split('-').map(Number), ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1, last = new Date(ny, nm, 0).getDate(); return ny + '-' + String(nm).padStart(2, '0') + '-' + String(Math.min(r.dueDay || 10, last)).padStart(2, '0'); };
export const periodOf = (now = Date.now()) => { const d = new Date(now); d.setMonth(d.getMonth() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
/* Grievances: acknowledged within the set days, closed with an outcome. */
export const grievDue = (g, c) => g.ackAt ? null : addDay(iso(g.at), c.grievAckDays);
export const grievLate = (g, c, now = Date.now()) => !g.ackAt && g.status === 'open' && now > parse(addDay(iso(g.at), c.grievAckDays)).getTime() + dayMs;
export const reqDue = (r, c) => addDay(iso(r.at), c.dpDays);
/* Payroll sign-off pack: what a second pair of eyes should see before a run is approved. */
export function signoff(s, run) {
  const hr = hrOf(s), prev = hr.runs.filter(r => r.employer === run.employer && r.period < run.period && r.status !== 'cancelled').sort((a, b) => b.period.localeCompare(a.period))[0], c = opsOf(s).cfg, out = [];
  const open = hr.att.filter(a => !a.out && a.date.startsWith(run.period)).length; out.push({ k: 'att', ok: !open, t: open ? open + (open === 1 ? ' clock-in' : ' clock-ins') + ' in this month ' + (open === 1 ? 'was' : 'were') + ' never closed' : 'Every clock-in this month is closed' });
  const pl = hr.leave.filter(l => l.status === 'pending' && l.from.slice(0, 7) <= run.period && l.to.slice(0, 7) >= run.period).length; out.push({ k: 'leave', ok: !pl, t: pl ? pl + (pl === 1 ? ' leave request' : ' leave requests') + ' still waiting for this month' : 'No leave waiting for this month' });
  const noRate = run.lines.filter(l => l.flags.some(f => /No pay rate|No bank/.test(f))).length; out.push({ k: 'data', ok: !noRate, t: noRate ? noRate + (noRate === 1 ? ' person' : ' people') + ' with no pay rate or bank details' : 'Everyone has a rate and bank details' });
  const gap = statMissing(run.lines); out.push({ k: 'stat', ok: !gap, t: gap ? 'Pension or tax rates are missing, so those lines leave them out' : 'Pension and tax rates are entered' });
  if (prev) { const pm = Object.fromEntries(prev.lines.map(l => [l.key, l.gross])), moved = run.lines.filter(l => pm[l.key] != null && pm[l.key] > 0 && Math.abs(l.gross - pm[l.key]) / pm[l.key] * 100 > c.varyPct), added = run.lines.filter(l => pm[l.key] == null), gone = prev.lines.filter(l => !run.lines.some(x => x.key === l.key));
    out.push({ k: 'var', ok: !moved.length, t: moved.length ? moved.length + (moved.length === 1 ? ' person' : ' people') + ' paid more than ' + c.varyPct + '% differently from last month: ' + moved.slice(0, 4).map(l => l.name).join(', ') : 'No pay moved more than ' + c.varyPct + '% from last month' });
    out.push({ k: 'join', ok: true, t: added.length + ' joined and ' + gone.length + ' left the run since last month' + (added.length + gone.length ? ': ' + [...added, ...gone].slice(0, 4).map(l => l.name).join(', ') : ''), info: true }); }
  else out.push({ k: 'var', ok: true, t: 'No earlier run to compare with', info: true });
  return out;
}
/* One work queue: everything that needs a person, soonest first. */
export function queue(s, week, now = Date.now()) {
  const hr = hrOf(s), ops = opsOf(s), c = ops.cfg, out = [];
  hrAlerts(s).forEach(a => out.push({ k: a.k, tab: /^lv/.test(a.k) || /^att/.test(a.k) ? 'time' : /^doc|^trn/.test(a.k) ? 'people' : 'people', who: a.who, t: a.t, sev: a.sev }));
  ops.griev.filter(g => g.status !== 'closed' && g.status !== 'resolved').forEach(g => out.push({ k: 'gv' + g.id, tab: 'griev', t: (grievLate(g, c, now) ? 'Not acknowledged in time: ' : 'Open: ') + g.summary.slice(0, 70), sev: grievLate(g, c, now) ? 'high' : 'med' }));
  ops.dp.reqs.filter(r => r.status !== 'done').forEach(r => { const left = daysUntil(reqDue(r, c), now); out.push({ k: 'dq' + r.id, tab: 'data', t: `Data request (${r.kind}) from ${r.who}: ${left < 0 ? 'overdue' : 'due in ' + left + ' days'}`, sev: left < 0 ? 'high' : left <= 5 ? 'med' : 'low' }); });
  const per = periodOf(now); ops.remit.forEach(r => { const st = remitState(r, per, now); if (st === 'overdue' || st === 'soon') out.push({ k: 'rm' + r.id, tab: 'remit', t: `${r.name} for ${per}: ${st === 'overdue' ? 'overdue, was due ' : 'due '}${dueDate(r, per)}`, sev: st === 'overdue' ? 'high' : 'med' }); });
  ops.swaps.filter(x => x.status === 'pending').forEach(x => out.push({ k: 'sw' + x.id, tab: 'roster', t: `Shift swap waiting on ${x.day}`, sev: 'low' }));
  const cf = conflicts(s, week).filter(x => x.sev === 'high'); if (cf.length) out.push({ k: 'rc', tab: 'roster', t: cf.length + (cf.length === 1 ? ' roster conflict' : ' roster conflicts') + ' this week with leave or suspension', sev: 'high' });
  hr.runs.filter(r => r.status === 'draft').forEach(r => out.push({ k: 'pr' + r.id, tab: 'pay', t: `Payroll for ${r.period} is waiting for approval`, sev: 'med' }));
  ((s.admin && s.admin.tickets) || []).filter(t => t.topic === 'Work record' && t.status !== 'solved').forEach(t => out.push({ k: 'wr' + t.id, tab: 'queue', t: 'Link a work record: ' + String(t.text || '').slice(0, 80), sev: 'med' }));
  const rk = { high: 0, med: 1, low: 2 }; return out.sort((a, b) => rk[a.sev] - rk[b.sev]);
}
