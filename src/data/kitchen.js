/* My kitchen: a chef's own working records. Pure rules, no screens.
   Nothing here ships a food-safety limit, a margin or a prep time. The chef enters their own from their food-safety plan,
   and until they do the app records what was read but does not judge it. */
export const norm = x => String(x == null ? '' : x).trim().toLowerCase();
import { sha256 } from '../core/sha256.js';
const DAY = 864e5;

/* ---------- temperature records ---------- */
export const ASSETS = [
  { id: 'fridge', name: 'Fridge', hint: 'Where raw and cooked food is kept cold' },
  { id: 'freezer', name: 'Freezer', hint: 'Frozen stock' },
  { id: 'coolbox', name: 'Cool box or delivery bag', hint: 'Cold food in transit' },
  { id: 'hot', name: 'Hot holding', hint: 'Food kept hot before handover' },
  { id: 'core', name: 'Cooked food (core)', hint: 'Probe reading of cooked food' },
];
export const emptyLimit = () => ({ min: '', max: '' });
const num = v => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
export const hasLimit = l => !!l && (num(l.min) != null || num(l.max) != null);
/* ok: inside the chef's own limits. out: outside them. none: no limit set yet, so nothing is judged. */
export const judge = (value, limit) => {
  const v = num(value); if (v == null) return 'bad';
  if (!hasLimit(limit)) return 'none';
  const lo = num(limit.min), hi = num(limit.max);
  return (lo != null && v < lo) || (hi != null && v > hi) ? 'out' : 'ok';
};
/* Typed temperatures: a comma decimal is accepted; blank, letters and values no probe could read are refused. */
export const TEMP_MIN = -40, TEMP_MAX = 250;
export const parseTemp = v => { const t = String(v == null ? '' : v).trim().replace(',', '.'); if (!/^-?\d+(\.\d+)?$/.test(t)) return null; const n = Number(t); return n < TEMP_MIN || n > TEMP_MAX ? null : n; };
/* Fahrenheit is converted exactly; nothing is rounded before the limit is applied, so a failing reading cannot pass. */
export const toCelsius = (v, unit) => (unit === 'F' ? (Number(v) - 32) * 5 / 9 : Number(v));
export const limitText = l => (!hasLimit(l) ? 'No limit set' : num(l.min) != null && num(l.max) != null ? `${l.min}° to ${l.max}°C` : num(l.max) != null ? `Up to ${l.max}°C` : `At least ${l.min}°C`);

/* ---------- hygiene check before a job ---------- */
export const HYGIENE = [
  { id: 'hands', t: 'Hands washed, clean apron and hair tied back' },
  { id: 'surfaces', t: 'Work surfaces and boards cleaned and sanitised' },
  { id: 'separate', t: 'Raw and ready-to-eat food kept apart' },
  { id: 'allergen', t: 'Allergen rules for this job read; separate tools ready' },
  { id: 'probe', t: 'Probe thermometer cleaned and working' },
  { id: 'cold', t: 'Fridge and cool box temperatures recorded' },
];
export const INCIDENT_KINDS = ['Temperature outside my limit', 'Allergen cross-contact risk', 'Someone unwell after eating', 'Foreign object in food', 'Equipment failure', 'Other'];

export const defKit = () => ({
  limits: Object.fromEntries(ASSETS.map(a => [a.id, emptyLimit()])),
  prepMins: '', travelMins: '', bufferMins: '', marginPct: '', probeEvery: '', probeLast: null, maxPerDay: '', maxRunDays: '', clientNotes: {},
  readings: [], checks: [], incidents: [], pantry: [], recipes: [], waste: [],
  receipts: [], lotEvents: [], lotUse: [], cooling: [], coolLimits: { s1Mins: '', s1Temp: '', s2Mins: '', s2Temp: '' }, maxReadingAgeMins: '', holdStaleHrs: '', holdsSyncedAt: null, cleandowns: [], signoffs: [], supplierMin: '', coachMargin: '', flights: [],
});
export const kitOf = (s, who) => ({ ...defKit(), ...((s.kitchen || {})[who] || {}) });

/* Records are only ever added to. A mistake is answered by a new entry that points at the old one. */
export const lastReading = (kit, asset) => kit.readings.filter(r => r.asset === asset).sort((a, b) => b.ts - a.ts)[0] || null;
export const todayChecks = (kit, now = Date.now()) => kit.checks.filter(c => new Date(c.ts).toDateString() === new Date(now).toDateString());
export const openIncidents = kit => kit.incidents.filter(i => i.status === 'open');
export const probeState = (kit, now = Date.now()) => {
  const every = num(kit.probeEvery); if (every == null || every <= 0) return { state: 'unset', text: 'Add how often you verify your probe thermometer' };
  if (!kit.probeLast) return { state: 'due', text: 'Not verified yet' };
  const left = Math.ceil((kit.probeLast + every * DAY - now) / DAY);
  return left < 0 ? { state: 'due', text: `Verification overdue by ${-left} day${left === -1 ? '' : 's'}` } : { state: 'ok', text: left === 0 ? 'Verification due today' : `Next verification in ${left} day${left === 1 ? '' : 's'}` };
};
export const attentionOf = (kit, now = Date.now()) => {
  const out = [];
  openIncidents(kit).forEach(i => out.push({ k: 'incident', text: `Open: ${i.kind}`, id: i.id }));
  ASSETS.forEach(a => { const l = lastReading(kit, a.id); if (l && l.verdict === 'out') out.push({ k: 'recheck', text: `${a.name} was outside your limit and has not been re-checked`, asset: a.id }); });
  kit.lotEvents && lotsHeld(kit).forEach(r => out.push({ k: 'lot', text: `${r.item} (lot ${r.lot}) is on hold` }));
  (kit.cooling || []).forEach(b => { const c = coolState(b, kit.coolLimits, now); if (c.state === 'late') out.push({ k: 'cool', text: `${b.item}: cooling time is up`, id: b.id }); else if (c.state === 'breach') out.push({ k: 'cool', text: `${b.item}: cooling went wrong and needs your decision`, id: b.id }); else if (c.state === 'running' && c.remaining != null && c.remaining < 15 * 60000) out.push({ k: 'cool', text: `${b.item}: under 15 minutes left for cooling stage ${c.stage}`, id: b.id }); });
  (kit.cooling || []).forEach(b => { if (b.decision || b.packed || (b.readings || []).length < 2) return; const c = coachOf(b, b.ambient, coachMargin(kit)); if (c.status === 'atrisk' || c.status === 'miss') out.push({ k: 'coach', text: `${b.item}: cooling coach says ${COACH_TEXT[c.status].toLowerCase()}`, id: b.id }); });
  const unjudged = ASSETS.filter(a => !hasLimit(kit.limits[a.id]) && kit.readings.some(r => r.asset === a.id && r.verdict === 'none'));
  if (unjudged.length) out.push({ k: 'limits', text: `Readings for ${unjudged.map(a => a.name.toLowerCase()).join(', ')} are not being judged: add your limits in My numbers` });
  if (probeState(kit, now).state === 'due') out.push({ k: 'probe', text: 'Probe thermometer verification is due' });
  return out;
};

