import * as K from './kitchen';
import { sha256 } from '../core/sha256.js';

/* ---------- voice commands ---------- */
/* Turns a spoken or typed sentence into a proposal. Nothing is saved until the person confirms it. Only low-risk entries are understood:
   a temperature reading, starting a cooling clock, and a plain note. Anything else is refused rather than guessed. */
const WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, minus: -1 };
const numIn = t => { const m = t.match(/(-?\d+(?:[.,]\d+)?)/); if (m) { const v = Number(m[1].replace(',', '.')); return /\b(minus|negative)\b/.test(t) && v > 0 ? -v : v; } const neg = /\b(minus|negative)\b/.test(t); for (const w of Object.keys(WORDS)) if (w !== 'minus' && new RegExp('\\b' + w + '\\b').test(t)) return (neg ? -1 : 1) * WORDS[w]; return null; };
const ALIAS = { fridge: ['fridge', 'refrigerator', 'chiller'], freezer: ['freezer', 'deep freeze'], coolbox: ['cool box', 'coolbox', 'delivery bag', 'cooler'], hot: ['hot holding', 'hot hold', 'bain marie', 'warmer'], core: ['core', 'probe', 'cooked food', 'chicken', 'rice', 'stew'] };
export const parseVoice = text => {
  const t = String(text || '').toLowerCase().replace(/[.!?]+$/g, '').trim(); if (!t) return { error: 'Nothing was heard. Try again or type it.' };
  let m = t.match(/^(?:start|begin)\s+(?:the\s+)?cooling(?:\s+(?:for|of|on))?\s+(.{2,60})$/);
  if (m) return { type: 'cool', item: m[1].trim().replace(/^the\s+/, ''), say: `Start the cooling clock for "${m[1].trim()}"` };
  m = t.match(/^(?:note|log a note|add a note)[:,]?\s+(.{3,200})$/);
  if (m) return { type: 'note', text: m[1].trim(), say: `Save the note "${m[1].trim()}"` };
  if (/\b(degrees?|°|celsius|fahrenheit)\b/.test(t) || /^(fridge|freezer|cool ?box|hot|core|probe)\b/.test(t)) {
    const asset = Object.keys(ALIAS).find(k => ALIAS[k].some(w => t.includes(w))); const v = numIn(t);
    if (!asset) return { error: 'Say what you measured: fridge, freezer, cool box, hot holding or core.' };
    if (v == null) return { error: 'I did not catch the temperature.' };
    if (v < -60 || v > 300) return { error: `${v} degrees does not look right. Say it again.` };
    const unit = /fahrenheit/.test(t) ? 'F' : 'C'; return { type: 'reading', asset, value: v, unit, say: `Record ${K.ASSETS.find(a => a.id === asset).name} at ${v} °${unit}` };
  }
  return { error: 'I only understand: "fridge 4 degrees", "start cooling jollof", or "note …". Nothing was saved.' };
};

/* ---------- insurer claim pack ---------- */
/* Collects what the kitchen's own records show around one incident into one readable file for an insurer or adjuster. It does not send anything to anyone
   and it does not decide whether anything is covered. */
