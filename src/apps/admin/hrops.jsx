import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import { naira } from '../../core/format';
import * as HR from '../../data/hr';
import * as HO from '../../data/hrops';
import { Badge, Btn, Card, Kpi, Table, useAdmin } from './ui';
import { FormAsk } from './docs';
import { can } from './data';

const money = v => naira(Math.round(v || 0));
const run = (r, ok) => { if (r && r.error) toast(r.error, 'error'); else if (ok) toast(ok); return !(r && r.error); };
const nm = (dir, k) => (dir.find(p => p.key === k) || {}).name || k;
const fmtD = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const sev = { high: 'red', med: 'amber', low: 'grey' };

/* One list of everything that needs a person, soonest first. */
function LinkReqs({ dir }) {
  const { s } = useAdmin(), reqs = ((s.admin && s.admin.tickets) || []).filter(t => t.topic === 'Work record' && t.status !== 'solved'), [pick, setPick] = useState({});
  if (!reqs.length) return null;
  const mail = t => (String(t.text).match(/sign in with: ([^\s]+?)\./) || [])[1] || '';
  return (<Card title="Work record requests" sub="A worker signed in and found no record. Choose their record and save the email they sign in with." pad={false}><div data-testid="link-reqs">{reqs.map(t => <div key={t.id} className="row" style={{ gap: 8, padding: 10, flexWrap: 'wrap', alignItems: 'center' }}><div style={{ flex: '1 1 220px' }}><b>{t.who}</b><div className="xs muted">{t.text}</div></div><select className="av-input" style={{ maxWidth: 220 }} value={pick[t.id] || ''} onChange={e => setPick({ ...pick, [t.id]: e.target.value })} aria-label="Record to link"><option value="">Choose a record</option>{dir.filter(p => p.status !== 'offboarded').map(p => <option key={p.key} value={p.key}>{p.name} ({p.orgName || p.kind})</option>)}</select><Btn sm kind="pri" onClick={() => { const x = A.hr.linkRecord(pick[t.id], mail(t), t.id); if (x && x.error) toast(x.error, 'error'); else toast('Linked.'); }}>Link</Btn></div>)}</div></Card>);
}

export function WorkQueue({ dir, go, open }) {
  const { s } = useAdmin(), q = HO.queue(s, HO.monday(HR.iso(Date.now())));
  return (<div className="av-stack">
    <LinkReqs dir={dir} />
    <div className="av-kpis"><Kpi icon="alert" label="Urgent" value={q.filter(x => x.sev === 'high').length} tone={q.some(x => x.sev === 'high') ? 'red' : ''} /><Kpi icon="clock" label="Soon" value={q.filter(x => x.sev === 'med').length} /><Kpi icon="check" label="Everything else" value={q.filter(x => x.sev === 'low').length} /></div>
    <Card title="Needs your action" sub="Leave, time, documents, training, contracts, grievances, data requests, remittances, roster and payroll in one list" pad={false}>
      <Table rows={q} empty="Nothing needs action. Check back tomorrow." cols={[{ k: 's', h: '', r: x => <Badge kind={sev[x.sev]}>{x.sev === 'high' ? 'Urgent' : x.sev === 'med' ? 'Soon' : 'Later'}</Badge> }, { k: 't', h: 'What', r: x => x.t }, { k: 'g', h: '', r: x => <Btn sm onClick={() => (x.who && x.tab === 'people' ? open(x.who) : go(x.tab))}>Open</Btn> }]} /></Card></div>);
}

