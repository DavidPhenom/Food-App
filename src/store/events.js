import { S, set } from './core';
import { A } from './actions';
import { uid } from '../core/format';
import * as E from '../data/events';
import { kitOf } from '../data/kitchen';
import * as O from '../data/cateringops';
import { pushN } from './selectors';

/* A caterer's own working records per event. Private to the caterer; the customer and FoodVerse see the contract, not these. */
const txt = v => String(v == null ? '' : v).trim();
const put = (id, fn) => set(s => ({ ...s, eventDesk: { ...(s.eventDesk || {}), [id]: fn(E.deskOf(s, id)) } }));
/* a crew member signed in with their own login always acts as themselves */
const sessAs = as => { if (S.session && S.session.role === 'crew') { const a = (S.accounts || []).find(x => x.role === 'crew' && x.email === S.session.email); return a ? a.mid : '__none__'; } return as; };
const tick = n => Math.max(Date.now(), n.ts || 0, ...(n.confirms || []).map(c => c.ts), ...(n.flags || []).map(f => f.ts)) + 1; /* later actions always sort after earlier ones, even within the same millisecond */
const who = () => { if (!S.session) return null; if (S.session.role === 'caterer') return { id: 'owner', name: 'Owner' }; if (S.session.role === 'crew') { const a = (S.accounts || []).find(x => x.role === 'crew' && x.email === S.session.email); const m = a && (S.catTeam || []).find(x => x.id === a.mid); return m ? { id: m.id, name: m.name } : null; } return null; };
const known = id => (S.caterings || []).some(b => b.id === id);
export function install_events() {
  A.events = {
    get: id => E.deskOf(S, id),
    cfg: patch => {
      for (const k of ['maxEventsPerDay', 'maxGuestsPerDay', 'eventHours', 'setupHours', 'minRate', 'riskDays']) if (patch[k] != null && patch[k] !== '' && (isNaN(Number(patch[k])) || Number(patch[k]) < 0)) return { error: 'Use zero or a positive number.' };
      set(s => ({ ...s, eventDesk: { ...(s.eventDesk || {}), _cfg: { ...E.cfgOf(s), ...Object.fromEntries(Object.entries(patch).filter(([k]) => ['maxEventsPerDay', 'maxGuestsPerDay', 'eventHours', 'setupHours', 'minRate', 'riskDays'].includes(k)).map(([k, v]) => [k, v === '' ? '' : Number(v)])) } } })); return { ok: true };
    },
    tick: (id, item, on, note) => {
      if (!known(id)) return { error: 'Event not found.' }; const it = E.READY_ITEMS.find(x => x.id === item); if (!it || it.auto) return { error: 'That item follows from the event itself.' };
      put(id, d => ({ ...d, checks: { ...d.checks, [item]: { done: !!on, note: txt(note).slice(0, 200), at: Date.now() } } })); return { ok: true };
    },
    assign: (id, member) => {
      if (!known(id)) return { error: 'Event not found.' }; const m = (S.catTeam || []).find(x => x.id === (member && member.id || member)); if (!m) return { error: 'Add the helper to My team first.' };
      if (E.deskOf(S, id).staff.some(x => x.id === m.id)) return { error: `${m.name} is already on this event.` };
      put(id, d => ({ ...d, staff: [...d.staff, { id: m.id, name: m.name, role: m.role || '' }] })); return { ok: true };
    },
    /* run sheet, helper pay sheet and debrief: the caterer's own records for one event */
    runSet: (id, patch) => {
      if (!known(id)) return { error: 'Event not found.' }; if (S.session && S.session.role === 'crew') return { error: 'Only the caterer changes the plan.' };
      for (const k of ['setup', 'travel', 'load', 'pack', 'cook', 'service']) if (patch[k] !== undefined && patch[k] !== '' && !(Number(patch[k]) >= 0 && Number(patch[k]) <= 720)) return { error: 'Minutes must be between 0 and 720.' };
      put(id, d => ({ ...d, run: { ...(d.run || {}), at: Date.now(), ...patch } })); return { ok: true };
    },
    runOwner: (id, step, mid) => { if (!known(id)) return { error: 'Event not found.' }; if (S.session && S.session.role === 'crew') return { error: 'Only the caterer changes the plan.' }; put(id, d => ({ ...d, run: { ...(d.run || {}), at: Date.now(), owners: { ...((d.run || {}).owners || {}), [step]: mid || '' } } })); return { ok: true }; },
    runDone: (id, step, on) => { if (!known(id)) return { error: 'Event not found.' }; put(id, d => { const done = { ...((d.run || {}).done || {}) }; if (on) done[step] = Date.now(); else delete done[step]; return { ...d, run: { ...(d.run || {}), at: Date.now(), done } }; }); return { ok: true }; },
    runAdd: (id, label, hhmm) => {
      const b = (S.caterings || []).find(x => x.id === id); if (!b) return { error: 'Event not found.' }; if (!txt(label)) return { error: 'Name the step.' }; if (!/^\d{2}:\d{2}$/.test(hhmm || '')) return { error: 'Give a time.' };
      const at = new Date(b.date + 'T' + hhmm + ':00').getTime(); put(id, d => ({ ...d, run: { ...(d.run || {}), at: Date.now(), extra: [...((d.run || {}).extra || []), { id: uid('RS-', 4), label: txt(label).slice(0, 80), at }] } })); return { ok: true };
    },
    runDrop: (id, step) => { put(id, d => ({ ...d, run: { ...(d.run || {}), at: Date.now(), extra: ((d.run || {}).extra || []).filter(x => x.id !== step) } })); return { ok: true }; },
    payRow: (id, mid, patch) => {
      if (!known(id)) return { error: 'Event not found.' }; if (!E.deskOf(S, id).staff.some(x => x.id === mid)) return { error: 'That helper is not on this event.' };
      const cur = (((E.deskOf(S, id).pay || {}).rows || {})[mid]) || {}, nx = { ...cur, ...patch }; const bad = O.payValid(nx.hours, nx.rate); if (bad) return { error: bad };
      put(id, d => ({ ...d, pay: { ...(d.pay || {}), at: Date.now(), rows: { ...((d.pay || {}).rows || {}), [mid]: { ...nx, ...(patch.hours !== undefined || patch.rate !== undefined ? { paid: null, costed: false } : {}) } } } })); return { ok: true };
    },
    payPaid: (id, mid, on) => {
      const r = O.payRows(E.deskOf(S, id)).find(x => x.id === mid); if (!r) return { error: 'That helper is not on this event.' }; if (on && r.owed == null) return { error: 'Enter hours and a rate first.' };
      put(id, d => ({ ...d, pay: { ...(d.pay || {}), at: Date.now(), rows: { ...((d.pay || {}).rows || {}), [mid]: { ...(((d.pay || {}).rows || {})[mid] || {}), paid: on ? Date.now() : null } } } })); return { ok: true };
    },
    /* puts what the helpers are owed into this event's costs, once, so the event's profit includes them */
    payToCosts: id => {
      const rows = O.payRows(E.deskOf(S, id)).filter(r => r.owed != null && r.owed > 0 && !r.costed); if (!rows.length) return { error: 'Nothing new to add. Enter hours and rates first.' };
      put(id, d => ({ ...d, costs: [...d.costs, ...rows.map(r => ({ id: uid('EC-', 4), kind: 'Staff', label: 'Helper pay: ' + r.name, amount: r.owed, at: Date.now() }))], pay: { ...(d.pay || {}), at: Date.now(), rows: { ...((d.pay || {}).rows || {}), ...Object.fromEntries(rows.map(r => [r.id, { ...(((d.pay || {}).rows || {})[r.id] || {}), costed: true }])) } } })); return { ok: true, n: rows.length };
    },
    debriefSave: (id, f) => { if (!known(id)) return { error: 'Event not found.' }; const bad = O.debriefOk(f); if (bad) return { error: bad }; put(id, d => ({ ...d, debrief: { actualGuests: f.actualGuests === '' ? '' : Number(f.actualGuests), leftover: f.leftover === '' ? '' : Number(f.leftover), went: txt(f.went).slice(0, 400), issues: txt(f.issues).slice(0, 400), lesson: txt(f.lesson).slice(0, 400), saved: Date.now() } })); return { ok: true }; },
    unassign: (id, mid) => { put(id, d => ({ ...d, staff: d.staff.filter(x => x.id !== mid) })); return { ok: true }; },
    addCost: (id, kind, label, amount) => {
      if (!known(id)) return { error: 'Event not found.' }; if (!E.COST_KINDS.includes(kind)) return { error: 'Choose what the cost is for.' };
      const n = Number(amount); if (!(n > 0) || !Number.isInteger(n)) return { error: 'Enter the amount in whole naira.' };
      put(id, d => ({ ...d, costs: [...d.costs, { id: uid('EC-', 4), kind, label: txt(label).slice(0, 80), amount: n, at: Date.now() }] })); return { ok: true };
    },
    /* Rostering: the head chef (the owner, or a helper whose role is Head chef) records certificates and who is cleared. Only the status is kept, never the reason. */
    teamCert: (memberId, expiry, as0) => {
      const as = sessAs(as0);
      const actor = as && as !== 'owner' ? (S.catTeam || []).find(x => x.id === as) : null; if (!E.isHead(actor, as)) return { error: 'Only the head chef can record a certificate renewal.' };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry || '') || Number.isNaN(Date.parse(expiry))) return { error: 'Enter the expiry date as YYYY-MM-DD.' };
      if (!(S.catTeam || []).some(x => x.id === memberId)) return { error: 'Helper not found.' };
      set(s => ({ ...s, catTeam: s.catTeam.map(x => (x.id === memberId ? { ...x, certExpiry: expiry, certAt: Date.now() } : x)) })); return { ok: true };
    },
    teamClearance: (memberId, status, as0) => {
      const as = sessAs(as0);
      const actor = as && as !== 'owner' ? (S.catTeam || []).find(x => x.id === as) : null; if (!E.isHead(actor, as)) return { error: 'Only the head chef can change who is cleared for food work.' };
      if (!['cleared', 'excluded'].includes(status)) return { error: 'Choose cleared or excluded.' }; if (!(S.catTeam || []).some(x => x.id === memberId)) return { error: 'Helper not found.' };
      set(s => ({ ...s, catTeam: s.catTeam.map(x => (x.id === memberId ? { ...x, clearance: status } : x)) })); return { ok: true };
    },
    roster: id => { const b = (S.caterings || []).find(x => x.id === id); return b ? E.rosterOf(b, E.deskOf(S, id), S.catTeam || []) : null; },
    /* Van load: the driver's checklist must be complete, and an excluded person cannot sign. */
    loadTick: (id, i, on) => { if (!known(id)) return { error: 'Event not found.' }; if (!(i >= 0 && i < E.LOAD_CHECK.length)) return { error: 'No such item.' }; put(id, d => ({ ...d, load: { ...d.load, signed: null, ticks: { ...d.load.ticks, [i]: !!on } } })); return { ok: true }; },
    loadSign: (id, signer0) => {
      const signerId = sessAs(signer0);
      if (!known(id)) return { error: 'Event not found.' }; const d = E.deskOf(S, id), m = signerId && signerId !== 'owner' ? (S.catTeam || []).find(x => x.id === signerId) : null;
      if (signerId && signerId !== 'owner' && !m) return { error: 'Signer not found.' }; if (m && !E.cleared(m)) return { error: 'Refused: this person is excluded from food tasks and cannot sign the load.' };
      const miss = E.loadMissing(d); if (miss) return { error: `Refused: ${miss} checklist item${miss === 1 ? ' is' : 's are'} not ticked.` };
      const by = m ? m.name : 'Owner'; put(id, d2 => ({ ...d2, load: { ...d2.load, signed: { by, ts: Date.now() } }, log: [{ ts: Date.now(), text: 'Van load checked and signed by ' + by }, ...d2.log] })); return { ok: true };
    },
    /* Client status links: plain statuses only; they expire, can be revoked, and every use is logged. */
    linkCreate: (id, hours) => {
      if (!known(id)) return { error: 'Event not found.' }; const h = Number(hours); if (!(h >= 1 && h <= 336)) return { error: 'Choose between 1 hour and 14 days.' };
      const token = 'st-' + uid('', 12).toLowerCase() + uid('', 8).toLowerCase(), l = { token, created: Date.now(), expires: Date.now() + h * 3600000, revoked: false, log: [] };
      put(id, d => ({ ...d, links: [l, ...d.links] })); return { ok: true, token };
    },
    linkRevoke: (id, token) => { put(id, d => ({ ...d, links: d.links.map(l => (l.token === token ? { ...l, revoked: true } : l)) })); return { ok: true }; },
    /* The account manager (the caterer) is told first. The client view reads statuses only after this has run. */
    scan: id => {
      const b = (S.caterings || []).find(x => x.id === id); if (!b) return null; const d = E.deskOf(S, id), st = E.statusOf(b, d, kitOf(S, b.catererId), S.catTeam || []), fresh = Object.keys(st).filter(k => st[k] === 'warn' && !d.alerts[k]);
      if (fresh.length) { put(id, d2 => ({ ...d2, alerts: { ...d2.alerts, ...Object.fromEntries(fresh.map(k => [k, { ts: Date.now() }])) } })); fresh.forEach(k => set(s => pushN(s, 'caterer', { title: 'Needs your attention before the client asks', body: `${b.alias}: ${E.STATUS_TEXT[k].warn}.`, icon: 'alert', screen: 'cevent', params: { catering: id } }))); }
      return st;
    },
    statusView: token => {
      const ds = Object.entries(S.eventDesk || {}).filter(([k]) => k !== '_cfg'), hit = ds.find(([, d]) => (d.links || []).some(l => l.token === token));
      const log = (id, result) => put(id, d => ({ ...d, links: d.links.map(l => (l.token === token ? { ...l, log: [{ ts: Date.now(), result }, ...(l.log || [])].slice(0, 100) } : l)) }));
      if (!hit) return { error: 'This link is not valid.' };
      const [id, d] = hit, l = d.links.find(x => x.token === token), ls = E.linkState(l); if (ls !== 'ok') { log(id, ls); return { error: ls === 'expired' ? 'This link has expired.' : 'This link has been withdrawn.' }; }
      const st = A.events.scan(id), b = S.caterings.find(x => x.id === id); log(id, 'viewed');
      return { ok: true, when: b.date + ' ' + b.time, type: b.type, statuses: [['diet', 'Dietary checks'], ['safety', 'Food safety'], ['delivery', 'Delivery']].map(([k, t]) => ({ k, title: t, text: E.STATUS_TEXT[k][st[k]], tone: st[k] })) };
    },
    removeCost: (id, cid) => { put(id, d => ({ ...d, costs: d.costs.filter(c => c.id !== cid) })); return { ok: true }; },
  };
  /* Venue memory: notes people write about a place become a short briefing for the next crew. */
  A.venue = {
    list: venue => (((S.venueNotes || {})[E.venueKey(venue)]) || []),
    add: (venue, cat, text, by) => {
      const v = txt(venue); if (v.length < 2) return { error: 'Say which venue this is.' }; if (!E.VENUE_CATS.includes(cat)) return { error: 'Choose a category.' }; const t = txt(text); if (!t) return { error: 'Write the note first.' }; if (t.length > 300) return { error: 'Keep the note under 300 characters.' };
      const k = E.venueKey(v); set(s => ({ ...s, venueNotes: { ...(s.venueNotes || {}), [k]: [...((s.venueNotes || {})[k] || []), { id: uid('VN-', 4), cat, text: t, by: txt(by) || 'Team', byId: who().id, ts: Date.now(), confirms: [], flags: [] }] } })); return { ok: true };
    },
    confirm: (venue, id) => {
      const k = E.venueKey(venue), n = ((S.venueNotes || {})[k] || []).find(x => x.id === id), w = who(); if (!n) return { error: 'Note not found.' }; if (!w) return { error: 'Sign in first.' };
      if (n.byId === w.id) return { error: 'You wrote this note. Someone else has to confirm it.' };
      set(s => ({ ...s, venueNotes: { ...s.venueNotes, [k]: s.venueNotes[k].map(x => (x.id === id ? { ...x, confirms: [...(x.confirms || []).filter(c => c.id !== w.id), { id: w.id, name: w.name, ts: tick(x) }] } : x)) } })); return { ok: true };
    },
    flag: (venue, id, why) => {
      const k = E.venueKey(venue), n = ((S.venueNotes || {})[k] || []).find(x => x.id === id), w = who(); if (!n) return { error: 'Note not found.' }; if (!w) return { error: 'Sign in first.' }; const t = txt(why); if (t.length < 3) return { error: 'Say what is wrong, in a few words.' }; if (t.length > 160) return { error: 'Keep it under 160 characters.' };
      set(s => ({ ...s, venueNotes: { ...s.venueNotes, [k]: s.venueNotes[k].map(x => (x.id === id ? { ...x, flags: [...(x.flags || []), { id: w.id, name: w.name, ts: tick(x), why: t }] } : x)) } })); return { ok: true };
    },
    state: (venue, id) => { const n = A.venue.list(venue).find(x => x.id === id); return n ? E.noteState(n) : null; },
    remove: (venue, id) => { const k = E.venueKey(venue); set(s => ({ ...s, venueNotes: { ...(s.venueNotes || {}), [k]: ((s.venueNotes || {})[k] || []).filter(n => n.id !== id) } })); return { ok: true }; },
    card: venue => E.venueCard(A.venue.list(venue), txt(venue)),
    text: venue => E.venueText(A.venue.card(venue)),
  };
}
