import { S, set } from './core';
import { A } from './actions';
import { uid, serviceTs } from '../core/format';
import * as K from '../data/kitchen';
import * as X from '../data/extras';
import { srvOn, tokenOf, req, rawReq, SV } from './server';

/* A chef's own working records, kept per chef under s.kitchen[who]. They are the chef's private notes on this device and account:
   they are not sealed by the server, so they support a chef's case but are not a certificate. */
const kit = who => K.kitOf(S, who);
const put = (who, fn) => set(s => ({ ...s, kitchen: { ...(s.kitchen || {}), [who]: fn(K.kitOf(s, who)) } }));
const T = () => Date.now();
const txt = v => String(v == null ? '' : v).trim();
const isNum = v => v !== '' && v != null && !isNaN(Number(v));
const LIVE = ['accepted', 'ing_sub', 'ing_ok', 'cooking'];
/* Readings and checks are chained: each stores the hash of the one before. */
const me = who => { const st = S; return ((who === 'amaka' || String(who).startsWith('ch-')) ? ((st.chefAcct && st.chefAcct.name) || 'Chef') : ((st.session && st.session.name) || 'Caterer')); };
const chain = (k, list, rec) => { const prev = (list[0] && list[0].hash) || ''; return { ...rec, prev, hash: K.rowHash(rec, prev) }; };

/* The chef's upcoming jobs in the shape the plan and the shopping list read. */
export const kitJobs = (s, who = 'amaka', now = T()) => (s.bookings || []).filter(b => b.chefId === who && LIVE.includes(b.status)).map(b => ({
  id: b.id, label: b.alias || b.id, ts: serviceTs(b.date, b.time), hours: b.hours, mode: b.mode, portions: b.portions || b.guests || 0, status: b.status,
  dishes: (b.menu && b.menu.dishes) || [], ingredients: ((b.ingredients && b.ingredients.list) || []).map(i => i.name), allergens: ((b.rules && b.rules.allergens) || []).map(a => (a && a.name) || a).filter(Boolean),
})).filter(j => !isNaN(j.ts) && j.ts > now - 36e5 * 6).sort((a, b) => a.ts - b.ts);

