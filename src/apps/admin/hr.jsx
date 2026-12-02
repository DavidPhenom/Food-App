import { flagLine } from '../../data/geo';
import React, { useState, useMemo, useEffect } from 'react';
import { A } from '../../store';
import { toast, Ic, noteExport } from '../../core/ui';
import { naira } from '../../core/format';
import { RESTAURANTS } from '../../data/seed';
import * as HR from '../../data/hr';
import * as WA from '../../data/workaccess';
import * as HO from '../../data/hrops';
import { Register } from '../attendui';
import { Badge, Btn, Card, Kpi, Table, Seg, Field, Drawer, Ask, useAdmin } from './ui';
import { can } from './data';
import { ROLES } from '../../data/roles';
import { WorkQueue, RosterTab, TipsTab, RemitTab, GrievTab, DataTab, SignoffCard, opsLimitsFields } from './hrops';
import { askText } from '../../core/asktext';

const money = v => naira(Math.round(v || 0));
const run = (r, ok) => { if (r && r.error) toast(r.error, 'error'); else if (ok) toast(ok); return !(r && r.error); };
const today = () => HR.iso(Date.now());
const tone = st => ({ active: 'ok', onboarding: 'indigo', leave: 'amber', suspended: 'red', offboarded: 'grey' })[st] || 'grey';
const ltone = st => ({ approved: 'ok', pending: 'amber', rejected: 'red', cancelled: 'grey' })[st] || 'grey';
const download = (name, rows) => { try { noteExport(name, HR.csv(rows)); const b = new Blob([HR.csv(rows)], { type: 'text/csv' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } catch (e) { toast('Could not start the download here.', 'error'); } };
const orgs = () => [['fv', 'FoodVerse'], ...RESTAURANTS.map(r => [r.id, r.name])];
const nameOf = (d, k) => (d.find(p => p.key === k) || {}).name || k;

export function HrConsole() {
  const { s } = useAdmin(), [tab, setTab] = useState('queue'), [sel, setSel] = useState(null);
  const hr = HR.hrOf(s), dir = useMemo(() => HR.directory(s), [s]), edit = can(s, 'hr');
  const pend = hr.leave.filter(l => l.status === 'pending').length;
  return (<div className="av-stack">
    <Seg value={tab} onChange={setTab} items={[['queue', 'Work queue', HO.queue(s, HO.monday(HR.iso(Date.now()))).filter(x => x.sev === 'high').length || null], ['over', 'Overview'], ['people', 'People', dir.length], ['time', 'Time off and attendance', pend || null], ['roster', 'Roster and forecast'], ['pay', 'Payroll'], ['tips', 'Tips and pools'], ['remit', 'Remittances'], ['griev', 'Grievances'], ['data', 'Data protection'], ['perf', 'Performance'], ['hire', 'Hiring'], ['train', 'Training'], ['pol', 'Policies'], ['rep', 'Reports'], ['acc', 'Where staff sign in'], ['act', 'Activity log'], ['set', 'Settings']]} />
    {!edit && <div className="av-note">You can view HR records but not change them. Your role is not an HR role.</div>}
    {tab === 'queue' && <WorkQueue dir={dir} go={setTab} open={setSel} />}
    {tab === 'roster' && <RosterTab dir={dir} edit={edit} />}
    {tab === 'tips' && <TipsTab dir={dir} edit={edit} />}
    {tab === 'remit' && <RemitTab edit={edit} />}
    {tab === 'griev' && <GrievTab edit={edit} />}
    {tab === 'data' && <DataTab edit={edit} />}
    {tab === 'over' && <Overview dir={dir} open={setSel} go={setTab} />}
    {tab === 'people' && <People dir={dir} edit={edit} open={setSel} />}
    {tab === 'time' && <Time dir={dir} edit={edit} />}
    {tab === 'pay' && <Payroll dir={dir} edit={edit} />}
    {tab === 'perf' && <Perf dir={dir} edit={edit} />}
    {tab === 'hire' && <Hiring edit={edit} />}
    {tab === 'train' && <Training dir={dir} edit={edit} />}
    {tab === 'pol' && <Policies dir={dir} edit={edit} />}
    {tab === 'rep' && <Reports dir={dir} />}
    {tab === 'acc' && <AccessMap />}
    {tab === 'act' && <HrActivity />}
    {tab === 'set' && <HrSettings />}
    {sel && <PersonDrawer pkey={sel} onClose={() => setSel(null)} edit={edit} />}
  </div>);
}

function Overview({ dir, open, go }) {
  const { s } = useAdmin(), hc = HR.headcount(s), al = HR.hrAlerts(s), hr = HR.hrOf(s), now = today();
  const out = dir.filter(p => HR.onLeaveToday(s, p.key)), inNow = hr.att.filter(a => !a.out && a.date === now);
  return (<>
    <div className="av-kpis"><Kpi icon="users" label="People on file" value={hc.live} sub={hc.exits12 + ' left in 12 months'} /><Kpi icon="cal" label="Away today" value={out.length} sub={out.map(p => p.name).slice(0, 2).join(', ') || 'Nobody'} /><Kpi icon="clock" label="Clocked in now" value={inNow.length} /><Kpi icon="alert" label="Needs attention" value={al.length} tone={al.length ? 'warn' : undefined} onClick={() => go('time')} /></div>
    <Card title="Needs attention" sub="Expired papers, training due, leave waiting, contracts ending">
      <Table rows={al.map(a => ({ ...a, id: a.k }))} empty="Nothing needs attention." onRow={a => open(a.who)} cols={[{ k: 't', h: 'What' }, { k: 'sev', h: 'Priority', w: 90, r: a => <Badge kind={a.sev === 'high' ? 'red' : 'amber'}>{a.sev === 'high' ? 'High' : 'Soon'}</Badge> }]} /></Card>
    <Card title="Headcount by type"><Table rows={Object.entries(hc.by).map(([k, v]) => ({ id: k, k, ...v }))} cols={[{ k: 'k', h: 'Type', r: r => HR.KINDS[r.k] }, { k: 'active', h: 'Active', right: true }, { k: 'onboarding', h: 'Onboarding', right: true }, { k: 'leave', h: 'On leave', right: true }, { k: 'left', h: 'Left', right: true }]} /></Card>
  </>);
}

/* ---------- people ---------- */
function People({ dir, edit, open }) {
  const [q, setQ] = useState(''), [kind, setKind] = useState('all'), [st, setSt] = useState('all'), [add, setAdd] = useState(null);
  const rows = dir.filter(p => (kind === 'all' || p.kind === kind) && (st === 'all' || p.status === st) && (!q || (p.name + ' ' + (p.email || '') + ' ' + (p.title || '')).toLowerCase().includes(q.toLowerCase())));
  const save = () => { if (run(A.hr.addPerson(add), 'Person added with a starting checklist.')) setAdd(null); };
  return (<Card title="Everyone" sub="Staff, restaurant teams, couriers and chefs in one list" right={edit && <Btn kind="pri" icon="plus" onClick={() => setAdd({ kind: 'staff', name: '', email: '', phone: '', title: '', org: 'royal', start: today() })}>Add person</Btn>}>
    <div className="av-toolbar" style={{ marginBottom: 12 }}><input className="av-input" style={{ maxWidth: 260 }} placeholder="Search name, email or job" value={q} onChange={e => setQ(e.target.value)} aria-label="Search people" />
      <select className="av-input" style={{ maxWidth: 190 }} value={kind} onChange={e => setKind(e.target.value)} aria-label="Type"><option value="all">All types</option>{Object.entries(HR.KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <select className="av-input" style={{ maxWidth: 160 }} value={st} onChange={e => setSt(e.target.value)} aria-label="Status"><option value="all">Any status</option>{Object.entries(HR.STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
    <Table rows={rows.map(p => ({ ...p, id: p.key }))} empty="Nobody matches." onRow={p => open(p.key)} cols={[{ k: 'n', h: 'Name', r: p => <><b>{p.name}</b><div className="sub">{p.email || p.phone || ''}</div></> }, { k: 't', h: 'Job', r: p => p.title || '—' }, { k: 'k', h: 'Type', r: p => HR.KINDS[p.kind] }, { k: 'o', h: 'Works for', r: p => p.orgName }, { k: 's', h: 'Status', r: p => <Badge kind={tone(p.status)}>{HR.STATUS[p.status]}</Badge> }]} />
    {add && <Ask title="Add a person" text="They start with the onboarding checklist for their type." label="Add" onNo={() => setAdd(null)} onYes={save} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}>
      <Field label="Type"><select className="av-input" value={add.kind} onChange={e => setAdd({ ...add, kind: e.target.value })} aria-label="Worker type">{Object.entries(HR.KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      {add.kind === 'restaurant' && <Field label="Restaurant"><select className="av-input" value={add.org} onChange={e => setAdd({ ...add, org: e.target.value })} aria-label="Restaurant">{RESTAURANTS.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>}
      <Field label="Full name"><input className="av-input" value={add.name} onChange={e => setAdd({ ...add, name: e.target.value })} aria-label="Full name" /></Field>
      <Field label="Email"><input className="av-input" value={add.email} onChange={e => setAdd({ ...add, email: e.target.value })} aria-label="Email" /></Field>
      <Field label="Phone"><input className="av-input" value={add.phone} onChange={e => setAdd({ ...add, phone: e.target.value })} aria-label="Phone" /></Field>
      <Field label="Job title"><input className="av-input" value={add.title} onChange={e => setAdd({ ...add, title: e.target.value })} aria-label="Job title" /></Field>
      <Field label="Start date"><input type="date" className="av-input" value={add.start} onChange={e => setAdd({ ...add, start: e.target.value })} aria-label="Start date" /></Field></div>} />}
  </Card>);
}

function PersonDrawer({ pkey, onClose, edit }) {
  const { s } = useAdmin(), p = HR.personOf(s, pkey), hr = HR.hrOf(s), [tab, setTab] = useState('profile'), [f, setF] = useState(null), [ask, setAsk] = useState(null), [doc, setDoc] = useState(null);
  useEffect(() => { try { A.hr.viewPerson(pkey); } catch (e) { /* logging must never block the page */ } }, [pkey]);
  if (!p) return <Drawer title="Not found" onClose={onClose}><div className="av-empty">This person is no longer on file.</div></Drawer>;
  const tasks = HR.tasksOf(p), left = p.offTasks || [], docs = HR.docsOf(p), tr = HR.trainingOf(s, p), bal = HR.eligibleForLeave(p) ? HR.leaveBalance(s, p.key) : null, att = HR.attendanceStats(s, p.key, today().slice(0, 8) + '01', today());
  const form = f || { name: p.name, email: p.email || '', phone: p.phone || '', title: p.title || '', start: p.start || '', probationEnd: p.probationEnd || '', mgr: p.mgr || '', emergency: p.emergency || { name: '', phone: '', rel: '' }, bank: p.bank || { bank: '', acct: '', holder: '' }, contract: p.contract, notes: p.notes || '', allow: (p.pay.allow || []), ded: (p.pay.ded || []), kpi: p.pay.kpi || { amt: '', min: 4 } };
  const set = patch => setF({ ...form, ...patch });
  const save = () => { const r = A.hr.update(p.key, { name: form.name, email: form.email, phone: form.phone, title: form.title, start: form.start, probationEnd: form.probationEnd, mgr: form.mgr, emergency: form.emergency, bank: form.bank, contract: form.contract, notes: form.notes, pay: { allow: form.allow.filter(a => a.name && +a.amt > 0), ded: form.ded.filter(a => a.name && +a.amt > 0), ...(+(form.kpi || {}).amt > 0 ? { kpi: { amt: +form.kpi.amt, min: +form.kpi.min || 4 } } : {}) } }); if (run(r, 'Saved.')) setF(null); };
  const pick = (k, v) => set({ contract: { ...form.contract, [k]: v } });
  const lines = (key, label) => <Field label={label}>{form[key].map((a, i) => <div key={i} className="row" style={{ gap: 6, marginBottom: 6 }}><input className="av-input" placeholder="Name" value={a.name} disabled={!edit} onChange={e => set({ [key]: form[key].map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} aria-label={label + ' name'} /><input className="av-input" style={{ maxWidth: 120 }} type="number" min="0" placeholder="₦" value={a.amt} disabled={!edit} onChange={e => set({ [key]: form[key].map((x, j) => (j === i ? { ...x, amt: e.target.value } : x)) })} aria-label={label + ' amount'} />{edit && <Btn sm onClick={() => set({ [key]: form[key].filter((_, j) => j !== i) })}>Remove</Btn>}</div>)}{edit && <Btn sm onClick={() => set({ [key]: [...form[key], { name: '', amt: '' }] })}>Add line</Btn>}</Field>;
  const tab2 = [['profile', 'Profile'], ['onb', p.status === 'offboarded' ? 'Leaving' : 'Checklist', tasks.filter(t => !t.done).length || null], ['docs', 'Papers', docs.filter(d => ['expired', 'expiring', 'missing'].includes(HR.DOC_STATE(d))).length || null], ['time', 'Time'], ['pay', 'Pay'], ['perf', 'Performance'], ['train', 'Training']];
  return (<Drawer wide title={p.name} sub={`${HR.KINDS[p.kind]} · ${p.title || 'No job title'} · ${p.orgName}`} onClose={onClose} tabs={tab2} tab={tab} setTab={setTab} badge={<Badge kind={tone(p.status)}>{HR.STATUS[p.status]}</Badge>}
    foot={edit && tab === 'profile' || edit && tab === 'pay' ? <><Btn onClick={() => setF(null)} disabled={!f}>Discard</Btn><Btn kind="pri" disabled={!f} onClick={save}>Save changes</Btn></> : null}>
    {tab === 'profile' && <div className="av-stack" style={{ gap: 12 }}>
      <Field label="Full name"><input className="av-input" value={form.name} disabled={!edit} onChange={e => set({ name: e.target.value })} aria-label="Full name" /></Field>
      <div className="av-grid2"><Field label="Email"><input className="av-input" value={form.email} disabled={!edit} onChange={e => set({ email: e.target.value })} aria-label="Email" /></Field><Field label="Phone"><input className="av-input" value={form.phone} disabled={!edit} onChange={e => set({ phone: e.target.value })} aria-label="Phone" /></Field></div>
      <div className="av-grid2"><Field label="Job title"><input className="av-input" value={form.title} disabled={!edit} onChange={e => set({ title: e.target.value })} aria-label="Job title" /></Field><Field label="Reports to"><input className="av-input" value={form.mgr} disabled={!edit} onChange={e => set({ mgr: e.target.value })} aria-label="Reports to" /></Field></div>
      <div className="av-grid2"><Field label="Start date"><input type="date" className="av-input" value={form.start} disabled={!edit} onChange={e => set({ start: e.target.value })} aria-label="Start date" /></Field><Field label="Probation ends"><input type="date" className="av-input" value={form.probationEnd} disabled={!edit} onChange={e => set({ probationEnd: e.target.value })} aria-label="Probation ends" /></Field></div>
      <div className="av-grid2"><Field label="Contract"><select className="av-input" value={form.contract.type} disabled={!edit} onChange={e => pick('type', e.target.value)} aria-label="Contract type">{Object.entries(HR.CONTRACTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>{form.contract.type === 'fixed' && <Field label="Contract ends"><input type="date" className="av-input" value={form.contract.end || ''} disabled={!edit} onChange={e => pick('end', e.target.value)} aria-label="Contract end date" /></Field>}</div>
      <Field label="Emergency contact"><div className="av-grid2"><input className="av-input" placeholder="Name" value={form.emergency.name || ''} disabled={!edit} onChange={e => set({ emergency: { ...form.emergency, name: e.target.value } })} aria-label="Emergency contact name" /><input className="av-input" placeholder="Phone" value={form.emergency.phone || ''} disabled={!edit} onChange={e => set({ emergency: { ...form.emergency, phone: e.target.value } })} aria-label="Emergency contact phone" /></div></Field>
      {p.kind === 'staff' && <AccessCard p={p} edit={edit} />}
      <Field label="Notes (HR only)"><textarea className="av-input" rows={3} value={form.notes} disabled={!edit} onChange={e => set({ notes: e.target.value })} aria-label="Notes" /></Field>
      {edit && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {p.status === 'onboarding' && <Btn onClick={() => run(A.hr.setStatus(p.key, 'active'), 'Marked active.')}>Mark active</Btn>}
        {p.status === 'active' && <Btn onClick={() => run(A.hr.setStatus(p.key, 'suspended'), 'Suspended.')}>Suspend</Btn>}
        {p.status === 'suspended' && <Btn onClick={() => run(A.hr.setStatus(p.key, 'active'), 'Reinstated.')}>Reinstate</Btn>}
        {p.status !== 'offboarded' && <Btn kind="danger" onClick={() => setAsk('off')}>Record leaving</Btn>}
        {p.status === 'offboarded' && <Btn onClick={() => run(A.hr.setStatus(p.key, 'active'), 'Reinstated.')}>Reinstate</Btn>}</div>}
      {p.status === 'offboarded' && <div className="av-note">Left {p.end}. Reason: {p.reason}</div>}
      <div className="av-note"><b>What this does:</b> Suspend, reinstate and leaving change the employment record: pay, rota, clock-in and leave. They do not lock the person out of the app. To stop someone signing in to the courier, chef or restaurant app, use <b>People &gt; Suspend</b>. The two are separate on purpose, so a payroll decision never silently cuts off an account, and an account block never silently ends employment.</div></div>}
    {tab === 'onb' && <div className="av-stack" style={{ gap: 10 }}>
      {p.status === 'offboarded' && <><b>Leaving checklist</b>{left.map(t => <label key={t.id} className="av-check"><input type="checkbox" checked={!!t.done} disabled={!edit} onChange={() => run(A.hr.toggleTask(p.key, t.id, true))} />{t.t}</label>)}</>}
      <b>{p.status === 'offboarded' ? 'Joining checklist' : 'Joining checklist'}</b>{tasks.map(t => <label key={t.id} className="av-check"><input type="checkbox" checked={!!t.done} disabled={!edit} onChange={() => run(A.hr.toggleTask(p.key, t.id))} />{t.t}{t.done && t.by ? <small> · {t.by}</small> : null}</label>)}
      <div className="av-note">{tasks.filter(t => !t.done).length ? tasks.filter(t => !t.done).length + ' steps left.' : 'All done. You can mark this person active.'}</div></div>}
    {tab === 'docs' && <div className="av-stack" style={{ gap: 10 }}>
      <Table rows={docs.map((d, i) => ({ ...d, id: d.id || 'd' + i }))} empty="No papers on file." cols={[{ k: 'name', h: 'Paper', r: d => d.name || d.t || d.type }, { k: 'x', h: 'Expires', r: d => d.exp || '—' }, { k: 's', h: 'State', r: d => { const st = HR.DOC_STATE(d); return <Badge kind={st === 'ok' ? 'ok' : st === 'review' ? 'indigo' : 'red'}>{({ ok: 'Fine', review: 'To check', expiring: 'Expiring', expired: 'Expired', missing: 'Missing' })[st]}</Badge>; } }, { k: 'a', h: '', right: true, r: d => edit && !d.linked ? <Btn sm kind="danger" onClick={() => run(A.hr.delDoc(p.key, d.id))}>Remove</Btn> : d.linked ? <span className="av-hint">Verified in People</span> : null }]} />
      {edit && <Btn onClick={() => setDoc({ name: '', exp: '' })}>Add a paper</Btn>}
      {doc && <Ask title="Add a paper" text="Record a contract, certificate or ID that HR holds." label="Save" onNo={() => setDoc(null)} onYes={() => { if (run(A.hr.setDoc(p.key, doc), 'Added.')) setDoc(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}><Field label="Name"><input className="av-input" value={doc.name} onChange={e => setDoc({ ...doc, name: e.target.value })} aria-label="Paper name" /></Field><Field label="Expires (optional)"><input type="date" className="av-input" value={doc.exp} onChange={e => setDoc({ ...doc, exp: e.target.value })} aria-label="Paper expiry" /></Field></div>} />}</div>}
    {tab === 'time' && <div className="av-stack" style={{ gap: 10 }}>
      {bal ? <Table rows={bal.map(b => ({ ...b, id: b.t }))} cols={[{ k: 'l', h: 'Leave' }, { k: 'ent', h: 'Per year', right: true }, { k: 'taken', h: 'Taken', right: true }, { k: 'pend', h: 'Waiting', right: true }, { k: 'left', h: 'Left', right: true }]} /> : <div className="av-note">Self-employed workers do not have leave balances.</div>}
      <div className="av-note">This month: {att.days} days, {att.hours.toFixed(1)} hours, {att.late} late{att.open ? ', ' + att.open + ' still clocked in' : ''}.</div>
      <Table rows={hr.leave.filter(l => l.key === p.key).map(l => ({ ...l }))} empty="No leave requests." cols={[{ k: 'f', h: 'Dates', r: l => l.from + ' to ' + l.to }, { k: 't', h: 'Type', r: l => HR.LEAVE_TYPES[l.type].l }, { k: 'd', h: 'Days', right: true, r: l => l.days }, { k: 's', h: 'Status', r: l => <Badge kind={ltone(l.status)}>{l.status}</Badge> }]} /></div>}
    {tab === 'pay' && <div className="av-stack" style={{ gap: 12 }}>
      {p.contract.type === 'gig' ? <div className="av-note">Couriers and chefs are paid per delivery or job through Payouts, not payroll.</div> : <>
        <div className="av-grid2"><Field label="Paid"><select className="av-input" value={form.contract.basis} disabled={!edit} onChange={e => pick('basis', e.target.value)} aria-label="Pay basis">{Object.entries(HR.BASIS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label={form.contract.basis === 'hourly' ? 'Rate per hour (₦)' : 'Monthly pay before tax (₦)'}><input className="av-input" type="number" min="0" value={form.contract.rate || ''} disabled={!edit} onChange={e => pick('rate', e.target.value)} aria-label="Pay rate" /></Field></div>
        {lines('allow', 'Allowances each month')}{lines('ded', 'Fixed deductions each month')}
        <Field label="Bonus tied to the latest review score"><div className="av-grid2"><input className="av-input" type="number" min="0" placeholder="Bonus amount (₦)" value={form.kpi.amt} disabled={!edit} onChange={e => set({ kpi: { ...form.kpi, amt: e.target.value } })} aria-label="KPI bonus amount" /><select className="av-input" value={form.kpi.min} disabled={!edit} onChange={e => set({ kpi: { ...form.kpi, min: e.target.value } })} aria-label="Lowest score that earns it">{[3, 3.5, 4, 4.5, 5].map(n => <option key={n} value={n}>Score {n} or more</option>)}</select></div><small className="muted">Paid in a month only when the person's latest review (Performance tab) reaches this score. Not paid when there is no review.</small></Field>
        <AdjBox p={p} edit={edit} /></>}
      <Field label="Bank for pay"><div className="av-stack" style={{ gap: 6 }}><input className="av-input" placeholder="Bank" value={form.bank.bank || ''} disabled={!edit} onChange={e => set({ bank: { ...form.bank, bank: e.target.value } })} aria-label="Bank" /><input className="av-input" placeholder="Account number" inputMode="numeric" value={form.bank.acct || ''} disabled={!edit} onChange={e => set({ bank: { ...form.bank, acct: e.target.value.replace(/\D/g, '').slice(0, 10) } })} aria-label="Account number" /><input className="av-input" placeholder="Account name" value={form.bank.holder || ''} disabled={!edit} onChange={e => set({ bank: { ...form.bank, holder: e.target.value } })} aria-label="Account name" /></div></Field>
      <div className="av-note">Rates and bank details are private to HR and finance.</div></div>}
    {tab === 'perf' && <PerfBody p={p} edit={edit} />}
    {tab === 'train' && <div className="av-stack" style={{ gap: 8 }}><Table rows={tr.map(c => ({ ...c }))} empty="No courses for this type." cols={[{ k: 'title', h: 'Course', r: c => <>{c.title}{c.must && <small> · required</small>}</> }, { k: 'd', h: 'Done', r: c => c.date || '—' }, { k: 'e', h: 'Expires', r: c => c.exp || '—' }, { k: 's', h: '', r: c => <Badge kind={c.st === 'done' ? 'ok' : c.st === 'todo' ? 'grey' : 'red'}>{({ done: 'Done', todo: 'Not done', expiring: 'Expiring', expired: 'Expired' })[c.st]}</Badge> }]} /></div>}
    {ask === 'off' && <Ask title={'Record ' + p.name + ' leaving'} text="This starts the leaving checklist and ends their payroll from now." label="Record" danger field="Reason for leaving" required onNo={() => setAsk(null)} onYes={v => { if (run(A.hr.setStatus(p.key, 'offboarded', v), 'Recorded.')) setAsk(null); }} />}
  </Drawer>);
}

/* ---------- time off and attendance ---------- */
function Time({ dir, edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), [dec, setDec] = useState(null), [fix, setFix] = useState(null), [req, setReq] = useState(null), [hol, setHol] = useState({ date: '', name: '' }), [view, setView] = useState('leave');
  const pend = hr.leave.filter(l => l.status === 'pending'), recent = hr.leave.filter(l => l.status !== 'pending').slice(0, 15);
  const attRows = hr.att.slice(0, 40);
  const lcols = [{ k: 'p', h: 'Who', r: l => <b>{nameOf(dir, l.key)}</b> }, { k: 'f', h: 'Dates', r: l => l.from + ' to ' + l.to }, { k: 't', h: 'Type', r: l => HR.LEAVE_TYPES[l.type].l }, { k: 'd', h: 'Days', right: true, r: l => l.days }];
  const time = ts => ts ? new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';
  const hhmm = ts => ts ? new Date(ts).toTimeString().slice(0, 5) : '';
  return (<>
    <Seg value={view} onChange={setView} items={[['leave', 'Leave'], ['att', 'Attendance'], ['reg', 'Register', (A.hr.corrs().filter(c => c.status === 'open').length) || null], ['hol', 'Holidays']]} />
    {view === 'leave' && <><Card title="Waiting for a decision" right={edit && <Btn onClick={() => setReq({ key: dir.find(p => HR.eligibleForLeave(p))?.key || '', type: 'annual', from: today(), to: today(), note: '' })}>Record leave</Btn>}>
      <Table rows={pend} empty="No requests waiting." cols={[...lcols, { k: 'n', h: 'Note', r: l => l.note || '—' }, { k: 'a', h: '', right: true, r: l => edit ? <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}><Btn sm kind="pri" onClick={() => run(A.hr.decideLeave(l.id, true), 'Approved.')}>Approve</Btn><Btn sm onClick={() => setDec(l)}>Decline</Btn></div> : null }]} /></Card>
      <Card title="Recently decided"><Table rows={recent} empty="Nothing yet." cols={[...lcols, { k: 's', h: 'Status', r: l => <Badge kind={ltone(l.status)}>{l.status}</Badge> }, { k: 'b', h: 'By', r: l => l.decidedBy || '—' }]} /></Card></>}
    {view === 'att' && <Card title="Latest clock-ins" sub="Staff clock in from their phone. Corrections need a reason and are logged.">
      <Table rows={attRows} empty="Nobody has clocked in yet." cols={[{ k: 'p', h: 'Who', r: a => <b>{nameOf(dir, a.key)}</b> }, { k: 'd', h: 'Date', r: a => a.date }, { k: 'i', h: 'In', r: a => time(a.in) + (a.late ? ' (late)' : '') }, { k: 'br', h: 'Breaks', r: a => (a.breaks || []).length ? (a.breaks || []).map(b => time(b.s) + '–' + (b.e ? time(b.e) : 'now')).join(', ') : <span className="muted">none</span> }, { k: 'o', h: 'Out', r: a => a.out ? time(a.out) : <Badge kind="amber">{HR.onBreak(a) ? 'On break' : 'Still in'}</Badge> }, { k: 'g', h: 'Location', r: a => !a.geo ? <span className="muted">not checked</span> : a.geo.flags && a.geo.flags.length ? <Badge kind="amber">Check: {flagLine(a.geo.flags)}</Badge> : <Badge kind="green">{a.geo.d} m, looks normal</Badge> }, { k: 'h', h: 'Hours', right: true, r: a => HR.hoursOf(a).toFixed(1) }, { k: 'e', h: '', right: true, r: a => a.edited ? <Badge kind="grey">Corrected</Badge> : edit ? <Btn sm onClick={() => setFix({ a, in: hhmm(a.in), out: hhmm(a.out) })}>Correct</Btn> : null }]} /></Card>}
    {view === 'reg' && <Register hr who={k => nameOf(dir, k)} />}
    {view === 'hol' && <Card title="Public holidays" sub="Days listed here do not count against leave or contracted days. Add Eid and any others for your year."><Table rows={hr.hol} cols={[{ k: 'date', h: 'Date' }, { k: 'name', h: 'Holiday' }, { k: 'x', h: '', right: true, r: h => edit ? <Btn sm kind="danger" onClick={() => run(A.hr.delHoliday(h.id))}>Remove</Btn> : null }]} />
      {edit && <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}><input type="date" className="av-input" style={{ maxWidth: 170 }} value={hol.date} onChange={e => setHol({ ...hol, date: e.target.value })} aria-label="Holiday date" /><input className="av-input" style={{ maxWidth: 240 }} placeholder="Name" value={hol.name} onChange={e => setHol({ ...hol, name: e.target.value })} aria-label="Holiday name" /><Btn kind="pri" onClick={() => { if (run(A.hr.addHoliday(hol.date, hol.name), 'Added.')) setHol({ date: '', name: '' }); }}>Add</Btn></div>}</Card>}
    {dec && <Ask title="Decline this request" text={nameOf(dir, dec.key) + ', ' + dec.from + ' to ' + dec.to} label="Decline" danger field="Reason the person will see" required onNo={() => setDec(null)} onYes={v => { if (run(A.hr.decideLeave(dec.id, false, v), 'Declined.')) setDec(null); }} />}
    {fix && <Ask title="Correct this record" text={nameOf(dir, fix.a.key) + ', ' + fix.a.date} label="Save" field="Why is this being corrected?" required onNo={() => setFix(null)} extra={<div className="av-grid2" style={{ marginTop: 10 }}><Field label="In"><input type="time" className="av-input" value={fix.in} onChange={e => setFix({ ...fix, in: e.target.value })} aria-label="Clock in time" /></Field><Field label="Out"><input type="time" className="av-input" value={fix.out} onChange={e => setFix({ ...fix, out: e.target.value })} aria-label="Clock out time" /></Field></div>}
      onYes={v => { const mk = t => (t ? new Date(fix.a.date + 'T' + t).getTime() : null); if (run(A.hr.editAtt(fix.a.id, { in: mk(fix.in), out: mk(fix.out), note: v }), 'Corrected.')) setFix(null); }} />}
    {req && <Ask title="Record leave for someone" text="Use this for leave agreed outside the app. It is approved by deciding it from the waiting list." label="Record" onNo={() => setReq(null)} onYes={() => { if (run(A.hr.requestLeave(req.key, req), 'Added to the waiting list.')) setReq(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}>
      <Field label="Who"><select className="av-input" value={req.key} onChange={e => setReq({ ...req, key: e.target.value })} aria-label="Person">{dir.filter(p => HR.eligibleForLeave(p)).map(p => <option key={p.key} value={p.key}>{p.name}</option>)}</select></Field>
      <Field label="Type"><select className="av-input" value={req.type} onChange={e => setReq({ ...req, type: e.target.value })} aria-label="Leave type">{Object.entries(HR.LEAVE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.l}</option>)}</select></Field>
      <div className="av-grid2"><Field label="First day"><input type="date" className="av-input" value={req.from} onChange={e => setReq({ ...req, from: e.target.value })} aria-label="First day" /></Field><Field label="Last day"><input type="date" className="av-input" value={req.to} onChange={e => setReq({ ...req, to: e.target.value })} aria-label="Last day" /></Field></div></div>} />}
  </>);
}


/* one-off bonuses and deductions for a person, with the balance still to be recovered */
function AdjBox({ p, edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), list = (hr.adj || []).filter(a => a.key === p.key), [d, setD] = useState({ kind: 'deduct', label: '', amt: '', reason: '', period: today().slice(0, 7) }), owed = HR.owedOf(hr, p.key), cap = hr.cfg.dedCapPct == null ? 50 : hr.cfg.dedCapPct;
  return (<div className="av-stack" style={{ gap: 8 }} data-testid="adj-box"><b>One-off bonus or deduction</b>
    {owed > 0 && <div className="av-note amber" data-testid="adj-owed">Still to be recovered from this person: {money(owed)}. At most {cap}% of take-home is taken each month; the rest carries over.</div>}
    <Table rows={list.map(a => ({ ...a }))} empty="None yet." cols={[{ k: 'l', h: 'What', r: a => <><b>{a.label}</b><br /><small className="muted">{a.reason}</small></> }, { k: 'k', h: 'Type', r: a => (a.kind === 'bonus' ? 'Bonus' : 'Deduction') }, { k: 'a', h: 'Amount', right: true, r: a => money(a.amt) }, { k: 'r', h: 'Left', right: true, r: a => (a.kind === 'deduct' ? money(a.rem) : '') }, { k: 's', h: '', r: a => (a.status === 'open' ? (edit ? <span className="row" style={{ gap: 6 }}>{a.kind === 'deduct' && ['courier', 'chef'].includes(p.kind) && <Btn sm onClick={() => { const r = A.hr.recoverFromWallet(a.id); if (r && r.error) toast(r.error, 'error'); else toast('Took ' + money(r.took) + (r.left ? ', ' + money(r.left) + ' still owed' : '. Settled.')); }}>Take from earnings</Btn>}<Btn sm onClick={async () => { const w = await askText('Why are you cancelling this?'); if (w) run(A.hr.cancelAdj(a.id, w), 'Cancelled.'); }}>Cancel</Btn></span> : 'Open') : <Badge kind={a.status === 'done' ? 'ok' : 'grey'}>{a.status === 'done' ? 'Settled' : 'Cancelled'}</Badge>) }]} />
    {edit && <div className="av-stack" style={{ gap: 6 }}><div className="av-grid2"><select className="av-input" value={d.kind} onChange={e => setD({ ...d, kind: e.target.value })} aria-label="Type"><option value="deduct">Deduction</option><option value="bonus">Bonus</option></select><input type="month" className="av-input" value={d.period} onChange={e => setD({ ...d, period: e.target.value })} aria-label="Starts in month" /></div>
      <div className="av-grid2"><input className="av-input" placeholder="Name, e.g. Stock loss" value={d.label} onChange={e => setD({ ...d, label: e.target.value })} aria-label="Item name" /><input className="av-input" type="number" min="0" placeholder="Amount (₦)" value={d.amt} onChange={e => setD({ ...d, amt: e.target.value })} aria-label="Item amount" /></div>
      <input className="av-input" placeholder="Reason (kept on record)" value={d.reason} onChange={e => setD({ ...d, reason: e.target.value })} aria-label="Item reason" />
      <Btn onClick={() => { if (run(A.hr.addAdj(p.key, d), 'Added.')) setD({ ...d, label: '', amt: '', reason: '' }); }}>Add</Btn></div>}</div>);
}

/* ---------- payroll ---------- */
function Payroll({ dir, edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), [short, setShort] = useState(null), [pay, setPay] = useState(null), [force, setForce] = useState(null), [open, setOpen] = useState(null), [per, setPer] = useState(today().slice(0, 7)), [emp, setEmp] = useState('fv');
  const allow = can(s, 'payouts'), r = hr.runs.find(x => x.id === open), rdy = hr.cfg.pension.emp != null && (hr.cfg.bands || []).length > 0;
  return (<>
    {!rdy && <div className="av-note">Pension rates and tax bands have not been entered, so payslips show tax as 0 and no pension. Enter them under Settings from the current official rates before you run payroll for real.</div>}
    <Card title="Prepare a run" sub="Prepared by HR, approved and paid by finance (a different admin when there is more than one)">
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><input type="month" className="av-input" style={{ maxWidth: 170 }} value={per} onChange={e => setPer(e.target.value)} aria-label="Month" /><select className="av-input" style={{ maxWidth: 220 }} value={emp} onChange={e => setEmp(e.target.value)} aria-label="Employer">{orgs().map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>{edit && <Btn kind="pri" onClick={() => { const x = A.hr.createRun(per, emp); if (run(x, 'Draft prepared.')) setOpen(x.id); }}>Prepare draft</Btn>}{edit && <Btn data-testid="run-all" onClick={() => { const x = A.hr.createAllRuns(per); if (run(x)) toast(x.made.length + ' draft' + (x.made.length === 1 ? '' : 's') + ' prepared' + (x.skipped.length ? ', ' + x.skipped.length + ' skipped (' + x.skipped.map(k => k.why).filter(Boolean)[0] + ')' : '') + '.'); }}>Prepare every employer</Btn>}{allow && <Btn data-testid="approve-all" onClick={() => { const x = A.hr.approveRuns(per); if (run(x)) toast(x.done.length + ' approved' + (x.stuck.length ? ', ' + x.stuck.length + ' need a look: ' + (x.stuck[0].why || '') : '') + '.'); }}>Approve all drafts</Btn>}</div>
      {edit && <div className="row" style={{ gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}><span>Most that deductions may take from take-home pay each month</span><input className="av-input" type="number" min="0" max="100" style={{ maxWidth: 90 }} value={hr.cfg.dedCapPct == null ? 50 : hr.cfg.dedCapPct} onChange={e => { const x = A.hr.setPayCfg({ dedCapPct: e.target.value }); if (x && x.error) toast(x.error, 'error'); }} aria-label="Deduction cap percent" /><span>% <small className="muted">(a starting value, not a legal figure; check your employment rules)</small></span></div>}</Card>
    <Card title="Runs"><Table rows={hr.runs} empty="No runs yet." onRow={x => setOpen(x.id)} sel={open} cols={[{ k: 'p', h: 'Month', r: x => x.period }, { k: 'e', h: 'Employer', r: x => (orgs().find(o => o[0] === x.employer) || [])[1] }, { k: 'n', h: 'People', right: true, r: x => x.totals.n }, { k: 'g', h: 'Gross', right: true, r: x => money(x.totals.gross) }, { k: 'net', h: 'Net', right: true, r: x => money(x.totals.net) }, { k: 's', h: 'Status', r: x => <Badge kind={({ draft: 'amber', approved: 'indigo', part: 'amber', paid: 'ok', cancelled: 'grey' })[x.status]}>{x.status}</Badge> }]} /></Card>
    {r && r.status === 'draft' && <SignoffCard r={r} />}
    {r && <Card title={`Run for ${r.period}`} sub={`Prepared by ${r.by}${r.approvedBy ? ' · approved by ' + r.approvedBy : ''}`} right={<div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      <Btn sm onClick={() => download(`payroll-${r.period}-${r.employer}.csv`, [['Name', 'Basic', 'Overtime', 'Allowances', 'Unpaid leave', 'Gross', 'Pension (worker)', 'Tax', 'Other deductions', 'Net', 'Pension (employer)', 'Bank', 'Account', 'Flags'], ...r.lines.map(l => [l.name, l.basic, l.ot, l.allow, l.unpaid, l.gross, l.pensionEmp, l.tax, l.other, l.net, l.pensionEr, l.bank && l.bank.bank || '', l.bank && l.bank.acct || '', l.flags.join('; ')])])}>Download CSV</Btn>
      {edit && r.status === 'draft' && <Btn sm onClick={() => run(A.hr.refreshRun(r.id), 'Recalculated.')}>Recalculate</Btn>}
      {r.status === 'draft' && <Btn sm kind="pri" onClick={() => { const x = A.hr.approveRun(r.id); if (x && x.need) setForce(r.id); else run(x, 'Approved.'); }}>Approve</Btn>}
      {['approved', 'part'].includes(r.status) && r.employer !== 'fv' && <Btn sm kind="pri" data-testid="wallet-pay" onClick={async () => { const x = await A.hr.payFromWallet(r.id); if (x && x.need === 'funds') setShort(x); else if (run(x)) toast(x.status === 'paid' ? 'Everyone paid from the wallet.' : x.paid + ' paid, ' + x.left + ' still waiting.'); }}>Pay from restaurant wallet</Btn>}
      {['approved', 'part'].includes(r.status) && <Btn sm onClick={() => setPay({ ref: '', date: today() })}>{r.status === 'part' ? 'Pay the rest by bank' : 'Record bank payment'}</Btn>}
      {edit && ['draft', 'approved'].includes(r.status) && <Btn sm kind="danger" onClick={() => run(A.hr.cancelRun(r.id), 'Cancelled.')}>Cancel</Btn>}</div>}>
      <div className="av-kpis" style={{ marginBottom: 12 }}><Kpi label="Gross" value={money(r.totals.gross)} /><Kpi label="Net to pay" value={money(r.totals.net)} /><Kpi label="Bonuses" value={money(r.totals.bonus || 0)} /><Kpi label="Tax" value={money(r.totals.tax)} /><Kpi label="Employer cost" value={money(r.totals.cost)} /></div>
      <Table rows={r.lines.map(l => ({ ...l, id: l.key }))} cols={[{ k: 'n', h: 'Name', r: l => <b>{l.name}</b> }, { k: 'g', h: 'Gross', right: true, r: l => money(l.gross) }, { k: 'p', h: 'Pension', right: true, r: l => money(l.pensionEmp) }, { k: 't', h: 'Tax', right: true, r: l => money(l.tax) }, { k: 'b', h: 'Bonus', right: true, r: l => money(l.bonus) }, { k: 'o', h: 'Deductions', right: true, r: l => money(l.other + (l.oneOff || 0)) }, { k: 'cy', h: 'Carried', right: true, r: l => (l.carry ? <Badge kind="amber">{money(l.carry)}</Badge> : '') }, { k: 'pd', h: 'Paid', r: l => (l.paid ? <Badge kind="ok">{l.via === 'wallet' ? 'Wallet' : 'Bank'}</Badge> : <Badge kind="grey">Not yet</Badge>) }, { k: 'net', h: 'Net', right: true, r: l => <b>{money(l.net)}</b> }, { k: 'sl', h: 'Payslip', r: l => <Btn sm onClick={() => HR.saveFile(`payslip-${r.period}-${l.name.replace(/\W+/g, '-')}.html`, HR.payslipHtml(r, l, (orgs().find(o => o[0] === r.employer) || [])[1]))}>Save</Btn> }, { k: 'f', h: 'Check', r: l => l.flags.length ? <Badge kind="amber">{l.flags[0]}{l.flags.length > 1 ? ' +' + (l.flags.length - 1) : ''}</Badge> : <Badge kind="ok">Fine</Badge> }]} />
      {r.status === 'paid' && <div className="av-note ok">Paid {r.payDate}, bank reference {r.payRef}. {r.employer !== 'fv' ? 'The employer cost is in that restaurant\'s books as Labour.' : 'FoodVerse\'s own staff cost is not part of any restaurant\'s books.'}</div>}
      {r.noStat && <div className="av-note amber">Approved without pension or tax rates. These payslips are incomplete until the rates are entered under Settings and a new run is made.</div>}
      <div className="av-note" style={{ marginTop: 12 }}><b>To pay on to others:</b> tax {money(r.totals.tax)}, pension {money(r.totals.pension)} (both shares). This is a record of what is owed. FoodVerse does not move the money: pay by bank transfer, then record the bank reference here. Have an accountant check the figures.</div></Card>}
    {short && <Ask title="Not enough in the restaurant wallet" text={short.error + ' Nothing has been paid. You can pay part now (smallest payslips first so the most people are paid), or ask the restaurant to top up and pay again.'} label="Pay what the wallet covers" onNo={() => setShort(null)} onYes={async () => { const x = await A.hr.payFromWallet(open, { partial: true }); if (run(x, x && x.ok ? x.paid + ' paid, ' + x.left + ' waiting for funds.' : '')) setShort(null); }} />}
    {force && <Ask title="Approve without pension or tax?" text="Pension rates or tax bands have not been entered (or confirmed in Settings), so these payslips leave them out. Approve anyway only if you will correct it before paying." label="Approve anyway" onNo={() => setForce(null)} onYes={() => { if (run(A.hr.approveRun(force, true), 'Approved without pension or tax.')) setForce(null); }} />}
    {pay && <Ask title="Record the payment" text="Enter how you paid, so every payment can be traced." label="Mark as paid" onNo={() => setPay(null)} onYes={() => { if (run(A.hr.markPaid(open, pay), 'Marked as paid.')) setPay(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}><Field label="Bank transfer reference"><input className="av-input" value={pay.ref} onChange={e => setPay({ ...pay, ref: e.target.value })} aria-label="Bank reference" /></Field><Field label="Date paid"><input type="date" className="av-input" value={pay.date} max={today()} onChange={e => setPay({ ...pay, date: e.target.value })} aria-label="Date paid" /></Field></div>} />}
  </>);
}

/* ---------- performance ---------- */
function PerfBody({ p, edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), [rv, setRv] = useState(null), [g, setG] = useState(''), goals = hr.goals.filter(x => x.key === p.key), revs = hr.perf.filter(x => x.key === p.key), m = HR.appMetrics(s, p);
  return (<div className="av-stack" style={{ gap: 12 }}>
    {m.length > 0 && <div className="av-kpis">{m.map(([k, v]) => <Kpi key={k} label={k} value={v} />)}</div>}
    <b>Goals</b><Table rows={goals} empty="No goals set." cols={[{ k: 't', h: 'Goal', r: x => x.title }, { k: 'd', h: 'Due', r: x => x.due || '—' }, { k: 'p', h: 'Progress', r: x => edit ? <select className="av-input" value={x.progress} onChange={e => run(A.hr.setGoal(x.id, { progress: e.target.value }))} aria-label="Progress">{[0, 25, 50, 75, 100].map(n => <option key={n} value={n}>{n}%</option>)}</select> : x.progress + '%' }]} />
    {edit && <div className="row" style={{ gap: 8 }}><input className="av-input" placeholder="New goal" value={g} onChange={e => setG(e.target.value)} aria-label="New goal" /><Btn onClick={() => { if (run(A.hr.addGoal(p.key, { title: g }))) setG(''); }}>Add</Btn></div>}
    <b>Reviews</b><Table rows={revs} empty="No reviews yet." cols={[{ k: 'p', h: 'Period', r: x => x.period }, { k: 'r', h: 'Rating', r: x => x.rating + ' / 5' }, { k: 'a', h: 'Seen by them', r: x => x.ack ? <Badge kind="ok">Yes</Badge> : <Badge kind="grey">Not yet</Badge> }]} />
    {edit && <Btn onClick={() => setRv({ period: '', rating: 3, strengths: '', improve: '' })}>Write a review</Btn>}
    {rv && <Ask title={'Review for ' + p.name} text="They will see this in My work." label="Save" onNo={() => setRv(null)} onYes={() => { if (run(A.hr.addReview(p.key, rv), 'Saved.')) setRv(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}>
      <Field label="Period"><input className="av-input" placeholder="e.g. Q3 2026" value={rv.period} onChange={e => setRv({ ...rv, period: e.target.value })} aria-label="Review period" /></Field>
      <Field label="Rating"><select className="av-input" value={rv.rating} onChange={e => setRv({ ...rv, rating: e.target.value })} aria-label="Rating">{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select></Field>
      <Field label="What went well"><textarea className="av-input" rows={2} value={rv.strengths} onChange={e => setRv({ ...rv, strengths: e.target.value })} aria-label="What went well" /></Field>
      <Field label="What to improve"><textarea className="av-input" rows={2} value={rv.improve} onChange={e => setRv({ ...rv, improve: e.target.value })} aria-label="What to improve" /></Field></div>} />}
  </div>);
}
function Perf({ dir, edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), [who, setWho] = useState(null);
  const rows = dir.filter(p => p.status !== 'offboarded').map(p => { const r = hr.perf.filter(x => x.key === p.key), g = hr.goals.filter(x => x.key === p.key); return { ...p, id: p.key, last: r[0], goals: g.length, done: g.filter(x => x.progress >= 100).length }; });
  return (<Card title="Performance" sub="Goals and reviews, with app figures for couriers and chefs"><Table rows={rows} onRow={p => setWho(p.key)} cols={[{ k: 'n', h: 'Name', r: p => <b>{p.name}</b> }, { k: 'k', h: 'Type', r: p => HR.KINDS[p.kind] }, { k: 'g', h: 'Goals', right: true, r: p => p.done + ' / ' + p.goals }, { k: 'r', h: 'Last review', r: p => p.last ? p.last.period + ' · ' + p.last.rating + '/5' : '—' }]} />
    {who && <Drawer wide title={nameOf(dir, who)} sub="Performance" onClose={() => setWho(null)}><PerfBody p={HR.personOf(s, who)} edit={edit} /></Drawer>}</Card>);
}

/* ---------- hiring ---------- */
function Hiring({ edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), [job, setJob] = useState(null), [cand, setCand] = useState(null), [sel, setSel] = useState(null);
  const j = hr.jobs.find(x => x.id === sel), cs = hr.cands.filter(c => c.job === sel);
  return (<>
    <Card title="Open roles" right={edit && <Btn kind="pri" onClick={() => setJob({ title: '', kind: 'restaurant', org: 'royal', count: 1 })}>New role</Btn>}>
      <Table rows={hr.jobs} empty="No roles yet." onRow={x => setSel(x.id)} sel={sel} cols={[{ k: 't', h: 'Role', r: x => <b>{x.title}</b> }, { k: 'k', h: 'For', r: x => HR.KINDS[x.kind] + (x.kind === 'restaurant' ? ' · ' + (orgs().find(o => o[0] === x.org) || [])[1] : '') }, { k: 'c', h: 'Places', right: true, r: x => x.count }, { k: 'a', h: 'Applicants', right: true, r: x => hr.cands.filter(c => c.job === x.id).length }, { k: 's', h: 'Status', r: x => <Badge kind={x.status === 'open' ? 'ok' : 'grey'}>{x.status}</Badge> }]} /></Card>
    {j && <Card title={j.title} sub="Move people through the stages. Moving someone to Hired creates their record with the onboarding checklist." right={edit && <div className="row" style={{ gap: 6 }}><Btn sm onClick={() => setCand({ name: '', email: '', phone: '' })}>Add applicant</Btn>{j.status === 'open' && <Btn sm onClick={() => run(A.hr.closeJob(j.id, 'filled'), 'Marked filled.')}>Filled</Btn>}{j.status === 'open' && <Btn sm onClick={() => run(A.hr.closeJob(j.id, 'closed'), 'Closed.')}>Close</Btn>}</div>}>
      <Table rows={cs} empty="No applicants yet." cols={[{ k: 'n', h: 'Name', r: c => <><b>{c.name}</b><div className="sub">{c.email || c.phone}</div></> }, { k: 's', h: 'Stage', r: c => edit && c.stage !== 'Hired' ? <select className="av-input" value={c.stage} onChange={e => { const x = A.hr.moveCand(c.id, e.target.value); if (run(x) && x.warn) toast(x.warn, 'error'); else if (!x.error && e.target.value === 'Hired') toast('Hired. A record was created.'); }} aria-label={'Stage for ' + c.name}>{HR.STAGES.map(t => <option key={t}>{t}</option>)}</select> : <Badge kind={c.stage === 'Hired' ? 'ok' : 'grey'}>{c.stage}</Badge> }]} /></Card>}
    {job && <Ask title="New role" text="Describe who you need." label="Create" onNo={() => setJob(null)} onYes={() => { if (run(A.hr.addJob(job), 'Role created.')) setJob(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}>
      <Field label="Role"><input className="av-input" value={job.title} onChange={e => setJob({ ...job, title: e.target.value })} aria-label="Role" /></Field>
      <Field label="Who the person will work for" hint="Pick the kind of worker. FoodVerse staff and couriers work for the platform. Restaurant staff work for one restaurant, so you choose which."><select className="av-input" value={job.kind} onChange={e => setJob({ ...job, kind: e.target.value })} aria-label="Worker type">{Object.entries(HR.KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      {job.kind === 'restaurant' && <Field label="Which restaurant is hiring" hint="The role belongs to this restaurant. Its owner or manager sees the applicants and the new hire joins its team and rota."><select className="av-input" value={job.org} onChange={e => setJob({ ...job, org: e.target.value })} aria-label="Restaurant">{RESTAURANTS.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>}
      <Field label="Places"><input type="number" min="1" className="av-input" value={job.count} onChange={e => setJob({ ...job, count: e.target.value })} aria-label="Places" /></Field></div>} />}
    {cand && <Ask title="Add an applicant" text="" label="Add" onNo={() => setCand(null)} onYes={() => { if (run(A.hr.addCand(sel, cand), 'Added.')) setCand(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}>{[['name', 'Name'], ['email', 'Email'], ['phone', 'Phone']].map(([k, l]) => <Field key={k} label={l}><input className="av-input" value={cand[k]} onChange={e => setCand({ ...cand, [k]: e.target.value })} aria-label={l} /></Field>)}</div>} />}
  </>);
}

/* ---------- training ---------- */
function Training({ dir, edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), [mark, setMark] = useState(null), [nc, setNc] = useState(null);
  const rows = dir.filter(p => p.status !== 'offboarded').flatMap(p => HR.trainingOf(s, p).map(c => ({ id: p.key + c.id, p, c })));
  return (<>
    <Card title="Who still needs what" sub="Required courses first"><Table rows={rows.filter(r => r.c.st !== 'done').sort((a, b) => (b.c.must ? 1 : 0) - (a.c.must ? 1 : 0))} empty="Everyone is up to date." cols={[{ k: 'n', h: 'Who', r: r => <b>{r.p.name}</b> }, { k: 'c', h: 'Course', r: r => r.c.title + (r.c.must ? ' (required)' : '') }, { k: 's', h: 'State', r: r => <Badge kind={r.c.st === 'todo' ? 'grey' : 'red'}>{({ todo: 'Not done', expiring: 'Expiring ' + r.c.exp, expired: 'Expired' })[r.c.st]}</Badge> }, { k: 'a', h: '', right: true, r: r => edit ? <Btn sm onClick={() => setMark({ key: r.p.key, course: r.c.id, date: today() })}>Record done</Btn> : null }]} /></Card>
    <Card title="Courses" right={edit && <Btn onClick={() => setNc({ title: '', kinds: ['staff'], must: false, months: 12 })}>Add course</Btn>}><Table rows={hr.courses} cols={[{ k: 't', h: 'Course' }, { k: 'k', h: 'For', r: c => c.kinds.map(k => HR.KINDS[k]).join(', ') }, { k: 'm', h: 'Repeat', r: c => c.months ? 'Every ' + c.months + ' months' : 'Once' }, { k: 'r', h: 'Required', r: c => c.must ? 'Yes' : 'No' }, { k: 'x', h: '', right: true, r: c => edit ? <Btn sm kind="danger" onClick={() => run(A.hr.delCourse(c.id))}>Remove</Btn> : null }]} /></Card>
    {mark && <Ask title="Record a completed course" text={nameOf(dir, mark.key)} label="Save" onNo={() => setMark(null)} onYes={() => { if (run(A.hr.complete(mark.key, mark.course, mark.date), 'Recorded.')) setMark(null); }} extra={<Field label="Date completed"><input type="date" className="av-input" value={mark.date} max={today()} onChange={e => setMark({ ...mark, date: e.target.value })} aria-label="Date completed" /></Field>} />}
    {nc && <Ask title="Add a course" text="" label="Add" onNo={() => setNc(null)} onYes={() => { if (run(A.hr.addCourse(nc), 'Added.')) setNc(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}>
      <Field label="Name"><input className="av-input" value={nc.title} onChange={e => setNc({ ...nc, title: e.target.value })} aria-label="Course name" /></Field>
      <Field label="Who takes it">{Object.entries(HR.KINDS).map(([k, l]) => <label key={k} className="av-check"><input type="checkbox" checked={nc.kinds.includes(k)} onChange={e => setNc({ ...nc, kinds: e.target.checked ? [...nc.kinds, k] : nc.kinds.filter(x => x !== k) })} />{l}</label>)}</Field>
      <label className="av-check"><input type="checkbox" checked={nc.must} onChange={e => setNc({ ...nc, must: e.target.checked })} />Required</label>
      <Field label="Repeat every (months, 0 for once)"><input type="number" min="0" className="av-input" value={nc.months} onChange={e => setNc({ ...nc, months: e.target.value })} aria-label="Repeat months" /></Field></div>} />}
  </>);
}

/* ---------- policies ---------- */
function Policies({ dir, edit }) {
  const { s } = useAdmin(), hr = HR.hrOf(s), [ed, setEd] = useState(null), [nw, setNw] = useState(null);
  const staff = dir.filter(p => p.status !== 'offboarded' && p.contract.type !== 'gig' || p.kind === 'courier' || p.kind === 'chef');
  return (<>
    <Card title="Policies" sub="Everyone must accept each policy. Changing the text asks everyone to accept it again." right={edit && <Btn onClick={() => setNw({ title: '', body: '' })}>Add policy</Btn>}>
      <Table rows={hr.policies} cols={[{ k: 't', h: 'Policy', r: x => <b>{x.title}</b> }, { k: 'v', h: 'Version', r: x => 'v' + x.v }, { k: 'a', h: 'Accepted', right: true, r: x => { const live = dir.filter(p => p.status !== 'offboarded'); return hr.acks.filter(a => a.policy === x.id && a.v === x.v).length + ' of ' + live.length; } }, { k: 'e', h: '', right: true, r: x => edit ? <Btn sm onClick={() => setEd({ ...x })}>Edit text</Btn> : null }]} /></Card>
    <div className="av-note">The starting policies are placeholders. Replace them with text you or your lawyer has written.</div>
    {ed && <Ask title={'Edit ' + ed.title} text="Saving makes a new version and everyone has to accept it again." label="Save new version" onNo={() => setEd(null)} onYes={() => { if (run(A.hr.revisePolicy(ed.id, ed.body), 'New version saved.')) setEd(null); }} extra={<textarea className="av-input" rows={8} value={ed.body} onChange={e => setEd({ ...ed, body: e.target.value })} aria-label="Policy text" />} />}
    {nw && <Ask title="Add a policy" text="" label="Add" onNo={() => setNw(null)} onYes={() => { if (run(A.hr.addPolicy(nw), 'Added.')) setNw(null); }} extra={<div className="av-stack" style={{ gap: 10, marginTop: 10 }}><Field label="Title"><input className="av-input" value={nw.title} onChange={e => setNw({ ...nw, title: e.target.value })} aria-label="Policy title" /></Field><Field label="Text"><textarea className="av-input" rows={6} value={nw.body} onChange={e => setNw({ ...nw, body: e.target.value })} aria-label="Policy text" /></Field></div>} />}
  </>);
}

/* ---------- reports ---------- */
function Reports({ dir }) {
  const { s } = useAdmin(), hc = HR.headcount(s), hr = HR.hrOf(s), now = new Date(), yr = now.getFullYear();
  const absent = dir.map(p => ({ id: p.key, name: p.name, days: hr.leave.filter(l => l.key === p.key && l.status === 'approved' && l.from.slice(0, 4) === String(yr)).reduce((t, l) => t + l.days, 0), sick: hr.leave.filter(l => l.key === p.key && l.status === 'approved' && l.type === 'sick' && l.from.slice(0, 4) === String(yr)).reduce((t, l) => t + l.days, 0) })).filter(r => r.days);
  return (<>
    <div className="av-kpis"><Kpi label="People on file" value={hc.live} /><Kpi label="Left in 12 months" value={hc.exits12} /><Kpi label="Turnover, 12 months" value={hc.turnover == null ? '—' : (hc.turnover * 100).toFixed(1) + '%'} sub="Leavers over average headcount" /></div>
    <Card title={`Leave taken in ${yr}`}><Table rows={absent} empty="No approved leave yet." cols={[{ k: 'name', h: 'Name' }, { k: 'days', h: 'Days off', right: true }, { k: 'sick', h: 'Of which sick', right: true }]} /></Card>
    <Card title="Exports" sub="Contains personal data. Keep the files private."><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <Btn onClick={() => download('people.csv', [['Name', 'Type', 'Works for', 'Job', 'Status', 'Start', 'End', 'Contract', 'Email', 'Phone'], ...dir.map(p => [p.name, HR.KINDS[p.kind], p.orgName, p.title, HR.STATUS[p.status], p.start || '', p.end || '', HR.CONTRACTS[p.contract.type], p.email || '', p.phone || ''])])}>Download people list</Btn>
      <Btn onClick={() => download('leave.csv', [['Name', 'Type', 'From', 'To', 'Days', 'Status', 'Decided by'], ...hr.leave.map(l => [nameOf(dir, l.key), HR.LEAVE_TYPES[l.type].l, l.from, l.to, l.days, l.status, l.decidedBy || ''])])}>Download leave</Btn>
      <Btn onClick={() => download('attendance.csv', [['Name', 'Date', 'In', 'Breaks (start to end)', 'Break minutes', 'Out', 'Hours worked', 'Late'], ...hr.att.map(a => [nameOf(dir, a.key), a.date, a.in ? new Date(a.in).toISOString() : '', (a.breaks || []).map(b => new Date(b.s).toISOString() + ' to ' + (b.e ? new Date(b.e).toISOString() : 'open')).join('; '), Math.round(HR.breakMs(a) / 60000), a.out ? new Date(a.out).toISOString() : '', HR.hoursOf(a).toFixed(2), a.late ? 'yes' : ''])])}>Download attendance</Btn></div></Card>
  </>);
}

/* ---------- settings ---------- */
function OpsLimits() {
  const { s } = useAdmin(), c = HO.opsOf(s).cfg, [d, setD] = useState(null), v = d || c, sup = can(s, 'hr');
  return (<Card title="Roster, grievance and data limits" sub="Starting values you set. None is a legal figure." right={d && sup && <Btn sm kind="pri" onClick={() => { if (run(A.hrops.setCfg(v), 'Saved')) setD(null); }}>Save</Btn>}><div className="av-grid2">{opsLimitsFields.map(([k, l]) => <Field key={k} label={l}><input type="number" className="av-input" value={v[k]} disabled={!sup} onChange={e => setD({ ...v, [k]: e.target.value })} aria-label={l} /></Field>)}</div></Card>);
}
function HrSettings() {
  const { s } = useAdmin(), hr = HR.hrOf(s), c = hr.cfg, sup = can(s, '*');
  const [d, setD] = useState(null), v = d || { leave: { ...c.leave }, stdHours: c.stdHours, otMult: c.otMult, lateGrace: c.lateGrace, probationDays: c.probationDays, emp: c.pension.emp == null ? '' : c.pension.emp, er: c.pension.er == null ? '' : c.pension.er, ver: c.pension.ver, relief: c.reliefAnnual, bands: (c.bands || []).map(b => ({ upTo: b.upTo == null ? '' : b.upTo, pct: b.pct })) };
  const up = p => setD({ ...v, ...p });
  const save = () => { if (run(A.hr.setPayCfg({ leave: v.leave, stdHours: +v.stdHours, otMult: +v.otMult, lateGrace: +v.lateGrace, probationDays: +v.probationDays, reliefAnnual: +v.relief || 0, pension: { emp: v.emp, er: v.er, ver: v.ver }, bands: v.bands }), 'Saved.')) setD(null); };
  return (<>
    {!sup && <div className="av-note">Only a super admin can change these settings.</div>}
    <Card title="Leave each year (working days)"><div className="av-grid2">{Object.entries(HR.LEAVE_TYPES).map(([k, m]) => <Field key={k} label={m.l}><input type="number" min="0" className="av-input" value={v.leave[k]} disabled={!sup} onChange={e => up({ leave: { ...v.leave, [k]: e.target.value } })} aria-label={m.l} /></Field>)}</div></Card>
    <OpsLimits />
    <Card title="Working time"><div className="av-grid2">
      <Field label="Standard hours a day"><input type="number" min="1" className="av-input" value={v.stdHours} disabled={!sup} onChange={e => up({ stdHours: e.target.value })} aria-label="Standard hours" /></Field>
      <Field label="Overtime multiplier"><input type="number" step="0.1" min="1" className="av-input" value={v.otMult} disabled={!sup} onChange={e => up({ otMult: e.target.value })} aria-label="Overtime multiplier" /></Field>
      <Field label="Late after (minutes)"><input type="number" min="0" className="av-input" value={v.lateGrace} disabled={!sup} onChange={e => up({ lateGrace: e.target.value })} aria-label="Late grace" /></Field>
      <Field label="Probation (days)"><input type="number" min="0" className="av-input" value={v.probationDays} disabled={!sup} onChange={e => up({ probationDays: e.target.value })} aria-label="Probation days" /></Field></div></Card>
    <Card title="Pension and tax" sub="Left blank on purpose. Enter the current official figures yourself."><div className="av-stack" style={{ gap: 10 }}>
      <div className="av-grid2"><Field label="Worker pension (%)"><input type="number" min="0" max="100" step="0.5" className="av-input" value={v.emp} disabled={!sup} onChange={e => up({ emp: e.target.value })} aria-label="Worker pension" /></Field><Field label="Employer pension (%)"><input type="number" min="0" max="100" step="0.5" className="av-input" value={v.er} disabled={!sup} onChange={e => up({ er: e.target.value })} aria-label="Employer pension" /></Field></div>
      <Field label="Yearly tax relief (₦)"><input type="number" min="0" className="av-input" value={v.relief} disabled={!sup} onChange={e => up({ relief: e.target.value })} aria-label="Yearly relief" /></Field>
      <Field label="Tax bands on yearly income, lowest first">{v.bands.map((b, i) => <div key={i} className="row" style={{ gap: 6, marginBottom: 6 }}><input type="number" className="av-input" placeholder="Up to ₦ (blank for the last band)" value={b.upTo} disabled={!sup} onChange={e => up({ bands: v.bands.map((x, j) => (j === i ? { ...x, upTo: e.target.value } : x)) })} aria-label="Band limit" /><input type="number" className="av-input" style={{ maxWidth: 100 }} placeholder="%" value={b.pct} disabled={!sup} onChange={e => up({ bands: v.bands.map((x, j) => (j === i ? { ...x, pct: e.target.value } : x)) })} aria-label="Band rate" />{sup && <Btn sm onClick={() => up({ bands: v.bands.filter((_, j) => j !== i) })}>Remove</Btn>}</div>)}{sup && <Btn sm onClick={() => up({ bands: [...v.bands, { upTo: '', pct: '' }] })}>Add band</Btn>}</Field>
      <label className="av-check"><input type="checkbox" checked={v.ver} disabled={!sup} onChange={e => up({ ver: e.target.checked })} />I have checked these figures against the official rates</label></div></Card>
    {sup && <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><Btn onClick={() => setD(null)} disabled={!d}>Discard</Btn><Btn kind="pri" onClick={save} disabled={!d}>Save settings</Btn></div>}
  </>);
}

/* ---------- My work, for admin staff: the same self-service the phone screen gives everyone else ---------- */
export function AdminMyWork() {
  const { s } = useAdmin(), key = HR.selfKey(s), p = key && HR.personOf(s, key), hr = HR.hrOf(s), [req, setReq] = useState(null), [pol, setPol] = useState(null);
  if (!p) return <div className="av-note">No work record is linked to your sign-in. Ask HR to add you with the email you sign in with.</div>;
  const open = hr.att.find(a => a.key === key && !a.out), bal = HR.leaveBalance(s, key), tasks = HR.tasksOf(p), tr = HR.trainingOf(s, p), leave = hr.leave.filter(l => l.key === key);
  const slips = hr.runs.filter(r => ['approved', 'paid'].includes(r.status)).map(r => ({ r, l: r.lines.find(x => x.key === key) })).filter(x => x.l);
  const goals = hr.goals.filter(g => g.key === key), revs = hr.perf.filter(x => x.key === key), hm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const days = req ? HR.workDays(req.from, req.to, hr) : 0, why = req && req.from && req.to ? HR.leaveProblem(s, key, req) : null;
  return (<div className="av-stack">
    <Card title={p.name} sub={`${p.title || 'FoodVerse staff'} · ${HR.STATUS[p.status]}${p.start ? ' · since ' + p.start : ''}`}>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>{open ? <><span>{HR.onBreak(open) ? 'On a break since ' + hm(open.breaks[open.breaks.length - 1].s) : 'Clocked in since ' + hm(open.in) + (open.late ? ' (late)' : '')}</span>{HR.onBreak(open) ? <Btn kind="pri" onClick={() => { const r = A.hr.breakEnd(); if (run(r)) toast('Break ended at ' + hm(r.at)); }}>End break</Btn> : <Btn onClick={() => { const r = A.hr.breakStart(); if (run(r)) toast('Break started at ' + hm(r.at)); }}>Start break</Btn>}<Btn kind="pri" onClick={() => { const r = A.hr.clockOut(); if (run(r)) toast('Clocked out at ' + hm(r.at)); }}>Clock out</Btn><span className="muted">{HR.stamps(open).map(x => x.l + ' ' + hm(x.t)).join(' · ')}</span></> : <Btn kind="pri" onClick={() => { const r = A.hr.clockIn(); if (run(r)) toast(r.late ? 'Clocked in. Marked late.' : 'Clocked in.'); }}>Clock in</Btn>}</div></Card>
    <Card title="Time off" right={!req && <Btn onClick={() => setReq({ type: 'annual', from: today(), to: today(), note: '' })}>Ask for time off</Btn>}>
      <Table rows={bal.filter(b => b.ent).map(b => ({ ...b, id: b.t }))} cols={[{ k: 'l', h: 'Leave' }, { k: 'ent', h: 'Per year', right: true }, { k: 'taken', h: 'Taken', right: true }, { k: 'left', h: 'Left', right: true, r: b => Math.max(0, b.left) }]} />
      {req && <div className="av-stack" style={{ gap: 10, marginTop: 12 }}><div className="av-grid2"><Field label="Type"><select className="av-input" value={req.type} onChange={e => setReq({ ...req, type: e.target.value })} aria-label="Leave type">{Object.entries(HR.LEAVE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.l}</option>)}</select></Field><Field label="Note"><input className="av-input" value={req.note} onChange={e => setReq({ ...req, note: e.target.value })} aria-label="Note" /></Field></div>
        <div className="av-grid2"><Field label="First day"><input type="date" className="av-input" value={req.from} onChange={e => setReq({ ...req, from: e.target.value })} aria-label="First day" /></Field><Field label="Last day"><input type="date" className="av-input" value={req.to} min={req.from} onChange={e => setReq({ ...req, to: e.target.value })} aria-label="Last day" /></Field></div>
        <div className="av-hint">{why || days + ' working day' + (days === 1 ? '' : 's') + ' counted.'}</div><div className="row" style={{ gap: 8 }}><Btn onClick={() => setReq(null)}>Cancel</Btn><Btn kind="pri" disabled={!!why} onClick={() => { if (run(A.hr.requestLeave(key, req), 'Request sent to HR.')) setReq(null); }}>Send request</Btn></div></div>}
      {leave.length > 0 && <div style={{ marginTop: 12 }}><Table rows={leave} cols={[{ k: 'f', h: 'Dates', r: l => l.from + ' to ' + l.to }, { k: 't', h: 'Type', r: l => HR.LEAVE_TYPES[l.type].l }, { k: 's', h: 'Status', r: l => <Badge kind={ltone(l.status)}>{l.status === 'rejected' ? 'declined' : l.status}</Badge> }, { k: 'r', h: 'Reason', r: l => l.reason || '' }, { k: 'x', h: '', right: true, r: l => ['pending', 'approved'].includes(l.status) && l.from > today() ? <Btn sm onClick={() => run(A.hr.cancelLeave(l.id), 'Cancelled.')}>Cancel</Btn> : null }]} /></div>}
      <div className="av-note">Your leave is decided by another admin with the HR role. Nobody can decide their own.</div></Card>
    {tasks.some(t => !t.done) && <Card title="Getting started">{tasks.map(t => <div key={t.id} className="av-check"><Ic n={t.done ? 'check' : 'clock'} s={16} />{t.t}</div>)}</Card>}
    {slips.length > 0 && <Card title="Payslips" pad={false}><Table rows={slips.map(x => ({ id: x.r.id, ...x }))} cols={[{ k: 'p', h: 'Month', r: x => x.r.period }, { k: 'n', h: 'Net', right: true, r: x => money(x.l.net) }, { k: 's', h: 'Status', r: x => x.r.status }, { k: 'd', h: '', right: true, r: x => <Btn sm onClick={() => HR.saveFile(`payslip-${x.r.period}.html`, HR.payslipHtml(x.r, x.l, 'FoodVerse'))}>Save</Btn> }]} /></Card>}
    <Card title="Training" pad={false}><Table rows={tr} empty="No courses." cols={[{ k: 't', h: 'Course', r: c => c.title + (c.must ? ' (required)' : '') }, { k: 'd', h: 'Done', r: c => c.date || '—' }, { k: 'e', h: 'Renew by', r: c => c.exp || '—' }, { k: 's', h: '', r: c => <Badge kind={c.st === 'done' ? 'ok' : c.st === 'todo' ? 'grey' : 'red'}>{({ done: 'Done', todo: 'Not done', expiring: 'Renew soon', expired: 'Expired' })[c.st]}</Badge> }]} /></Card>
    {(goals.length > 0 || revs.length > 0) && <Card title="Goals and reviews"><Table rows={goals} empty="" cols={[{ k: 't', h: 'Goal', r: g => g.title }, { k: 'p', h: 'Progress', r: g => <select className="av-input" value={g.progress} onChange={e => run(A.hr.setGoal(g.id, { progress: e.target.value }))} aria-label="Progress">{[0, 25, 50, 75, 100].map(n => <option key={n} value={n}>{n}%</option>)}</select> }]} />{revs.map(r => <div key={r.id} className="av-note"><b>{r.period}: {r.rating}/5.</b> {r.strengths}{r.improve ? ' To work on: ' + r.improve : ''} {!r.ack && <Btn sm onClick={() => run(A.hr.ackReview(r.id), 'Marked as seen.')}>I have seen this</Btn>}</div>)}</Card>}
    <Card title="Policies"><Table rows={hr.policies} cols={[{ k: 't', h: 'Policy', r: x => <button type="button" className="av-link" onClick={() => setPol(pol === x.id ? null : x.id)}>{x.title}</button> }, { k: 'v', h: 'Version', r: x => 'v' + x.v }, { k: 'a', h: '', r: x => hr.acks.some(a => a.key === key && a.policy === x.id && a.v === x.v) ? <Badge kind="ok">Accepted</Badge> : <Badge kind="amber">To accept</Badge> }]} />
      {pol && (() => { const x = hr.policies.find(y => y.id === pol), ok = x && hr.acks.some(a => a.key === key && a.policy === x.id && a.v === x.v); return x ? <div className="av-note"><b>{x.title}</b><div style={{ whiteSpace: 'pre-wrap', margin: '8px 0' }}>{x.body}</div>{!ok && <Btn kind="pri" onClick={() => run(A.hr.ackPolicy(x.id), 'Recorded.')}>I have read and accept this</Btn>}</div> : null; })()}</Card>
  </div>);
}

/* Everything HR does is on the admin record: who, when, what, to whom. Read only; nobody can edit or delete a line. */
const HR_WORDS = { 'hr.view': 'Opened an HR file', 'hr.doc': 'Saved a document', 'hr.doc.remove': 'Removed a document', 'hr.leave.cancel': 'Cancelled leave', 'hr.goal': 'Added a goal', 'hr.goal.update': 'Updated a goal', 'hr.review.ack': 'Review acknowledged', 'hr.candidate.add': 'Added a candidate', 'hr.candidate': 'Moved a candidate', 'hr.attendance.edit': 'Corrected a clock record' };
function HrActivity() {
  const { s } = useAdmin(), [q, setQ] = useState(''), [only, setOnly] = useState('all');
  const all = (s.admin.audit || []).filter(a => /^hr[.:]/.test(a.action));
  const rows = all.filter(a => (only === 'all' || (only === 'view' ? a.action === 'hr.view' : a.action !== 'hr.view')) && (!q || (a.action + a.target + a.detail + a.who).toLowerCase().includes(q.toLowerCase())));
  return (<div className="av-stack">
    <div className="av-note">Every HR action is recorded here with who did it and when, including opening someone's file. Lines cannot be edited or deleted. {all.length} lines.</div>
    <div className="av-toolbar"><label className="av-search"><Ic n="search" s={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, action or person" aria-label="Search the HR activity log" /></label>
      <Seg value={only} onChange={setOnly} items={[['all', 'All'], ['chg', 'Changes'], ['view', 'File views']]} /></div>
    <Card title="HR activity"><Table rows={rows} empty="No HR activity recorded yet." cols={[{ k: 't', h: 'When', r: a => new Date(a.ts || a.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }, { k: 'w', h: 'Who', r: a => a.who }, { k: 'a', h: 'What', r: a => HR_WORDS[a.action] || a.action.replace(/^hr[.:]/, '').replace(/[.:]/g, ' ') }, { k: 'p', h: 'Person or item', r: a => a.target }, { k: 'd', h: 'Detail', r: a => a.detail }]} /></Card>
  </div>);
}

function AccessMap() {
  return (<div className="av-stack">
    <div className="av-note">Each kind of worker has one place to sign in and sees only what their role allows. Everyone with a job record also has a <b>My work</b> page for the clock, leave, payslips and their own register.</div>
    {WA.ACCESS.map(a => <Card key={a.kind} title={a.title} sub={'Signs in: ' + a.signin}>
      <div className="av-stack" style={{ gap: 6 }}><div><b>Sees first:</b> {a.home}</div><div><b>My work page:</b> {a.work.join(' · ')}</div><div><b>Looked after by:</b> {a.by}</div><div className="sub">{a.extra}</div><div className="sub"><b>Cannot see:</b> {a.cannot.join(', ')}</div></div></Card>)}
    <Card title="Restaurant staff roles" sub="Set by the owner for each person"><Table rows={Object.entries(WA.RESTAURANT_ROLES).map(([k, r]) => ({ id: k, ...r }))} cols={[{ k: 'l', h: 'Role', r: r => <b>{r.label}</b> }, { k: 's', h: 'Can open', r: r => r.sees.join(', ') }, { k: 'c', h: 'Cannot', r: r => r.cannot.join(', ') || 'Nothing is hidden' }]} /></Card>
    <Card title="Admin roles" sub="The Admin team page assigns these"><Table rows={WA.adminRoleRows().map(r => ({ ...r, id: r.k }))} cols={[{ k: 'l', h: 'Role', r: r => <b>{r.label}</b> }, { k: 'p', h: 'Pages', r: r => r.pages }, { k: 'b', h: 'What it is for', r: r => r.blurb }]} /></Card>
  </div>);
}


/* Admin app access for a FoodVerse staff member: the role HR picks here decides which admin pages they see when they sign in. */
function AccessCard({ p, edit }) {
  const s = useAdmin(), a = A.hr.accessOf(p.key), [role, setRole] = useState('support'), [msg, setMsg] = useState('');
  const opts = Object.entries(ROLES).filter(([k]) => k !== 'super');
  const go = () => { const r = A.hr.grantAccess(p.key, role); if (r && r.error) { setMsg(r.error); toast(r.error, 'error'); return; } setMsg(''); toast(r && r.pending ? 'Sent for approval. A second admin must approve it before it works.' : 'Access given. They sign in with their work email.'); };
  return (
    <Card title="Admin app access" sub="What this person can open when they sign in to the admin app." data-testid="hr-access">
      <div className="av-stack" style={{ gap: 8 }}>
        <div className="sm">{a.role ? <>Current role: <b>{(ROLES[a.role] || {}).label || a.role}</b>{a.revoked ? ' (access ended)' : ''}</> : 'No admin access yet.'}</div>
        {a.pending && <div className="av-note amber" role="status">Waiting for a second admin to approve: {a.pending}</div>}
        {edit && <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="av-input" style={{ maxWidth: 260 }} value={role} onChange={e => setRole(e.target.value)} aria-label="Admin role">{opts.map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select>
          <Btn kind="pri" onClick={go} data-testid="hr-grant">{a.role ? 'Change role' : 'Give access'}</Btn></div>}
        <div className="xs muted">{(ROLES[role] || {}).blurb}</div>
        {msg && <div className="av-note bad" role="alert">{msg}</div>}
        {!p.email && <div className="xs muted">Add their work email on this page first. It is their sign-in name.</div>}
      </div>
    </Card>
  );
}