/* ---------- pantry ---------- */
export const pantryState = (it, now = Date.now()) => {
  if (it.useBy) { const d = (new Date(it.useBy + 'T23:59:59').getTime() - now) / DAY; if (d < 0) return 'expired'; if (d <= 3) return 'soon'; }
  if (!(Number(it.qty) > 0)) return 'out';
  const re = num(it.reorder); if (re != null && Number(it.qty) <= re) return 'low';
  return 'ok';
};
export const PANTRY_TEXT = { ok: 'In stock', low: 'Below reorder point', out: 'Out of stock', soon: 'Use within 3 days', expired: 'Out of date' };
const have = (pantry, name, now) => pantry.find(p => (norm(p.name) === norm(name) || norm(p.name).includes(norm(name)) || norm(name).includes(norm(p.name))) && !['out', 'expired'].includes(pantryState(p, now)));
/* What to buy: ingredients your upcoming jobs need that you do not hold, plus anything below its reorder point or out of date.
   Quantities for jobs are not known to the app, so the list says what, not how much. */
export const shoppingList = (pantry, jobs, now = Date.now(), recipes = []) => {
  const out = [], seen = new Set(); const add = (name, why, supplier, amount) => { const k = norm(name); if (!k || seen.has(k)) return; seen.add(k); out.push({ name, why, supplier: supplier || '', amount: amount || '' }); };
  const live = recipes.filter(r => !r.archived);
  jobs.forEach(j => {
    const used = new Set();
    /* A dish that matches one of the chef's recipes brings its own amounts, scaled to the portions on the job. */
    (j.dishes || []).forEach(d => { const r = live.find(x => norm(x.name) === norm(d)); if (!r || !(Number(r.yield) > 0)) return; const f = (Number(j.portions) || Number(r.yield)) / Number(r.yield);
      r.lines.forEach(l => { used.add(norm(l.name)); const need = Math.round(Number(l.qty) * f * 100) / 100, p = pantry.find(x => (norm(x.name) === norm(l.name)) && !['out', 'expired'].includes(pantryState(x, now)));
        if (p && norm(p.unit) === norm(l.unit) && Number(p.qty) >= need) return;
        const short = p && norm(p.unit) === norm(l.unit) ? Math.round((need - Number(p.qty)) * 100) / 100 : need;
        add(l.name, `For ${j.label}: ${d}`, '', `${short} ${l.unit}${p && norm(p.unit) === norm(l.unit) ? ' more' : ''}`); }); });
    (j.ingredients || []).forEach(n => { if (!used.has(norm(n)) && !have(pantry, n, now)) add(n, `For ${j.label}`); });
    if (!(j.ingredients || []).length) (j.dishes || []).forEach(d => { if (!live.some(r => norm(r.name) === norm(d))) add(d + ' (ingredients not listed yet)', `For ${j.label}`); });
  });
  pantry.forEach(p => { const st = pantryState(p, now); if (['low', 'out', 'expired'].includes(st)) add(p.name, st === 'expired' ? 'Out of date, replace' : st === 'out' ? 'Out of stock' : 'Below reorder point', p.supplier); });
  return out;
};

/* ---------- recipes ---------- */
export const lineCost = l => Math.round((Number(l.qty) || 0) * (Number(l.unitCost) || 0));
export const recipeCost = r => r.lines.reduce((t, l) => t + lineCost(l), 0);
export const costPer = r => (Number(r.yield) > 0 ? Math.round(recipeCost(r) / Number(r.yield)) : 0);
export const recipeAllergens = r => [...new Set(r.lines.flatMap(l => l.allergens || []))].sort();
/* The fee that still leaves the margin the chef asked for. Blank margin means no suggestion. */
export const minFee = (cost, marginPct) => { const m = num(marginPct); if (m == null || m < 0 || m >= 100) return null; return Math.ceil(cost / (1 - m / 100)); };
export const sameBody = (a, b) => JSON.stringify([a.lines.map(l => [norm(l.name), l.qty, l.unit, l.unitCost, [...(l.allergens || [])].sort()]), a.method || '', a.yield]) === JSON.stringify([b.lines.map(l => [norm(l.name), l.qty, l.unit, l.unitCost, [...(l.allergens || [])].sort()]), b.method || '', b.yield]);
/* Dishes on a job that match a recipe by name, so the quote screen can show the chef's own cost. */
export const costForJob = (recipes, dishes, portions) => {
  const rows = (dishes || []).map(d => { const r = recipes.find(x => !x.archived && norm(x.name) === norm(d)); return r ? { dish: d, recipe: r, per: costPer(r) } : { dish: d, recipe: null, per: 0 }; });
  const known = rows.filter(r => r.recipe);
  return { rows, matched: known.length, total: known.length ? known.reduce((t, r) => t + r.per, 0) * (Number(portions) || 1) : 0, complete: known.length === rows.length && rows.length > 0 };
};

