/* Fleet services: a company whose riders work under it. Pure helpers, shared by the app screens and tests.
   A rider belongs to one fleet. Every rider has a fleet rider ID (the fleet code and a number), and every delivery a rider
   makes is stamped with the fleet and that ID when the rider accepts it, so a delivery can always be traced to the person
   and the company behind it. */
export const RSTATUS = { active: ['Active', 'ok'], suspended: ['Suspended', 'bad'], removed: ['Removed', ''] };
export const isFleet = p => !!p && p.type === 'fleet';
export const fleets = s => ((s.partners && s.partners.list) || []).filter(isFleet);
export const riderId = (fleet, n) => fleet.code + '-' + String(n).padStart(3, '0');
export const nextRiderNo = fleet => (fleet.riders || []).reduce((m, r) => Math.max(m, parseInt(String(r.id).split('-').pop(), 10) || 0), 0) + 1;
/* which fleet and rider is this person (matched by sign-in email), if any */
export const findByEmail = (s, email) => { const em = String(email || '').trim().toLowerCase(); if (!em) return null; for (const f of fleets(s)) { const r = (f.riders || []).find(x => x.email && x.email.toLowerCase() === em && x.status !== 'removed'); if (r) return { fleet: f, rider: r }; } return null; };
export const canWork = link => !link || (link.fleet.status === 'active' && link.rider.status === 'active');
export const whyNot = link => (!link ? '' : link.fleet.status !== 'active' ? link.fleet.name + ' is not active on FoodVerse right now.' : link.rider.status === 'suspended' ? link.fleet.name + ' has suspended you' + (link.rider.reason ? ': ' + link.rider.reason : '.') : link.rider.status === 'removed' ? 'You no longer ride for ' + link.fleet.name + '.' : '');
/* a delivery made by this rider: stamped, or (older records) matched on the rider's name */
export const ordersOf = (s, fleet, r) => (s.orders || []).filter(o => o.courier && ((o.courier.riderId && o.courier.riderId === r.id) || (!o.courier.riderId && o.courier.name === r.name && !(fleets(s).some(f => f.id !== fleet.id && (f.riders || []).some(x => x.name === r.name))))));
export const stats = (s, fleet, r, now = Date.now()) => {
  const all = ordersOf(s, fleet, r), done = all.filter(o => o.status === 'delivered'), d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const today = done.filter(o => (o.tDone || o.t0 || 0) >= d0.getTime()), mins = done.map(o => (o.tDone && (o.tPick || o.tReady) ? (o.tDone - (o.tPick || o.tReady)) / 60000 : null)).filter(x => x != null && x >= 0 && x < 240);
  const open = all.filter(o => !['delivered', 'cancelled', 'declined', 'failed'].includes(o.status)), lost = all.filter(o => ['cancelled', 'failed'].includes(o.status));
  return { total: done.length, today: today.length, avg: mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null, open: open.length, lost: lost.length, last: done.length ? Math.max(...done.map(o => o.tDone || o.t0 || 0)) : null };
};

/* What a fleet's riders earned from delivered orders (the courier fee on each), by rider and by period. Money in the fleet's wallet is paid out
   from the same figures on the live server. Pure: reads orders only. */
export const earnings = (s, fleet, now = Date.now()) => {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0); const t0 = d0.getTime(), wk = t0 - 6 * 864e5;
  const rows = (fleet.riders || []).map(r => { const done = ordersOf(s, fleet, r).filter(o => o.status === 'delivered'), sum = f => done.filter(f).reduce((a, o) => a + (o.earn ? o.earn.total : (o.courierFee || 0)), 0), part = k => done.reduce((a, o) => a + (o.earn ? (o.earn[k] || 0) : (k === 'pay' ? (o.courierFee || 0) : 0)), 0), at = o => o.tDone || o.t0 || 0;
    return { id: r.id, name: r.name, status: r.status, today: sum(o => at(o) >= t0), week: sum(o => at(o) >= wk), all: sum(() => true), drops: done.length, pay: part('pay'), tip: part('tip'), bonus: part('bonus') }; });
  const tot = k => rows.reduce((a, r) => a + r[k], 0);
  return { rows, today: tot('today'), week: tot('week'), all: tot('all'), drops: tot('drops'), pay: tot('pay'), tip: tot('tip'), bonus: tot('bonus') };
};

/* How a delivery person is named on screen and in records: the rider ID and fleet, and, if someone else made the delivery, who they are and who stood them in. */
export const courierIdLine = c => !c ? '' : [c.riderId, c.fleet ? c.fleet + ' fleet' : '', c.plate].filter(Boolean).join(' · ');
export const standinLine = c => { const x = c && c.sub; return x ? x.name + (x.registered ? ' (' + x.id + ', registered with ' + (c.fleet || 'the fleet') + ')' : ' (not on the fleet list)') + ' is delivering for ' + c.name + (c.riderId ? ' (' + c.riderId + ')' : '') + '. Reason: ' + x.reason : ''; };
