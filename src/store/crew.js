import { S, set, pw } from './core';
import { A } from './actions';
import { uid } from '../core/format';
import * as E from '../data/events';
import * as CR from '../data/crew';
import * as X from '../data/extras';
import { pushN, catIdOf } from './selectors';
import { srvOn, tokenOf, req, srvHooks, rawReq, SV, setSV, svSave } from './server';

const txt = v => String(v == null ? '' : v).trim();
export const crewAcct = s => (s.session && s.session.role === 'crew' ? (s.accounts || []).find(a => a.role === 'crew' && a.email === s.session.email) : null) || null;
export const crewMember = s => { const a = crewAcct(s); return a ? (s.catTeam || []).find(m => m.id === a.mid) || null : null; };
/* the person acting: the owner (caterer) or a crew member signed in with their own login */
const actor = () => { const m = crewMember(S); if (S.session.role === 'crew') return m ? { id: m.id, name: m.name, head: m.head === true, crew: true } : null; if (S.session.role === 'caterer') return { id: 'owner', name: 'Owner', head: true, crew: false }; return null; };
const desk = id => E.deskOf(S, id);
const put = (id, fn) => set(s => ({ ...s, eventDesk: { ...(s.eventDesk || {}), [id]: fn(E.deskOf(s, id)) } }));
const cidOf = () => { if (S.session.role === 'crew') { const a = crewAcct(S); return (a && a.cid) || 'bellfield'; } return catIdOf(S); };
const bk = id => (S.caterings || []).find(b => b.id === id && b.catererId === cidOf());
const onEvent = (a, id) => a && (!a.crew || CR.rosterIds(desk(id)).includes(a.id));

