import { mirror } from '../core/live';
import { REGS, regOf, regsOf, regCheck } from '../data/regs';
import { stockSync, defBooks, booksOf, qtyAt, withBranchQty } from '../data/books';
import * as OPb from '../data/opsrec';
import { uid, isoDay, addDays, DAYS, serviceTs, naira, setDisplay, VAT } from '../core/format';
import { DENY, adminRole, allow, hasPerm } from './gov';
import { admLog, by, cur, pushN } from './selectors';
import { callUrl, chatAllowed, chatSystem, teamNameOf, tkSet } from './partners';
import { S, set } from './core';
import { A } from './actions';
import { srvTM } from './server';
import { clean } from './access';



/* ================= meetings: FoodVerse room, Google Meet, Microsoft Teams, Zoom ================= */
const MEET_PROVIDERS = {
  fv: { name: 'FoodVerse room', note: 'Built in. Mute and camera presets are enforced. Never recorded.', built: true },
  meet: { name: 'Google Meet', host: ['meet.google.com'], create: 'https://meet.google.com/new', note: 'Create a meeting in Google Meet, then paste its link.' },
  teams: { name: 'Microsoft Teams', host: ['teams.microsoft.com', 'teams.live.com'], create: 'https://teams.microsoft.com/l/meeting/new', note: 'Create a meeting in Teams, then paste its link.' },
  zoom: { name: 'Zoom', host: ['zoom.us'], create: 'https://zoom.us/meeting/schedule', note: 'Schedule a meeting in Zoom, then paste its join link.' },
};
const MEET_GROUPS = { admins: 'All admins', csrm: 'CSRM team', restaurant: 'Restaurants', partner: 'Partners', courier: 'Couriers', chef: 'Chefs and caterers', customer: 'Customers' };
const URGENCY = { normal: 'Normal', important: 'Important', urgent: 'Urgent' };
const meetMgr = s => { if (s.session.role !== 'admin') return false; const a = s.accounts.find(x => x.email === s.session.email); return hasPerm(a && a.adminRole, '*') || ((s.admin.meet || {}).managers || []).includes(s.session.email); };
const mt = s => s.admin.meet || { providers: { fv: true }, rooms: {}, managers: [], meetings: [], log: [] };
const mSet = (s, fn) => ({ ...s, admin: { ...s.admin, meet: fn(mt(s)) } });
/* every meeting action is signed: who, what, when. It goes on the meeting and into the audit log. */
const mLog = (s, id, action, detail) => { const e = { id: uid('ML'), ts: Date.now(), by: s.session.email, name: teamNameOf(s, s.session.email), action, meeting: id || '', detail: detail || '' }; return admLog(mSet(s, m => ({ ...m, log: [e, ...(m.log || [])].slice(0, 500), meetings: id ? (m.meetings || []).map(x => x.id === id ? { ...x, log: [...(x.log || []), e] } : x) : m.meetings })), 'Meeting: ' + action, id || 'Meetings', detail || ''); };
const sysLog = (s, id, action, detail) => { const e = { id: uid('ML'), ts: Date.now(), by: 'system', name: 'FoodVerse (automatic)', action, meeting: id, detail: detail || '' }; return admLog(mSet(s, m => ({ ...m, log: [e, ...(m.log || [])].slice(0, 500), meetings: (m.meetings || []).map(x => x.id === id ? { ...x, log: [...(x.log || []), e] } : x) })), 'Meeting: ' + action, id, detail || ''); };
const meetRoom = (title, presets = {}) => { const room = 'FoodVerse-' + uid('', 10).replace(/[^A-Za-z0-9]/g, '') + Math.floor(Math.random() * 1e4); const cfg = { ...(presets.muteAll ? { 'config.startWithAudioMuted': true } : {}), ...(presets.noVideo ? { 'config.startWithVideoMuted': true } : {}) }; return { room, url: callUrl(room) + Object.entries(cfg).map(([k, v]) => '&' + k + '=' + v).join('') + '&config.subject=' + encodeURIComponent(title || 'FoodVerse meeting') }; };
const recipients = (s, aud) => { const team = s.admin.team || [], emails = new Set(), roles = new Set();
  (aud.groups || []).forEach(g => { if (g === 'admins') team.forEach(m => emails.add(m.email)); else if (g === 'csrm') team.filter(m => m.role === 'support' || m.role === 'lead').forEach(m => emails.add(m.email)); else roles.add(g); });
  (aud.people || []).forEach(p => { if (p.kind === 'admin') emails.add(p.email); else if (p.role) roles.add(p.role); });
  return { emails: [...emails], roles: [...roles] }; };