export const claimPack = (kit, incidentId, o = {}, now = Date.now()) => {
  const inc = (kit.incidents || []).find(x => x.id === incidentId); if (!inc) return null;
  const fl = (kit.flights || []).find(f => f.incident === incidentId), pool = K.flightPool(kit), i = pool.findIndex(e => e.kind === 'incident' && e.id === incidentId), win = fl ? fl.entries : pool.slice(Math.max(0, i - 5), i + 6).map(e => ({ ...e, summary: '' }));
  const when = ts => new Date(ts).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const L = [];
  L.push('INCIDENT RECORD PACK', `Prepared: ${when(now)}`, o.policy ? `Policy reference: ${o.policy}` : 'Policy reference: (not given)', o.claimant ? `Prepared for: ${o.claimant}` : '', '',
    'This is a copy of the kitchen’s own records. It is not a claim form, it is not sent to an insurer by FoodVerse, and it does not say whether anything is covered.', '',
    `INCIDENT ${inc.id}`, `Date and time: ${when(inc.ts)}`, `Type: ${inc.kind}`, `What happened: ${inc.what}`, `Action taken: ${(inc.actions || []).map(a => (a.text || a)).join('; ') || '(none recorded)'}`, `Status: ${inc.status}`, inc.job ? `Job: ${inc.job}` : '', '');
  L.push('RECORDS AROUND THE INCIDENT', win.length ? '' : '(none)');
  win.forEach(e => L.push(`${when(e.ts)}  ${e.kind}  ${e.summary || e.id}${e.id === incidentId ? '   <== incident' : ''}`));
  L.push('', 'PROTECTION', fl ? `Protected record ${fl.ref}, written ${when(fl.ts)} by ${fl.by}. Fingerprint: ${fl.head}. Unchanged since protection: ${K.flightOk(fl) ? 'yes' : 'NO, it has been changed'}.` : 'This incident has not been protected as a record, so nothing shows it has not been edited since.');
  const so = (kit.signoffs || []).filter(x => Math.abs((x.ts || 0) - inc.ts) < 864e5); if (so.length) { L.push('', 'SIGN-OFFS WITHIN A DAY'); so.forEach(x => L.push(`${when(x.ts)}  ${x.role || ''}  ${x.job || ''}  ${x.note || ''}`)); }
  const held = K.lotsHeld(kit); if (held.length) { L.push('', 'DELIVERIES ON HOLD NOW'); held.forEach(r => L.push(`${r.item} (lot ${r.lot})`)); }
  L.push('', `Records chain intact on this device: ${K.chainOk(kit.readings) && K.chainOk(kit.checks) ? 'yes' : 'NO'}.`, 'Limits: these records were typed in by the kitchen. They support the account of what happened. They are not independently certified.');
  return L.filter(x => x !== null).join('\n').replace(/\n{3,}/g, '\n\n');
};

/* Same facts as the readable pack, as a machine-readable file (JSON) so an insurer's or broker's own system can load it. The format is FoodVerse's own, not an
   industry standard, and nothing is sent anywhere. "digest" is a SHA-256 of the "record" part, so a receiver can see whether it changed after export. */
export const CLAIM_SCHEMA = 'foodverse.incident-pack/1';
export const claimData = (kit, incidentId, o = {}, now = Date.now()) => {
  const inc = (kit.incidents || []).find(x => x.id === incidentId); if (!inc) return null;
  const fl = (kit.flights || []).find(f => f.incident === incidentId), pool = K.flightPool(kit), i = pool.findIndex(e => e.kind === 'incident' && e.id === incidentId);
  const win = (fl ? fl.entries : pool.slice(Math.max(0, i - 5), i + 6)).map(e => ({ at: new Date(e.ts).toISOString(), kind: e.kind, id: e.id, summary: e.summary || '', hash: e.hash || null }));
  const iso = ts => new Date(ts).toISOString();
  const record = { incident: { id: inc.id, at: iso(inc.ts), type: inc.kind, what: inc.what, actions: (inc.actions || []).map(a => a.text || a), status: inc.status, job: inc.job || null },
    recordsAround: win, protection: fl ? { ref: fl.ref, writtenAt: iso(fl.ts), by: fl.by, fingerprint: fl.head, unchanged: !!K.flightOk(fl) } : null,
    signoffs: (kit.signoffs || []).filter(x => Math.abs((x.ts || 0) - inc.ts) < 864e5).map(x => ({ at: iso(x.ts), role: x.role || '', job: x.job || '', note: x.note || '' })),
    deliveriesOnHold: K.lotsHeld(kit).map(r => ({ item: r.item, lot: r.lot })), chainIntactOnDevice: !!(K.chainOk(kit.readings) && K.chainOk(kit.checks)) };
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v);
  return { schema: CLAIM_SCHEMA, preparedAt: iso(now), policyReference: o.policy || null, preparedFor: o.claimant || null, record, digest: sha256(canon(record)),
    notes: ['FoodVerse\u2019s own format; not an insurer or industry standard.', 'Typed in by the kitchen; not independently certified. Not a claim form; says nothing about cover.'] };
};
export const claimDataOk = d => !!d && d.schema === CLAIM_SCHEMA && !!d.record && (() => { const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v); return sha256(canon(d.record)) === d.digest; })();