/* ---- live server: when this device is connected, the server holds the logins, the roster seen by crew, quotas and messages. ---- */
const roleTok = () => { const r = S.session && S.session.role; return (r === 'crew' || r === 'caterer') && srvOn() && tokenOf(r) ? r : null; };
const bad = e => { try { srvHooks.error && srvHooks.error(e.message || String(e)); } catch (x) { /* nothing to tell */ } };
let chain = Promise.resolve(), lastPush = '';
const queue = fn => (chain = chain.then(fn, fn));
const staffOf = d => (d.staff || []).map(x => ({ id: x.id, name: x.name, role: x.role || '' }));
const pull = () => queue(doPull);
async function doPull() {
  const role = roleTok(); if (!role) return { off: true };
  try {
    if (role === 'caterer') {
      const evs = (S.caterings || []).filter(b => b.catererId === catIdOf(S) && !['cancelled', 'declined', 'requested', 'quoted'].includes(b.status)), snap = JSON.stringify(evs.map(b => { const d = desk(b.id); return [b.id, b.type, b.date, b.time, b.guests, b.venue, d.visible, staffOf(d)]; }));
      if (snap !== lastPush) { for (const b of evs) { const d = desk(b.id); await req('POST', '/crew/event', { id: b.id, title: b.type || 'Event', date: b.date, time: b.time, guests: b.guests, venue: b.venue || '', visible: d.visible === 'all' ? 'all' : 'rostered', staff: staffOf(d) }, role); } lastPush = snap; }
    }
    const j = await req('GET', '/crew/events', null, role), me = j.me;
    try { const mj = await req('GET', '/crew/mentor', null, role); set(s => ({ ...s, crewMentor: mj.items })); } catch (x) { /* none yet */ }
    if (role === 'crew') set(s => ({ ...s,
      accounts: [...(s.accounts || []).filter(a => !(a.role === 'crew' && a.email === me.email)), { email: me.email, role: 'crew', name: me.name, pw: '', mid: me.id, cid: me.owner, live: true }],
      catTeam: [...(s.catTeam || []).filter(m => m.id !== me.id), { id: me.id, name: me.name, role: me.role, head: me.head, shareContact: me.share, contact: me.phone || '' }],
      caterings: [...(s.caterings || []).filter(b => !(b.catererId === me.owner && j.events.some(e => e.id === b.id))), ...j.events.map(e => ({ id: e.id, alias: e.title, type: e.title, catererId: me.owner, date: e.date, time: e.time, guests: e.guests, venue: e.venue, status: 'confirmed', live: true }))] }));
    set(s => {
      const people = new Map(); j.events.forEach(e => (e.staff || []).forEach(x => { if (x.certExpiry !== undefined) people.set(x.id, x); }));
      const team = (s.catTeam || []).map(m => { const x = people.get(m.id); return x ? { ...m, certExpiry: x.certExpiry, clearance: x.clearance, head: x.head } : m; });
      if (role === 'crew') people.forEach((x, id) => { if (!team.some(m => m.id === id)) team.push({ id, name: x.name, role: x.role || '', certExpiry: x.certExpiry, clearance: x.clearance, head: x.head }); });
      return { ...s, catTeam: team, eventDesk: { ...(s.eventDesk || {}), ...Object.fromEntries(j.events.map(e => { const d = E.deskOf(s, e.id); return [e.id, { ...d, visible: e.visible, ...(role === 'crew' ? { staff: e.staff.map(({ id, name, role: r }) => ({ id, name, role: r })) } : {}), quota: e.quota, ...(e.load ? { load: e.load } : {}), ...mergeRun(d.run, e.run, role) }]; })) } };
    });
    const chat = [], contacts = {};
    for (const e of j.events.filter(x => x.mine)) { try { const t = await req('GET', '/crew/thread/' + e.id, null, role); t.msgs.forEach(m => chat.push({ id: m.id, ev: e.id, from: { id: m.from, name: m.fromName, head: m.fromHead }, vis: m.vis, to: m.to, text: m.text, ts: m.ts, ...(m.re ? { re: m.re } : {}) })); } catch (x) { /* not on it */ } if (role === 'crew') { try { contacts[e.id] = (await req('GET', '/crew/contacts/' + e.id, null, role)).contacts; } catch (x) { /* none */ } } }
    set(s => ({ ...s, crewChat: [...(s.crewChat || []).filter(m => !j.events.some(e => e.id === m.ev)), ...chat].slice(-500), ...(role === 'crew' ? { crewContacts: contacts } : {}) }));
    await hubPull(role); await privPull(role);
    return { ok: true };
  } catch (e) { return { error: e.message }; }
}
const mergeRun = (local, server, role) => { if (!server) return role === 'crew' ? { run: undefined } : {}; if (role === 'crew' || !local || (server.at || 0) > (local.at || 0)) return { run: server }; return {}; };
const privPull = async role => { if (role !== 'caterer') return; try { const j = await req('GET', '/crew/private', null, role); set(s => { const desk = { ...(s.eventDesk || {}) }; for (const [id, p] of Object.entries(j.events || {})) { const d = E.deskOf(s, id), nx = { ...d }; if (p.pay && (p.pay.at || 0) > ((d.pay || {}).at || 0)) nx.pay = p.pay; if (p.debrief && (p.debrief.saved || 0) > ((d.debrief || {}).saved || 0)) nx.debrief = p.debrief; desk[id] = nx; } return { ...s, eventDesk: desk }; }); } catch (e) { /* optional */ } };
const hubPull = async role => { try { if (role === 'crew') { const [m, o] = await Promise.all([req('GET', '/helpers/me', null, role), req('GET', '/slots/open', null, role)]); set(s => ({ ...s, helperHub: { ...(s.helperHub || {}), me: m, slots: o.slots } })); } else { const [p, o] = await Promise.all([req('GET', '/helpers/pool', null, role), req('GET', '/slots', null, role)]); set(s => ({ ...s, helperHub: { ...(s.helperHub || {}), pool: p.helpers, mine: o.slots } })); } } catch (e) { /* the hub is optional: events still work without it */ } };
const write = (path, body) => { const role = roleTok(); if (!role) return; queue(async () => { if (role === 'caterer' && !lastPush) await doPull(); try { await req('POST', path, body, role); } catch (e) { bad(e); } }); pull(); };
const live = write;

