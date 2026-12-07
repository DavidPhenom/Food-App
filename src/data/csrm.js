/* Customer service: priority levels, the resolution policy, the automation rules and the arithmetic behind the command centre.
   Everything here is computed from the app's own records. Money limits are starting values an admin sets; none is a legal figure.
   Automation in this app only SUGGESTS. A person applies anything that moves money, and anything about food safety is locked to a person. */
export const PROMISE_MIN = 45;
export const LEVELS = { P1: { label: 'P1 Safety or account takeover', first: 15, hours: 4, to: 'Safety lead' }, P2: { label: 'P2 Late or not delivered', first: 30, hours: 8, to: 'Supervisor' }, P3: { label: 'P3 Missing item or refund', first: 60, hours: 24, to: 'Senior agent' }, P4: { label: 'P4 Question or feedback', first: 240, hours: 72, to: 'Team lead' } };
/* the four reply targets in force: set here, and the older support desk targets follow them */
export const levelsOf = s => { const c = s.admin && s.admin.csrm, d = s.admin && s.admin.sla, out = {}; for (const k of Object.keys(LEVELS)) out[k] = { ...LEVELS[k], ...((c && c.levels && c.levels[k]) || (d && { P1: d.high && { first: d.high }, P3: d.medium && { first: d.medium }, P4: d.normal && { first: d.normal } }[k]) || {}) }; return out; };
const SAFE = /allerg|safety|poison|sick|ill\b|vomit|hair|glass|takeover|hacked/i;
export const levelOf = x => { const k = x.kind || '', c = x.category || '', t = [x.subject, x.summary, x.topic, x.text].join(' '); if (['safety', 'fraud'].includes(k) || ['safety', 'allergy'].includes(c) || SAFE.test(t) || x.pri === 'high') return 'P1'; if (['missing', 'courier'].includes(k) || ['late', 'notarrived'].includes(c)) return 'P2'; if (['wrong', 'payment', 'quality'].includes(k) || x.pri === 'medium') return 'P3'; return 'P4'; };
export const defRules = () => ({ kill: false, rules: { lateCredit: { on: true, label: 'Suggest a credit for late orders', minutes: 30, amount: 1500 }, dupRefund: { on: true, label: 'Suggest a refund for a duplicate charge' }, statusReply: { on: true, label: 'Suggest a status reply from live tracking' }, autoClose: { on: false, label: 'Suggest closing a case unanswered for 72 hours', hours: 72 } }, limits: { agent: 5000, ai: 1500, supervisor: 20000 }, history: [], n: 0 });
export const rulesOf = s => (s.admin && s.admin.csrm) || defRules();
const fin = ['delivered'];
const endOf = o => o.tDone || o.tDelivered || null;
export const lateBy = o => (endOf(o) && o.t0 ? Math.round((endOf(o) - o.t0) / 60000) - PROMISE_MIN : null);
const day = 864e5;
/* the live picture: problems found before a customer writes in */
export function proactive(s, now = Date.now()) {
  const R = rulesOf(s).rules, live = (s.orders || []).filter(o => !['delivered', 'cancelled', 'failed', 'declined', 'rejected'].includes(o.status));
  const late = live.filter(o => o.t0 && (now - o.t0) / 60000 - PROMISE_MIN >= 15), stalled = live.filter(o => o.courier && ['accepted', 'ready'].includes(o.status) && o.tAssign && (now - o.tAssign) / 60000 > 8 && !o.tPick);
  const failedPaid = (s.orders || []).filter(o => ['failed', 'cancelled'].includes(o.status) && o.paid !== false && o.pay && o.pay !== 'cash' && !o.refunded && now - (o.t0 || 0) < 7 * day);
  const credits = rulesOf(s).kill || !R.lateCredit.on ? [] : late.filter(o => (now - o.t0) / 60000 - PROMISE_MIN >= R.lateCredit.minutes).map(o => ({ order: o.id, cust: o.cust, minutes: Math.round((now - o.t0) / 60000 - PROMISE_MIN), amount: R.lateCredit.amount }));
  return { late, stalled, failedPaid, credits };
}
export function kpis(s, now = Date.now()) {
  const tk = (s.admin && s.admin.tickets) || [], cs = (s.cases && s.cases.list) || [], open = [...tk.filter(t => t.status !== 'solved'), ...cs.filter(c => c.status !== 'closed')];
  const q = levelsOf(s), w = t => ((now - (t.ts || t.opened || now)) / 60000), atRisk = [...tk.filter(t => t.status === 'open' && !t.firstReply), ...cs.filter(c => c.status !== 'closed' && !c.firstResponse)].filter(t => { const l = levelOf(t); return w(t) > q[l].first * .75; });
  const rep = tk.filter(t => t.firstReply).map(t => (t.firstReply - t.ts) / 60000).concat(cs.filter(c => c.firstResponse).map(c => (c.firstResponse - c.opened) / 60000));
  const stars = [...tk.filter(t => t.csat).map(t => t.csat.stars), ...cs.filter(c => c.csat).map(c => c.csat.score)];
  const refToday = ((s.refunds && s.refunds.list) || []).filter(r => r.status === 'executed' && now - (r.executedAt || r.at || 0) < day);
  const byLevel = { P1: 0, P2: 0, P3: 0, P4: 0 }; open.forEach(x => byLevel[levelOf(x)]++);
  const cats = {}; cs.concat(tk).forEach(x => { const k = x.category || x.topic || 'other'; cats[k] = (cats[k] || 0) + 1; });
  return { open: open.length, atRisk: atRisk.length, byLevel, firstReply: rep.length ? Math.round(rep.reduce((a, b) => a + b, 0) / rep.length) : null, csat: stars.length >= 3 ? Math.round(stars.reduce((a, b) => a + b, 0) / stars.length * 10) / 10 : null, csatN: stars.length, refundsToday: refToday.length, refundValue: refToday.reduce((t, r) => t + (r.amount || 0), 0), themes: Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 6), total: cs.length + tk.length };
}
/* one customer in one place */
export function customer360(s, name, now = Date.now()) {
  const os = (s.orders || []).filter(o => o.cust === name).sort((a, b) => (b.t0 || 0) - (a.t0 || 0)), done = os.filter(o => o.status === 'delivered'), ids = new Set(os.map(o => o.id));
  const cases = ((s.cases && s.cases.list) || []).filter(c => (c.links || []).some(l => ids.has(l)) || (c.summary || '').includes(name)), tks = ((s.admin && s.admin.tickets) || []).filter(t => t.who === name);
  const ltv = done.reduce((t, o) => t + (o.total || 0), 0), last = os[0] && os[0].t0 ? Math.floor((now - os[0].t0) / day) : null, open = cases.filter(c => c.status !== 'closed').length + tks.filter(t => t.status !== 'solved').length;
  const rated = cases.filter(c => c.csat).map(c => c.csat.score), recentIssues = cases.filter(c => now - c.opened < 30 * day).length;
  const risk = last == null ? null : last > 30 ? 'High' : last > 14 ? 'Medium' : 'Low', tier = done.length >= 20 ? 'Gold' : done.length >= 8 ? 'Silver' : done.length >= 1 ? 'Bronze' : 'New';
  const lateOnes = os.filter(o => lateBy(o) != null && lateBy(o) > 15);
  const next = open ? (lateOnes.length ? 'Apologise personally and offer a credit within your limit. Tell the restaurant about the late order. Skip promotional messages for 7 days.' : 'Reply to the open case first, then check the order it concerns.') : risk === 'High' ? 'Has not ordered for over 30 days. Offer a small win-back only if they agreed to marketing.' : recentIssues >= 2 ? 'Two or more issues in 30 days. A supervisor should look at the pattern.' : 'Nothing needed.';
  const tl = [...os.map(o => ({ at: o.t0, text: 'Order ' + o.id + ' · ' + (o.total ? '₦' + o.total : '') + ' · ' + o.status })), ...cases.map(c => ({ at: c.opened, text: 'Case ' + c.id + ' opened: ' + (c.subject || c.summary) })), ...tks.map(t => ({ at: t.ts, text: 'Ticket ' + t.id + ': ' + t.topic }))].filter(x => x.at).sort((a, b) => b.at - a.at).slice(0, 12);
  const cons = consentOf(s, name);
  return { consent: cons, name, orders: os.length, delivered: done.length, ltv, avg: done.length ? Math.round(ltv / done.length) : null, cases: cases.length, open, csat: rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length * 10) / 10 : null, lastDays: last, risk, tier, next, tl, recentIssues, list: os.slice(0, 8) };
}
/* marketing and personalisation consent, kept per customer with the time of every change. Order updates are required for service and are not a choice. */
export const CONSENT = [['marketing', 'Offers and promotions', 'Messages about offers. Service messages about your orders are always sent.'], ['personalise', 'Use my order history to suggest food', 'Lets the app use what you ordered before to suggest dishes.']];
export const shortName = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : p[0] || ''; };
export const consentOf = (s, name) => { const m = s.consents || {}, hit = Object.keys(m).find(k => k === name || shortName(k) === name); return hit ? m[hit] : null; };
export const customers = s => [...new Set((s.orders || []).map(o => o.cust).filter(Boolean))];
export const duplicates = (s) => { const m = {}; ((s.admin && s.admin.customers) || []).forEach(c => { const k = String(c.phone || c.email || '').toLowerCase(); if (k) (m[k] = m[k] || []).push(c.name); }); return Object.values(m).filter(a => a.length > 1); };
/* the resolution recommender. A person applies the outcome; amounts above the agent limit need a supervisor. */
export const ISSUES = { late: 'Late delivery', missing: 'Missing item', wrong: 'Wrong order', cold: 'Food quality or cold', notdelivered: 'Not delivered', safety: 'Food safety or allergy' };
export function recommend({ issue, value, prior, tier }, L = defRules().limits, rules = defRules().rules) {
  const v = Math.max(0, Math.round(Number(value) || 0)), p = Math.max(0, Number(prior) || 0), out = { issue, steps: [], amount: 0, action: '', needs: 'agent', locked: false, why: [] };
  if (issue === 'safety') return { ...out, action: 'Escalate to the safety lead now', locked: true, needs: 'safety lead', steps: ['Do not offer money or automate anything', 'Ask the kitchen to hold related orders', 'Record the order and what the customer ate'], why: ['Food safety is always handled by a person'] };
  const base = { late: Math.min(v, rules.lateCredit.amount), missing: v, wrong: Math.round(v * .5), cold: Math.round(v * .3), notdelivered: v }[issue] || 0;
  out.amount = base; out.action = { late: 'Goodwill credit', missing: 'Refund the missing item', wrong: 'Partial refund', cold: 'Partial credit', notdelivered: 'Full refund' }[issue] || 'Reply';
  out.why.push('Standard outcome for this issue');
  if (p >= 2) { out.steps.push('Two or more issues in 30 days: ask a supervisor to look at the pattern'); out.needs = 'supervisor'; out.why.push(p + ' issues in the last 30 days'); }
  if (tier === 'Gold' && issue !== 'notdelivered') { out.amount = Math.round(out.amount * 1.2); out.why.push('Gold customer: 20% more goodwill'); }
  if (out.amount > L.supervisor) out.needs = 'senior approval'; else if (out.amount > L.agent) out.needs = 'supervisor';
  out.steps.unshift(out.needs === 'agent' ? 'You can apply this yourself' : 'Needs approval from a ' + out.needs + ' before it is applied');
  if (issue === 'late' || issue === 'missing') out.steps.push('Tell the restaurant so it can fix the cause');
  return out;
}
/* what a rule change would have done over the last 30 days */
export function simulate(orders, { minutes, amount }, now = Date.now()) {
  const hit = orders.filter(o => o.status === 'delivered' && now - (o.t0 || 0) <= 30 * day && lateBy(o) != null && lateBy(o) >= minutes), n = orders.filter(o => o.status === 'delivered' && now - (o.t0 || 0) <= 30 * day).length;
  return { n, hit: hit.length, cost: hit.length * Math.round(amount), share: n ? Math.round(hit.length / n * 100) : null };
}
