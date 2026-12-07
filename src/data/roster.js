/* Weekly shift plan. Pure helpers. These are scheduling checks only, not legal advice: confirm limits against your staff agreements and Nigerian labour rules. */
export const SHIFTS = { off: { l: 'Off', h: 0, t: '' }, am: { l: 'Morning', h: 8, t: '07:00–15:00' }, pm: { l: 'Evening', h: 8, t: '15:00–23:00' }, full: { l: 'Full day', h: 12, t: '10:00–22:00' } };
export const NEXT = { off: 'am', am: 'pm', pm: 'full', full: 'off' };
export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MAX_DAYS = 6, MAX_HOURS = 48;
export function rosterChecks(team, roster, hours) {
  const per = {}, flags = [];
  team.forEach(m => { const r = (roster || {})[m.id] || {}, days = WEEK.filter(d => (r[d] || 'off') !== 'off'), hrs = days.reduce((t, d) => t + SHIFTS[r[d]].h, 0); per[m.id] = { days: days.length, hrs };
    if (days.length > MAX_DAYS) flags.push({ k: 'rest' + m.id, t: m.name + ' has no day off', sub: days.length + ' days scheduled' });
    else if (hrs > MAX_HOURS) flags.push({ k: 'hrs' + m.id, t: m.name + ' is scheduled for ' + hrs + ' hours', sub: 'Over ' + MAX_HOURS + ' hours. Check their agreement.' }); });
  WEEK.forEach(d => { if (((hours || {})[d] || { on: true }).on && !team.some(m => ((roster || {})[m.id] || {})[d] && roster[m.id][d] !== 'off')) flags.push({ k: 'gap' + d, t: 'Nobody is scheduled on ' + d, sub: 'The restaurant is set to open that day' }); });
  return { per, flags };
}
