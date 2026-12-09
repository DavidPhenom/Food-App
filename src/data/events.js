/* Event desk for caterers: readiness, clashes against the caterer's own limits, staff and costs per event. Pure rules. */
const DAY = 864e5;
export const LIVE = ['confirmed', 'menu_sub', 'ready', 'serving'];
export const norm = x => String(x == null ? '' : x).trim().toLowerCase();
const num = v => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));

/* Items the caterer ticks, plus two that follow from what is already in the app. */
export const READY_ITEMS = [
  { id: 'menu', t: 'Menu approved by the customer', auto: b => ['ready', 'serving', 'served', 'completed'].includes(b.status) },
  { id: 'headcount', t: 'Final guest count confirmed with the customer' },
  { id: 'allergen', t: 'Allergen plan written and a separate labelled serving line ready', needs: b => ((b.needs && b.needs.allergens) || []).some(a => a.guests > 0) },
  { id: 'supply', t: 'Ingredients ordered and delivery times confirmed' },
  { id: 'staff', t: 'Staff assigned for the day', auto: (b, d) => (d.staff || []).length > 0 },
  { id: 'equip', t: 'Equipment and serving ware counted and packed' },
  { id: 'cold', t: 'Cold boxes, ice and probe thermometer packed' },
  { id: 'transport', t: 'Transport and loading planned' },
  { id: 'venue', t: 'Venue access, power and water confirmed' },
];
export const COST_KINDS = ['Food and ingredients', 'Staff', 'Equipment hire', 'Transport', 'Other'];
export const defDesk = () => ({ checks: {}, staff: [], costs: [], load: { ticks: {}, signed: null }, links: [], alerts: {}, log: [] });
export const deskOf = (s, id) => ({ ...defDesk(), ...(((s.eventDesk || {})[id]) || {}) });
export const cfgOf = s => ({ maxEventsPerDay: '', maxGuestsPerDay: '', eventHours: '', setupHours: '', minRate: '', riskDays: 3, ...(((s.eventDesk || {})._cfg) || {}) });

export const itemsFor = b => READY_ITEMS.filter(i => !i.needs || i.needs(b));
export const itemDone = (i, b, d) => (i.auto ? !!i.auto(b, d) : !!(d.checks[i.id] && d.checks[i.id].done));
export const readiness = (b, d) => { const its = itemsFor(b), done = its.filter(i => itemDone(i, b, d)); return { total: its.length, done: done.length, pct: its.length ? Math.round(done.length / its.length * 100) : 100, open: its.filter(i => !itemDone(i, b, d)) }; };
export const evTs = b => new Date(b.date + 'T' + (b.time || '12:00') + ':00').getTime();
/* At risk: the event is within the caterer's warning window and items are still open. */
export const atRisk = (b, d, cfg, now = Date.now()) => { const t = evTs(b) - now, win = (num(cfg.riskDays) ?? 3) * DAY; return LIVE.includes(b.status) && t >= -DAY && t <= win && readiness(b, d).open.length > 0; };

export const revenue = b => Math.max(0, Math.round((b.price.total || 0) - (b.price.platform || 0)));
export const costTotal = d => d.costs.reduce((t, c) => t + (Number(c.amount) || 0), 0);
export const profit = (b, d) => { const r = revenue(b), c = costTotal(d); return { revenue: r, cost: c, known: d.costs.length > 0, profit: r - c, marginPct: r > 0 ? Math.round((r - c) / r * 1000) / 10 : null }; };
export const costByKind = d => { const o = {}; d.costs.forEach(c => { o[c.kind] = (o[c.kind] || 0) + (Number(c.amount) || 0); }); return o; };