export function RosterTab({ dir, edit }) {
  const { s } = useAdmin(), [week, setWeek] = useState(HO.monday(HR.iso(Date.now()))), [ask, setAsk] = useState(false), ops = HO.opsOf(s), days = HO.weekDays(week), people = HO.rosterable(s), cf = HO.conflicts(s, week), locked = !!(ops.roster[week] || {}).__locked;
  const fc = HO.forecast(s, week, s.orders || []), pend = ops.swaps.filter(x => x.status === 'pending');
  const bad = (k, d) => cf.some(x => x.key === k && (x.day === d || x.kind === 'hours'));
  return (<div className="av-stack">
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <Btn sm onClick={() => setWeek(HO.addDay(week, -7))}>Previous week</Btn><b>Week of {fmtD(week)}</b><Btn sm onClick={() => setWeek(HO.addDay(week, 7))}>Next week</Btn><div className="grow" />
      {locked ? <Badge kind="ok">Published</Badge> : <Badge kind="amber">Draft</Badge>}
      {edit && !locked && <Btn sm onClick={() => run(A.hrops.copyWeek(HO.addDay(week, -7), week), 'Copied last week')}>Copy last week</Btn>}
      {edit && <Btn sm kind="pri" onClick={() => run(A.hrops.publish(week, !locked), locked ? 'Unpublished' : 'Published')}>{locked ? 'Unpublish' : 'Publish week'}</Btn>}
    </div>
    <Card title="Shifts" sub="M 08–16, E 14–22, N 22–06, O off. A person can be rostered over a problem, but it stays flagged." pad={false}>
      <div style={{ overflowX: 'auto' }}><table className="av-table" aria-label="Weekly roster"><thead><tr><th>Person</th>{days.map(d => <th key={d}>{fmtD(d)}</th>)}<th>Hours</th></tr></thead><tbody>
        {people.map(p => <tr key={p.key}><td><b>{p.name}</b><div className="xs muted">{p.orgName}</div></td>{days.map(d => { const c = HO.cellOf(ops, p.key, d); return <td key={d} style={bad(p.key, d) ? { background: 'var(--danger-bg, #fde8e8)' } : undefined}><select aria-label={p.name + ' ' + d} className="av-input" style={{ minWidth: 58 }} disabled={!edit || locked} value={c} onChange={e => run(A.hrops.setShift(p.key, d, e.target.value))}><option value="">–</option>{HO.SHIFT_CODES.map(k => <option key={k} value={k}>{k}</option>)}</select></td>; })}<td className="num">{HO.weekHours(ops, p.key, week)}</td></tr>)}
        {!people.length && <tr><td colSpan={9} className="muted">No staff on the roster list yet.</td></tr>}</tbody></table></div></Card>
    <Card title={'Problems this week (' + cf.length + ')'} sub={`At most ${ops.cfg.maxWeekHours} hours a week, ${ops.cfg.minRest} hours of rest between shifts and ${ops.cfg.maxStreak} days in a row are the limits set under HR settings. They are not legal figures.`}>
      {cf.length ? <ul className="col" style={{ gap: 4, listStyle: 'none', padding: 0, margin: 0 }}>{cf.map((x, i) => <li key={i} className="row" style={{ gap: 8 }}><Badge kind={sev[x.sev]}>{x.sev === 'high' ? 'Fix' : 'Check'}</Badge><span className="sm">{x.text}</span></li>)}</ul> : <div className="sm muted">No conflicts with leave, rest, streaks or weekly hours.</div>}</Card>
    <Card title="Shift swaps" right={<Btn sm onClick={() => setAsk(true)}>Request a swap</Btn>} pad={false}>
      <Table rows={ops.swaps.slice(0, 15)} empty="No swaps asked for." cols={[{ k: 'd', h: 'Day', r: x => fmtD(x.day) }, { k: 'f', h: 'From', r: x => nm(dir, x.from) }, { k: 't', h: 'To', r: x => nm(dir, x.to) }, { k: 's', h: 'Status', r: x => <Badge kind={x.status === 'approved' ? 'ok' : x.status === 'declined' ? 'red' : 'amber'}>{x.status}</Badge> }, { k: 'a', h: '', r: x => edit && x.status === 'pending' && <div className="row" style={{ gap: 6 }}><Btn sm kind="pri" onClick={() => run(A.hrops.decideSwap(x.id, true), 'Swap approved')}>Approve</Btn><Btn sm onClick={() => run(A.hrops.decideSwap(x.id, false), 'Swap declined')}>Decline</Btn></div> }]} />{pend.length > 0 && <div className="xs muted" style={{ padding: 8 }}>{pend.length} waiting. Approving moves the shift and checks the colleague is free and not on leave.</div>}</Card>
    <Card title="Labour forecast" sub={`Orders per weekday are the average of the last 4 weeks (${fc.basis} real orders). One staff member covers ${ops.cfg.opsPerShift} orders a shift. Pay uses each person's own rate.`} pad={false}>
      <Table rows={fc.rows} empty="No data." cols={[{ k: 'd', h: 'Day', r: x => fmtD(x.day) }, { k: 'o', h: 'Expected orders', right: true, r: x => x.orders }, { k: 'n', h: 'Staff needed', right: true, r: x => x.need }, { k: 'h', h: 'Rostered', right: true, r: x => x.have }, { k: 'g', h: 'Gap', r: x => <Badge kind={x.gap < 0 ? 'red' : x.gap > 2 ? 'amber' : 'ok'}>{x.gap < 0 ? 'Short ' + -x.gap : x.gap > 2 ? 'Over by ' + x.gap : 'OK'}</Badge> }, { k: 'c', h: 'Labour cost', right: true, r: x => money(x.cost) }, { k: 'p', h: 'Share of sales', right: true, r: x => (x.pct == null ? '—' : x.pct + '%') }]} />
      <div className="xs muted" style={{ padding: 8 }}>{fc.basis ? `Average order ${money(fc.aov)}.` : 'There are no orders in the last 4 weeks, so every day shows zero. Needs real order history.'}</div></Card>
    {ask && <FormAsk title="Request a shift swap" label="Request" onNo={() => setAsk(false)} init={{ from: people[0] && people[0].key, to: people[1] && people[1].key, day: week }} fields={[{ k: 'from', label: 'Giving the shift', type: 'select', options: people.map(p => [p.key, p.name]), required: true }, { k: 'day', label: 'Day', type: 'date', required: true }, { k: 'to', label: 'Taking the shift', type: 'select', options: people.map(p => [p.key, p.name]), required: true }, { k: 'note', label: 'Reason (optional)' }]} onYes={v => { if (run(A.hrops.requestSwap(v.from, v.day, v.to, v.note), 'Swap requested')) setAsk(false); }} />}
  </div>);
}

