import React, { useEffect, useMemo, useRef, useState } from 'react';
import { A, MEET_PROVIDERS, MEET_GROUPS, URGENCY, meetMgr } from '../../store';
import { toast, Ic, saveFile } from '../../core/ui';
import { playAlert } from '../../core/attention';
import { useAdmin, Badge, Btn, Card, Seg, Ask, Field, Table, Switch } from './ui';
import { dts, age, parties } from './data';

/* Meetings: one place to start or schedule a call on the FoodVerse room, Google Meet, Microsoft Teams or Zoom.
   Super admins and the managers they appoint decide which tools are on. Every action is signed with who, what and when. */
const icsDate = ts => new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const ics = x => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FoodVerse//Meetings//EN', 'BEGIN:VEVENT', 'UID:' + x.id + '@foodverse', 'DTSTAMP:' + icsDate(Date.now()), 'DTSTART:' + icsDate(x.start || x.createdAt), 'DTEND:' + icsDate((x.start || x.createdAt) + 3600000), 'SUMMARY:' + (x.urgency === 'urgent' ? '[URGENT] ' : '') + x.title.replace(/[\r\n,;]/g, ' '), 'DESCRIPTION:' + ('Join: ' + x.url + (x.agenda ? ' Agenda: ' + x.agenda : '')).replace(/[\r\n]+/g, ' ').replace(/[,;]/g, ' '), 'URL:' + x.url, 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:Meeting soon', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
const UTONE = { normal: 'grey', important: 'amber', urgent: 'red' };
const when = ts => dts(ts), left = ts => { const m = Math.round((ts - Date.now()) / 60000); return m <= 0 ? 'now' : m < 60 ? 'in ' + m + 'm' : 'in ' + m + 'm (' + Math.floor(m / 1440 ? m / 1440 : 0) + (m >= 1440 ? 'd ' : 'd ') + Math.floor(m % 1440 / 60) + 'h)'; };
const localIn = mins => { const d = new Date(Date.now() + mins * 60000 - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

/* sound and pop-up when an urgent meeting goes live; runs for as long as the console is open */
export function MeetWatcher() {
  const { s } = useAdmin(), heard = useRef(new Set()), ms = (s.admin.meet || {}).meetings || [];
  useEffect(() => { const t = setInterval(() => { try { A.meet.tick(); } catch (e) { /* never break the console */ } }, 20000); return () => clearInterval(t); }, []);
  useEffect(() => { ms.filter(m => m.urgency === 'urgent' && m.status === 'live' && !heard.current.has(m.id)).forEach(m => { heard.current.add(m.id); if (Date.now() - (m.startedAt || 0) < 120000) { playAlert('danger'); toast('Urgent meeting live: ' + m.title, 'error'); } }); }, [ms]);
  return null;
}

export function Meetings() {
  const { s, can } = useAdmin(), me = s.session.email, m = s.admin.meet || { providers: { fv: true }, rooms: {}, managers: [], meetings: [], log: [] }, mgr = meetMgr(s), sup = can('*');
  const live = m.meetings.filter(x => x.status === 'live'), up = m.meetings.filter(x => x.status === 'scheduled').sort((a, b) => a.start - b.start), past = m.meetings.filter(x => x.status === 'ended' || x.status === 'cancelled');
  const [cancel, setCancel] = useState(null), [mn, setMn] = useState(null), [ac, setAc] = useState(null);
  const open = r => { if (r && r.error) return toast(r.error, 'error'); if (r && r.url) { try { window.open(r.url, '_blank', 'noopener'); } catch (e) { /* popup blocked */ } } };
  const card = x => (<div key={x.id} className="av-casewrap" style={{ borderColor: x.urgency === 'urgent' ? 'var(--danger)' : 'var(--line)' }}>
    <header><Badge kind={UTONE[x.urgency]} dot>{URGENCY[x.urgency]}</Badge><b>{x.title}</b><span className="av-hint">{MEET_PROVIDERS[x.provider].name}</span>{x.status === 'live' ? <Badge kind="ok" dot>Live now</Badge> : x.status === 'scheduled' ? <Badge kind="blue">{when(x.start)} · {left(x.start)}{x.autoStart ? ' · auto-start' : ''}</Badge> : <Badge kind="grey">{x.status}</Badge>}</header>
    <div style={{ padding: '10px 14px' }}>
      <div className="av-hint">Invited: {[...x.audience.groups.map(g => MEET_GROUPS[g]), ...x.audience.people.map(p => p.name)].join(', ')}</div>
      {(x.presets.muteAll || x.presets.noVideo || x.presets.hostOnlyShare) && <div className="av-hint">Presets: {[x.presets.muteAll && 'everyone muted on entry', x.presets.noVideo && 'camera off on entry', x.presets.hostOnlyShare && 'host shares screen'].filter(Boolean).join(' · ')}{x.provider !== 'fv' ? ' (guidance for the host, not enforced here)' : ''}</div>}
      {x.agenda && <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>{x.agenda}</p>}
      <div className="av-hint">Scheduled by <b>{(s.admin.team.find(t => t.email === x.by) || {}).name || x.by}</b> · {when(x.createdAt)}{x.startedAt ? <> · started by <b>{x.startedBy === 'system' ? 'FoodVerse (automatic)' : (s.admin.team.find(t => t.email === x.startedBy) || {}).name || x.startedBy}</b> · {when(x.startedAt)}</> : null}</div>
      <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
        {x.status === 'live' && <Btn kind="pri" icon="phone" onClick={() => open(A.meet.join(x.id))}>Join</Btn>}
        {x.status === 'scheduled' && (mgr || x.by === me) && <Btn kind="pri" icon="bolt" onClick={() => open(A.meet.start(x.id))}>Start now</Btn>}
        {x.status === 'live' && (mgr || x.by === me) && <Btn onClick={() => { const r = A.meet.end(x.id); if (r && r.error) toast(r.error, 'error'); }}>End meeting</Btn>}
        {(x.status === 'scheduled' || x.status === 'live') && (mgr || x.by === me) && x.status === 'scheduled' && <Btn kind="danger" onClick={() => setCancel(x)}>Cancel</Btn>}
        {x.status === 'scheduled' && <Btn onClick={() => open(A.meet.join(x.id))}>Open link</Btn>}{x.status === 'scheduled' && <Btn icon="cal" onClick={() => saveFile('meeting-' + x.id + '.ics', ics(x), 'Calendar file saved')}>Add to calendar</Btn>}
      </div>
    </div></div>);
  return (<div className="av-stack">
    <div className="av-note blue"><b>How meetings work.</b> Start a call now or schedule one, on the FoodVerse room, Google Meet, Microsoft Teams or Zoom. A super admin, or anyone they appoint as a meeting manager, decides which tools are on for all admins. Who appointed whom, who switched a tool, who scheduled, started or joined a meeting, and when, is recorded automatically and cannot be edited. FoodVerse never records calls.</div>
    <Tools m={m} mgr={mgr} sup={sup} s={s} />
    <Planner m={m} mgr={mgr} s={s} />
    {live.length > 0 && <div><h3 style={{ margin: '4px 0 8px' }}>Live now</h3>{live.map(card)}</div>}
    <div><h3 style={{ margin: '4px 0 8px' }}>Upcoming</h3>{!up.length && <p className="av-hint">Nothing scheduled.</p>}{up.map(card)}</div>
    <Card pad={false} title="Past and cancelled" sub="Latest first">
      <Table rows={past.slice(0, 20)} empty="No finished meetings yet." cols={[{ k: 't', h: 'Meeting', r: x => <><b>{x.title}</b><div className="sub">{MEET_PROVIDERS[x.provider].name} · <Badge kind={UTONE[x.urgency]}>{URGENCY[x.urgency]}</Badge></div></> }, { k: 'w', h: 'When', r: x => when(x.startedAt || x.start) }, { k: 'b', h: 'Organiser', r: x => (s.admin.team.find(t => t.email === x.by) || {}).name || x.by }, { k: 's', h: 'Outcome', r: x => <Badge kind={x.status === 'ended' ? 'ok' : 'grey'}>{x.status}</Badge> }, { k: 'a', h: 'Actions', r: x => <div className="col" style={{ gap: 4 }}>{(x.actions || []).map(a => <label key={a.id} className="av-check" style={{ margin: 0 }}><input type="checkbox" checked={!!a.done} disabled={!(mgr || x.by === me)} onChange={() => A.meet.doneAction(x.id, a.id)} aria-label={'Action: ' + a.text} /><span style={a.done ? { textDecoration: 'line-through', opacity: .6 } : null}>{a.text}</span></label>)}{x.status === 'ended' && (mgr || x.by === me) && <Btn sm onClick={() => setAc(x)}>Add action</Btn>}{!(x.actions || []).length && !(x.status === 'ended' && (mgr || x.by === me)) && '–'}</div> }, { k: 'm', h: 'Minutes', r: x => x.minutes ? <><span style={{ whiteSpace: 'pre-wrap' }}>{x.minutes.text}</span><div className="sub">{(s.admin.team.find(t => t.email === x.minutes.by) || {}).name || x.minutes.by} · {when(x.minutes.ts)}</div></> : x.status === 'ended' && (mgr || x.by === me) ? <Btn sm onClick={() => setMn(x)}>Add minutes</Btn> : '–' }]} />
    </Card>
    <Card pad={false} title="Meeting audit trail" sub="Every change and action, signed. Also written to the main audit log.">
      <Table rows={(m.log || []).slice(0, 60)} empty="Nothing yet." cols={[{ k: 'w', h: 'When', w: 140, r: e => dts(e.ts) }, { k: 'b', h: 'Who', r: e => <b>{e.name}</b> }, { k: 'a', h: 'Action', r: e => e.action }, { k: 'm', h: 'Meeting', r: e => e.meeting ? <span className="mono">{e.meeting}</span> : '–' }, { k: 'd', h: 'Detail', r: e => e.detail }]} />
    </Card>
    {ac && <Ask title={'Action: ' + ac.title} text="One clear task and who owns it, for example: Ife to review courier pay by Friday." field="Action and owner" required label="Add action" onNo={() => setAc(null)} onYes={t => { const r = A.meet.addAction(ac.id, t); if (r && r.error) { toast(r.error, 'error'); return false; } setAc(null); toast('Action added'); }} />}
    {mn && <Ask title={'Minutes: ' + mn.title} text="What was decided, and who does what by when. Signed with your name and kept on the meeting." field="Decisions and actions" required label="Save minutes" onNo={() => setMn(null)} onYes={t => { const r = A.meet.minutes(mn.id, t); if (r && r.error) { toast(r.error, 'error'); return false; } setMn(null); toast('Minutes saved'); }} />}
    {cancel && <Ask title={'Cancel ' + cancel.title + '?'} text="Everyone invited is told, with your reason." field="Reason" required danger label="Cancel meeting" onNo={() => setCancel(null)} onYes={r => { const x = A.meet.cancel(cancel.id, r); if (x && x.error) { toast(x.error, 'error'); return false; } setCancel(null); toast('Cancelled and invitees told'); }} />}
  </div>);
}

function Tools({ m, mgr, sup, s }) {
  const [rooms, setRooms] = useState(m.rooms || {}), team = s.admin.team.filter(t => t.role !== 'super');
  return (<Card title="Meeting tools" sub={mgr ? 'You decide which of these every admin can use' : 'Switched on by a super admin or meeting manager'}>
    <div className="av-tools">{Object.entries(MEET_PROVIDERS).map(([k, p]) => <div key={k} className="av-tool">
      <div className="row between"><div><b>{p.name}</b><div className="av-hint">{p.note}</div></div>{mgr ? <Switch on={!!m.providers[k]} onChange={v => { const r = A.meet.setProvider(k, v); if (r && r.error) toast(r.error, 'error'); }} label={p.name} /> : <Badge kind={m.providers[k] ? 'ok' : 'grey'}>{m.providers[k] ? 'On' : 'Off'}</Badge>}</div>
      {!p.built && mgr && <div className="row" style={{ gap: 6, marginTop: 8 }}><input className="av-input" value={rooms[k] || ''} onChange={e => setRooms({ ...rooms, [k]: e.target.value })} placeholder="Standing link (optional)" aria-label={`${p.name} standing link`} /><Btn sm onClick={() => { const r = A.meet.setRoom(k, rooms[k] || ''); if (r && r.error) toast(r.error, 'error'); else toast('Saved'); }}>Save</Btn></div>}
    </div>)}</div>
    {sup ? <div style={{ marginTop: 14 }}><h4>Meeting managers</h4><p className="av-hint" style={{ marginTop: 0 }}>Managers can switch tools on and off, and invite restaurants, partners, couriers, chefs and customers. Only you can appoint them.</p>
      <div className="row wrap" style={{ gap: 12 }}>{team.map(t => <label key={t.email} className="av-check" style={{ margin: 0 }}><input type="checkbox" checked={(m.managers || []).includes(t.email)} onChange={e => { const next = e.target.checked ? [...(m.managers || []), t.email] : (m.managers || []).filter(x => x !== t.email); const r = A.meet.setManagers(next); if (r && r.error) toast(r.error, 'error'); }} />{t.name} <small className="av-hint">({t.role})</small></label>)}{!team.length && <span className="av-hint">Add admins on the Admin team page first.</span>}</div></div>
      : <p className="av-hint" style={{ marginTop: 10 }}>Meeting managers: {(m.managers || []).map(e => (s.admin.team.find(t => t.email === e) || {}).name || e).join(', ') || 'none appointed (super admins decide)'}.</p>}
  </Card>);
}

function Planner({ m, mgr, s }) {
  const on = Object.keys(MEET_PROVIDERS).filter(k => m.providers[k]), blank = () => ({ title: '', provider: on[0] || 'fv', link: '', when: 'now', start: localIn(30), autoStart: true, urgency: 'normal', groups: ['admins'], people: [], presets: { muteAll: true, noVideo: false, reminder: true, hostOnlyShare: false }, agenda: '' });
  const [f, setF] = useState(blank), [pp, setPp] = useState(false); const p = MEET_PROVIDERS[f.provider] || MEET_PROVIDERS.fv;
  const ext = useMemo(() => (parties(s) || []).filter(x => ['customer', 'restaurant', 'chef', 'courier'].includes(x.type)).slice(0, 40), [s]);
  const grp = g => setF(x => ({ ...x, groups: x.groups.includes(g) ? x.groups.filter(y => y !== g) : [...x.groups, g] }));
  const person = (pe, on) => setF(x => ({ ...x, people: on ? [...x.people, pe] : x.people.filter(y => (y.email || y.key) !== (pe.email || pe.key)) }));
  const go = () => { const r = A.meet.schedule(f); if (r && r.error) return toast(r.error, 'error'); toast(f.when === 'later' ? 'Scheduled. Invitations sent.' : 'Started. Invitations sent.'); if (f.when === 'now' && r.url) { try { window.open(r.url, '_blank', 'noopener'); } catch (e) { /* */ } } setF(blank()); };
  return (<Card title="Start or schedule a meeting" sub="Pick the tool, the people and the settings">
    <div className="av-formgrid">
      <Field label="Title"><input className="av-input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="For example: Chargeback review with partners" aria-label="Meeting title" /></Field>
      <Field label="Tool"><select className="av-input" value={f.provider} onChange={e => setF({ ...f, provider: e.target.value })} aria-label="Meeting tool">{on.map(k => <option key={k} value={k}>{MEET_PROVIDERS[k].name}</option>)}</select></Field>
    </div>
    {!p.built && <div className="av-note" style={{ margin: '8px 0' }}><b>{p.name}</b> meetings are created in {p.name} itself. <Btn sm icon="nav" onClick={() => { try { window.open(p.create, '_blank', 'noopener'); } catch (e) { /* */ } }}>Create in {p.name}</Btn> then paste the link below{m.rooms[f.provider] ? ', or leave it empty to use the standing link' : ''}. Mute and camera presets below are guidance in the invitation: {p.name} controls those for the host.<input className="av-input" style={{ marginTop: 8 }} value={f.link} onChange={e => setF({ ...f, link: e.target.value })} placeholder={`${p.name} meeting link`} aria-label="Meeting link" /></div>}
    <h4>When</h4>
    <Seg value={f.when} onChange={v => setF({ ...f, when: v })} items={[['now', 'Start now'], ['later', 'Schedule for later']]} />
    {f.when === 'later' && <div className="row wrap" style={{ gap: 12, marginTop: 8, alignItems: 'center' }}><input type="datetime-local" className="av-input" style={{ width: 'auto' }} value={f.start} onChange={e => setF({ ...f, start: e.target.value })} aria-label="Start time" /><label className="av-check" style={{ margin: 0 }}><input type="checkbox" checked={f.autoStart} onChange={e => setF({ ...f, autoStart: e.target.checked })} />Start automatically at that time and tell everyone</label></div>}
    <h4>Urgency</h4>
    <div className="row" style={{ gap: 8 }}>{Object.entries(URGENCY).map(([k, l]) => <button key={k} type="button" className="av-chip" aria-pressed={f.urgency === k} style={f.urgency === k ? { background: k === 'urgent' ? 'var(--danger)' : 'var(--brand2)', color: '#fff' } : undefined} onClick={() => setF({ ...f, urgency: k })}>{l}</button>)}</div>
    {f.urgency === 'urgent' && <p className="av-hint">Urgent meetings play a sound for admins who have the console open, send an urgent alert to every admin's phone, email or SMS (as each set it up), and flag the invitation as urgent for restaurants, partners and the rest.</p>}
    <h4>Who is invited</h4>
    <div className="row wrap" style={{ gap: 8 }}>{Object.entries(MEET_GROUPS).map(([k, l]) => { const lock = !mgr && k !== 'admins' && k !== 'csrm'; return <button key={k} type="button" disabled={lock} title={lock ? 'Only a meeting manager can invite this group' : ''} className="av-chip" aria-pressed={f.groups.includes(k)} style={f.groups.includes(k) ? { background: 'var(--brand2)', color: '#fff' } : lock ? { opacity: .5 } : undefined} onClick={() => grp(k)}>{l}</button>; })}<button type="button" className="av-chip" aria-pressed={pp} onClick={() => setPp(!pp)}>Choose people…</button></div>
    {pp && <div className="av-picklist"><b>Admins</b><div className="row wrap" style={{ gap: 12 }}>{s.admin.team.map(t => <label key={t.email} className="av-check" style={{ margin: 0 }}><input type="checkbox" checked={f.people.some(x => x.email === t.email)} onChange={e => person({ kind: 'admin', email: t.email, name: t.name }, e.target.checked)} />{t.name}</label>)}</div>
      {mgr && <><b style={{ display: 'block', marginTop: 8 }}>Customers, restaurants, chefs and couriers</b><div className="row wrap" style={{ gap: 12 }}>{ext.map(x => <label key={x.key} className="av-check" style={{ margin: 0 }}><input type="checkbox" checked={f.people.some(y => y.key === x.key)} onChange={e => person({ kind: 'party', key: x.key, role: x.type, name: x.name }, e.target.checked)} />{x.name} <small className="av-hint">({x.type})</small></label>)}</div><p className="av-hint">In this demo each of these reaches the demo account of that kind.</p></>}</div>}
    <h4>Settings when people join</h4>
    <div className="row wrap" style={{ gap: 16 }}>{[['muteAll', 'Mute everyone on entry'], ['noVideo', 'Cameras off on entry'], ['hostOnlyShare', 'Only the host shares the screen'], ['reminder', 'Remind everyone 10 minutes before']].map(([k, l]) => <label key={k} className="av-check" style={{ margin: 0 }}><input type="checkbox" checked={!!f.presets[k]} onChange={e => setF({ ...f, presets: { ...f.presets, [k]: e.target.checked } })} />{l}</label>)}</div>
    <p className="av-hint">On the FoodVerse room, mute and camera are set for you. Recording and livestream buttons are always hidden. On Meet, Teams and Zoom these settings go into the invitation and the host sets them in that tool.</p>
    <Field label="Agenda (optional)"><textarea className="av-input" rows={2} value={f.agenda} onChange={e => setF({ ...f, agenda: e.target.value })} aria-label="Agenda" /></Field>
    <Btn kind="pri" icon="phone" onClick={go}>{f.when === 'later' ? 'Schedule and send invitations' : 'Start and send invitations'}</Btn>
  </Card>);
}