/* ---------- waste ---------- */
export const WASTE_REASONS = ['Spoiled or out of date', 'Cooked too much', 'Customer rejected it', 'Trim and prep loss', 'Dropped or spilled', 'Other'];
export const wasteStats = (waste, now = Date.now(), days = 30) => {
  const list = waste.filter(w => w.ts >= now - days * DAY), total = list.reduce((t, w) => t + (Number(w.value) || 0), 0), by = {};
  list.forEach(w => { by[w.reason] = (by[w.reason] || 0) + (Number(w.value) || 0); });
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  return { count: list.length, total, by, top: top ? { reason: top[0], value: top[1] } : null };
};

/* ---------- day plan ---------- */
/* Each job becomes a window. On-site: arrive at the time for the hours booked. Online: ready by the time, after the prep minutes the chef entered. */
export const windowOf = (j, kit) => {
  const prep = num(kit.prepMins) || 0, end = j.mode === 'online' ? j.ts : j.ts + (Number(j.hours) || 0) * 36e5;
  return { start: j.mode === 'online' ? j.ts - prep * 60000 : j.ts, end };
};
export const planDay = (jobs, kit, day, now = Date.now()) => {
  const list = jobs.filter(j => new Date(j.ts).toDateString() === new Date(day).toDateString()).sort((a, b) => a.ts - b.ts).map(j => ({ ...j, win: windowOf(j, kit) }));
  const travel = (num(kit.travelMins) || 0) * 60000, clashes = [];
  for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) {
    const a = list[i], b = list[k], gap = (a.mode === 'online' && b.mode === 'online' ? 0 : travel);
    if (b.win.start < a.win.end + gap && a.win.start < b.win.end + gap) clashes.push({ a: a.id, b: b.id, text: gap && b.win.start >= a.win.end ? `${a.label} and ${b.label} leave less than your ${kit.travelMins} minutes of travel between them.` : `${a.label} and ${b.label} overlap.` });
  }
  const risks = list.flatMap(j => { const h = (j.ts - now) / 36e5; if (h < 0) return []; const r = []; if (j.status === 'accepted' && h <= 24) r.push({ id: j.id, text: `${j.label}: ingredient list not sent, ${Math.max(1, Math.round(h))} hour${Math.round(h) === 1 ? '' : 's'} to go.` }); if (j.status === 'ing_sub' && h <= 12) r.push({ id: j.id, text: `${j.label}: waiting for the customer to approve ingredients.` }); return r; });
  return { jobs: list, clashes, risks, portions: list.reduce((t, j) => t + (Number(j.portions) || 0), 0) };
};

/* ---------- tamper evidence ---------- */
/* Each reading and check carries a hash of its own fixed fields and the one before it. Changing or removing an old entry breaks the chain.
   This shows the chef, or anyone they show the records to, that the list is unchanged since it was written on this device. It is not a server seal. */
export const rowHash = (r, prev) => (r.v === 2
  ? sha256([prev || '', r.id, r.ts, r.asset || '', r.value == null ? '' : r.value, r.verdict || '', r.note || '', r.clear == null ? '' : r.clear, JSON.stringify(r.answers || {}), JSON.stringify(r.notes || {}), r.by || '', r.src || '', r.unit || '', r.job || '', r.entered == null ? '' : r.entered].join('|'))
  : sha256([prev || '', r.id, r.ts, r.asset || '', r.value == null ? '' : r.value, r.verdict || '', r.note || '', r.clear == null ? '' : r.clear, JSON.stringify(r.answers || {}), JSON.stringify(r.notes || {})].join('|')));
/* Id of the oldest entry whose own fingerprint or link to the one before no longer matches, or null if the chain is intact. */
export const firstBroken = list => { const asc = [...list].reverse(); let prev = null; for (const r of asc) { if (!r.hash) { prev = null; continue; } if ((prev !== null && r.prev !== prev) || r.hash !== rowHash(r, r.prev)) return r.id; prev = r.hash; } return null; };
export const chainOk = list => firstBroken(list) === null;

/* ---------- scaling and units ---------- */
export const scaleLines = (r, portions) => { const f = Number(portions) / Number(r.yield || 1); return r.lines.map(l => ({ ...l, qty: Math.round(Number(l.qty) * f * 100) / 100, cost: Math.round(lineCost(l) * f) })); };
const CONV = { g: ['oz', 1 / 28.3495], kg: ['lb', 2.20462], ml: ['cup', 1 / 240], l: ['cup', 4.16667], oz: ['g', 28.3495], lb: ['kg', 0.453592], cup: ['ml', 240] };
export const convertUnit = (qty, unit) => { const c = CONV[norm(unit)]; return c ? { qty: Math.round(Number(qty) * c[1] * 100) / 100, unit: c[0] } : null; };
export const toF = c => Math.round((Number(c) * 9 / 5 + 32) * 10) / 10;
export const toC = f => Math.round(((Number(f) - 32) * 5 / 9) * 10) / 10;
/* When to leave for an on-site job: the start time less the chef's own travel minutes. Blank travel time gives nothing. */
export const leaveBy = (j, kit) => (j.mode === 'online' || !(Number(kit.travelMins) > 0) ? null : j.ts - (Number(kit.travelMins) + (Number(kit.bufferMins) || 0)) * 60000);

