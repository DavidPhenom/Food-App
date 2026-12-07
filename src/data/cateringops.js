import * as E from './events';

/* Three working tools a caterer keeps per event, all private and all built from what the caterer enters. Nothing here moves money, contacts anyone or sets a safety limit. */
const MIN = 60000, num = v => { const n = Number(v); return v === '' || v == null || !isFinite(n) ? null : n; };

/* ---------- run sheet: the event day worked backwards from when service starts ---------- */
export const RUN_DEFAULTS = { setup: 60, travel: 45, load: 30, pack: 20 };
export const runPlan = (b, p = {}) => {
  const T = E.evTs(b); if (!isFinite(T)) return [];
  const v = k => { const n = num(p[k]); return n != null && n >= 0 ? n : RUN_DEFAULTS[k]; }, cook = num(p.cook);
  const at = {}; at.start = T; at.ready = T - v('setup') * MIN; at.depart = at.ready - v('travel') * MIN; at.loaded = at.depart - v('load') * MIN; at.packed = at.loaded - v('pack') * MIN; if (cook != null && cook > 0) at.cook = at.packed - cook * MIN;
  const base = [
    ...(at.cook ? [{ id: 'cook', label: 'Start cooking', at: at.cook }] : []), { id: 'packed', label: 'Food finished and packed', at: at.packed }, { id: 'loaded', label: 'Van loaded and checked', at: at.loaded },
    { id: 'depart', label: 'Leave the kitchen', at: at.depart }, { id: 'arrive', label: 'Arrive at the venue and start setting up', at: at.ready }, { id: 'start', label: 'Service starts', at: at.start }, 
    { id: 'down', label: 'Pack down and clear', at: T + (num(p.service) != null ? num(p.service) : 180) * MIN },
  ];
  const extra = (p.extra || []).map(x => ({ id: x.id, label: x.label, at: x.at, custom: true }));
  return [...base, ...extra].map(s => ({ ...s, owner: (p.owners || {})[s.id] || '', done: !!(p.done || {})[s.id], doneAt: (p.done || {})[s.id] || null })).sort((a, b) => a.at - b.at);
};
const hm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const runText = (b, steps, staff) => {
  const nm = id => ((staff || []).find(x => x.id === id) || {}).name || '';
  return [`RUN SHEET: ${b.alias || b.type || 'Event'}`, `${new Date(E.evTs(b)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · ${b.guests || '?'} guests${b.venue ? ' · ' + b.venue : ''}`, '', ...steps.map(s => `${hm(s.at)}  ${s.label}${s.owner ? ' (' + (nm(s.owner) || s.owner) + ')' : ''}${s.done ? '  [done]' : ''}`), '', 'Times are worked back from the service start using the minutes the caterer entered. They are estimates.'].join('\n');
};
export const runNext = (steps, now = Date.now()) => steps.find(s => !s.done && s.at >= now - 15 * MIN) || null;

/* ---------- helper pay sheet: hours and rate per helper, and whether the caterer has paid them ---------- */
export const payRows = (d, min) => (d.staff || []).map(x => { const r = ((d.pay || {}).rows || {})[x.id] || {}, h = num(r.hours), rate = num(r.rate), owed = h != null && rate != null ? Math.round(h * rate) : null;
  return { id: x.id, name: x.name, role: x.role || '', hours: r.hours == null ? '' : r.hours, rate: r.rate == null ? '' : r.rate, owed, paid: r.paid || null, costed: !!r.costed, note: r.note || '', low: num(min) != null && num(min) > 0 && rate != null && rate < num(min) }; });
export const payTotals = rows => ({ owed: rows.filter(r => !r.paid && r.owed != null).reduce((t, r) => t + r.owed, 0), paid: rows.filter(r => r.paid && r.owed != null).reduce((t, r) => t + r.owed, 0), missing: rows.filter(r => r.owed == null).length });
export const payValid = (hours, rate) => { const h = num(hours), r = num(rate); if (hours !== '' && hours != null && (h == null || h < 0 || h > 48)) return 'Hours must be between 0 and 48.'; if (rate !== '' && rate != null && (r == null || r < 0 || !Number.isInteger(r))) return 'The rate is whole naira per hour.'; return null; };
export const payText = (b, rows) => [`HELPER PAY SHEET: ${b.alias || b.type}`, '', ...rows.map(r => `${r.name}${r.role ? ' (' + r.role + ')' : ''}: ${r.hours || '?'} h × ₦${r.rate || '?'} = ${r.owed == null ? 'not set' : '₦' + r.owed.toLocaleString('en-GB')}${r.paid ? ' · paid ' + new Date(r.paid).toLocaleDateString('en-GB') : ''}`), '', 'A record kept by the caterer. FoodVerse does not pay helpers and does not check these figures.'].join('\n');

/* ---------- debrief: what happened, while it is fresh ---------- */
export const DONE = ['served', 'completed'];
export const debriefDue = (b, d, now = Date.now()) => { const t = E.evTs(b); return isFinite(t) && t < now && now - t < 14 * 864e5 && ['ready', 'serving', ...DONE].includes(b.status) && !(d.debrief && d.debrief.saved); };
export const debriefOk = f => { const g = num(f.actualGuests); if (f.actualGuests !== '' && f.actualGuests != null && (g == null || g < 0 || !Number.isInteger(g))) return 'Actual guests is a whole number.'; const l = num(f.leftover); if (f.leftover !== '' && f.leftover != null && (l == null || l < 0 || !Number.isInteger(l))) return 'Leftover portions is a whole number.'; if (!(f.went || '').trim() && !(f.issues || '').trim() && !(f.lesson || '').trim()) return 'Write at least one line about how it went.'; return null; };
export const debriefText = (b, f) => [`EVENT DEBRIEF: ${b.alias || b.type}`, `Booked guests: ${b.guests || '?'}${f.actualGuests !== '' && f.actualGuests != null ? ' · Actual: ' + f.actualGuests : ''}${f.leftover !== '' && f.leftover != null ? ' · Leftover portions: ' + f.leftover : ''}`, f.went ? 'Went well: ' + f.went : '', f.issues ? 'Problems: ' + f.issues : '', f.lesson ? 'Next time: ' + f.lesson : ''].filter(Boolean).join('\n');
/* lessons from earlier debriefs of the same kind of event, for the next quote */
export const lessonsFor = (events, desks, type, exceptId) => events.filter(b => b.id !== exceptId && b.type === type && (desks[b.id] || {}).debrief && desks[b.id].debrief.lesson).map(b => ({ id: b.id, alias: b.alias, date: b.date, lesson: desks[b.id].debrief.lesson }));

/* Averages from the caterer's own debriefs. This describes what happened before; it does not predict the next event. */
export const turnoutStats = (events, desks) => {
  const rows = events.map(b => ({ b, f: (desks[b.id] || {}).debrief })).filter(({ b, f }) => f && f.saved && num(f.actualGuests) != null && num(b.guests) > 0);
  if (!rows.length) return null; const booked = rows.reduce((t, { b }) => t + num(b.guests), 0), came = rows.reduce((t, { f }) => t + num(f.actualGuests), 0), lo = rows.filter(({ f }) => num(f.leftover) != null && num(f.actualGuests) > 0);
  return { n: rows.length, turnoutPct: Math.round(came / booked * 100), leftoverPer10: lo.length ? Math.round(lo.reduce((t, { f }) => t + num(f.leftover), 0) / lo.reduce((t, { f }) => t + num(f.actualGuests), 0) * 100) / 10 : null, leftoverN: lo.length };
};