const meetNotify = (s, mtg, text, alert) => { const r = recipients(s, mtg.audience); let n = s; const title = (alert ? 'URGENT: ' : '') + mtg.title;
  r.roles.forEach(role => { n = pushN(n, role, { title: 'Meeting: ' + title, body: text, icon: 'phone', noReply: true, url: mtg.url, alert: !!alert }); });
  return n; };
const meetPing = (mtg, text, alert) => { const s0 = S, r = recipients(s0, mtg.audience); r.emails.forEach(e => chatSystem(e, text, true)); if (alert) { A.adm.urgent('Urgent meeting: ' + mtg.title, text); } r.roles.forEach(role => mirror('/push/notify', { role, title: (alert ? 'URGENT: ' : '') + 'Meeting: ' + mtg.title, body: text.slice(0, 280), url: '/' })); };
const fmtWhen = ts => new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/* ---- CSRM: ticket tags, satisfaction ratings, knowledge base, service levels, people tags ---- */
const TICKET_TAGS = ['VIP', 'Repeat issue', 'Refund', 'Allergy', 'Legal risk', 'Escalated', 'Feedback'];
const SLA_DEFAULT = { high: 60, medium: 240, normal: 480 };

/* ---- governance registers: rules live in data/regs.js; every action is checked here, signed, and needs a reason ---- */
const regCtx = () => ({ me: (S.srv && S.srv.on && S.srv.admin) || S.session.email || 'admin', can: allow, high: allow('registers') });