/* ---------- workload ---------- */
/* Only the chef's own limits are used. Blank means no check. These are prompts to look at the calendar, not rules. */
export const loadWarnings = (jobs, kit, now = Date.now(), ahead = 14) => {
  const out = [], per = Number(kit.maxPerDay) > 0 ? Number(kit.maxPerDay) : null, run = Number(kit.maxRunDays) > 0 ? Number(kit.maxRunDays) : null;
  if (!per && !run) return out;
  const days = {}; jobs.filter(j => j.ts >= now - DAY && j.ts <= now + ahead * DAY).forEach(j => { const d = new Date(j.ts); d.setHours(0, 0, 0, 0); (days[d.getTime()] = days[d.getTime()] || []).push(j); });
  const keys = Object.keys(days).map(Number).sort((a, b) => a - b);
  if (per) keys.forEach(k => { if (days[k].length > per) out.push({ day: k, text: `${new Date(k).toDateString().slice(0, 10)}: ${days[k].length} jobs, above your limit of ${per} a day.` }); });
  if (run) { let streak = 0, prev = null; keys.forEach(k => { streak = prev != null && k - prev === DAY ? streak + 1 : 1; prev = k; if (streak === run + 1) out.push({ day: k, text: `Working ${streak} days in a row by ${new Date(k).toDateString().slice(0, 10)}, above your limit of ${run}. Consider blocking a rest day.` }); }); }
  return out;
};

/* Fingerprint of the chain heads, for sealing with the server. Same records give the same fingerprint. */
export const headHash = kit => sha256(['kitchen', (kit.readings[0] && kit.readings[0].hash) || '', (kit.checks[0] && kit.checks[0].hash) || '', kit.readings.length, kit.checks.length].join('|'));
export const headCount = kit => kit.readings.length + kit.checks.length;

/* ---------- receiving, lots and supplier scorecards ---------- */
export const RECEIVE_REASONS = ['Too warm', 'Label missing', 'Damaged or leaking', 'Wrong item', 'Out of date', 'Short quantity', 'Other'];
export const lotState = (kit, rid) => { const last = kit.lotEvents.find(e => e.receipt === rid && e.action !== 'blocked'); /* newest first, so same-millisecond entries keep their order */ return !last ? 'ok' : last.action === 'quarantine' ? 'held' : last.action === 'release' ? 'released' : 'discarded'; };
export const lotsHeld = kit => kit.receipts.filter(r => lotState(kit, r.id) === 'held');
export const genLot = (item, ts) => 'GEN-' + sha256(norm(item) + '|' + ts).slice(0, 6).toUpperCase();
/* Scores need enough deliveries to mean anything: under five is shown as low confidence. A backup is suggested only against a floor the chef sets. */
export const scorecards = (kit, now = Date.now(), days = 90) => {
  const by = {}; kit.receipts.filter(r => r.ts >= now - days * DAY).forEach(r => { (by[r.supplier || 'Unnamed supplier'] = by[r.supplier || 'Unnamed supplier'] || []).push(r); });
  const floor = num(kit.supplierMin);
  return Object.entries(by).map(([name, list]) => { const n = list.length, ok = list.filter(r => r.accepted).length, temps = list.filter(r => r.temp != null && r.temp !== ''), late = list.filter(r => r.onTime === false).length, nolabel = list.filter(r => r.labelOk === false || r.lotGenerated).length;
    const score = Math.round(ok / n * 100); return { name, n, accepted: ok, rejected: n - ok, late, nolabel, avgTemp: temps.length ? Math.round(temps.reduce((t, r) => t + Number(r.temp), 0) / temps.length * 10) / 10 : null, score, low: n < 5, backup: floor != null && n >= 5 && score < floor }; }).sort((a, b) => a.score - b.score);
};
/* Where a lot may have gone: jobs on or after the day it arrived that list the item, or whose recipe uses it. Estimated from names, so it says so. */
export const whereUsed = (kit, rec, jobs) => {
  const nm = norm(rec.item), out = [];
  jobs.filter(j => j.ts >= new Date(rec.ts).setHours(0, 0, 0, 0)).forEach(j => {
    const viaList = (j.ingredients || []).some(i => norm(i).includes(nm) || nm.includes(norm(i)));
    const viaRecipe = (j.dishes || []).some(d => { const r = kit.recipes.find(x => norm(x.name) === norm(d)); return r && r.lines.some(l => norm(l.name).includes(nm) || nm.includes(norm(l.name))); });
    if (viaList || viaRecipe) out.push({ id: j.id, label: j.label, ts: j.ts, basis: viaList ? 'ingredient list' : 'recipe' });
  });
  const rec2 = (kit.lotUse || []).filter(u => u.receipt === rec.id);
  const exact = rec2.map(u => { const j = jobs.find(x => x.id === u.job); return { id: u.job, label: j ? j.label : u.job, ts: j ? j.ts : u.ts, basis: 'you recorded using it', exact: true }; });
  const ids = new Set(exact.map(e => e.id)), est = out.filter(o => !ids.has(o.id));
  return { jobs: [...exact, ...est], exact: exact.length, lowConfidence: !!rec.lotGenerated, note: exact.length ? 'Jobs marked "you recorded using it" are exact. Others are estimated from ingredient names and recipes.' : 'Estimated from ingredient names and recipes. Record the job when you use stock to make this exact.' };
};

/* ---------- cross-contact planner ---------- */
/* Orders a job's dishes so allergen-free ones are prepared first on clean surfaces. A dish with no recipe has unknown allergens and is treated as containing. */
export const crossContact = (job, protectedNames, recipes, cleandowns, now = Date.now()) => {
  const prot = (protectedNames || []).map(norm); if (!prot.length) return null;
  const rows = (job.dishes || []).map(d => { const r = recipes.find(x => !x.archived && norm(x.name) === norm(d)); if (!r) return { dish: d, kind: 'unknown', hits: [] }; const hits = recipeAllergens(r).filter(a => prot.includes(norm(a))); return { dish: d, kind: hits.length ? 'contains' : 'free', hits }; });
  const free = rows.filter(r => r.kind === 'free'), rest = rows.filter(r => r.kind !== 'free');
  const mine = cleandowns.filter(c => c.job === job.id).sort((a, b) => b.ts - a.ts), last = mine[0] || null;
  const cleared = !!last && last.result === 'pass';
  return { free, rest, last, cleared, blocked: free.length > 0 && !cleared, needsClean: rest.length > 0 && free.length > 0, unknown: rows.filter(r => r.kind === 'unknown').length, steps: [
    ...(free.length ? [{ t: 'Clean and sanitise the surfaces, boards and tools you will use for allergen-free dishes, then record the check.', gate: true }] : []),
    ...free.map(r => ({ t: `Prepare ${r.dish} (no ${prot.length > 1 ? 'protected allergen' : protectedNames[0].toLowerCase()} in your recipe)` })),
    ...(rest.length && free.length ? [{ t: 'Finish and cover allergen-free dishes, label them, and keep them apart before starting the rest.' }] : []),
    ...rest.map(r => ({ t: r.kind === 'unknown' ? `${r.dish}: no recipe saved, allergens unknown. Treat as containing until you add the recipe.` : `${r.dish}: contains ${r.hits.join(', ')}. Serve only on a separate, labelled line.`, warn: true })),
  ] };
};