export function install_kitchen() {
  const K1 = A.kitchen = {
    get: (who = 'amaka') => kit(who),
    intact: (who = 'amaka') => K.chainOk(kit(who).readings) && K.chainOk(kit(who).checks),
    firstBroken: (who = 'amaka') => K.firstBroken(kit(who).readings) || K.firstBroken(kit(who).checks) || null,
    jobs: (who = 'amaka') => kitJobs(S, who),
    /* Settings the chef decides. Blank means not set; nothing is filled in for them. */
    setLimit: (who, asset, min, max) => {
      if (!K.ASSETS.some(a => a.id === asset)) return { error: 'Unknown item.' };
      if ((min !== '' && !isNum(min)) || (max !== '' && !isNum(max))) return { error: 'Use numbers only, in degrees Celsius.' };
      if (min !== '' && max !== '' && Number(min) > Number(max)) return { error: 'The lowest limit cannot be above the highest.' };
      put(who, k => ({ ...k, limits: { ...k.limits, [asset]: { min: min === '' ? '' : Number(min), max: max === '' ? '' : Number(max) } } })); return { ok: true };
    },
    setPlan: (who, f) => {
      for (const key of ['prepMins', 'travelMins', 'bufferMins', 'marginPct', 'probeEvery', 'maxPerDay', 'maxRunDays', 'supplierMin', 'maxReadingAgeMins', 'holdStaleHrs']) if (f[key] != null && f[key] !== '' && (!isNum(f[key]) || Number(f[key]) < 0)) return { error: 'Use zero or a positive number.' };
      if (f.marginPct !== '' && f.marginPct != null && Number(f.marginPct) >= 100) return { error: 'Margin must be below 100.' };
      put(who, k => ({ ...k, ...Object.fromEntries(['prepMins', 'travelMins', 'bufferMins', 'marginPct', 'probeEvery', 'maxPerDay', 'maxRunDays', 'supplierMin', 'maxReadingAgeMins', 'holdStaleHrs'].filter(x => f[x] != null).map(x => [x, f[x] === '' ? '' : Number(f[x])])) })); return { ok: true };
    },
    /* Temperature readings: added, never changed. The verdict is stored with the reading, against the limit in force at that moment.
       Typed values may be in °F; they are converted exactly and the °C value is what is judged and stored. */
    reading: (who, asset, value, note, job, o = {}) => {
      const a = K.ASSETS.find(x => x.id === asset); if (!a) return { error: 'Choose what you measured.' };
      const unit = o.unit === 'F' ? 'F' : 'C', typed = K.parseTemp(String(value).replace(',', '.'));
      const raw = typed != null ? typed : (unit === 'F' ? null : null);
      if (raw == null) return { error: `Enter the temperature as a number between ${K.TEMP_MIN} and ${K.TEMP_MAX}.` };
      const ago = o.takenAgoMins == null || o.takenAgoMins === '' ? 0 : Number(o.takenAgoMins), maxAge = Number(kit(who).maxReadingAgeMins);
      if (!(ago >= 0) || ago > 1440) return { error: 'Enter how many minutes ago you took it (0 if just now).' };
      if (maxAge > 0 && ago > maxAge) return { error: `This reading is ${ago} minutes old. Your limit is ${maxAge}. Take a fresh one.`, stale: true };
      const c = K.toCelsius(raw, unit), lim = kit(who).limits[asset], v = K.judge(c, lim);
      if (v === 'out' && txt(note).length < 5) return { error: 'This is outside your limit. Say what you did about it.', needNote: true };
      const id = uid('TR-', 4), by = txt(o.by) || me(who);
      put(who, k => ({ ...k, readings: [chain(k, k.readings, { v: 2, id, ts: T(), asset, value: Math.round(c * 100) / 100, entered: raw, unit, src: 'typed', takenAt: T() - ago * 60000, by, verdict: v, limit: { ...lim }, note: txt(note), job: job || null }), ...k.readings].slice(0, 2000) }));
      return { ok: true, id, verdict: v };
    },
    /* A wrong entry is not edited. A new entry points at it. */
    amendReading: (who, id, value, why) => {
      const old = kit(who).readings.find(r => r.id === id); if (!old) return { error: 'Reading not found.' };
      if (txt(why).length < 5) return { error: 'Say why the first reading was wrong.' };
      const r = K1.reading(who, old.asset, value, why, old.job); if (r.error) return r;
      put(who, k => ({ ...k, readings: k.readings.map(x => (x.id === r.id ? { ...x, amends: id } : x.id === id ? { ...x, amendedBy: r.id } : x)) })); return r;
    },
    /* Hygiene check before a job: every item answered, anything not done needs a note. */
    check: (who, answers, job, notes0 = {}) => {
      const notes = { ...notes0 }; const by = notes.__by; delete notes.__by;
      const miss = K.HYGIENE.filter(h => answers[h.id] == null); if (miss.length) return { error: 'Answer every line before you save.' };
      const no = K.HYGIENE.filter(h => answers[h.id] === false && txt(notes[h.id]).length < 3); if (no.length) return { error: `Say what you did about: ${no[0].t}`, need: no[0].id };
      const id = uid('HC-', 4); put(who, k => ({ ...k, checks: [chain(k, k.checks, { v: 2, id, ts: T(), by: txt(by) || me(who), job: job || null, answers: { ...answers }, notes: { ...notes }, clear: K.HYGIENE.every(h => answers[h.id]) }), ...k.checks].slice(0, 1000) })); return { ok: true, id };
    },
    /* A private note about a customer, kept under the alias the chef sees. Not shared and not sent to the customer. */
    note: (who, alias, text) => {
      if (!txt(alias)) return { error: 'No customer to attach this to.' }; const t = txt(text).slice(0, 500);
      put(who, k => { const n = { ...(k.clientNotes || {}) }; if (t) n[alias] = { text: t, at: T() }; else delete n[alias]; return { ...k, clientNotes: n }; }); return { ok: true };
    },
    /* Ask FoodVerse to stamp the fingerprint of these records with its own clock. Only the fingerprint is sent, never the records. */
    seal: async (who, role) => {
      if (!srvOn() || !tokenOf(role)) return { error: 'Sealing needs a live FoodVerse account.' };
      const k = kit(who); if (!K.headCount(k)) return { error: 'There are no readings or checks to seal yet.' };
      try { const r = await req('POST', '/records/seal', { kind: 'kitchen', hash: K.headHash(k), count: K.headCount(k) }, role); return { ok: true, ts: r.ts }; } catch (e) { return { error: e.message || 'Could not reach FoodVerse.' }; }
    },
    seals: async role => { if (!srvOn() || !tokenOf(role)) return []; try { return (await req('GET', '/records/seals', undefined, role)).filter(x => x.kind === 'kitchen'); } catch (e) { return []; } },
    /* Receiving. A delivery over the chef's own cold limit cannot be accepted. A missing label gets an internal lot id marked lower confidence. */
    receive: (who, r) => {
      const item = txt(r.item); if (item.length < 2) return { error: 'Say what was delivered.' };
      const k0 = kit(who); let temp = '', verdict = 'none';
      if (r.temp !== '' && r.temp != null) { const t = K.parseTemp(String(r.temp).replace(',', '.')); if (t == null) return { error: `Enter the temperature as a number between ${K.TEMP_MIN} and ${K.TEMP_MAX}.` }; temp = K.toCelsius(t, r.unit === 'F' ? 'F' : 'C'); temp = Math.round(temp * 100) / 100; verdict = K.judge(temp, k0.limits.coolbox); }
      let accepted = r.accepted !== false, reason = txt(r.reason);
      if (verdict === 'out' && accepted) return { error: 'This delivery is outside your cold limit. Reject it, or record why it is safe to use in a separate incident.', blocked: true };
      if (!accepted && !K.RECEIVE_REASONS.includes(reason)) return { error: 'Choose why it was rejected.' };
      const ts = T(), given = txt(r.lot), lot = given || K.genLot(item, ts), lotGenerated = !given, id = uid('RV-', 4);
      const rec = { id, ts, item, supplier: txt(r.supplier), lot, lotGenerated, temp, tempVerdict: verdict, labelOk: r.labelOk !== false && !lotGenerated, onTime: r.onTime !== false, accepted, reason: accepted ? '' : reason, by: txt(r.by) || me(who) };
      put(who, k => ({ ...k, receipts: [rec, ...k.receipts].slice(0, 2000) }));
      if (accepted && Number(r.qty) > 0) K1.savePantry(who, { ...(k0.pantry.find(p => K.norm(p.name) === K.norm(item)) || { name: item, unit: txt(r.unit2) || 'pcs', reorder: '' }), name: (k0.pantry.find(p => K.norm(p.name) === K.norm(item)) || {}).name || item, qty: ((k0.pantry.find(p => K.norm(p.name) === K.norm(item)) || {}).qty || 0) + Number(r.qty), supplier: txt(r.supplier) });
      return { ok: true, id, lot, lotGenerated, tempVerdict: verdict };
    },
    /* Lots are held, released or discarded by adding an entry. Releasing or discarding asks for a note. Using a held lot is refused and the attempt is logged. */
    lotAction: (who, rid, action, note) => {
      const rec = kit(who).receipts.find(x => x.id === rid); if (!rec) return { error: 'Delivery not found.' };
      if (!['quarantine', 'release', 'discard'].includes(action)) return { error: 'Unknown action.' };
      const st = K.lotState(kit(who), rid); if (action === 'quarantine' && st === 'held') return { error: 'Already on hold.' }; if (action !== 'quarantine' && st !== 'held') return { error: 'Only a lot on hold can be released or discarded.' };
      if (txt(note).length < 5) return { error: action === 'quarantine' ? 'Say why you are holding it.' : 'Say what you checked or decided.' };
      put(who, k => ({ ...k, lotEvents: [{ id: uid('LE-', 4), ts: T(), receipt: rid, action, note: txt(note), by: me(who) }, ...k.lotEvents] })); return { ok: true };
    },
    tryUseLot: (who, rid) => { const k = kit(who); if (K.lotState(k, rid) === 'held') { put(who, kk => ({ ...kk, lotEvents: [{ id: uid('LE-', 4), ts: T(), receipt: rid, action: 'blocked', note: 'Attempt to use a lot on hold', by: me(who) }, ...kk.lotEvents] })); return { error: 'This lot is on hold. Release it first.' }; } return { ok: true }; },
    /* Cross-contact: record that surfaces and tools were cleaned and checked before allergen-free prep. A fail keeps that prep blocked. */
    cleandown: (who, job, method, result) => {
      if (!job) return { error: 'Choose the job.' }; if (!['pass', 'fail'].includes(result)) return { error: 'Record pass or fail.' };
      put(who, k => ({ ...k, cleandowns: [{ id: uid('CD-', 4), ts: T(), job, method: txt(method).slice(0, 80), result, by: me(who) }, ...k.cleandowns] })); return { ok: true };
    },
    /* Passport: the chef signs off a job's summary. Only counts and the sign-off leave the device, never staff names or guest details. */
    signoff: async (who, job, protectedNames, role, note) => {
      const jobObj = kitJobs(S, who, T()).find(j => j.id === job);
      if (!jobObj) return { error: 'Event not found.' };
      const p = K.passportFor(kit(who), jobObj, protectedNames || jobObj.allergens || []);
      if (p.issues.length && txt(note).length < 5) return { error: 'There are open points. Say how you handled them to sign off.', issues: p.issues };
      const rec = { id: uid('PS-', 4), ts: T(), job, by: me(who), note: txt(note), summary: p.body, issues: p.issues, ref: p.ref };
      put(who, k => ({ ...k, signoffs: [rec, ...k.signoffs] }));
      set(s => ({ ...s, passports: { ...(s.passports || {}), [job]: { ts: rec.ts, ref: rec.ref, summary: rec.summary, issues: rec.issues, note: rec.note } } }));
      if (srvOn() && tokenOf(role)) { try { await req('POST', '/contracts/' + job + '/passport', { ref: rec.ref, summary: JSON.stringify(rec.summary), issues: rec.issues, note: rec.note }, role); } catch (e) { return { ok: true, id: rec.id, ref: rec.ref, shared: false, warn: 'Saved here, but FoodVerse could not be reached to deliver it to the customer.' }; } }
      return { ok: true, id: rec.id, ref: rec.ref, shared: true };
    },
    pack: (who, name, from, to) => K.packText(kit(who), name, from, to),
    /* Cooling clock. Limits are the chef's own and blank until entered; without them stages are logged but not judged. */
    setCooling: (who, f) => {
      for (const k of ['s1Mins', 's1Temp', 's2Mins', 's2Temp']) if (f[k] !== '' && f[k] != null && !isNum(f[k])) return { error: 'Cooling numbers must be numbers, or left empty.' };
      put(who, k => ({ ...k, coolLimits: { s1Mins: f.s1Mins ?? '', s1Temp: f.s1Temp ?? '', s2Mins: f.s2Mins ?? '', s2Temp: f.s2Temp ?? '' } })); return { ok: true };
    },
    coolStart: (who, item, job) => {
      if (txt(item).length < 2) return { error: 'Say what is cooling.' };
      const id = uid('CL-', 4), k0 = kit(who); put(who, k => ({ ...k, cooling: [{ id, item: txt(item), job: job || null, start: T(), by: me(who), limits: { ...k.coolLimits }, s1: null, s2: null, decision: null, packed: null }, ...k.cooling] })); return { ok: true, id };
    },
    coolStage: (who, id, stage, temp, note, at) => {
      const b = kit(who).cooling.find(x => x.id === id); if (!b) return { error: 'Batch not found.' }; if (b.decision || b.packed) return { error: 'This batch is closed.' };
      if (stage === 1 && b.s1 || stage === 2 && (b.s2 || !b.s1)) return { error: stage === 2 && !b.s1 ? 'Log stage 1 first.' : 'That stage is already logged.' };
      const t = K.parseTemp(String(temp).replace(',', '.')); if (t == null) return { error: `Enter the temperature as a number between ${K.TEMP_MIN} and ${K.TEMP_MAX}.` };
      const ts = at || T(), j = K.coolJudge(b, stage, ts, t);
      if ((j.late || j.out) && txt(note).length < 5) return { error: 'This stage missed your limit. Say what you did.', needNote: true };
      const rec = { ts, temp: t, late: j.late, out: j.out, judged: j.judged, note: txt(note), by: me(who) };
      put(who, k => ({ ...k, cooling: k.cooling.map(x => (x.id === id ? { ...x, [stage === 1 ? 's1' : 's2']: rec } : x)) })); return { ok: true, late: j.late, out: j.out, judged: j.judged };
    },
    /* Cooling coach: readings are advice only. They never change the clock, the limit or any breach. */
    coolReading: (who, id, temp, minsSince, ambient) => {
      const b = kit(who).cooling.find(x => x.id === id); if (!b) return { error: 'Batch not found.' }; if (b.decision || b.packed) return { error: 'This batch is closed.' };
      const v = K.parseTemp(String(temp).replace(',', '.')); if (v == null) return { error: `Enter the temperature as a number between ${K.TEMP_MIN} and ${K.TEMP_MAX}.` };
      let t; if (minsSince === '' || minsSince == null) t = (T() - b.start) / 1000; else { if (!isNum(minsSince) || Number(minsSince) < 0) return { error: 'Minutes since the start must be zero or more.' }; t = Number(minsSince) * 60; }
      if (t > (T() - b.start) / 1000 + 60) return { error: 'That time is in the future.' };
      if (ambient !== '' && ambient != null && !isNum(ambient)) return { error: 'The surrounding temperature must be a number.' };
      put(who, k => ({ ...k, cooling: k.cooling.map(x => (x.id === id ? { ...x, ambient: ambient === '' || ambient == null ? x.ambient : Number(ambient), readings: [...(x.readings || []), { t, v }].sort((a, c) => a.t - c.t) } : x)) })); return { ok: true };
    },
    clearReadings: (who, id) => { put(who, k => ({ ...k, cooling: k.cooling.map(x => (x.id === id ? { ...x, readings: [] } : x)) })); return { ok: true }; },
    coach: (who, id) => { const k0 = kit(who), b = k0.cooling.find(x => x.id === id); return b ? K.coachOf(b, b.ambient, K.coachMargin(k0)) : { err: 'Batch not found.' }; },
    /* Voice: understand a sentence, then do nothing until the person confirms it. */
    voiceParse: text => X.parseVoice(text),
    voiceConfirm: (who, p) => {
      if (!p || p.error) return { error: (p && p.error) || 'Nothing to save.' };
      if (p.type === 'reading') return A.kitchen.reading(who, p.asset, p.value, 'Spoken entry', null, { unit: p.unit });
      if (p.type === 'cool') return A.kitchen.coolStart(who, p.item, null);
      if (p.type === 'note') { put(who, k => ({ ...k, voiceNotes: [{ id: uid('VN-', 4), ts: T(), text: txt(p.text), by: me(who) }, ...(k.voiceNotes || [])].slice(0, 200) })); return { ok: true }; }
      return { error: 'Not understood.' };
    },
    claimPack: (who, incidentId, o) => X.claimPack(kit(who), incidentId, o || {}) || null,
    claimJson: (who, incidentId, o) => { const d = X.claimData(kit(who), incidentId, o || {}); return d ? JSON.stringify(d, null, 2) : null; },
    claimJsonOk: txt => { try { return X.claimDataOk(JSON.parse(txt)); } catch (e) { return false; } },
    glance: who => X.glance(kit(who)),
    /* A receipt from the register: proof the server saw this fingerprint at that time. It can be checked by anyone, without a login. */
    receipt: (who, ref) => (kit(who).regReceipts || {})[ref] || null,
    verifyReceipt: async (who, ref) => { const r = (kit(who).regReceipts || {})[ref]; if (!r) return { error: 'No receipt yet. Check against the register first.' }; if (!srvOn() || !SV) return { error: 'Connect to the live server to verify.' }; try { return await rawReq(SV.url, 'POST', '/anchors/verify', r, null); } catch (e) { return { error: 'The server could not be reached.' }; } },
    /* Share a document or the watch view as a link that expires, can be withdrawn, and records each view. Needs the live server. */
    docs: who => kit(who).docs || [],
    shareDoc: async (who, kind, title, text, level, days) => {
      const role = ['chef', 'caterer'].find(r => tokenOf(r)); if (!srvOn() || !role || !SV) return { error: 'Sharing a link needs this device connected to the live server.' };
      const token = 'dc-' + Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join(''), expires = Date.now() + Math.min(days, kind === 'pack' ? 14 : 30) * 864e5;
      try { await req('POST', '/doc/link', { token, kind, title, text, level, expires }, role); } catch (e) { return { error: e.message || 'The server refused it.' }; }
      const rec = { token, kind, title, expires, url: SV.url.replace(/\/$/, '') + '/d/' + token, at: T() }; put(who, k => ({ ...k, docs: [rec, ...(k.docs || [])].slice(0, 30) })); return { ok: true, ...rec };
    },
    /* Tell the owner's phone about something that needs them (a watch paired to the phone shows it). Once per item; the server repeats nothing for six hours. */
    alertSync: async who => { const role = ['chef', 'caterer'].find(r => tokenOf(r)); if (!srvOn() || !role) return { off: true }; const sent = kit(who).alerted || {}, items = K.attentionOf(kit(who)).filter(x => ['incident', 'recheck', 'lot', 'cool', 'coach'].includes(x.k)); let n = 0;
      for (const it of items) { const key = [it.k, it.id || it.asset || it.text].join(':').slice(0, 80); if (sent[key] && Date.now() - sent[key] < 6 * 3600e3) continue; try { const r = await req('POST', '/kitchen/alert', { title: 'Kitchen needs you', body: it.text, key }, role); put(who, k => ({ ...k, alerted: { ...(k.alerted || {}), [key]: Date.now() } })); if (r.sent) n++; } catch (e) { break; } }
      return { ok: true, sent: n }; },
    watchSync: async who => { const k = kit(who), w = (k.docs || []).find(d => d.kind === 'watch' && d.expires > Date.now()), role = ['chef', 'caterer'].find(r => tokenOf(r)); if (!w || !srvOn() || !role) return; const g = X.glance(k); const text = [g.headline, ...g.clocks.map(c => `${c.item}: ${c.state === 'running' ? (c.left || 'running') + ' left' : c.state === 'late' ? 'late' : 'over limit'}`)].join('\n').slice(0, 400); try { await req('POST', '/doc/link', { token: w.token, kind: 'watch', title: 'Kitchen status', text, level: g.level, expires: w.expires }, role); } catch (e) { /* try again next time */ } },
    revokeDoc: async (who, token) => { const role = ['chef', 'caterer'].find(r => tokenOf(r)); try { if (srvOn() && role) await req('POST', '/doc/revoke', { token }, role); } catch (e) { return { error: 'Could not withdraw it. Try again.' }; } put(who, k => ({ ...k, docs: (k.docs || []).filter(d => d.token !== token) })); return { ok: true }; },
    /* Bring in real cooling history from a logger file so the coach can be checked against it. */
    importLogger: (who, text, roomTemp) => {
      const r = X.parseLoggerCsv(text); if (!r.batches.length) return { error: r.errors[0] || 'Nothing could be imported.', errors: r.errors };
      const lim0 = kit(who).coolLimits || {}; if (['s1Mins', 's1Temp', 's2Mins', 's2Temp'].some(k => lim0[k] === '' || lim0[k] == null)) return { error: 'Set your own cooling limits first (from your food-safety plan). FoodVerse does not supply them, and the check needs them.' };
      if (!/(ambient|room)/i.test(String(text || '').split(/\r?\n/)[0]) && K.parseTemp(String(roomTemp == null ? '' : roomTemp).replace(',', '.')) == null) return { error: 'Enter the room temperature, or include an ambient column in the file. The coach cannot estimate without it.' };
      const lim = lim0, made = r.batches.map(bt => { const id = uid('CL-', 4), start = bt.rows[0].ts, ambs = bt.rows.filter(x => x.amb != null).map(x => x.amb), amb = ambs.length ? ambs.reduce((a, b) => a + b, 0) / ambs.length : K.parseTemp(String(roomTemp == null ? '' : roomTemp).replace(',', '.')), rd = bt.rows.map(x => ({ t: (x.ts - start) / 1000, v: x.v })).filter(x => x.t > 0), hit = th => bt.rows.find(x => x.v <= th), h1 = hit(lim.s1Temp), h2 = h1 && bt.rows.find(x => x.ts >= h1.ts && x.v <= lim.s2Temp);
        return { id, item: bt.label, job: null, start, by: 'Logger import', limits: { ...lim }, ambient: amb, readings: rd, s1: h1 ? { ts: h1.ts, temp: h1.v } : null, s2: h2 ? { ts: h2.ts, temp: h2.v } : null, decision: { action: 'accept', note: 'Imported history. No decision was made here.', at: T() }, packed: null, imported: true }; });
      put(who, k => ({ ...k, cooling: [...made, ...k.cooling] })); return { ok: true, batches: made.length, readings: made.reduce((t, b) => t + b.readings.length, 0), errors: r.errors };
    },
    coachCheck: who => K.coachValidation(kit(who), K.coachMargin(kit(who))),
    coachCsv: who => K.coachCsv(K.coachReplay(kit(who), K.coachMargin(kit(who)))),
    setCoachMargin: (who, mins) => { if (!isNum(mins) || Number(mins) < 0 || Number(mins) > 600) return { error: 'Enter a number of minutes between 0 and 600.' }; put(who, k => ({ ...k, coachMargin: Number(mins) })); return { ok: true }; },
    /* Flight recorder: only the head chef (the owner, or someone with that role) protects a record. */
    protect: (who, incidentId, n, as) => {
      if (as === 'cook') return { error: 'Only the head chef can protect a record.' };
      const k0 = kit(who), ref = 'FR-' + uid('', 5).toUpperCase(), rec = K.flightBuild(k0, incidentId, n, ref, me(who), T()); if (!rec) return { error: 'Choose an incident to protect.' };
      put(who, k => ({ ...k, flights: [rec, ...(k.flights || [])], anchors: [...(k.anchors || []), K.anchorNext(k.anchors || [], rec)] })); A.kitchen.register(who).catch(() => {}); return { ok: true, ref, count: rec.entries.length };
    },
    flights: who => kit(who).flights || [],
    /* Send new anchors to the register and compare. Without a connection it checks the device's own chain only, and says so. */
    register: async who => {
      const role = ['chef', 'caterer'].find(r => tokenOf(r)), k0 = kit(who);
      if (!srvOn() || !role) return K.registerReport(k0, null);
      try {
        const r0 = await req('GET', '/anchors', null, role), keep = j => put(who, k => ({ ...k, regReceipts: Object.fromEntries((j.anchors || []).filter(a => a.sig).map(a => [a.ref, { by: j.by, ref: a.ref, head: a.head, chain: a.chain, at: a.registered, sig: a.sig }])) })), have = new Set((r0.anchors || []).map(a => a.ref)), fresh = (k0.anchors || []).filter(a => !have.has(a.ref));
        if (fresh.length) await req('POST', '/anchors', { anchors: fresh }, role);
        const r1 = fresh.length ? await req('GET', '/anchors', null, role) : r0; keep(r1); return K.registerReport(kit(who), r1.anchors || []);
      } catch (e) { return { ...K.registerReport(k0, null), error: 'The register could not be reached. Showing the device check only.' }; }
    },
    verifyFlight: (who, ref) => { const r = (kit(who).flights || []).find(x => x.ref === ref); return r ? { ok: K.flightOk(r), at: K.flightBroken(r) } : { error: 'Record not found.' }; },
    coolDecide: (who, id, action, note) => {
      const b = kit(who).cooling.find(x => x.id === id); if (!b) return { error: 'Batch not found.' };
      if (K.coolState(b, null).state !== 'breach' && K.coolState(b, null).state !== 'late') return { error: 'Nothing to decide on this batch.' };
      if (!['discard', 'accept'].includes(action)) return { error: 'Choose discard or accept.' }; if (txt(note).length < 5) return { error: 'Say why.' };
      put(who, k => ({ ...k, cooling: k.cooling.map(x => (x.id === id ? { ...x, decision: { ts: T(), action, note: txt(note), by: me(who) } } : x)) })); return { ok: true };
    },
    coolPack: (who, id) => {
      const b = kit(who).cooling.find(x => x.id === id); if (!b) return { error: 'Batch not found.' };
      if (!K.canPack(b)) return { error: 'This batch cannot be packed yet. Finish cooling, or record your decision if it went wrong.', blocked: true };
      put(who, k => ({ ...k, cooling: k.cooling.map(x => (x.id === id ? { ...x, packed: T() } : x)) })); return { ok: true };
    },
    /* Hold list across devices (live accounts). Events are merged by id; a hold wins a tie. */
    syncHolds: async (who, role) => {
      if (!srvOn() || !tokenOf(role)) return { error: 'Needs a live FoodVerse account.' };
      try {
        const mine = kit(who).lotEvents.map(e => ({ ...e, rc: (kit(who).receipts.find(r => r.id === e.receipt) || {}) })).filter(e => e.action !== 'blocked').slice(0, 200).map(e => ({ id: e.id, ts: e.ts, receipt: e.receipt, action: e.action, note: e.note, by: e.by, item: e.rc.item || '', lot: e.rc.lot || '' }));
        const r = await req('POST', '/records/holds', { events: mine }, role), theirs = (r && r.events) || [];
        put(who, k => { const known = new Set(k.receipts.map(x => x.id)), stubs = []; theirs.forEach(e => { if (!known.has(e.receipt)) { known.add(e.receipt); stubs.push({ id: e.receipt, ts: e.ts, item: e.item, supplier: '', lot: e.lot, lotGenerated: false, temp: '', tempVerdict: 'none', labelOk: true, onTime: true, accepted: true, reason: '', by: '', stub: true }); } }); return { ...k, receipts: [...k.receipts, ...stubs], lotEvents: K.mergeLotEvents(k.lotEvents, theirs.map(e => ({ id: e.id, ts: e.ts, receipt: e.receipt, action: e.action, note: e.note, by: e.by }))), holdsSyncedAt: T() }; });
        return { ok: true, n: theirs.length };
      } catch (e) { return { error: e.message || 'Could not reach FoodVerse.' }; }
    },
    verifyProbe: who => { put(who, k => ({ ...k, probeLast: T() })); return { ok: true }; },
    incident: (who, kind, what, action, job) => {
      if (!K.INCIDENT_KINDS.includes(kind)) return { error: 'Choose what happened.' };
      if (txt(what).length < 5) return { error: 'Describe what happened.' };
      const id = uid('IN-', 4), act = txt(action); put(who, k => ({ ...k, incidents: [{ id, ts: T(), kind, what: txt(what), job: job || null, status: act.length >= 5 ? 'closed' : 'open', actions: act.length >= 5 ? [{ ts: T(), text: act }] : [] }, ...k.incidents] })); return { ok: true, id };
    },
    /* An open incident closes only with a corrective action written down. */
    closeIncident: (who, id, action) => {
      const i = kit(who).incidents.find(x => x.id === id); if (!i || i.status !== 'open') return { error: 'That incident is not open.' };
      if (txt(action).length < 5) return { error: 'Write what you did to fix it and stop it happening again.' };
      put(who, k => ({ ...k, incidents: k.incidents.map(x => (x.id === id ? { ...x, status: 'closed', actions: [...x.actions, { ts: T(), text: txt(action) }] } : x)) })); return { ok: true };
    },
    /* Pantry */
    savePantry: (who, it) => {
      if (txt(it.name).length < 2) return { error: 'Give the item a name.' };
      if (!isNum(it.qty) || Number(it.qty) < 0) return { error: 'Enter the quantity you have.' };
      if (it.reorder !== '' && it.reorder != null && (!isNum(it.reorder) || Number(it.reorder) < 0)) return { error: 'Reorder point must be a number.' };
      if (it.useBy && !/^\d{4}-\d{2}-\d{2}$/.test(it.useBy)) return { error: 'Use-by date is not valid.' };
      const rec = { id: it.id || uid('PI-', 4), name: txt(it.name), qty: Number(it.qty), unit: txt(it.unit) || 'pcs', reorder: it.reorder === '' || it.reorder == null ? '' : Number(it.reorder), useBy: it.useBy || '', supplier: txt(it.supplier), at: T() };
      put(who, k => ({ ...k, pantry: k.pantry.some(p => p.id === rec.id) ? k.pantry.map(p => (p.id === rec.id ? rec : p)) : [rec, ...k.pantry] })); return { ok: true, id: rec.id };
    },
    useStock: (who, id, amount, job) => {
      const p = kit(who).pantry.find(x => x.id === id); if (!p) return { error: 'Item not found.' }; const held = K.lotsHeld(kit(who)).find(r => K.norm(r.item) === K.norm(p.name)); if (held) return A.kitchen.tryUseLot(who, held.id); if (!isNum(amount) || Number(amount) <= 0) return { error: 'Enter how much you used.' };
      put(who, k => ({ ...k, pantry: k.pantry.map(x => (x.id === id ? { ...x, qty: Math.max(0, Math.round((x.qty - Number(amount)) * 1000) / 1000), at: T() } : x)) })); const rcv = kit(who).receipts.filter(r => r.accepted && K.norm(r.item) === K.norm(p.name) && K.lotState(kit(who), r.id) !== 'discarded')[0];
      if (rcv && job) put(who, k => ({ ...k, lotUse: [{ id: uid('LU-', 4), ts: T(), receipt: rcv.id, job, amount: Number(amount) }, ...(k.lotUse || [])].slice(0, 5000) }));
      return { ok: true, lotRecorded: !!(rcv && job), warn: K.holdsStale(kit(who)) ? `Your hold list was last updated ${K.holdsStale(kit(who)).hours} hours ago. Check it before using stock.` : '' };
    },
    removePantry: (who, id) => { put(who, k => ({ ...k, pantry: k.pantry.filter(p => p.id !== id) })); return { ok: true }; },
    /* Recipes: a change that touches ingredients, amounts, costs, method or yield saves a new version and keeps the old one. */
    saveRecipe: (who, r) => {
      if (txt(r.name).length < 2) return { error: 'Give the recipe a name.' };
      if (!(Number(r.yield) > 0)) return { error: 'Say how many portions it makes.' };
      const lines = (r.lines || []).filter(l => txt(l.name)); if (!lines.length) return { error: 'Add at least one ingredient.' };
      for (const l of lines) if (!isNum(l.qty) || Number(l.qty) <= 0 || (l.unitCost !== '' && l.unitCost != null && !isNum(l.unitCost))) return { error: `Check the amount and cost for ${l.name}.` };
      const body = { name: txt(r.name), yield: Number(r.yield), method: txt(r.method), lines: lines.map(l => ({ name: txt(l.name), qty: Number(l.qty), unit: txt(l.unit) || 'g', unitCost: l.unitCost === '' || l.unitCost == null ? 0 : Number(l.unitCost), allergens: [...(l.allergens || [])] })) };
      const cur = r.id ? kit(who).recipes.find(x => x.id === r.id) : null;
      if (cur && K.sameBody(cur, body) && cur.name === body.name) return { ok: true, id: cur.id, same: true };
      const id = cur ? cur.id : uid('RC-', 4);
      put(who, k => ({ ...k, recipes: cur ? k.recipes.map(x => (x.id === id ? { ...x, ...body, v: (x.v || 1) + 1, history: [{ v: x.v || 1, ts: x.at || T(), lines: x.lines, yield: x.yield, method: x.method, cost: K.recipeCost(x) }, ...(x.history || [])].slice(0, 20), at: T() } : x)) : [{ id, ...body, v: 1, history: [], at: T() }, ...k.recipes] })); return { ok: true, id };
    },
    archiveRecipe: (who, id, on = true) => { put(who, k => ({ ...k, recipes: k.recipes.map(x => (x.id === id ? { ...x, archived: !!on } : x)) })); return { ok: true }; },
    /* Waste */
    waste: (who, item, qty, value, reason, note) => {
      if (txt(item).length < 2) return { error: 'Say what was wasted.' }; if (!K.WASTE_REASONS.includes(reason)) return { error: 'Choose a reason.' };
      if (!isNum(value) || Number(value) < 0) return { error: 'Enter what it cost you, in naira.' };
      const id = uid('WS-', 4); put(who, k => ({ ...k, waste: [{ id, ts: T(), item: txt(item), qty: txt(qty), value: Math.round(Number(value)), reason, note: txt(note) }, ...k.waste].slice(0, 2000) })); return { ok: true, id };
    },
  };
}