/* ---------- mentoring ---------- */
export const SKILLS = ['Knife skills', 'Allergen handling', 'Cooling and reheating', 'Cold chain and delivery', 'Scaling recipes for events', 'Plating and service', 'Costing a menu', 'Running a pass'];
export const mentorRules = (m, mentee, mentor) => {
  if (!mentee || !mentor) return 'Choose both a mentee and a mentor.'; if (mentee === mentor) return 'A person cannot mentor themselves.'; if (!SKILLS.includes(m.skill) && String(m.skill || '').trim().length < 3) return 'Choose a skill.';
  return null;
};
/* A skill is signed off only by the mentor, only after at least two practice notes on different days, and never by the mentee. */
export const canSign = (m, who, now = Date.now()) => {
  if (m.status === 'signed') return 'Already signed off.'; if (who === m.mentee) return 'The mentee cannot sign their own skill.'; if (who !== m.mentor) return 'Only the mentor signs this off.';
  const days = new Set((m.notes || []).map(n => new Date(n.ts).toISOString().slice(0, 10))); if (days.size < 2) return 'Add practice notes from at least two different days first.'; return null;
};

/* ---------- watch glance ---------- */
export const glance = (kit, now = Date.now()) => {
  const att = K.attentionOf(kit, now), clocks = (kit.cooling || []).filter(b => !b.decision && !b.packed).map(b => ({ item: b.item, c: K.coolState(b, null, now) })).filter(x => ['running', 'late', 'breach'].includes(x.c.state)).sort((a, b) => (a.c.remaining == null ? 1e12 : a.c.remaining) - (b.c.remaining == null ? 1e12 : b.c.remaining));
  const worst = att.length ? att[0].text : clocks.some(x => x.c.state !== 'running') ? 'A cooling clock is late' : '';
  return { level: att.length || clocks.some(x => x.c.state !== 'running') ? 'attention' : 'ok', headline: worst || 'All clear', count: att.length, clocks: clocks.slice(0, 2).map(x => ({ item: x.item, state: x.c.state, left: x.c.remaining == null ? null : K.fmtLeft(x.c.remaining) })) };
};

/* ---------- data-logger import ---------- */
/* Reads a CSV exported from a temperature logger or a spreadsheet: a time column and a temperature column, optionally a batch label and an ambient column.
   Each batch is checked before it is accepted, and what was skipped is listed. Nothing is guessed. */
const splitRow = (line, d) => line.split(d).map(x => x.trim().replace(/^"|"$/g, ''));
export const parseLoggerCsv = text => {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()); const errors = [];
  if (lines.length < 2) return { batches: [], errors: ['The file needs a header row and at least one reading.'] }; if (lines.length > 20001) return { batches: [], errors: ['That file is too large. Split it into smaller files.'] };
  const d = [',', ';', '\t'].map(c => [c, lines[0].split(c).length]).sort((a, b) => b[1] - a[1])[0][0], head = splitRow(lines[0], d).map(h => h.toLowerCase());
  const col = names => head.findIndex(h => names.some(n => h === n || h.includes(n))), ti = col(['time', 'date', 'timestamp']), vi = col(['temp', 'value', 'core', 'reading']), bi = col(['batch', 'label', 'item', 'sensor', 'channel']), ai = col(['ambient', 'room']);
  if (ti < 0 || vi < 0) return { batches: [], errors: ['I could not find a time column and a temperature column in the header row.'] };
  const groups = new Map(); let skipped = 0;
  lines.slice(1).forEach((l, i) => { const c = splitRow(l, d), ts = Date.parse(String(c[ti] || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(c[ti] || '') ? '' : '')), v = K.parseTemp(String(c[vi] || '').replace(',', '.')); if (!Number.isFinite(ts) || v == null) { skipped++; return; } const key = (bi >= 0 && c[bi]) || 'Imported batch'; const amb = ai >= 0 ? K.parseTemp(String(c[ai] || '').replace(',', '.')) : null; if (!groups.has(key)) groups.set(key, []); groups.get(key).push({ ts, v, amb }); });
  if (skipped) errors.push(`${skipped} row${skipped === 1 ? '' : 's'} skipped: the time or temperature could not be read.`);
  const batches = [];
  groups.forEach((rows, label) => { rows.sort((a, b) => a.ts - b.ts); const uniq = rows.filter((r, i) => !i || r.ts !== rows[i - 1].ts); if (uniq.length < 4) { errors.push(`"${label}" skipped: it has ${uniq.length} usable readings and needs at least 4.`); return; } if (uniq[uniq.length - 1].ts > Date.now() + 36e5) { errors.push(`"${label}" skipped: it has readings in the future.`); return; } batches.push({ label, rows: uniq }); });
  return { batches, errors };
};