/* ---------- event safety passport ---------- */
/* What the customer may see: counts and sign-off, never staff names or guest health details. Built only from this chef's own records for the job and day. */
export const passportFor = (kit, job, protectedNames, now = Date.now()) => {
  const day = d => new Date(d).toDateString(), same = ts => day(ts) === day(job.ts);
  const rd = kit.readings.filter(r => (r.job && r.job === job.id) || (!r.job && same(r.ts))), ck = kit.checks.filter(c => (c.job && c.job === job.id) || (!c.job && same(c.ts))), inc = kit.incidents.filter(i => (i.job && i.job === job.id) || (!i.job && same(i.ts))), cd = kit.cleandowns.filter(c => c.job === job.id);
  const out = rd.filter(r => r.verdict === 'out'), notJudged = rd.filter(r => r.verdict === 'none');
  const body = { job: job.id, label: job.label, when: job.ts, allergens: (protectedNames || []).slice().sort(), readings: rd.length, readingsOutside: out.length, readingsNotJudged: notJudged.length, checks: ck.length, checksAllClear: ck.filter(c => c.clear).length, cleandowns: cd.length, cleandownPassed: cd.some(c => c.result === 'pass'), incidents: inc.length, incidentsOpen: inc.filter(i => i.status === 'open').length };
  const issues = []; if (!rd.length) issues.push('No temperature readings for this event'); if (!ck.length) issues.push('No hygiene check for this event'); if (body.allergens.length && !body.cleandownPassed) issues.push('Allergen rules apply but no passed clean-down is recorded'); if (body.incidentsOpen) issues.push('An incident is still open'); if (out.some(r => !r.note)) issues.push('A reading outside the limit has no action recorded');
  return { body, issues, ref: sha256(JSON.stringify(body)) };
};
/* The day, in order: every record this chef made on the job's day, for debriefs and for showing what happened. */
export const replayFor = (kit, job) => {
  const day = new Date(job.ts).toDateString(), ev = [];
  const add = (ts, kind, text, bad) => { if (new Date(ts).toDateString() === day) ev.push({ ts, kind, text, bad: !!bad }); };
  kit.readings.forEach(r => { const a = ASSETS.find(x => x.id === r.asset); add(r.ts, 'Temperature', `${a ? a.name : r.asset} ${r.value}°C${r.verdict === 'out' ? ' (outside limit)' : ''}${r.note ? ': ' + r.note : ''}`, r.verdict === 'out'); });
  kit.checks.forEach(c => add(c.ts, 'Hygiene check', c.clear ? 'All clear' : 'Some actions noted', !c.clear));
  kit.cleandowns.forEach(c => add(c.ts, 'Clean-down', `${c.result === 'pass' ? 'Passed' : 'Failed'}${c.method ? ' (' + c.method + ')' : ''}`, c.result !== 'pass'));
  kit.incidents.forEach(i => add(i.ts, 'Incident', `${i.kind}: ${i.what}`, true));
  kit.waste.forEach(w => add(w.ts, 'Waste', `${w.item} ${w.qty || ''} (${w.reason})`));
  kit.receipts.forEach(r => add(r.ts, 'Received', `${r.item}${r.accepted ? '' : ' (rejected)'}`, !r.accepted));
  return ev.sort((a, b) => a.ts - b.ts);
};

