import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as FL from '../../data/fleet';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg } from './ui';
import { FormAsk } from './docs';
import { dt, parties } from './data';

const run = (r, ok) => { if (r && r.error) { toast(r.error, 'error'); return false; } toast(ok); return true; };
export default function Welfare() {
  const { s } = useAdmin(), [tab, setTab] = useState('open'), [ask, setAsk] = useState(null), F = FL.fleetOf(s), st = FL.stats(F), cour = parties(s).filter(p => p.type === 'courier');
  const rows = tab === 'open' ? F.reports.filter(r => r.status !== 'closed') : F.reports;
  const acts = r => r.status === 'closed' ? null : <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><Btn kind="pri" onClick={() => setAsk({ t: 'checkin', r })}>{r.checkin ? 'Check in again' : 'Check in'}</Btn><Btn onClick={() => setAsk({ t: 'note', r })}>Note</Btn><Btn onClick={() => setAsk({ t: 'close', r })}>Close</Btn></div>;
  return (<>
    <div className="av-kpis"><Kpi icon="users" label="Open reports" value={st.open} /><Kpi icon="alert" label="High seriousness" value={st.high} tone={st.high ? 'red' : ''} /><Kpi icon="clock" label="Not yet checked in with" value={st.noContact} tone={st.noContact ? 'amber' : ''} /></div>
    <div className="av-note">If a courier is in danger now, contact emergency services first. This screen records what happened and that someone checked in. Accidents, harassment and high-seriousness reports cannot be closed until a check-in is recorded.</div>
    <div className="row" style={{ gap: 8, margin: '8px 0', flexWrap: 'wrap' }}><Seg value={tab} onChange={setTab} items={[['open', 'Open', st.open], ['all', 'All reports'], ['rules', 'Dispatch rules']]} /><div className="grow" /><Btn kind="pri" icon="users" onClick={() => setAsk({ t: 'new' })}>Report</Btn></div>
    {tab !== 'rules' && <Card pad={false}><Table rows={rows} empty="No reports." cols={[{ k: 'i', h: 'Report', r: r => <><b className="mono">{r.id}</b><div className="sub">{dt(r.at)}</div></> }, { k: 'c', h: 'Courier', r: r => <><b>{r.name}</b><div className="sub">{FL.KINDS[r.kind]}{r.order ? ' · ' + r.order : ''}</div></> },
      { k: 'w', h: 'What happened', r: r => <>{r.what}{r.checkin && <div className="sub">Checked in by {r.checkin.by}: {r.checkin.note}</div>}{r.notes.map((n, i) => <div key={i} className="sub">Note, {n.by}: {n.text}</div>)}{r.closed && <div className="sub">Closed by {r.closed.by}: {r.closed.outcome}</div>}</> },
      { k: 's', h: 'Seriousness', r: r => <Badge kind={r.sev === 'high' ? 'red' : r.sev === 'medium' ? 'amber' : 'grey'}>{FL.SEV[r.sev]}</Badge> }, { k: 't', h: 'Status', r: r => <Badge kind={FL.TONE[r.status]}>{FL.STATUS[r.status]}</Badge> }, { k: 'x', h: '', r: acts }]} /></Card>}
    {tab === 'rules' && <Card title="Dispatch rules" sub="Starting values. Super admin only. 0 turns a rule off."><div className="row" style={{ gap: 16, flexWrap: 'wrap' }}><div>Longest shift: <b>{F.cfg.maxShiftHours} hours</b></div><div>Most orders at once: <b>{F.cfg.maxActiveOrders}</b></div><Btn onClick={() => setAsk({ t: 'rules' })}>Change</Btn></div><div className="sub" style={{ marginTop: 8 }}>These are written down for your team. The courier app does not yet enforce them.</div></Card>}
    {ask && ask.t === 'new' && <FormAsk title="Report a courier welfare concern" label="Save report" onNo={() => setAsk(null)} init={{ kind: 'other', sev: 'medium' }} onYes={v => { const p = cour.find(x => x.key === v.key); if (run(A.fleet.report({ ...v, name: p ? p.name : v.key }), 'Report saved.')) setAsk(null); }} fields={[{ k: 'key', label: 'Courier', type: 'select', required: true, options: [['', 'Choose'], ...cour.map(p => [p.key, p.name])] }, { k: 'kind', label: 'What happened', type: 'select', options: Object.entries(FL.KINDS) }, { k: 'sev', label: 'How serious', type: 'select', options: Object.entries(FL.SEV) }, { k: 'order', label: 'Order reference (optional)' }, { k: 'what', label: 'Details', type: 'area', required: true }]} />}
    {ask && ask.t === 'checkin' && <FormAsk title={'Check in: ' + ask.r.name} label="Record check-in" onNo={() => setAsk(null)} onYes={v => { if (run(A.fleet.checkin(ask.r.id, v.note), 'Check-in recorded.')) setAsk(null); }} fields={[{ k: 'note', label: 'How the courier is, and what was said', type: 'area', required: true }]} />}
    {ask && ask.t === 'note' && <FormAsk title={'Note on ' + ask.r.id} label="Save" onNo={() => setAsk(null)} onYes={v => { if (run(A.fleet.note(ask.r.id, v.text), 'Saved.')) setAsk(null); }} fields={[{ k: 'text', label: 'Note', type: 'area', required: true }]} />}
    {ask && ask.t === 'close' && <FormAsk title={'Close ' + ask.r.id} label="Close report" onNo={() => setAsk(null)} onYes={v => { if (run(A.fleet.close(ask.r.id, v.outcome), 'Closed.')) setAsk(null); }} fields={[{ k: 'outcome', label: 'Outcome', type: 'area', required: true }]} />}
    {ask && ask.t === 'rules' && <FormAsk title="Dispatch rules" label="Save" onNo={() => setAsk(null)} init={{ maxShiftHours: String(F.cfg.maxShiftHours), maxActiveOrders: String(F.cfg.maxActiveOrders) }} onYes={v => { if (run(A.fleet.setCfg(v), 'Saved.')) setAsk(null); }} fields={[{ k: 'maxShiftHours', label: 'Longest shift (hours)', type: 'number', required: true }, { k: 'maxActiveOrders', label: 'Most orders at once', type: 'number', required: true }]} />}
  </>);
}