export function TipsTab({ dir, edit }) {
  const { s } = useAdmin(), ops = HO.opsOf(s), [ask, setAsk] = useState(false), [open, setOpen] = useState(null), p = ops.tips.find(x => x.id === open), shares = p ? (p.status === 'approved' ? p.shares : HO.poolShares(s, p)) : [];
  return (<div className="av-stack">
    <div className="av-note">A pool shares money collected for staff (tips, service charge) among the people who worked in the month, equally or by hours. The shares always add up to the exact amount. Check what your local rules require about service charges before you rely on it.</div>
    <Card title="Pools" right={edit && <Btn sm kind="pri" onClick={() => setAsk(true)}>New pool</Btn>} pad={false}><Table rows={ops.tips} empty="No pools yet." onRow={x => setOpen(x.id)} sel={open} cols={[{ k: 'p', h: 'Month', r: x => x.period }, { k: 'l', h: 'Pool', r: x => x.label }, { k: 'a', h: 'Amount', right: true, r: x => money(x.amount) }, { k: 'r', h: 'Shared', r: x => (x.rule === 'hours' ? 'By hours' : 'Equally') }, { k: 's', h: 'Status', r: x => <Badge kind={x.status === 'approved' ? 'ok' : 'amber'}>{x.status}</Badge> }]} /></Card>
    {p && <Card title={`${p.label} · ${p.period}`} sub={`Prepared by ${p.by}${p.approvedBy ? ' · approved by ' + p.approvedBy : ''}`} right={<div className="row" style={{ gap: 6 }}>{edit && p.status === 'draft' && <Btn sm kind="pri" onClick={() => run(A.hrops.approvePool(p.id), 'Approved')}>Approve</Btn>}{edit && p.status === 'draft' && <Btn sm kind="danger" onClick={() => { if (run(A.hrops.removePool(p.id), 'Deleted')) setOpen(null); }}>Delete</Btn>}</div>} pad={false}>
      <Table rows={shares} empty="Nobody worked in this month." cols={[{ k: 'n', h: 'Person', r: x => nm(dir, x.key) }, { k: 'h', h: 'Hours', right: true, r: x => x.hours }, { k: 'a', h: 'Share', right: true, r: x => money(x.amount) }]} /></Card>}
    {ask && <FormAsk title="New pool" label="Create" onNo={() => setAsk(false)} init={{ period: HR.iso(Date.now()).slice(0, 7), rule: 'equal', org: '' }} fields={[{ k: 'period', label: 'Month', type: 'month', required: true }, { k: 'label', label: 'Name', hint: 'Tips, service charge' }, { k: 'amount', label: 'Amount collected (₦)', type: 'number', required: true }, { k: 'rule', label: 'Share', type: 'select', options: [['equal', 'Equally among people who worked'], ['hours', 'By hours worked']], required: true }, { k: 'org', label: 'Only this restaurant (its id, optional)' }]} onYes={v => { if (run(A.hrops.addPool(v), 'Pool created')) setAsk(false); }} />}
  </div>);
}