/* ---------- inspection pack ---------- */
export const readinessFor = (kit, now = Date.now()) => {
  const out = [], d30 = now - 30 * DAY;
  ASSETS.forEach(a => { if (kit.readings.some(r => r.asset === a.id && r.ts >= d30) && !hasLimit(kit.limits[a.id])) out.push({ k: 'limit', text: `${a.name} has readings but no limit set, so none were judged` }); });
  if (probeState(kit, now).state === 'due') out.push({ k: 'probe', text: 'Probe thermometer verification is due' });
  if (probeState(kit, now).state === 'unset') out.push({ k: 'probe', text: 'No probe verification schedule set' });
  openIncidents(kit).forEach(i => out.push({ k: 'incident', text: `Open incident: ${i.kind}` }));
  ASSETS.forEach(a => { const l = lastReading(kit, a.id); if (l && l.verdict === 'out') out.push({ k: 'recheck', text: `${a.name}: last reading was outside the limit and has not been re-checked` }); });
  lotsHeld(kit).forEach(r => out.push({ k: 'lot', text: `${r.item} (lot ${r.lot}) is on hold` }));
  kit.pantry.filter(p => pantryState(p, now) === 'expired').forEach(p => out.push({ k: 'date', text: `${p.name} is out of date and still in the pantry` }));
  const broken = firstBroken(kit.readings) || firstBroken(kit.checks); if (broken) out.push({ k: 'chain', text: `Record ${broken} no longer matches how it was written` });
  if (!kit.checks.some(c => c.ts >= d30)) out.push({ k: 'check', text: 'No hygiene check in the last 30 days' });
  return out;
};
export const packText = (kit, name, from, to, now = Date.now()) => {
  const inR = ts => ts >= from && ts <= to, f = ts => new Date(ts).toISOString().replace('T', ' ').slice(0, 16);
  const L = [`FoodVerse records pack: ${name}`, `Period: ${f(from)} to ${f(to)} (UTC). Created ${f(now)}.`, 'These are the maker\'s own records, written on their device. Limits are the maker\'s own from their food-safety plan; FoodVerse does not set them.', ''];
  L.push('READINESS ISSUES'); const iss = readinessFor(kit, now); L.push(...(iss.length ? iss.map(i => '- ' + i.text) : ['- None found']), '');
  L.push('LIMITS IN FORCE'); ASSETS.forEach(a => L.push(`- ${a.name}: ${limitText(kit.limits[a.id])}`)); L.push(`- Probe verification every: ${kit.probeEvery || 'not set'} days; last ${kit.probeLast ? f(kit.probeLast) : 'never'}`, '');
  L.push('TEMPERATURE READINGS'); kit.readings.filter(r => inR(r.ts)).sort((a, b) => a.ts - b.ts).forEach(r => L.push(`${f(r.ts)} | ${(ASSETS.find(a => a.id === r.asset) || {}).name || r.asset} | ${r.value}C | ${r.verdict === 'none' ? 'not judged' : r.verdict} | ${r.note || ''}${r.amends ? ' | corrects ' + r.amends : ''}`)); L.push('');
  L.push('HYGIENE CHECKS'); kit.checks.filter(c => inR(c.ts)).sort((a, b) => a.ts - b.ts).forEach(c => L.push(`${f(c.ts)} | ${c.clear ? 'all clear' : 'actions: ' + HYGIENE.filter(h => c.answers[h.id] === false).map(h => h.t + ' -> ' + (c.notes[h.id] || '')).join('; ')}`)); L.push('');
  L.push('CLEAN-DOWNS'); kit.cleandowns.filter(c => inR(c.ts)).sort((a, b) => a.ts - b.ts).forEach(c => L.push(`${f(c.ts)} | ${c.result} | ${c.method || ''} | job ${c.job}`)); L.push('');
  L.push('INCIDENTS'); kit.incidents.filter(i => inR(i.ts)).forEach(i => L.push(`${f(i.ts)} | ${i.kind} | ${i.status} | ${i.what} | actions: ${i.actions.map(a => a.text).join('; ') || 'none'}`)); L.push('');
  L.push('DELIVERIES RECEIVED'); kit.receipts.filter(r => inR(r.ts)).sort((a, b) => a.ts - b.ts).forEach(r => L.push(`${f(r.ts)} | ${r.item} | ${r.supplier || 'unnamed'} | lot ${r.lot}${r.lotGenerated ? ' (generated, lower confidence)' : ''} | ${r.accepted ? 'accepted' : 'rejected: ' + r.reason} | ${lotState(kit, r.id)}`)); L.push('');
  const body = L.join('\n'); return body + '\n\nINTEGRITY REFERENCE (SHA-256 of everything above this line): ' + sha256(body) + '\nRecord chains: readings ' + (chainOk(kit.readings) ? 'intact' : 'BROKEN') + ', checks ' + (chainOk(kit.checks) ? 'intact' : 'BROKEN') + '\n';
};
export const verifyPack = text => { const i = text.lastIndexOf('\n\nINTEGRITY REFERENCE'); if (i < 0) return false; const m = text.slice(i).match(/: ([0-9a-f]{64})/); return !!m && sha256(text.slice(0, i)) === m[1]; };

/* ---------- near-miss pattern ---------- */
export const incidentPattern = (kit, now = Date.now(), days = 90) => { const by = {}; kit.incidents.filter(i => i.ts >= now - days * DAY).forEach(i => { by[i.kind] = (by[i.kind] || 0) + 1; }); const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; return top && top[1] >= 2 ? { kind: top[0], n: top[1] } : null; };

/* ---------- cooling clock ---------- */
/* Times come from the chef's own plan and are blank until entered. Deadlines are worked out from saved timestamps, so closing the app or changing device never resets them. */
const mins = v => (v === '' || v == null || isNaN(Number(v)) || Number(v) <= 0 ? null : Number(v));
export const coolDeadline = (b, stage) => { const L = b.limits || {}; if (stage === 1) { const m = mins(L.s1Mins); return m == null ? null : b.start + m * 60000; } const m = mins(L.s2Mins); return m == null || !b.s1 ? null : b.s1.ts + m * 60000; };
export const coolJudge = (b, stage, ts, temp) => { const L = b.limits || {}, d = coolDeadline(b, stage), t = num(stage === 1 ? L.s1Temp : L.s2Temp); return { late: d != null && ts > d, out: t != null && Number(temp) > t, judged: d != null || t != null }; };
export const coolState = (b, lim, now = Date.now()) => {
  const stage = !b.s1 ? 1 : !b.s2 ? 2 : 3, bad = [b.s1, b.s2].some(x => x && (x.late || x.out));
  if (b.packed) return { state: 'packed', stage, bad };
  if (b.decision) return { state: b.decision.action === 'discard' ? 'discarded' : 'accepted', stage, bad };
  if (bad) return { state: 'breach', stage, bad };
  if (stage === 3) return { state: 'done', stage, bad };
  const d = coolDeadline(b, stage); if (d == null) return { state: 'running', stage, remaining: null, bad };
  return now > d ? { state: 'late', stage, remaining: d - now, deadline: d, bad } : { state: 'running', stage, remaining: d - now, deadline: d, bad };
};
export const canPack = (b, now = Date.now()) => { const c = coolState(b, null, now); return c.state === 'done' || c.state === 'accepted'; };
export const fmtLeft = ms => { const a = Math.abs(ms), h = Math.floor(a / 3600000), m = Math.floor(a % 3600000 / 60000); return (ms < 0 ? '-' : '') + (h ? h + 'h ' : '') + m + 'm'; };