/* Clashes: only against limits the caterer has entered, plus any helper put on two events the same day. */
export const clashes = (events, desks, cfg) => {
  const live = events.filter(b => LIVE.includes(b.status)), by = {}; live.forEach(b => { (by[b.date] = by[b.date] || []).push(b); });
  const out = [], per = num(cfg.maxEventsPerDay), gmax = num(cfg.maxGuestsPerDay);
  Object.entries(by).forEach(([date, list]) => {
    if (per != null && per > 0 && list.length > per) out.push({ date, k: 'events', text: `${list.length} events on one day, above your limit of ${per}.`, ids: list.map(b => b.id) });
    const g = list.reduce((t, b) => t + (Number(b.guests) || 0), 0); if (gmax != null && gmax > 0 && g > gmax) out.push({ date, k: 'guests', text: `${g} guests across the day, above your limit of ${gmax}.`, ids: list.map(b => b.id) });
    /* With the caterer's own event length and setup time, events on the same day are also checked for overlap. */
    const len = num(cfg.eventHours), pre = num(cfg.setupHours) || 0;
    if (len != null && len > 0) for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) {
      const a = list[i], b = list[k], aS = evTs(a) - pre * 36e5, aE = evTs(a) + len * 36e5, bS = evTs(b) - pre * 36e5, bE = evTs(b) + len * 36e5;
      if (aS < bE && bS < aE) out.push({ date, k: 'overlap', text: `${a.alias} and ${b.alias} overlap once setup (${pre} h) and a ${len} h event are counted.`, ids: [a.id, b.id] });
    }
    const seen = {}; list.forEach(b => ((desks[b.id] || defDesk()).staff || []).forEach(m => { (seen[m.id] = seen[m.id] || []).push(b.id); }));
    Object.entries(seen).forEach(([mid, ids]) => { if (ids.length > 1) out.push({ date, k: 'staff', text: `${m_name(desks, ids, mid)} is on ${ids.length} events the same day.`, ids }); });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
};
const m_name = (desks, ids, mid) => { for (const id of ids) { const m = ((desks[id] || {}).staff || []).find(x => x.id === mid); if (m) return m.name; } return 'A helper'; };

export const csvOf = (events, desks) => {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  return ['Event,Date,Guests,Status,You receive,Your costs,Profit,Readiness %', ...events.map(b => { const d = { ...defDesk(), ...(desks[b.id] || {}) }, p = profit(b, d); return [b.id + ' ' + (b.alias || ''), b.date, b.guests, b.status, p.revenue, p.cost, p.profit, readiness(b, d).pct].map(q).join(','); })].join('\n');
};

/* ---------- rostering for severe-allergy events ---------- */
/* The roster shows only whether a person is cleared for food work and holds a valid allergen certificate. Why someone is not cleared is never stored or shown here. */
export const isoNow = (now = Date.now()) => { const d = new Date(now); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const certValid = (m, now = Date.now()) => /^\d{4}-\d{2}-\d{2}$/.test(m.certExpiry || '') && m.certExpiry >= isoNow(now);
export const cleared = m => (m.clearance || 'cleared') === 'cleared';
export const qualified = (m, now = Date.now()) => cleared(m) && certValid(m, now);
export const severeGuests = b => ((b.needs && b.needs.allergens) || []).filter(a => a.severity === 'severe' && a.guests > 0).reduce((t, a) => t + a.guests, 0);
export const rosterNeed = b => (severeGuests(b) > 0 ? 2 : 0);
export const rosterOf = (b, d, team, now = Date.now()) => {
  const rows = d.staff.map(m => { const t = (team || []).find(x => x.id === m.id) || m; return { id: m.id, name: m.name, role: m.role || t.role || '', cert: certValid(t, now), cleared: cleared(t), qualified: qualified(t, now) }; });
  const n = rows.filter(r => r.qualified).length, need = rosterNeed(b); return { rows, n, need, ok: n >= need, severe: severeGuests(b) };
};
export const isHead = (m, as) => as == null || as === 'owner' || (m && m.head === true) || /head\s*chef/i.test((m && m.role) || '');

/* ---------- van load ---------- */
export const LOAD_LAYOUT = ['Hot boxes (heavy, strapped)', 'Cold boxes (on a separate shelf)', 'Containers with allergens (sealed, lower zone)', 'Sealed protected-free containers (own labelled zone, above and apart from allergen containers)', 'Serving equipment and spares'];
export const LOAD_CHECK = ['Hot boxes loaded on the lowest shelf and strapped', 'Cold boxes on a separate shelf from hot boxes', 'Containers with allergens are sealed and in the lower zone', 'Sealed protected-free containers are in their own labelled zone, above and apart from allergen containers', 'Every sealed container has its label and a seal', 'Spare thermometers, labels and paper forms are loaded'];
export const loadMissing = d => LOAD_CHECK.filter((c, i) => !((d.load || {}).ticks || {})[i]).length;

/* ---------- client status ---------- */
/* Three plain statuses. No temperatures, guest details, allergen names or staff names ever reach this view. */
export const STATUS_TEXT = { diet: { ok: 'Dietary checks complete', warn: 'Dietary checks in progress' }, safety: { ok: 'No open issues', warn: 'Under review' }, delivery: { ok: 'On track', warn: 'Needs attention' } };
export const statusOf = (b, d, kit, team, now = Date.now()) => {
  const R = rosterOf(b, d, team, now), allergen = itemsFor(b).filter(i => i.id === 'allergen').every(i => itemDone(i, b, d)), dietOk = allergen && R.ok;
  const mine = x => x.job === b.id, bad = (kit.readings || []).filter(r => mine(r) && r.verdict === 'out'), delivery = bad.filter(r => ['coolbox', 'hot'].includes(r.asset));
  const open = (kit.incidents || []).filter(i => mine(i) && i.status === 'open').length, cool = (kit.cooling || []).filter(c => mine(c) && !c.decision && [c.s1, c.s2].some(x => x && (x.late || x.out))).length;
  return { diet: dietOk ? 'ok' : 'warn', safety: !open && !cool && bad.filter(r => !['coolbox', 'hot'].includes(r.asset)).length === 0 ? 'ok' : 'warn', delivery: delivery.length ? 'warn' : 'ok' };
};
export const linkState = (l, now = Date.now()) => (!l ? 'unknown' : l.revoked ? 'revoked' : now > l.expires ? 'expired' : 'ok');

/* ---------- venue memory ---------- */
export const VENUE_CATS = ['Access', 'Equipment', 'Signal', 'Hygiene', 'Other'];
/* A venue note is a person's word. It is unconfirmed until someone other than the author confirms it, disputed if anyone flags it after, and stale if nobody has seen it for 180 days. */
export const NOTE_STALE_DAYS = 180;
export const noteState = (n, now = Date.now()) => {
  const conf = (n.confirms || []).filter(c => c.id !== n.byId), flags = n.flags || [], lastC = conf.reduce((t, c) => Math.max(t, c.ts), 0), lastF = flags.reduce((t, f) => Math.max(t, f.ts), 0), seen = Math.max(n.ts || 0, lastC);
  if (lastF > lastC) return { k: 'disputed', text: 'Disputed: ' + (flags[flags.length - 1].why || 'someone says this is wrong') };
  if (now - seen > NOTE_STALE_DAYS * 864e5) return { k: 'stale', text: 'Not checked for over ' + NOTE_STALE_DAYS + ' days' };
  if (conf.length) return { k: 'confirmed', text: 'Confirmed by ' + conf.length + (conf.length === 1 ? ' person' : ' people') };
  return { k: 'unconfirmed', text: 'Not yet confirmed by anyone else' };
};
export const venueKey = v => norm(v).replace(/\s+/g, ' ');
export const venueCard = (notes, venue) => { const by = {}; (notes || []).forEach(n => { (by[n.cat] = by[n.cat] || []).push(n); }); return { venue, groups: VENUE_CATS.filter(c => by[c]).map(c => ({ cat: c, notes: by[c] })) }; };
export const venueText = card => 'VENUE BRIEFING CARD' + (card.venue ? ' - ' + card.venue : '') + '\n' + card.groups.map(g => g.cat + ':\n' + g.notes.map(n => ' - ' + n.text + ' (' + n.by + ', ' + noteState(n).text.toLowerCase() + ')').join('\n')).join('\n');