export function RemitTab({ edit }) {
  const { s } = useAdmin(), ops = HO.opsOf(s), [ask, setAsk] = useState(false), [pay, setPay] = useState(null), per = HO.periodOf(), runP = HR.hrOf(s).runs.filter(r => r.period === per && r.status !== 'cancelled');
  return (<div className="av-stack">
    <div className="av-note">List what must be paid to authorities after each payroll (pension, tax, others) and the day of the next month it is due. FoodVerse does not know any rate or deadline: you enter them from the authority's current rules, and Finance records the reference when it is paid. {runP.length ? `Payroll for ${per}: gross ${money(runP.reduce((t, r) => t + r.totals.gross, 0))}, tax ${money(runP.reduce((t, r) => t + r.totals.tax, 0))}.` : `No payroll run for ${per} yet.`}</div>
    <Card title={'Remittances for ' + per} right={edit && <Btn sm kind="pri" onClick={() => setAsk(true)}>Add an obligation</Btn>} pad={false}>
      <Table rows={ops.remit} empty="Nothing listed. Add pension, tax and any other payment you owe." cols={[{ k: 'n', h: 'What', r: x => <b>{x.name}</b> }, { k: 'a', h: 'To', r: x => x.authority || '—' }, { k: 'd', h: 'Due', r: x => HO.dueDate(x, per) }, { k: 's', h: 'Status', r: x => { const st = HO.remitState(x, per); return <Badge kind={st === 'paid' ? 'ok' : st === 'overdue' ? 'red' : st === 'soon' ? 'amber' : 'grey'}>{st === 'paid' ? 'Paid ' + x.paid[per].ref : st === 'soon' ? 'Due soon' : st}</Badge>; } }, { k: 'x', h: '', r: x => edit && <div className="row" style={{ gap: 6 }}>{!(x.paid || {})[per] && <Btn sm kind="pri" onClick={() => setPay(x)}>Record payment</Btn>}<Btn sm onClick={() => run(A.hrops.removeRemit(x.id), 'Removed')}>Remove</Btn></div> }]} /></Card>
    {ask && <FormAsk title="Add an obligation" label="Add" onNo={() => setAsk(false)} fields={[{ k: 'name', label: 'What is paid', required: true }, { k: 'authority', label: 'Paid to' }, { k: 'dueDay', label: 'Due on this day of the next month', type: 'number', required: true }]} onYes={v => { if (run(A.hrops.addRemit(v), 'Added')) setAsk(false); }} />}
    {pay && <FormAsk title={'Record payment: ' + pay.name} label="Record" onNo={() => setPay(null)} fields={[{ k: 'ref', label: 'Payment reference', required: true }, { k: 'amount', label: 'Amount paid (₦)', type: 'number', required: true }]} onYes={v => { if (run(A.hrops.payRemit(pay.id, per, v.ref, v.amount), 'Recorded')) setPay(null); }} />}
  </div>);
}