/* ---------- hold list across devices ---------- */
/* Events are merged by id. If two devices disagree, a hold wins over a release made at the same moment, so the safer answer is kept until someone decides. */
export const mergeLotEvents = (mine, theirs) => {
  const by = new Map(); [...mine, ...theirs].forEach(e => { if (!by.has(e.id)) by.set(e.id, e); });
  const rank = a => (a === 'quarantine' ? 0 : a === 'blocked' ? 1 : 2);
  return [...by.values()].sort((a, b) => b.ts - a.ts || rank(a.action) - rank(b.action));
};
export const holdsStale = (kit, now = Date.now()) => { const h = num(kit.holdStaleHrs) == null ? 12 : num(kit.holdStaleHrs); return !!kit.holdsSyncedAt && now - kit.holdsSyncedAt > h * 3600000 ? { hours: Math.floor((now - kit.holdsSyncedAt) / 3600000) } : null; };

/* ---------- cooling coach ---------- */
/* An estimate only. It never replaces the cooling clock, a real reading or your limit, and it gives nothing when the readings cannot support one.
   Readings are {t: seconds since the batch started, v: °C}. The target and the time limit are the chef's own for the current stage; blank means no estimate.
   Based on the last two readings and the surrounding temperature (Newton's law of cooling). Validate against real cooling data before relying on it. */
export const COACH_MARGIN_DEF = 30;
export const coachMargin = kit => (num(kit && kit.coachMargin) != null && Number(kit.coachMargin) >= 0 ? Number(kit.coachMargin) : COACH_MARGIN_DEF);
export const coachOf = (b, ambient, marginMins = COACH_MARGIN_DEF) => {
  const stage = !b.s1 ? 1 : !b.s2 ? 2 : 3; if (stage === 3) return { err: 'Both cooling stages are already logged.' };
  const L = b.limits || {}, target = num(stage === 1 ? L.s1Temp : L.s2Temp), dl = coolDeadline(b, stage);
  if (target == null || dl == null) return { err: `Set your stage ${stage} time and temperature in My numbers first. The coach only works against your own limit.` };
  const rs = [...(b.readings || [])].filter(r => Number.isFinite(r.t) && Number.isFinite(r.v)).sort((x, y) => x.t - y.t);
  if (rs.length < 2) return { err: 'Add at least two readings to see an estimate.' };
  const T = num(ambient); if (T == null) return { err: 'Enter the surrounding temperature.' };
  const a = rs[rs.length - 2], c = rs[rs.length - 1];
  if (c.v <= target) return { done: true, target, stage };
  if (c.t <= a.t) return { err: 'The last two readings are at the same time, so no estimate is possible.' };
  if (!(a.v > c.v)) return { err: 'The readings are not falling, so no estimate is possible.' };
  if (T >= target) return { err: `The surroundings (${T} °C) are not cooler than your target (${target} °C), so the batch cannot reach it by itself.` };
  if (c.v <= T || a.v <= T) return { err: 'A reading is at or below the surrounding temperature, so the readings cannot be used for an estimate.' };
  const k = Math.log((a.v - T) / (c.v - T)) / (c.t - a.t), tt = c.t + Math.log((c.v - T) / (target - T)) / k;
  if (!Number.isFinite(tt)) return { err: 'The readings cannot be used for an estimate.' };
  const limitSec = (dl - b.start) / 1000, margin = limitSec - tt, warn = marginMins * 60;
  return { stage, target, tt, margin, limitSec, status: margin > warn ? 'ontrack' : margin > 0 ? 'atrisk' : 'miss' };
};
export const COACH_TEXT = { ontrack: 'On track', atrisk: 'At risk', miss: 'Predicted to miss the limit' };
export const COACH_OPTIONS = 'Options to consider: split the batch into shallow pans, use an ice bath, stir to release heat, or move it to a blast chiller. The chef decides.';

/* ---------- flight recorder ---------- */
/* Protects the entries around an incident as one record with a reference. Each entry is chained to the one before; any later change breaks verification. */
const tsOf = x => (x.ts != null ? x.ts : x.start != null ? x.start : x.at != null ? x.at : 0);
const brief = (kind, x) => ({ readings: `${x.asset || 'reading'} ${x.value}${x.unit ? ' °' + x.unit : ' °C'}${x.verdict && x.verdict !== 'none' ? ' (' + x.verdict + ')' : ''}`, checks: 'Hygiene check', incident: `Incident: ${x.kind || ''} ${x.what || ''}`.trim(), cooling: `Cooling: ${x.item || ''}`, lot: `Delivery ${x.item || x.action || ''}`, cleandown: 'Clean-down', signoff: 'Sign-off' }[kind] || kind);
export const flightPool = kit => [
  ...kit.readings.map(x => ['readings', x]), ...kit.checks.map(x => ['checks', x]), ...kit.incidents.map(x => ['incident', x]), ...(kit.cooling || []).map(x => ['cooling', x]),
  ...(kit.lotEvents || []).map(x => ['lot', x]), ...(kit.cleandowns || []).map(x => ['cleandown', x]), ...(kit.signoffs || []).map(x => ['signoff', x]),
].map(([kind, x]) => ({ kind, id: x.id, ts: tsOf(x), src: JSON.parse(JSON.stringify(x)) })).sort((a, b) => a.ts - b.ts || String(a.id).localeCompare(String(b.id)));
const eh = (prev, e) => sha256([prev, e.kind, e.id, e.ts, JSON.stringify(e.src)].join('|'));
export const flightBuild = (kit, incidentId, n, ref, who, ts) => {
  const pool = flightPool(kit), i = pool.findIndex(e => e.kind === 'incident' && e.id === incidentId); if (i < 0) return null;
  const w = Math.max(0, Math.min(25, Math.round(Number(n) || 0))), slice = pool.slice(Math.max(0, i - w), i + w + 1);
  let prev = sha256('flight|' + ref + '|' + incidentId); const entries = slice.map(e => { const h = eh(prev, e); prev = h; return { ...e, summary: brief(e.kind, e.src), hash: h, incident: e.id === incidentId }; });
  return { ref, incident: incidentId, window: w, by: who, ts, entries, head: prev };
};
export const flightBroken = rec => { let prev = sha256('flight|' + rec.ref + '|' + rec.incident); for (const e of rec.entries) { const h = eh(prev, e); if (h !== e.hash) return e.id; prev = h; } return prev === rec.head ? null : 'head'; };
export const flightOk = rec => flightBroken(rec) === null;