export function install_crew() {
  const wrap0 = (k, f) => { const o = A.crew[k]; A.crew[k] = (...a) => { const r = o(...a); if (r && r.ok) f(...a); return r; }; };
  A.crew = {
    actor,
    /* the caterer gives a helper a login of their own */
    invite: (memberId, email, password, head) => {
      if (S.session.role !== 'caterer') return { error: 'Only the caterer can give a login.' }; const m = (S.catTeam || []).find(x => x.id === memberId); if (!m) return { error: 'Helper not found.' };
      const em = txt(email).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return { error: 'Enter a valid email address.' };
      if ((S.accounts || []).some(a => a.email === em && !(a.role === 'crew' && a.mid === memberId))) return { error: 'That email already has an account.' };
      if (String(password || '').length < 8) return { error: 'The password needs at least 8 characters.' };
      set(s => ({ ...s, accounts: [...(s.accounts || []).filter(a => !(a.role === 'crew' && a.mid === memberId)), { email: em, role: 'crew', name: m.name, pw: pw(password), mid: memberId, cid: m.cid || undefined }], catTeam: s.catTeam.map(x => (x.id === memberId ? { ...x, email: em, head: head === true } : x)) })); return { ok: true };
    },
    setHead: (memberId, on) => { if (S.session.role !== 'caterer') return { error: 'Only the caterer decides who is head chef.' }; if (!(S.catTeam || []).some(x => x.id === memberId)) return { error: 'Helper not found.' }; set(s => ({ ...s, catTeam: s.catTeam.map(x => (x.id === memberId ? { ...x, head: !!on } : x)) })); return { ok: true }; },
    setShare: (on, phone) => { const a = actor(); if (!a || !a.crew) return { error: 'Sign in as a crew member.' }; if (on && !CR.phoneOk(phone)) return { error: 'Enter a phone number to share.' }; set(s => ({ ...s, catTeam: s.catTeam.map(x => (x.id === a.id ? { ...x, shareContact: !!on, ...(on ? { contact: txt(phone) } : {}) } : x)) })); return { ok: true }; },
    /* events this person can see: the ones they are on, plus any the owner opened to the whole crew */
    events: () => { const a = actor(); if (!a) return []; return (S.caterings || []).filter(b => b.catererId === cidOf() && b.status !== 'cancelled' && b.status !== 'declined' && !['requested', 'quoted'].includes(b.status)).map(b => ({ b, d: desk(b.id) })).filter(({ d }) => !a.crew || CR.rosterIds(d).includes(a.id) || d.visible === 'all').map(({ b, d }) => ({ id: b.id, type: b.type || 'Event', date: b.date, time: b.time, guests: b.guests, venue: b.venue || '', mine: !a.crew || CR.rosterIds(d).includes(a.id), open: d.visible === 'all' })).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time)); },
    setVisible: (ev, v) => { const a = actor(); if (!a || (a.crew && !a.head)) return { error: 'Only the owner or the head chef can change this.' }; if (!bk(ev)) return { error: 'Event not found.' }; if (!['all', 'rostered'].includes(v)) return { error: 'Choose who can see this event.' }; put(ev, d => ({ ...d, visible: v })); return { ok: true }; },
    /* chat: public to the event crew, private to the head chef and owner, or to one person */
    post: (ev, vis, to, text, re) => {
      const a = actor(); if (!a) return { error: 'Sign in first.' }; if (!bk(ev)) return { error: 'Event not found.' }; if (!onEvent(a, ev)) return { error: 'You are not on this event.' };
      if (!CR.VIS[vis]) return { error: 'Choose who can read this.' }; const t = txt(text); if (!t) return { error: 'Write a message first.' }; if (t.length > CR.MSG_MAX) return { error: `Keep it under ${CR.MSG_MAX} characters.` };
      if (vis === 'person') { const d = desk(ev); if (to !== 'owner' && !CR.rosterIds(d).includes(to)) return { error: 'Choose someone on this event.' }; if (to === a.id) return { error: 'Choose someone else.' }; } else to = null;
      if (re && !(S.crewChat || []).some(x => x.id === re && x.ev === ev)) re = null;
      const m = { id: uid('M-', 5), ev, from: { id: a.id, name: a.name, head: a.head }, vis, to, text: t, ts: Date.now(), ...(re ? { re } : {}) };
      set(s => ({ ...s, crewChat: [...(s.crewChat || []), m].slice(-500) })); return { ok: true, id: m.id };
    },
    thread: ev => { const a = actor(); if (!a) return []; const d = desk(ev); return (S.crewChat || []).filter(m => m.ev === ev && CR.canSeeMsg(m, a, d)); },
    /* quota: what each person is to cook or prepare on this event, and what they have done */
    setQuota: (ev, memberId, target) => {
      const a = actor(); if (!a || (a.crew && !a.head)) return { error: 'Only the owner or the head chef sets quotas.' }; const d = desk(ev); if (!CR.rosterIds(d).includes(memberId)) return { error: 'That person is not on this event.' };
      const n = Math.round(Number(target)); if (!(n >= 0 && n <= 5000)) return { error: 'Enter a number between 0 and 5000.' };
      put(ev, x => ({ ...x, quota: { ...(x.quota || {}), [memberId]: { target: n, done: Math.min(n, CR.quotaOf(x, memberId).done) } } })); return { ok: true };
    },
    logQuota: (ev, n) => {
      const a = actor(); if (!a || !a.crew) return { error: 'Only the person doing the work logs it.' }; const d = desk(ev); if (!CR.rosterIds(d).includes(a.id)) return { error: 'You are not on this event.' };
      const q = CR.quotaOf(d, a.id); if (!(q.target > 0)) return { error: 'No quota has been set for you yet.' }; const k = Math.round(Number(n)); if (!Number.isFinite(k) || k === 0 || Math.abs(k) > 5000) return { error: 'Enter a number of portions.' };
      const done = q.done + k; if (done > q.target) return { error: `Your quota is ${q.target}. You can log up to ${q.target - q.done} more.` }; if (done < 0) return { error: 'You cannot go below zero.' };
      put(ev, x => ({ ...x, quota: { ...x.quota, [a.id]: { ...q, done } }, log: [{ ts: Date.now(), text: `${a.name} logged ${k > 0 ? '+' : ''}${k} (${done} of ${q.target})` }, ...x.log].slice(0, 200) })); return { ok: true, done };
    },
    /* calls: a number is shown only to people on the event, and only if its owner chose to share it */
    contacts: ev => { const a = actor(); if (!a) return []; const d = desk(ev); if (!onEvent(a, ev)) return []; return (S.catTeam || []).filter(m => CR.rosterIds(d).includes(m.id) && m.id !== a.id && (m.shareContact === true || m.head === true) && CR.phoneOk(m.contact)).map(m => ({ id: m.id, name: m.name, role: m.role, tel: CR.telHref(m.contact) })); },
  };
  /* mentoring: who is speaking comes from the sign-in, never from a name picked on the screen */
  const nameOf = id => (id === 'owner' ? 'Owner' : ((S.catTeam || []).find(m => m.id === id) || {}).name || id);
  const may = () => { const a = actor(); return a && (!a.crew || a.head) ? a : null; };
  Object.assign(A.crew, {
    mentoring: () => { const a = actor(); if (!a) return []; return (S.crewMentor || []).filter(m => !a.crew || a.head || m.mentee === a.id || m.mentor === a.id).map(m => ({ ...m, menteeName: m.menteeName || nameOf(m.mentee), mentorName: m.mentorName || nameOf(m.mentor), signedByName: m.signedByName || (m.signedBy ? nameOf(m.signedBy) : '') })); },
    mentorAdd: (mentee, mentor, skill) => { if (!may()) return { error: 'Only the owner or head chef pairs people.' }; const e = X.mentorRules({ skill }, mentee, mentor); if (e) return { error: e }; const ok = id => id === 'owner' || (S.catTeam || []).some(m => m.id === id); if (!ok(mentee) || !ok(mentor)) return { error: 'Choose people on the team.' }; const id = uid('MT-', 4); set(s => ({ ...s, crewMentor: [{ id, mentee, mentor, skill: txt(skill), status: 'open', notes: [], at: Date.now() }, ...(s.crewMentor || [])] })); return { ok: true, id }; },
    mentorNote: (id, text) => { const a = actor(), m = (S.crewMentor || []).find(x => x.id === id); if (!a || !m) return { error: 'Not found.' }; if (m.status === 'signed') return { error: 'Already signed off.' }; if (a.id !== m.mentee && a.id !== m.mentor) return { error: 'Only the mentee or the mentor adds notes.' }; if (txt(text).length < 3) return { error: 'Write what was practised.' }; set(s => ({ ...s, crewMentor: s.crewMentor.map(x => (x.id === id ? { ...x, notes: [...x.notes, { ts: Date.now(), by: a.id, byName: a.name, text: txt(text) }] } : x)) })); return { ok: true }; },
    mentorSign: id => { const a = actor(), m = (S.crewMentor || []).find(x => x.id === id); if (!a || !m) return { error: 'Not found.' }; const e = X.canSign(m, a.id); if (e) return { error: e }; set(s => ({ ...s, crewMentor: s.crewMentor.map(x => (x.id === id ? { ...x, status: 'signed', signedBy: a.id, signedAt: Date.now() } : x)) })); return { ok: true }; },
  });
  wrap0('mentorAdd', (mentee, mentor, skill) => write('/crew/mentor', { mentee, mentor, skill: txt(skill) }));
  wrap0('mentorNote', (id, text) => write('/crew/mentor/note', { id, text: txt(text) }));
  wrap0('mentorSign', id => write('/crew/mentor/sign', { id }));
  const wrap = (k, f) => { const o = A.crew[k]; A.crew[k] = (...a) => { const r = o(...a); if (r && r.ok) f(...a); return r; }; };
  wrap('invite', (memberId, email, password, head) => { const m = (S.catTeam || []).find(x => x.id === memberId); live('/crew/invite', { memberId, name: m.name, role: m.role || '', email: txt(email).toLowerCase(), password, head: head === true }); if (m.certExpiry) write('/crew/cert', { memberId, expiry: m.certExpiry }); if (m.clearance && m.clearance !== 'cleared') write('/crew/clearance', { memberId, status: m.clearance }); });
  wrap('setHead', (memberId, on) => live('/crew/head', { memberId, head: !!on }));
  wrap('setVisible', () => { lastPush = ''; pull(); });
  wrap('post', (ev, vis, to, text, re) => live('/crew/msg', { ev, vis, to: vis === 'person' ? to : undefined, text: txt(text), re: re || undefined }));
  wrap('setQuota', (ev, memberId, target) => write('/crew/quota', { ev, mid: memberId, target: Math.round(Number(target)) }));
  wrap('logQuota', (ev, n) => live('/crew/log', { ev, n: Math.round(Number(n)) }));
  wrap('setShare', (on, phone) => live('/crew/share', { on: !!on, phone: txt(phone) }));
  const c0 = A.crew.contacts; A.crew.contacts = ev => { const a = actor(); if (a && a.crew && roleTok() && (S.crewContacts || {})[ev]) return S.crewContacts[ev]; return c0(ev); };
  const hasLogin = id => (S.accounts || []).some(a => a.role === 'crew' && a.mid === id);
  const ev0 = A.events; if (ev0) {
    const w = (k, f) => { const o = ev0[k]; ev0[k] = (...a) => { const r = o(...a); if (r && r.ok) f(...a); return r; }; };
    w('teamCert', (id, expiry) => { if (roleTok() && (S.session.role === 'crew' || hasLogin(id))) write('/crew/cert', { memberId: id, expiry }); });
    w('teamClearance', (id, status) => { if (roleTok() && (S.session.role === 'crew' || hasLogin(id))) write('/crew/clearance', { memberId: id, status }); });
    w('loadTick', (ev, i, on) => write('/crew/load', { ev, i, on: !!on }));
    w('loadSign', ev => write('/crew/load/sign', { ev }));
  }
  const wrapE = (k, f) => { const o = A.events[k]; A.events[k] = (...a) => { const r = o(...a); if (r && r.ok) f(...a); return r; }; };
  const isCrew = () => !!(S.session && S.session.role === 'crew'), deskOf = id => E.deskOf(S, id);
  for (const k of ['runSet', 'runOwner', 'runAdd', 'runDrop']) wrapE(k, id => { if (!isCrew()) write('/crew/run', { ev: id, run: deskOf(id).run }); });
  wrapE('runDone', (id, step, on) => { if (isCrew()) write('/crew/run/done', { ev: id, step, on: !!on }); else write('/crew/run', { ev: id, run: deskOf(id).run }); });
  for (const k of ['payRow', 'payPaid', 'payToCosts', 'debriefSave']) wrapE(k, id => { if (!isCrew()) write('/crew/private', { ev: id, pay: deskOf(id).pay || null, debrief: deskOf(id).debrief || null }); });
  A.crew.pull = pull; A.crew.liveOn = () => !!roleTok();
  /* Helper pool and open slots: everything here is decided by the server, so two phones can never both take the last seat. */
  const hub = () => (S.helperHub || {});
  const call = async (method, path, body) => { const role = roleTok(); if (!role) return { error: 'Connect to the live server first.' }; try { const r = await req(method, path, body, role); await pull(); return r; } catch (e) { return { error: e.message || 'Something went wrong.' }; } };
  A.helpers = {
    hub, live: () => !!roleTok(),
    signUp: async (url, f) => { const base = txt(url).replace(/\/$/, ''); if (!/^https?:\/\//.test(base)) return { error: 'Enter the server address your caterer gave you (it starts with https://).' };
      try { await rawReq(base, 'POST', '/helpers/register', { name: txt(f.name), email: txt(f.email).toLowerCase(), password: f.password, skills: txt(f.skills), area: txt(f.area), phone: txt(f.phone) }, null); } catch (e) { return { error: e.message }; }
      return A.crew.signIn(base, f.email, f.password); },
    setProfile: p => call('POST', '/helpers/profile', p),
    accept: id => call('POST', '/slots/accept', { id }), decline: id => call('POST', '/slots/decline', { id }),
    openSlot: b => call('POST', '/slots', b), cancelSlot: id => call('POST', '/slots/cancel', { id }),
    refresh: () => pull(),
  };

  /* a helper's own phone: sign in to the live server with the login the caterer gave, then see the same events, quota, chat and numbers */
  A.crew.signIn = async (url, email, password) => {
    const k = await A.srv.connect(url, txt(email), password); if (k.error) return k; if (k.role !== 'crew') return { error: 'This login is not a crew login.' };
    set(s => ({ ...s, session: { role: 'crew', email: txt(email).toLowerCase() } })); const r = await pull(); return r.error ? r : { ok: true };
  };
  A.removeCatTeam = (o => id => { const r = o(id); if (r && r.ok) live('/crew/remove', { memberId: id }); return r; })(A.removeCatTeam);
  if (A.events) { for (const k of ['assign', 'unassign']) { const o = A.events[k]; A.events[k] = (...a) => { const r = o(...a); if (r && r.ok && roleTok()) { lastPush = ''; pull(); } return r; }; } }
}
