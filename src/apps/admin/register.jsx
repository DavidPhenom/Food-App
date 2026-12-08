import React, { useState, useMemo } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as RG from '../../data/register';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Seg } from './ui';
import { FormAsk } from './docs';
import { adminRoleOf } from './data';
import { hasRolePerm } from '../../data/roles';

const SK = { built: 'ok', partly: 'amber', none: 'grey' }, SL = { 1: 'grey', 2: 'grey', 3: 'blue', 4: 'amber', 5: 'red' };
const download = (name, text) => { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } catch (e) { toast('Could not start the download.', 'error'); } };
export default function InfoReg() {
  const { s } = useAdmin(), [tab, setTab] = useState('cov'), [q, setQ] = useState(''), [area, setArea] = useState(''), [st, setSt] = useState(''), [pr, setPr] = useState(''), [sn, setSn] = useState(''), [ed, setEd] = useState(null), [lim, setLim] = useState(60);
  const all = useMemo(() => RG.rows(s), [s.register]), cov = useMemo(() => RG.coverage(all), [all]);
  const can = hasRolePerm(adminRoleOf(s), 'register');
  const list = all.filter(r => (!area || r.area === area) && (!st || r.state === st) && (!pr || r.prio === pr) && (!sn || String(r.sens) === sn) && (!q || (r.name + ' ' + r.areaName + ' ' + r.id).toLowerCase().includes(q.toLowerCase())));
  const tot = all.length, b = all.filter(r => r.state === 'built').length, p = all.filter(r => r.state === 'partly').length, blank = all.filter(r => !r.retention).length;
  const p0 = all.filter(r => r.prio === 'P0'), p0done = p0.filter(r => r.state === 'built').length;
  const sel = { className: 'av-input', style: { maxWidth: 190 } };
  return (<>
    <div className="av-kpis"><Kpi icon="key" label="Fields in the register" value={tot} /><Kpi icon="check" label="Built in this app" value={b} sub={Math.round(b / tot * 100) + '%'} /><Kpi icon="alert" label="Partly built" value={p} tone="amber" /><Kpi icon="shield" label="Launch-critical (P0) built" value={p0done + ' of ' + p0.length} tone={p0done < p0.length ? 'amber' : ''} /><Kpi icon="help" label="No retention period set" value={blank} tone={blank ? 'amber' : ''} /></div>
    <div className="av-note">This is a register and a specification, not a promise that every item is captured. “Built” means this app already holds that information. Retention periods, mandatory or optional choices, who may see each field and lawful bases are left blank: set by you or your adviser. Sensitivity levels and priorities are proposals you can change. Each change is signed in the audit log.</div>
    <div className="row" style={{ margin: '8px 0', gap: 8, flexWrap: 'wrap' }}><Seg value={tab} onChange={setTab} items={[['cov', 'Coverage'], ['reg', 'Register', list.length], ['arch', 'Architecture'], ['cls', 'Classes']]} /><div className="grow" />
      <Btn icon="download" onClick={() => download('foodverse-information-register.csv', RG.csv(list))}>Download {list.length} rows (CSV)</Btn></div>
    {tab === 'cov' && <Card pad={false}><Table rows={cov} cols={[{ k: 'n', h: '#', r: c => c.n }, { k: 'a', h: 'Area', r: c => <button type="button" className="av-link" onClick={() => { setArea(c.id); setTab('reg'); }}>{c.name}</button> }, { k: 'p', h: 'Priority', r: c => <Badge kind={c.prio === 'P0' ? 'red' : c.prio === 'P1' ? 'amber' : 'grey'}>{c.prio}</Badge> }, { k: 't', h: 'Fields', r: c => c.total }, { k: 'b', h: 'Built', r: c => c.built }, { k: 'q', h: 'Partly', r: c => c.partly }, { k: 'x', h: 'Not yet', r: c => c.none },
      { k: 'c', h: 'Covered', r: c => <div style={{ minWidth: 120 }}><div style={{ height: 8, background: 'var(--line,#e5e7eb)', borderRadius: 4, overflow: 'hidden' }}><div style={{ width: c.pct + '%', height: '100%', background: 'var(--brand,#16a34a)' }} /></div><div className="sub">{c.pct}%</div></div> }]} /></Card>}
    {tab === 'arch' && <Card title="Central information architecture" sub="Record once, link to the right records, reuse everywhere. Each area belongs to one domain."><Table rows={RG.DOMAINS.map(([id, n]) => { const as = cov.filter(c => RG.DOMAIN_OF[RG.AREAS.find(a => a.n === c.n).id] === id); const f = as.reduce((x, c) => x + c.total, 0), bt = as.reduce((x, c) => x + c.built + c.partly / 2, 0); return { id, n, as, f, pct: f ? Math.round(bt / f * 100) : null }; })} cols={[{ k: 'n', h: 'Domain', r: d => <b>{d.n}</b> }, { k: 'a', h: 'Areas', r: d => d.as.length ? d.as.map(c => c.n + '. ' + c.name).join('; ') : <span className="sub">Holds records from other domains (reports, audit)</span> }, { k: 'f', h: 'Fields', r: d => d.f || '' }, { k: 'p', h: 'Covered', r: d => d.pct == null ? '' : d.pct + '%' }]} /></Card>}
    {tab === 'cls' && <Card title="Sensitivity classes and priorities" sub="Proposed starting points from the paper">
      <Table rows={Object.entries(RG.LEVELS).map(([k, v]) => ({ k, v, n: all.filter(r => String(r.sens) === k).length }))} cols={[{ k: 'k', h: 'Class', r: r => <Badge kind={SL[r.k]}>{r.k}</Badge> }, { k: 'v', h: 'Meaning', r: r => r.v }, { k: 'n', h: 'Fields', r: r => r.n }]} />
      <div style={{ height: 12 }} /><Table rows={Object.entries(RG.PRIORITY).map(([k, v]) => ({ k, v, n: all.filter(r => r.prio === k).length }))} cols={[{ k: 'k', h: 'Priority', r: r => <b>{r.k}</b> }, { k: 'v', h: 'Meaning', r: r => r.v }, { k: 'n', h: 'Fields', r: r => r.n }]} /></Card>}
    {tab === 'reg' && <><div className="row" style={{ gap: 8, flexWrap: 'wrap', margin: '8px 0' }}>
      <input className="av-input" style={{ maxWidth: 220 }} placeholder="Search fields" aria-label="Search fields" value={q} onChange={e => { setQ(e.target.value); setLim(60); }} />
      <select {...sel} aria-label="Area" value={area} onChange={e => { setArea(e.target.value); setLim(60); }}><option value="">All areas</option>{RG.AREAS.map(a => <option key={a.id} value={a.id}>{a.n}. {a.name}</option>)}</select>
      <select {...sel} aria-label="Status" value={st} onChange={e => setSt(e.target.value)}><option value="">Any status</option>{Object.entries(RG.STATE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <select {...sel} aria-label="Priority" value={pr} onChange={e => setPr(e.target.value)}><option value="">Any priority</option>{Object.keys(RG.PRIORITY).map(k => <option key={k} value={k}>{k}</option>)}</select>
      <select {...sel} aria-label="Class" value={sn} onChange={e => setSn(e.target.value)}><option value="">Any class</option>{Object.entries(RG.LEVELS).map(([k, v]) => <option key={k} value={k}>{k} {v}</option>)}</select>
      {(q || area || st || pr || sn) && <Btn onClick={() => { setQ(''); setArea(''); setSt(''); setPr(''); setSn(''); }}>Clear</Btn>}</div>
      <Card pad={false}><Table rows={list.slice(0, lim)} empty="No fields match." cols={[{ k: 'i', h: 'ID', r: r => <span className="sub">{r.id}</span> }, { k: 'n', h: 'Field', r: r => <><b>{r.name}</b><div className="sub">{r.areaName}</div></> }, { k: 's', h: 'Class', r: r => <Badge kind={SL[r.sens]}>{r.sens} {RG.LEVELS[r.sens]}</Badge> }, { k: 'p', h: 'Priority', r: r => r.prio }, { k: 'st', h: 'Status', r: r => <><Badge kind={SK[r.state]}>{RG.STATE[r.state]}</Badge>{r.module && <div className="sub">{r.module}</div>}</> },
        { k: 'r', h: 'Retention', r: r => r.retention || <span className="sub">not set</span> }, { k: 'x', h: '', r: r => can ? <Btn sm onClick={() => setEd(r)}>Edit</Btn> : null }]} /></Card>
      {list.length > lim && <div className="row" style={{ justifyContent: 'center', margin: 10 }}><Btn onClick={() => setLim(lim + 100)}>Show more ({list.length - lim} left)</Btn></div>}</>}
    {ed && <FormAsk title={ed.name} text={ed.areaName + ' · ' + ed.id} label="Save" onNo={() => setEd(null)}
      init={{ desc: ed.desc, access: ed.access, verify: ed.verify, retention: ed.retention, mand: ed.mand || '', prio: ed.prio, sens: String(ed.sens), dept: ed.dept }}
      onYes={v => { const r = A.register.edit(ed.id, v, v.reason); if (r && r.error) toast(r.error, 'error'); else { toast('Saved and logged.'); setEd(null); } }}
      fields={[{ k: 'desc', label: 'Description (what it means)' }, { k: 'retention', label: 'Retention period (set by you or your adviser)' }, { k: 'access', label: 'Who may see it' }, { k: 'verify', label: 'How it is verified' }, { k: 'dept', label: 'Responsible department' }, { k: 'mand', label: 'Mandatory or optional', type: 'select', options: [['', 'Not set'], ['Mandatory', 'Mandatory'], ['Optional', 'Optional']] }, { k: 'prio', label: 'Priority', type: 'select', options: Object.keys(RG.PRIORITY).map(k => [k, k + ' ' + RG.PRIORITY[k]]) }, { k: 'sens', label: 'Sensitivity class', type: 'select', options: Object.entries(RG.LEVELS).map(([k, v]) => [k, k + ' ' + v]) }, { k: 'reason', label: 'Why', type: 'area', required: true }]} />}
  </>);
}