/* ---- books: stock, recipes, expenses, tax settings ---- */
const bk = () => booksOf(S) || defBooks();
const putB = (fn, action, target, detail) => set(s => admLog({ ...s, admin: { ...s.admin, books: fn(booksOf(s) || defBooks()) } }, action, target, detail));
export function install_meetings_0() {
A.meet = {
  setProvider: (key, on) => { if (!meetMgr(S)) return DENY; if (!MEET_PROVIDERS[key]) return { error: 'Unknown provider.' };
    const next = { ...mt(S).providers, [key]: !!on }; if (!Object.values(next).some(Boolean)) return { error: 'Keep at least one meeting option on.' };
    set(s => mLog(mSet(s, m => ({ ...m, providers: next })), '', (on ? 'Turned on ' : 'Turned off ') + MEET_PROVIDERS[key].name, 'Visible to every admin from now on')); return { ok: true }; },
  setRoom: (key, url) => { if (!meetMgr(S)) return DENY; const p = MEET_PROVIDERS[key]; if (!p || p.built) return { error: 'This option has no fixed link.' }; const u = String(url || '').trim();
    if (u) { let h; try { const x = new URL(u); if (x.protocol !== 'https:') throw 0; h = x.hostname; } catch (e) { return { error: 'Enter a full https:// link.' }; } if (!p.host.some(d => h === d || h.endsWith('.' + d))) return { error: `That does not look like a ${p.name} link (${p.host[0]}).` }; }
    set(s => mLog(mSet(s, m => ({ ...m, rooms: { ...m.rooms, [key]: u } })), '', u ? 'Set the standing ' + p.name + ' link' : 'Cleared the standing ' + p.name + ' link', u)); return { ok: true }; },
  setManagers: emails => { if (S.session.role !== 'admin' || !allow('*')) return { error: 'Only a super admin can appoint meeting managers.' }; const prev = mt(S).managers || [], add = emails.filter(e => !prev.includes(e)), rem = prev.filter(e => !emails.includes(e));
    set(s => { let n = mSet(s, m => ({ ...m, managers: emails })); add.forEach(e => { n = mLog(n, '', 'Appointed meeting manager', teamNameOf(s, e) + ' (' + e + ')'); }); rem.forEach(e => { n = mLog(n, '', 'Removed meeting manager', teamNameOf(s, e) + ' (' + e + ')'); }); return n; });
    add.forEach(e => chatSystem(e, `${teamNameOf(S, S.session.email)} made you a meeting manager. You can now choose which meeting tools are available and invite other groups.`, true)); return { ok: true }; },
  schedule: d => {
    if (S.session.role !== 'admin') return DENY; const m = mt(S), mgr = meetMgr(S); if (!mgr && !chatAllowed(S)) return { error: 'Meetings have not been turned on for you. Ask a super admin.' };
    const title = String(d.title || '').trim(); if (title.length < 3) return { error: 'Give the meeting a title.' };
    if (!m.providers[d.provider]) return { error: 'That meeting tool is switched off.' };
    const groups = d.groups || [], people = d.people || []; if (!groups.length && !people.length) return { error: 'Choose who is invited.' };
    if (!mgr && groups.some(g => g !== 'admins' && g !== 'csrm')) return { error: 'Only a meeting manager can invite restaurants, partners, couriers, chefs or customers.' };
    if (!mgr && people.some(p => p.kind !== 'admin')) return { error: 'Only a meeting manager can invite people outside the admin team.' };
    const p = MEET_PROVIDERS[d.provider]; let url = '', room = '';
    if (p.built) { const r = meetRoom(title, d.presets || {}); url = r.url; room = r.room; }
    else { url = String(d.link || '').trim() || m.rooms[d.provider] || ''; if (!url) return { error: `Create the meeting in ${p.name} (button above), then paste its link here.` }; let h; try { const x = new URL(url); if (x.protocol !== 'https:') throw 0; h = x.hostname; } catch (e) { return { error: 'Enter a full https:// link.' }; } if (!p.host.some(z => h === z || h.endsWith('.' + z))) return { error: `That does not look like a ${p.name} link.` }; }
    const now = Date.now(), start = d.when === 'later' ? new Date(d.start).getTime() : now; if (d.when === 'later' && (!Number.isFinite(start) || start < now - 60000)) return { error: 'Pick a start time in the future.' };
    const urgency = ['normal', 'important', 'urgent'].includes(d.urgency) ? d.urgency : 'normal', id = 'MT-' + Date.now().toString(36).toUpperCase().slice(-6), me = S.session.email;
    const mtg = { id, title, provider: d.provider, url, room, audience: { groups, people }, urgency, start, autoStart: d.when === 'later' && !!d.autoStart, presets: { muteAll: !!(d.presets || {}).muteAll, noVideo: !!(d.presets || {}).noVideo, reminder: !!(d.presets || {}).reminder, hostOnlyShare: !!(d.presets || {}).hostOnlyShare }, agenda: String(d.agenda || '').trim(), by: me, createdAt: now, status: d.when === 'later' ? 'scheduled' : 'live', startedBy: d.when === 'later' ? null : me, startedAt: d.when === 'later' ? null : now, log: [], remindedAt: null };
    set(s => { let n = mSet(s, x => ({ ...x, meetings: [mtg, ...(x.meetings || [])].slice(0, 200) })); return mLog(n, id, d.when === 'later' ? 'Scheduled' : 'Started now', `${title} · ${p.name} · ${URGENCY[urgency]} · invited ${[...groups.map(g => MEET_GROUPS[g]), ...people.map(x => x.name)].join(', ')}${d.when === 'later' ? ' · starts ' + fmtWhen(start) + (mtg.autoStart ? ' (auto-start)' : '') : ''}`); });
    const tail = (mtg.presets.muteAll || mtg.presets.noVideo ? ' Join with ' + [mtg.presets.muteAll && 'microphone off', mtg.presets.noVideo && 'camera off'].filter(Boolean).join(' and ') + '.' : '');
    const text = d.when === 'later' ? `Meeting "${title}" on ${p.name}, ${fmtWhen(start)}.${tail}` : `Meeting "${title}" is live on ${p.name}. Join now.${tail}`;
    set(s => meetNotify(s, mtg, text + ' ' + url, urgency === 'urgent')); meetPing(mtg, text + ' Open Meetings to join.', urgency === 'urgent'); return { ok: true, id, url };
  },
  start: id => { const x = (mt(S).meetings || []).find(y => y.id === id); if (!x) return { error: 'Meeting not found.' }; if (!meetMgr(S) && x.by !== S.session.email) return { error: 'Only the organiser or a meeting manager can start it.' }; if (x.status === 'live') return { ok: true, url: x.url };
    set(s => mLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === id ? { ...y, status: 'live', startedBy: s.session.email, startedAt: Date.now() } : y) })), id, 'Started', x.title)); const live = { ...x }; set(s => meetNotify(s, live, `"${x.title}" has started. Join now. ${x.url}`, x.urgency === 'urgent')); meetPing(live, `"${x.title}" has started. Open Meetings to join.`, x.urgency === 'urgent'); return { ok: true, url: x.url }; },
  join: id => { const x = (mt(S).meetings || []).find(y => y.id === id); if (!x) return { error: 'Meeting not found.' }; set(s => mLog(s, id, 'Joined', x.title)); return { ok: true, url: x.url }; },
  end: id => { const x = (mt(S).meetings || []).find(y => y.id === id); if (!x) return { error: 'Meeting not found.' }; if (!meetMgr(S) && x.by !== S.session.email) return { error: 'Only the organiser or a meeting manager can end it.' }; set(s => mLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === id ? { ...y, status: 'ended', endedAt: Date.now() } : y) })), id, 'Ended', x.title)); return { ok: true }; },
  minutes: (id, text) => { const x = (mt(S).meetings || []).find(y => y.id === id); if (!x) return { error: 'Meeting not found.' }; if (!meetMgr(S) && x.by !== S.session.email) return { error: 'Only the organiser or a meeting manager can write the minutes.' }; const t = String(text || '').trim(); if (t.length < 10) return { error: 'Write what was decided and who does what.' };
    set(s => mLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === id ? { ...y, minutes: { text: t, by: s.session.email, ts: Date.now() } } : y) })), id, 'Minutes recorded', t.slice(0, 120))); return { ok: true }; },
  addAction: (id, text) => { const x = (mt(S).meetings || []).find(y => y.id === id); if (!x) return { error: 'Meeting not found.' }; if (!meetMgr(S) && x.by !== S.session.email) return { error: 'Only the organiser or a meeting manager can add actions.' }; const t = String(text || '').trim(); if (t.length < 5) return { error: 'Write the action and who owns it.' };
    set(s => mLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === id ? { ...y, actions: [...(y.actions || []), { id: 'AC' + Date.now().toString(36), text: t, by: s.session.email, ts: Date.now(), done: false }] } : y) })), id, 'Action added', t.slice(0, 120))); return { ok: true }; },
  doneAction: (id, aid) => { const x = (mt(S).meetings || []).find(y => y.id === id); if (!x) return { error: 'Meeting not found.' }; if (!meetMgr(S) && x.by !== S.session.email) return { error: 'Only the organiser or a meeting manager can tick actions.' }; const a = (x.actions || []).find(z => z.id === aid); if (!a) return { error: 'Action not found.' };
    set(s => mLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === id ? { ...y, actions: y.actions.map(z => z.id === aid ? { ...z, done: !z.done, doneBy: s.session.email, doneAt: Date.now() } : z) } : y) })), id, a.done ? 'Action reopened' : 'Action done', a.text.slice(0, 120))); return { ok: true }; },
  cancel: (id, reason) => { const x = (mt(S).meetings || []).find(y => y.id === id); if (!x) return { error: 'Meeting not found.' }; if (!meetMgr(S) && x.by !== S.session.email) return { error: 'Only the organiser or a meeting manager can cancel it.' }; if (String(reason || '').trim().length < 5) return { error: 'Say why it is cancelled. Invitees are told.' };
    set(s => mLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === id ? { ...y, status: 'cancelled', endedAt: Date.now() } : y) })), id, 'Cancelled', String(reason).trim())); const c = { ...x }; set(s => meetNotify(s, c, `"${x.title}" was cancelled. ${String(reason).trim()}`, false)); meetPing(c, `"${x.title}" was cancelled. ${String(reason).trim()}`, false); return { ok: true }; },
  /* run every 20 seconds while the console is open: sends reminders and starts scheduled meetings that are set to auto-start */
  tick: () => { const now = Date.now(); (mt(S).meetings || []).forEach(x => {
    if (x.status === 'scheduled' && x.presets.reminder && !x.remindedAt && x.start - now <= 10 * 60000 && x.start > now) { set(s => sysLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === x.id ? { ...y, remindedAt: now } : y) })), x.id, 'Reminder sent', '10 minutes before')); const c = { ...x }; set(s => meetNotify(s, c, `"${x.title}" starts in 10 minutes. ${x.url}`, false)); meetPing(c, `"${x.title}" starts in 10 minutes.`, false); }
    if (x.status === 'scheduled' && x.autoStart && x.start <= now) { set(s => sysLog(mSet(s, m => ({ ...m, meetings: m.meetings.map(y => y.id === x.id ? { ...y, status: 'live', startedBy: 'system', startedAt: now } : y) })), x.id, 'Started automatically', 'Scheduled by ' + teamNameOf(s, x.by))); const c = { ...x }; set(s => meetNotify(s, c, `"${x.title}" is starting now. Join. ${x.url}`, x.urgency === 'urgent')); meetPing(c, `"${x.title}" is starting now. Open Meetings to join.`, x.urgency === 'urgent'); }
  }); },
};
Object.assign(A.desk, {
  tag: (id, tag, on) => { if (!allow('resolve')) return DENY; if (!TICKET_TAGS.includes(tag)) return { error: 'Unknown tag.' }; tkSet(id, t => ({ ...t, tags: on ? [...new Set([...(t.tags || []), tag])] : (t.tags || []).filter(x => x !== tag) })); set(s => admLog(s, on ? 'Ticket tagged' : 'Ticket tag removed', id, tag)); return { ok: true }; },
  csat: (id, stars, text) => { const n = Math.round(+stars); if (!(n >= 1 && n <= 5)) return { error: 'Pick 1 to 5 stars.' }; const tk = (S.admin.tickets || []).find(t => t.id === id); if (!tk) return { error: 'Ticket not found.' }; if (tk.csat) return { error: 'You already rated this.' };
    tkSet(id, t => ({ ...t, csat: { stars: n, text: String(text || '').trim().slice(0, 300), ts: Date.now() } })); if (n <= 2) A.adm.urgent('Low support rating on ' + id, `${n} star${n === 1 ? '' : 's'}${text ? ': ' + String(text).slice(0, 120) : ''}`); return { ok: true }; },
  setSla: v => { if (!allow('*') && !allow('assign')) return { error: 'Only a super admin or support lead can change service levels.' }; const o = {}; for (const k of ['high', 'medium', 'normal']) { const m = Math.round(+v[k]); if (!(m >= 5 && m <= 4320)) return { error: 'Targets must be between 5 minutes and 3 days.' }; o[k] = m; } set(s => admLog({ ...s, admin: { ...s.admin, sla: o } }, 'Service levels changed', 'Support desk', `Safety ${o.high}m, money ${o.medium}m, other ${o.normal}m`)); return { ok: true }; },
  kbSave: a => { if (!allow('resolve')) return DENY; const title = String(a.title || '').trim(), body = String(a.body || '').trim(); if (title.length < 4 || body.length < 20) return { error: 'Give the article a title and at least a couple of sentences.' };
    const id = a.id || 'KB-' + Date.now().toString(36).toUpperCase().slice(-5); set(s => { const list = s.admin.kb || [], one = { id, cat: String(a.cat || 'General').trim() || 'General', title, body, published: !!a.published, by: s.session.email, ts: Date.now() }; return admLog({ ...s, admin: { ...s.admin, kb: list.some(x => x.id === id) ? list.map(x => x.id === id ? { ...x, ...one } : x) : [one, ...list] } }, a.id ? 'Article edited' : 'Article created', id, title); }); return { ok: true, id }; },
  kbPublish: (id, on) => { if (!allow('resolve')) return DENY; set(s => admLog({ ...s, admin: { ...s.admin, kb: (s.admin.kb || []).map(x => x.id === id ? { ...x, published: !!on } : x) } }, on ? 'Article published to the Help screens' : 'Article hidden from the Help screens', id, '')); return { ok: true }; },
  tagParty: (key, tag, on) => { if (!allow('resolve')) return DENY; set(s => { const cur = (s.admin.ptags || {})[key] || []; return admLog({ ...s, admin: { ...s.admin, ptags: { ...(s.admin.ptags || {}), [key]: on ? [...new Set([...cur, tag])] : cur.filter(x => x !== tag) } } }, on ? 'Person tagged' : 'Person tag removed', key, tag); }); return { ok: true }; },
});
{ const rs = A.replySupport; A.replySupport = (role, thread, text, label) => { const r = rs(role, thread, text, label); if (!(r && r.error) && /^T:/.test(thread)) srvTM(role, thread.slice(2), String(text).trim()); return r; }; }
}