/* ---------- deletion-proof register ---------- */
/* Each protected record also adds an anchor to a chain: anchor n holds the hash of anchor n-1. The chain is copied to the FoodVerse server, which never deletes from it.
   If a whole record is deleted on the device, the server still holds its anchor, and the check says so. */
export const anchorChain = (prev, ref, head, ts) => sha256(['anchor', prev || '', ref, head, ts].join('|'));
export const anchorNext = (anchors, rec) => { const prev = anchors.length ? anchors[anchors.length - 1].chain : ''; return { ref: rec.ref, head: rec.head, ts: rec.ts, prev, chain: anchorChain(prev, rec.ref, rec.head, rec.ts) }; };
export const anchorsBroken = anchors => { let prev = ''; for (const a of anchors) { if (a.prev !== prev || a.chain !== anchorChain(prev, a.ref, a.head, a.ts)) return a.ref; prev = a.chain; } return null; };
/* Compare the device's records with the register. server = the register's anchors (or null when it could not be reached). */
export const registerReport = (kit, server) => {
  const flights = kit.flights || [], local = kit.anchors || [], src = server || local, byRef = r => flights.find(f => f.ref === r);
  const deleted = src.filter(a => !byRef(a.ref)).map(a => a.ref), changed = src.filter(a => byRef(a.ref) && byRef(a.ref).head !== a.head).map(a => a.ref);
  const unregistered = server ? flights.filter(f => !server.some(a => a.ref === f.ref)).map(f => f.ref) : [], chainBroken = anchorsBroken(src), localMissing = server ? server.filter(a => !local.some(l => l.ref === a.ref)).map(a => a.ref) : [];
  return { mode: server ? 'register' : 'device', ok: !deleted.length && !changed.length && !chainBroken, deleted, changed, unregistered, chainBroken, localMissing, count: src.length };
};

/* ---------- cooling coach validation ---------- */
/* Replays the coach on your own finished batches: at each reading it asks what the coach would have said, then compares with what really happened.
   Nothing here makes the coach safe to rely on. It shows, from your own data, how far off it has been. */
export const COACH_PILOT = { batches: 10, predictions: 30, maeMins: 15 };
export const coachReplay = (kit, marginMins = coachMargin(kit)) => {
  const rows = [];
  (kit.cooling || []).forEach(b => {
    [1, 2].forEach(stage => {
      const done = stage === 1 ? b.s1 : b.s2; if (!done || !Number.isFinite(done.ts)) return; if (stage === 2 && !b.s1) return;
      const actual = (done.ts - b.start) / 1000, dl = coolDeadline(b, stage); if (dl == null || !(actual > 0)) return;
      const rs = (b.readings || []).filter(r => Number.isFinite(r.t) && Number.isFinite(r.v) && r.t < actual && (stage === 1 || r.t >= (b.s1.ts - b.start) / 1000)).sort((x, y) => x.t - y.t);
      for (let i = 1; i < rs.length; i++) {
        const c = coachOf({ ...b, s1: stage === 1 ? null : b.s1, s2: null, readings: rs.slice(0, i + 1) }, b.ambient, marginMins); if (!c.status) continue;
        const missed = done.ts > dl; rows.push({ batch: b.id, item: b.item, stage, atMin: Math.round(rs[i].t / 60), predMin: Math.round(c.tt / 60), actualMin: Math.round(actual / 60), errMin: Math.round((c.tt - actual) / 60), said: c.status, missed, flagged: c.status !== 'ontrack' });
      }
    });
  });
  return rows;
};
export const coachValidation = (kit, marginMins) => {
  const rows = coachReplay(kit, marginMins), batches = new Set(rows.map(r => r.batch + ':' + r.stage)).size, n = rows.length;
  const mae = n ? rows.reduce((t, r) => t + Math.abs(r.errMin), 0) / n : null, bias = n ? rows.reduce((t, r) => t + r.errMin, 0) / n : null, worst = n ? rows.reduce((m, r) => (Math.abs(r.errMin) > Math.abs(m.errMin) ? r : m), rows[0]) : null;
  const missBatches = new Set(rows.filter(r => r.missed).map(r => r.batch + ':' + r.stage)), seenMiss = new Set(rows.filter(r => r.missed && r.flagged).map(r => r.batch + ':' + r.stage));
  const quiet = [...missBatches].filter(k => !seenMiss.has(k)).length, falseAlarms = rows.filter(r => r.flagged && !r.missed).length;
  const enough = batches >= COACH_PILOT.batches && n >= COACH_PILOT.predictions, accurate = mae != null && mae <= COACH_PILOT.maeMins && quiet === 0;
  const state = !enough ? 'unvalidated' : accurate ? 'passed' : 'failed';
  const text = { unvalidated: `Not validated: ${batches} of ${COACH_PILOT.batches} finished batches so far. Treat every estimate as a guess.`, passed: `Passed the pilot test on your own data (${batches} batches, average error ${Math.round(mae)} min, no missed batch went unflagged). This still does not make it a safety control.`, failed: mae > COACH_PILOT.maeMins ? `Failed: it was off by ${Math.round(mae)} minutes on average (pilot limit ${COACH_PILOT.maeMins}). Do not rely on it.` : `Failed: ${quiet} batch${quiet === 1 ? '' : 'es'} that ran over time were never flagged. Do not rely on it.` }[state];
  return { state, text, batches, predictions: n, mae, bias, worst, quiet, falseAlarms, rows };
};
export const coachCsv = rows => ['batch,item,stage,minutes_in,predicted_minutes,actual_minutes,error_minutes,coach_said,went_over_limit'].concat(rows.map(r => [r.batch, '"' + String(r.item).replace(/"/g, '""') + '"', r.stage, r.atMin, r.predMin, r.actualMin, r.errMin, r.said, r.missed ? 'yes' : 'no'].join(','))).join('\n');
