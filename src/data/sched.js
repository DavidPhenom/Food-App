/* Scheduled and pickup orders. Times are Lagos time (UTC+1, no daylight saving). */
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hmv = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export const MIN_LEAD = 45 * 60000, MAX_AHEAD = 7 * 864e5, COURIER_WINDOW = 45 * 60000, COOK_EARLY = 15 * 60000;
export const lagos = ts => { const t = new Date(ts + 3600000); return { day: DAY[t.getUTCDay()], min: t.getUTCHours() * 60 + t.getUTCMinutes(), date: t.toISOString().slice(0, 10) }; };
export const hhmm = ts => { const t = new Date(ts + 3600000); return String(t.getUTCHours()).padStart(2, '0') + ':' + String(t.getUTCMinutes()).padStart(2, '0'); };
export const dayLabel = (ts, now) => { const a = lagos(ts).date, b = lagos(now).date, d = Math.round((Date.parse(a) - Date.parse(b)) / 864e5); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : DAY[lagos(ts).day ? new Date(ts + 3600000).getUTCDay() : 0] + ' ' + a.slice(8) + '/' + a.slice(5, 7); };
export const whenText = (ts, now = Date.now()) => dayLabel(ts, now) + ' at ' + hhmm(ts);
/* open at that moment, by the restaurant's own weekly hours (a missing day or missing hours means no restriction) */
export const openAt = (hours, ts) => { if (!hours) return true; const { day, min } = lagos(ts), h = hours[day]; if (!h) return true; if (!h.on) return false; const a = hmv(h.open), b = hmv(h.close); if (a == null || b == null || a === b) return true; return a < b ? min >= a && min < b : min >= a || min < b; };
/* '' when the time works, else the reason. block(ts) is the platform's hours or maintenance rule at that time. */
export const schedProblem = (ts, now, hours, block) => {
  if (!Number.isFinite(ts)) return 'Choose a time.';
  if (ts < now + MIN_LEAD) return 'Choose a time at least 45 minutes from now.';
  if (ts > now + MAX_AHEAD) return 'You can schedule up to 7 days ahead.';
  if (!openAt(hours, ts)) return 'The restaurant is closed then.';
  const b = block && block(ts); if (b) return b;
  return '';
};
/* 30-minute slots from the soonest allowed time, for the next N days */
export const slots = (now, hours, block, days = 3) => { const out = []; let t = Math.ceil((now + MIN_LEAD) / 1800000) * 1800000; for (; t <= now + days * 864e5; t += 1800000) if (!schedProblem(t, now, hours, block)) out.push({ ts: t, day: dayLabel(t, now), time: hhmm(t) }); return out; };
export const startBy = o => (o && o.sched ? o.sched - (o.prepMins || 20) * 60000 : null);
