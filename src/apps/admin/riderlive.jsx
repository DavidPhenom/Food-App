import React, { useState } from 'react';
import { A } from '../../store';
import { Badge, Btn, Card, Table, Field } from './ui';
import { dt } from './data';
import { mapLink, flagLine } from '../../data/geo';
import { KINDS } from '../../data/locperm';
import { useStore } from '../../store';
import { toast } from '../../core/ui';

/* Where riders on shift are, for safety and fast help. The reason is required, every look is audited, and the rider can see it. */
export function RiderLive({ s }) {
  const [why, setWhy] = useState(''), [rows, setRows] = useState(null), [err, setErr] = useState(''), [trail, setTrail] = useState(null), [busy, setBusy] = useState(false);
  const connected = !!(s.srv && s.srv.on);
  const look = async () => { setBusy(true); setErr(''); setTrail(null); const r = await A.srvPost('/admin/riders/live', { reason: why }); setBusy(false); if (r.error) { setRows(null); return setErr(r.error); } setRows(r.riders); };
  const tr = async (x, hours) => { const r = await A.srvPost('/admin/riders/' + x.id + '/trail', { reason: why, hours }); if (r.error) return setErr(r.error); setTrail({ name: x.name, hours, pts: r.trail }); };
  return (<div className="av-stack">
    <div className="av-note"><b>Safety tool, not a tracker.</b> You see a rider only while they are online, never off shift. You must say why, each look is written to the audit log, and the rider sees the time, your role and your reason. The trail is deleted after 30 days. A rider can hide their position from customers, but not from this screen while on shift. They are told this.</div>
    {!connected && <div className="av-note warn">Connect the live server (Live server page) to see riders. Positions are only kept on the server.</div>}
    <Card title="Look at riders on shift" sub="Needs a reason of at least 12 characters">
      <div className="av-row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}><div style={{ flex: '1 1 320px' }}><Field label="Why do you need this?"><input className="av-input" value={why} onChange={e => setWhy(e.target.value)} placeholder="e.g. Customer says the rider is lost, order FV-1042" /></Field></div><Btn kind="pri" disabled={!connected || busy || why.trim().length < 12} onClick={look}>{busy ? 'Looking…' : 'Show riders on shift'}</Btn></div>
      {err && <div className="av-note warn" role="alert" style={{ marginTop: 10 }}>{err}</div>}
    </Card>
    {rows && <Card pad={false} title={rows.length + ' on shift'} sub={'Looked at ' + dt(Date.now())}><Table rows={rows} empty="No rider is online right now." cols={[{ k: 'n', h: 'Rider', r: x => <b>{x.name}</b> }, { k: 'p', h: 'Position', r: x => <a href={mapLink(x)} target="_blank" rel="noreferrer">{x.lat}, {x.lng}</a> }, { k: 'a', h: 'Last update', r: x => <Badge kind={x.ageSec > 120 ? 'amber' : 'green'}>{x.ageSec < 60 ? 'just now' : Math.round(x.ageSec / 60) + ' min ago'}</Badge> }, { k: 'c', h: 'Location check', r: x => x.flags && x.flags.length ? <Badge kind="amber" title={flagLine(x.flags)}>Check: {flagLine(x.flags)}</Badge> : <Badge kind="green">Looks normal</Badge> }, { k: 'o', h: 'Online since', r: x => dt(x.since) }, { k: 't', h: '', r: x => <Btn sm onClick={() => tr(x, 8)}>Last 8 h trail</Btn> }]} /></Card>}
    {trail && <Card title={trail.name + ': last ' + trail.hours + ' h'} sub={trail.pts.length + ' points (logged as a second look)'}>{trail.pts.length ? <ol className="sub" style={{ margin: 0, paddingLeft: 18 }}>{trail.pts.slice(-30).map((p, i) => <li key={i}>{dt(p.ts)} · <a href={mapLink(p)} target="_blank" rel="noreferrer">{p.lat}, {p.lng}</a></li>)}</ol> : <div className="sub">No points in that time.</div>}</Card>}
    <LocChoice />
  </div>);
}

/* Who may choose to hide their location. Everyone else is always shared during a delivery. */
export function LocChoice() {
  const s = useStore(), list = A.locperm.list(), [k, setK] = useState('rider'), [v, setV] = useState(''), [why, setWhy] = useState(''), [rv, setRv] = useState({});
  const kind = KINDS.find(x => x[0] === k);
  const add = () => { const r = A.locperm.grant(k, v, why); if (r.error) return toast(r.error, 'error'); setV(''); setWhy(''); toast('Choice given'); };
  return (<Card title="Who may switch their location off" sub="Default: nobody. Every courier's location is shared with the customer during a delivery, and they cannot turn it off.">
    <div className="av-note">Give the choice only where there is a reason (a rider with a safety concern, a fleet with its own rules, a zone with poor signal). The ones you list can switch sharing on and off in their app. Everyone else sees no switch. Every change is recorded with your reason.</div>
    <div className="av-row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', margin: '10px 0' }}>
      <Field label="For"><select className="av-input" value={k} onChange={e => setK(e.target.value)} aria-label="Who the choice is for">{KINDS.map(x => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></Field>
      <Field label={kind[2]}><input className="av-input" value={v} onChange={e => setV(e.target.value)} aria-label="Rider, fleet or zone" /></Field>
      <div style={{ flex: '1 1 240px' }}><Field label="Why (recorded)"><input className="av-input" value={why} onChange={e => setWhy(e.target.value)} aria-label="Reason" /></Field></div>
      <Btn kind="pri" onClick={add}>Give the choice</Btn></div>
    <Table rows={list} empty="Nobody has the choice. Location is always shared." cols={[{ k: 'a', h: 'For', r: g => <b>{(KINDS.find(x => x[0] === g.kind) || [])[1]}: {g.value}</b> }, { k: 'b', h: 'Why', r: g => g.reason }, { k: 'c', h: 'Given by', r: g => g.by + ' · ' + dt(g.at) }, { k: 'd', h: '', r: g => <div className="av-row" style={{ gap: 6 }}><input className="av-input" placeholder="Why take it back" aria-label="Reason to take back" value={rv[g.id] || ''} onChange={e => setRv({ ...rv, [g.id]: e.target.value })} /><Btn sm kind="danger" onClick={() => { const r = A.locperm.revoke(g.id, rv[g.id]); if (r.error) toast(r.error, 'error'); else toast('Taken back'); }}>Take back</Btn></div> }]} />
  </Card>);
}