const GT = { grievance: 'Grievance', incident: 'Incident', harassment: 'Harassment or abuse', safety: 'Health and safety', other: 'Other' };
export function GrievTab({ edit }) {
  const { s } = useAdmin(), ops = HO.opsOf(s), c = ops.cfg, [ask, setAsk] = useState(false), [open, setOpen] = useState(null), [note, setNote] = useState(''), [closeAsk, setClose] = useState(false), g = ops.griev.find(x => x.id === open);
  return (<div className="av-stack">
    <div className="av-note">Grievances and incidents are confidential by default. Acknowledge each within {c.grievAckDays} days (set under HR settings), record notes as you go, and close with a written outcome. Anyone with an HR record can raise one for themselves; only HR can acknowledge, note or close.</div>
    <Card title="Cases" right={<Btn sm kind="pri" onClick={() => setAsk(true)}>Log a case</Btn>} pad={false}>
      <Table rows={ops.griev} empty="No cases logged." onRow={x => setOpen(x.id)} sel={open} cols={[{ k: 'i', h: 'Case', r: x => <b>{x.id}</b> }, { k: 't', h: 'Type', r: x => GT[x.type] }, { k: 'w', h: 'Summary', r: x => (x.confidential ? '🔒 ' : '') + x.summary.slice(0, 60) }, { k: 'a', h: 'Raised', r: x => new Date(x.at).toLocaleDateString('en-GB') }, { k: 's', h: 'Status', r: x => <Badge kind={x.status === 'resolved' ? 'ok' : HO.grievLate(x, c) ? 'red' : 'amber'}>{HO.grievLate(x, c) ? 'Not acknowledged in time' : x.status}</Badge> }]} /></Card>
    {g && <Card title={g.id + ' · ' + GT[g.type]} sub={`Raised by ${g.raisedBy}${g.subject ? ' · about ' + g.subject : ''}${g.owner ? ' · owner ' + g.owner : ''}`} right={edit && <div className="row" style={{ gap: 6 }}>{!g.ackAt && <Btn sm kind="pri" onClick={() => run(A.hrops.ackGriev(g.id), 'Acknowledged')}>Acknowledge</Btn>}{g.status !== 'resolved' && <Btn sm onClick={() => setClose(true)}>Close with outcome</Btn>}</div>}>
      <p className="sm" style={{ marginTop: 0 }}>{g.summary}</p>
      {!g.ackAt && <div className="xs" style={{ color: 'var(--danger)' }}>Acknowledge by {HO.grievDue(g, c)}.</div>}
      {(g.notes || []).map((n, i) => <div key={i} className="xs muted">{new Date(n.at).toLocaleString('en-GB')} · {n.by}: {n.text}</div>)}
      {g.outcome && <div className="sm" style={{ marginTop: 8 }}><b>Outcome:</b> {g.outcome}</div>}
      {edit && g.status !== 'resolved' && <div className="row" style={{ gap: 6, marginTop: 8 }}><input className="av-input" placeholder="Add a note" value={note} onChange={e => setNote(e.target.value)} /><Btn sm onClick={() => { if (run(A.hrops.noteGriev(g.id, note), 'Note added')) setNote(''); }}>Add</Btn></div>}</Card>}
    {ask && <FormAsk title="Log a case" label="Log" onNo={() => setAsk(false)} init={{ type: 'grievance' }} fields={[{ k: 'type', label: 'Type', type: 'select', options: Object.entries(GT), required: true }, { k: 'summary', label: 'What happened', type: 'area', required: true }, { k: 'subject', label: 'About (person or place, optional)' }, { k: 'raisedBy', label: 'Raised by' }]} onYes={v => { if (run(A.hrops.addGriev(v), 'Case logged')) setAsk(false); }} />}
    {closeAsk && g && <FormAsk title="Close with outcome" label="Close" onNo={() => setClose(false)} fields={[{ k: 'o', label: 'Outcome and what was done', type: 'area', required: true }]} onYes={v => { if (run(A.hrops.closeGriev(g.id, v.o), 'Closed')) setClose(false); }} />}
  </div>);
}