export function install_meetings_1() {
A.reg = {
  act: (rid, id, i, reason) => {
    const g = regOf(rid); if (!g) return { error: 'Unknown register.' };
    const rows = regsOf(S)[rid], row = rows.find(x => x.id === id); if (!row) return { error: 'Record not found.' };
    const why = regCheck(g, row, i, regCtx());
    if (why) { set(s => admLog(s, 'reg.denied', rid + ':' + id, g.acts[i] ? g.acts[i][0] + ' · ' + why : why)); return { error: why }; }
    if (String(reason || '').trim().length < 10) return { error: 'Enter a reason of at least 10 characters.' };
    const a = g.acts[i], patch = a[4] ? a[4](row, regCtx()) : {}, from = row.st;
    set(s => admLog({ ...s, admin: { ...s.admin, regs: { ...regsOf(s), [rid]: regsOf(s)[rid].map(x => x.id === id ? { ...x, ...patch, st: a[2], hist: [...(x.hist || []), { ts: Date.now(), who: regCtx().me, act: a[0], from, to: a[2], why: String(reason).trim() }] } : x) } } }, 'reg.' + a[0].toLowerCase().replace(/ /g, '-'), rid + ':' + id, `${from} → ${a[2]} · ${String(reason).trim()}`));
    return { ok: true };
  },
  evidence: (rid, id, files, reason) => {
    const g = regOf(rid); if (!g) return { error: 'Unknown register.' }; if (!allow(g.perm)) return { error: 'Your role cannot add to ' + g.nav.toLowerCase() + '.' };
    const row = (regsOf(S)[rid] || []).find(x => x.id === id); if (!row) return { error: 'Record not found.' }; if (String(reason || '').trim().length < 8) return { error: 'Say what this evidence is (at least 8 characters).' }; if (!files || !files.length) return { error: 'Attach at least one file.' }; if ((row.files || []).length + files.length > 20) return { error: 'A record can hold up to 20 files.' };
    const k = A.evidence.keep(files); if (k.error) return k;
    set(s => admLog({ ...s, admin: { ...s.admin, regs: { ...regsOf(s), [rid]: regsOf(s)[rid].map(x => x.id === id ? { ...x, files: [...(x.files || []), ...k.meta], hist: [...(x.hist || []), { ts: Date.now(), who: regCtx().me, act: 'Evidence added', from: x.st, to: x.st, why: String(reason).trim() }] } : x) } } }, 'reg.evidence', rid + ':' + id, k.meta.length + ' file(s)')); return { ok: true, files: k.meta.length };
  },
  add: (rid, rec, files) => {
    const g = regOf(rid); if (!g) return { error: 'Unknown register.' };
    if (!allow(g.perm)) return { error: 'Your role cannot add to ' + g.nav.toLowerCase() + '.' };
    const chk = A.evidence.check(files || []); if (chk.error) return chk;
    const row = { st: g.start, by: regCtx().me }; for (const [k, l, t] of g.fields) { let v = rec[k]; if (t === 'num') v = Number(v); if (t === 'bool') v = v ? 1 : 0; if (t === 'text' && !String(v || '').trim() && k !== 'n' && k !== 'ov' && k !== 'inc') { v = ''; } if ((k === 'n' || k === 'l' || k === 'o') && !String(v || '').trim()) return { error: 'Fill in ' + l.toLowerCase() + '.' }; if (t === 'num' && !Number.isFinite(v)) return { error: l + ' must be a number.' }; row[k] = v; }
    const id = (rid === 'investigations' ? 'INV' : rid === 'datarights' ? 'DR' : rid.slice(0, 2).toUpperCase()) + '-' + Math.floor(1000 + Math.random() * 9000);
    if (files && files.length) row.files = A.evidence.keep(files).meta;
    set(s => admLog({ ...s, admin: { ...s.admin, regs: { ...regsOf(s), [rid]: [{ id, ...row }, ...regsOf(s)[rid]] } } }, 'reg.add', rid + ':' + id, g.nav + (row.files ? ' · ' + row.files.length + ' file(s)' : '')));
    return { ok: true, id };
  },
};
A.books = {
  /* Count one ingredient at one branch. The first time, existing stock stays under "not given to a branch". */
  adjustAt: (k, branch, qty, reason) => { if (!allow('payouts')) return DENY; const b = bk(), g = b.ing[k]; if (!g) return { error: 'Unknown ingredient.' }; const q = Number(qty); if (!Number.isFinite(q) || q < 0) return { error: 'Enter the counted amount.' }; if (String(reason || '').trim().length < 5) return { error: 'Say why (a stock count, waste, a delivery).' };
    if (branch && !OPb.branchesOf(S, (S.rest && S.rest.id) || 'royal').some(x => x.id === branch)) return { error: 'That branch does not exist.' };
    const was = qtyAt(g, branch), ng = withBranchQty(g, branch, q); putB(x => ({ ...x, ing: { ...x.ing, [k]: ng }, mv: [{ k, d: +(q - was).toFixed(3), r: String(reason).trim() + (branch ? ' · ' + branch : ''), ts: Date.now() }, ...x.mv].slice(0, 300) }), 'stock.adjust', g.n, `${branch || 'unassigned'}: ${was} → ${q} ${g.u} · ${reason}`); return { ok: true }; },
  adjust: (k, qty, reason) => { if (!allow('payouts')) return DENY; const b = bk(), g = b.ing[k]; if (!g) return { error: 'Unknown ingredient.' }; const q = Number(qty); if (!Number.isFinite(q) || q < 0) return { error: 'Enter the counted amount.' }; if (String(reason || '').trim().length < 5) return { error: 'Say why (a stock count, waste, a delivery).' };
    putB(x => ({ ...x, ing: { ...x.ing, [k]: { ...x.ing[k], q } }, mv: [{ k, d: +(q - g.q).toFixed(3), r: String(reason).trim(), ts: Date.now() }, ...x.mv].slice(0, 300) }), 'stock.adjust', g.n, `${g.q} → ${q} ${g.u} · ${reason}`); return { ok: true }; },
  setIng: (k, patch) => { if (!allow('payouts')) return DENY; const b = bk(); if (!b.ing[k]) return { error: 'Unknown ingredient.' }; const c = patch.c == null ? b.ing[k].c : Number(patch.c), ro = patch.ro == null ? b.ing[k].ro : Number(patch.ro); if (!(c >= 0) || !(ro >= 0)) return { error: 'Cost and reorder level must be numbers.' }; putB(x => ({ ...x, ing: { ...x.ing, [k]: { ...x.ing[k], c, ro } } }), 'stock.setting', b.ing[k].n, `cost ${c}, reorder at ${ro}`); return { ok: true }; },
  setRecipe: (dish, rec) => { if (!allow('payouts')) return DENY; const clean = {}; for (const [k, q] of Object.entries(rec)) { if (!bk().ing[k]) continue; const n = Number(q); if (n > 0) clean[k] = n; } putB(x => ({ ...x, rec: { ...x.rec, [dish]: clean } }), 'recipe.set', dish, Object.keys(clean).join(', ')); return { ok: true }; },
  addExpense: e => { if (!allow('payouts')) return DENY; const amount = Math.round(Number(e.amount)); if (!(amount > 0)) return { error: 'Enter the amount.' }; if (!e.date) return { error: 'Pick the date.' }; putB(x => ({ ...x, exp: [{ id: 'EX-' + Math.floor(1000 + Math.random() * 9000), rest: e.rest || 'royal', date: e.date, cat: e.cat, amount, note: String(e.note || '').trim() }, ...x.exp] }), 'expense.add', e.cat, `₦${amount} · ${e.date}`); return { ok: true }; },
  addBs: l => { if (!allow('payouts')) return DENY; const amount = Math.round(Number(l.amount)), name = String(l.name || '').trim(); if (!name) return { error: 'Name the line.' }; if (!(amount >= 0) || !Number.isFinite(amount)) return { error: 'Enter the amount.' }; if (!['asset', 'liab'].includes(l.kind)) return { error: 'Choose asset or liability.' }; putB(x => ({ ...x, bs: [...(x.bs || []), { id: 'BS-' + Math.floor(1000 + Math.random() * 9000), kind: l.kind, name, amount }] }), 'balance.add', name, `₦${amount}`); return { ok: true }; },
  addCash: c => { if (!allow('payouts')) return DENY; const n = k => Math.round(Number(c[k]) || 0); if (!c.date) return { error: 'Pick the date.' }; if (n('float') < 0 || n('cashIn') < 0 || n('cashOut') < 0) return { error: 'Amounts cannot be negative.' }; if (c.counted === '' || c.counted == null || !(Number(c.counted) >= 0)) return { error: 'Enter the cash you counted.' }; putB(x => ({ ...x, drawer: [{ id: 'CD-' + Math.floor(1000 + Math.random() * 9000), rest: c.rest || 'royal', date: c.date, float: n('float'), cashIn: n('cashIn'), cashOut: n('cashOut'), counted: n('counted'), note: String(c.note || '').trim().slice(0, 200) }, ...(x.drawer || [])].slice(0, 2000) }), 'cash.count', c.date, `counted ₦${n('counted')}`); return { ok: true }; },
  delCash: id => { if (!allow('payouts')) return DENY; putB(x => ({ ...x, drawer: (x.drawer || []).filter(y => y.id !== id) }), 'cash.remove', id, ''); return { ok: true }; },
  delBs: id => { if (!allow('payouts')) return DENY; putB(x => ({ ...x, bs: (x.bs || []).filter(y => y.id !== id) }), 'balance.remove', id, ''); return { ok: true }; },
  delExpense: id => { if (!allow('payouts')) return DENY; putB(x => ({ ...x, exp: x.exp.filter(y => y.id !== id) }), 'expense.remove', id, ''); return { ok: true }; },
  setTax: patch => { if (!allow('*')) return DENY; const rate = patch.rate === '' || patch.rate == null ? null : Number(patch.rate); if (rate != null && !(rate >= 0 && rate <= 100)) return { error: 'Rate must be between 0 and 100.' }; if (patch.fy != null && !(Math.round(Number(patch.fy)) >= 1 && Math.round(Number(patch.fy)) <= 12)) return { error: 'Financial year month must be 1 to 12.' }; if (patch.tz != null && !['Africa/Lagos', 'Africa/Accra', 'Africa/Nairobi', 'Europe/London', 'UTC'].includes(patch.tz)) return { error: 'Choose a timezone from the list.' }; if (patch.fy != null) patch = { ...patch, fy: Math.round(Number(patch.fy)) }; putB(x => ({ ...x, tax: { ...x.tax, ...patch, rate }, svc: patch.svc != null ? Number(patch.svc) || 0 : x.svc, fee: patch.fee != null ? Number(patch.fee) || 0 : x.fee }), 'tax.setting', 'Tax settings', `${patch.name || ''} ${rate == null ? 'no rate' : rate + '%'}${patch.ver ? ' verified' : ''}`); return { ok: true }; },
  /* Reorder: turn chosen ingredient quantities into a purchase order to an active supplier. Stock only changes when goods are received. */
  reorder: ({ supplier, lines }) => { if (!allow('approve')) return DENY; const b = bk(), L = (lines || []).map(l => ({ k: l.k, q: Number(l.q) })).filter(l => l.q > 0);
    if (!L.length) return { error: 'Enter a quantity for at least one ingredient.' }; if (L.some(l => !b.ing[l.k] || !(l.q <= 100000))) return { error: 'One of the quantities is not valid.' };
    const amount = L.reduce((t, l) => t + l.q * b.ing[l.k].c, 0), items = L.map(l => `${b.ing[l.k].n} ${l.q} ${b.ing[l.k].u}`).join(', ');
    return A.part.po.create({ supplier, buyer: 'rest:royal', items, amount, lines: L }); },
  /* Receive goods against a confirmed or delivered order. Adds the counted amounts to stock once; the order becomes Delivered. */
  receive: (poId, got) => { if (!allow('payouts')) return DENY; const po = S.partners.pos.find(x => x.id === poId); if (!po || !po.lines) return { error: 'That order has no ingredient lines to receive.' };
    if (!['confirmed', 'delivered'].includes(po.status)) return { error: po.status === 'requested' ? 'Confirm the order with the supplier first.' : `A ${po.status} order cannot be received.` };
    const b = bk(); if ((b.rcv || {})[poId]) return { error: 'This order was already received into stock.' };
    const add = po.lines.map(l => ({ k: l.k, q: Number((got || {})[l.k] == null ? l.q : got[l.k]) })); if (add.some(l => !b.ing[l.k] || !(l.q >= 0))) return { error: 'Enter the quantity that arrived (0 if none).' };
    if (!add.some(l => l.q > 0)) return { error: 'Nothing arrived. Cancel or dispute the order instead.' };
    set(s => { const x = booksOf(s) || defBooks(), ing = { ...x.ing }, mv = [...x.mv]; add.forEach(l => { if (l.q > 0) { ing[l.k] = { ...ing[l.k], q: +(ing[l.k].q + l.q).toFixed(3) }; mv.unshift({ k: l.k, d: +l.q.toFixed(3), r: 'Received ' + poId, ts: Date.now() }); } });
      const pos = s.partners.pos.map(y => (y.id === poId && y.status === 'confirmed' ? { ...y, status: 'delivered', log: [...y.log, { ts: Date.now(), s: 'delivered', note: 'Received into stock' }] } : y));
      return admLog({ ...s, partners: { ...s.partners, pos }, admin: { ...s.admin, books: { ...x, ing, mv: mv.slice(0, 300), rcv: { ...(x.rcv || {}), [poId]: Date.now() } } } }, 'stock.receive', poId, add.filter(l => l.q > 0).map(l => `${l.q} ${x.ing[l.k].u} ${x.ing[l.k].n}`).join(', ')); }); return { ok: true }; },
  setObl: (id, patch) => { if (!allow('*')) return DENY; const o = bk().obl.find(x => x.id === id); if (!o) return { error: 'Unknown obligation.' }; const n = { ...o, ...patch }; if (n.st === 'Filed' && !String(n.ref || '').trim()) return { error: 'Enter the filing or payment reference before marking Filed.' }; putB(x => ({ ...x, obl: x.obl.map(y => y.id === id ? n : y) }), 'obligation.update', o.n, `${n.st}${n.due ? ' · due ' + n.due : ''}`); return { ok: true }; },
};
}

export { MEET_PROVIDERS, MEET_GROUPS, URGENCY, meetMgr, mt, mSet, mLog, sysLog, meetRoom, recipients, meetNotify, meetPing, fmtWhen, TICKET_TAGS, SLA_DEFAULT, regCtx, bk, putB };