export function DataTab({ edit }) {
  const { s } = useAdmin(), ops = HO.opsOf(s), c = ops.cfg, [row, setRow] = useState(null), [ask, setAsk] = useState(false), [done, setDone] = useState(null);
  return (<div className="av-stack">
    <div className="av-note">A register of the personal data HR holds about people: what, why, on what lawful basis and for how long. The lawful basis and keep time are blank until your data protection lead fills them in, because FoodVerse cannot decide them for you. Requests from people (see, correct or erase their data) get a due date of {c.dpDays} days, which you can change under HR settings.</div>
    <Card title="What HR holds" right={edit && <Btn sm kind="pri" onClick={() => setRow({})}>Add a row</Btn>} pad={false}>
      <Table rows={ops.dp.rows} empty="No rows." cols={[{ k: 'd', h: 'Data', r: x => <b>{x.data}</b> }, { k: 'p', h: 'Why', r: x => x.purpose }, { k: 'b', h: 'Lawful basis', r: x => x.basis || <Badge kind="amber">Not set</Badge> }, { k: 'k', h: 'Keep for', r: x => (x.keepMonths == null ? <Badge kind="amber">Not set</Badge> : x.keepMonths + ' months') }, { k: 'w', h: 'Who sees it', r: x => x.who }, { k: 'e', h: '', r: x => edit && <div className="row" style={{ gap: 6 }}><Btn sm onClick={() => setRow({ ...x, keepMonths: x.keepMonths == null ? '' : String(x.keepMonths) })}>Edit</Btn><Btn sm onClick={() => run(A.hrops.removeRow(x.id), 'Removed')}>Remove</Btn></div> }]} /></Card>
    <Card title="Requests from people" right={edit && <Btn sm kind="pri" onClick={() => setAsk(true)}>Log a request</Btn>} pad={false}>
      <Table rows={ops.dp.reqs} empty="No requests." cols={[{ k: 'w', h: 'From', r: x => <b>{x.who}</b> }, { k: 'k', h: 'Kind', r: x => x.kind }, { k: 'n', h: 'Note', r: x => x.note || '—' }, { k: 'd', h: 'Due', r: x => HO.reqDue(x, c) }, { k: 's', h: 'Status', r: x => (x.status === 'done' ? <Badge kind="ok">Done</Badge> : <Badge kind={HR.daysUntil(HO.reqDue(x, c)) < 0 ? 'red' : 'amber'}>{HR.daysUntil(HO.reqDue(x, c)) < 0 ? 'Overdue' : 'Open'}</Badge>) }, { k: 'a', h: '', r: x => edit && x.status !== 'done' && <Btn sm kind="pri" onClick={() => setDone(x)}>Mark done</Btn> }]} /></Card>
    {row && <FormAsk title="Data register row" label="Save" onNo={() => setRow(null)} init={row} fields={[{ k: 'data', label: 'Data held', required: true }, { k: 'purpose', label: 'Why it is held', required: true }, { k: 'basis', label: 'Lawful basis (from your data protection lead)' }, { k: 'keepMonths', label: 'Keep for (months)', type: 'number' }, { k: 'who', label: 'Who sees it' }]} onYes={v => { if (run(A.hrops.setRow(v), 'Saved')) setRow(null); }} />}
    {ask && <FormAsk title="Log a request" label="Log" onNo={() => setAsk(false)} init={{ kind: 'access' }} fields={[{ k: 'who', label: 'Who asked', required: true }, { k: 'kind', label: 'Request', type: 'select', options: [['access', 'See their data'], ['correction', 'Correct their data'], ['erasure', 'Erase their data']], required: true }, { k: 'note', label: 'Details' }]} onYes={v => { if (run(A.hrops.addReq(v), 'Logged')) setAsk(false); }} />}
    {done && <FormAsk title="Mark request done" label="Done" onNo={() => setDone(null)} fields={[{ k: 'n', label: 'What was done', type: 'area', required: true }]} onYes={v => { if (run(A.hrops.doneReq(done.id, v.n), 'Marked done')) setDone(null); }} />}
  </div>);
}

/* Shown above a draft payroll run: what a second pair of eyes should check before approving. */
export function SignoffCard({ r }) {
  const { s } = useAdmin(), list = HO.signoff(s, r), bad = list.filter(x => !x.ok).length;
  return (<Card title="Sign-off pack" sub={bad ? bad + ' thing(s) to look at before approving' : 'Everything checked looks fine'}><ul className="col" style={{ gap: 4, listStyle: 'none', padding: 0, margin: 0 }} data-testid="signoff">{list.map(x => <li key={x.k} className="row" style={{ gap: 8 }}><Badge kind={x.info ? 'grey' : x.ok ? 'ok' : 'amber'}>{x.info ? 'Info' : x.ok ? 'OK' : 'Check'}</Badge><span className="sm">{x.t}</span></li>)}</ul><div className="xs muted" style={{ marginTop: 6 }}>Preparer and approver must be different people when more than one admin exists.</div></Card>);
}
export const opsLimitsFields = [['maxWeekHours', 'Longest week (hours)'], ['minRest', 'Rest between shifts (hours)'], ['maxStreak', 'Most days in a row'], ['opsPerShift', 'Orders one staff member covers a shift'], ['grievAckDays', 'Days to acknowledge a grievance'], ['dpDays', 'Days to answer a data request'], ['varyPct', 'Pay change to flag in sign-off (%)']];
