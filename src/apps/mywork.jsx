import EmergencyCard from './emergency';
import React, { useState } from 'react';
import { useStore, A, restId } from '../store';
import { Page, Pill, TextInput, Field, Box, Section, Empty, ListRow, List, Banner, toast, Ic, naira } from '../core/ui';
import * as WA from '../data/workaccess';
import * as HR from '../data/hr';
import * as AR from '../data/attreg';
import { BadgeCard, Register, DeskCheck } from './attendui';

const run = (r, ok) => { if (r && r.error) toast(r.error, 'error'); else if (ok) toast(ok); return !(r && r.error); };
const today = () => HR.iso(Date.now());
const hm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const Btn = ({ kind = '', children, ...p }) => <button type="button" className={'btn ' + kind} {...p}>{children}</button>;


/* Shown when HR has not matched this sign-in to a work record: how the match works, and a way to ask HR to do it. */
function NoRecord() {
  const s = useStore(), role = s.session && s.session.role, em = (s.session && s.session.email) || '', [f, setF] = useState({ name: '', title: '', phone: '' }), mine = ((s.admin && s.admin.tickets) || []).find(t => t.topic === 'Work record' && t.status !== 'solved' && String(t.text).includes(em)), [sent, setSent] = useState(false);
  const send = () => { if (f.name.trim().length < 2) return toast('Enter your full name as HR knows it.', 'error'); A.ticket(role, 'Work record', 'Please link my record. Email I sign in with: ' + (em || 'not shown') + '. Name: ' + f.name.trim() + (f.title ? '. Job: ' + f.title.trim() : '') + (f.phone ? '. Phone: ' + f.phone.trim() : '')); setSent(true); toast('Sent to HR'); };
  return (<Page title="My work" back><div className="pad col" style={{ gap: 14 }}>
    <Empty icon="user" title="No work record yet" text="Your record is found by the email you signed in with. HR adds you with that same email, then this page fills in by itself." />
    <div className="card col" style={{ padding: 14, gap: 6 }}><b>How it works</b><div className="sm muted">1. HR creates your record, or finds your existing one, and saves the email you sign in with ({em || 'your sign-in email'}).</div><div className="sm muted">2. The next time you open this page, your clock-in, leave, payslips and papers appear.</div><div className="sm muted">3. If the email on your record is different, HR cannot match it. Tell HR which one you use.</div></div>
    {(sent || mine) ? <div className="card" data-testid="record-waiting" style={{ padding: 14 }}><b>Waiting for HR</b><div className="sm muted">Your request is with HR. You will see your record here once it is linked.</div></div>
      : <div className="card col" style={{ padding: 14, gap: 8 }} data-testid="record-form"><b>Ask HR to link my record</b><input className="input" placeholder="Full name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} aria-label="Full name" /><input className="input" placeholder="Job title (optional)" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} aria-label="Job title" /><input className="input" placeholder="Phone (optional)" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} aria-label="Phone" /><button type="button" className="btn pri" onClick={send}>Send to HR</button></div>}
  </div></Page>);
}

/* The worker's own side of HR: record, clock in and out, leave, payslips, training, policies. */
export function MyWork() {
  const s = useStore(), key = HR.selfKey(s), p = key && HR.personOf(s, key), hr = HR.hrOf(s);
  const [req, setReq] = useState(null), [pol, setPol] = useState(null), [gbusy, setGbusy] = useState(false), [scode, setScode] = useState(''), [tick, setTick] = useState(0);
  React.useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 60000); return () => clearInterval(t); }, []);
  if (!p) return <NoRecord />;
  const tasks = HR.tasksOf(p), open = hr.att.find(a => a.key === key && !a.out), dayRows = hr.att.filter(a => a.key === key && (!a.out || Date.now() - a.out < AR.SHOW_AFTER_OUT_MS)).sort((a, b) => b.in - a.in);
  const staff = HR.eligibleForLeave(p), bal = staff ? HR.leaveBalance(s, key) : [], tr = HR.trainingOf(s, p), docs = HR.docsOf(p);
  const slips = hr.runs.filter(r => ['approved', 'paid'].includes(r.status)).map(r => ({ r, l: r.lines.find(x => x.key === key) })).filter(x => x.l);
  const goals = hr.goals.filter(g => g.key === key), revs = hr.perf.filter(x => x.key === key), leave = hr.leave.filter(l => l.key === key);
  const todo = hr.policies.filter(x => !hr.acks.some(a => a.key === key && a.policy === x.id && a.v === x.v));
  const days = req ? HR.workDays(req.from, req.to, hr) : 0, why = req && req.from && req.to ? HR.leaveProblem(s, key, req) : null;
  return (<Page title="My work" back>
    <div className="pad col" style={{ gap: 16 }}>
      <div className="card col" style={{ padding: 16, gap: 4 }}><b style={{ fontSize: 17 }}>{p.name}</b><div className="xs muted">{HR.KINDS[p.kind]} · {p.title || 'No job title'} · {p.orgName}</div><div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}><Pill kind={p.status === 'active' ? 'ok' : ''}>{HR.STATUS[p.status]}</Pill>{p.start && <Pill>Since {p.start}</Pill>}</div></div>
      {p.status !== 'offboarded' && <EmergencyCard />}
      {p.status === 'offboarded' && <Banner kind="warn">Your record is closed. You can still see your payslips and papers.</Banner>}
      {staff && p.status !== 'offboarded' && <Box title="Clock in and out"><div className="col" style={{ gap: 10 }}>
        {open ? <><div className="muted">{HR.onBreak(open) ? 'On a break since ' + hm(open.breaks[open.breaks.length - 1].s) : 'Clocked in since ' + hm(open.in) + (open.late ? ' (late)' : '')}</div><div className="col" style={{ gap: 8 }}>{HR.onBreak(open) ? <Btn kind="pri" onClick={() => { const r = A.hr.breakEnd(); if (run(r)) toast('Break ended at ' + hm(r.at) + '.'); }}>End break</Btn> : <Btn onClick={() => { const r = A.hr.breakStart(); if (run(r)) toast('Break started at ' + hm(r.at) + '.'); }}>Start break</Btn>}<Btn kind="pri" onClick={() => { const r = A.hr.clockOut(); if (run(r)) toast('Clocked out at ' + hm(r.at) + '.'); }}>Clock out</Btn></div></> : <>{A.hr.geoRule().code && <Field label="Code on the restaurant screen"><TextInput value={scode} inputMode="numeric" maxLength={6} onChange={e => setScode(e.target.value.replace(/\D/g, ''))} aria-label="On-site code" /></Field>}<Btn kind="pri" disabled={gbusy} onClick={() => { const done = r => { setGbusy(false); if (run(r)) toast(r.late ? 'Clocked in. You are marked late.' : 'Clocked in.'); }; const rule = A.hr.geoRule(); if (!rule.need) return done(A.hr.clockIn()); if (!navigator.geolocation) return done({ error: 'This browser cannot share a location, so it cannot sign you in at work.' }); setGbusy(true); navigator.geolocation.getCurrentPosition(g => done(A.hr.clockIn({ lat: g.coords.latitude, lng: g.coords.longitude, acc: g.coords.accuracy, ts: g.timestamp }, scode)), e => done({ error: e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings, then try again.' : 'Could not get your location. Try again.' }), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }); }}>{gbusy ? 'Checking your location…' : 'Clock in'}</Btn>{A.hr.geoRule().need && <div className="xs muted">Your restaurant checks that you are within {A.hr.geoRule().radius} m of work. Your location is used once, to measure the distance. Only the distance is saved.</div>}</>}
        {dayRows.length > 0 && <div className="col" style={{ gap: 8, borderTop: '1px solid var(--line, #0001)', paddingTop: 10 }} data-testid="day-card" aria-label="Today at work"><b className="sm">Today</b>{dayRows.map(a => <div key={a.id} className="col" style={{ gap: 2 }}>{HR.stamps(a).map((x, i) => <div key={i} className="row between xs"><span className="muted">{x.l}</span><b className="num">{hm(x.t)}</b></div>)}{a.out && <div className="row between xs"><span className="muted">Worked</span><b className="num">{HR.hoursOf(a).toFixed(1)} h</b></div>}{a.geo && <div className="xs muted">{a.geo.d} m from work{a.badge ? ' · badge checked' : ''}{a.geo.flags ? ' · location needs a check' : ''}</div>}</div>)}{dayRows.every(a => a.out) && <div className="xs faint">This summary goes away 6 hours after you clock out. Everything stays in your register at the bottom of this page.</div>}</div>}
        </div></Box>}
      {p && (() => { const a = WA.ACCESS.find(x => x.kind === p.kind); return a ? <details className="card col" style={{ padding: 14, gap: 6 }} data-testid="access-card"><summary style={{ fontWeight: 700, cursor: 'pointer' }}>Where you sign in and what you can see</summary><div className="sm" style={{ marginTop: 8 }}><div><b>Sign in:</b> {a.signin}</div><div style={{ marginTop: 4 }}><b>You see:</b> {a.home}</div><div style={{ marginTop: 4 }}><b>Looked after by:</b> {a.by}</div><div className="xs muted" style={{ marginTop: 4 }}>You cannot see: {a.cannot.join(', ')}.</div></div></details> : null; })()}
      {staff && p.status !== 'offboarded' && <BadgeCard />}
      {staff && <Box title="Time off"><div className="col" style={{ gap: 10 }}>
        {bal.filter(b => b.ent).map(b => <div key={b.t} className="row between"><span>{b.l}</span><b className="num">{Math.max(0, b.left)} of {b.ent} days left</b></div>)}
        {!req ? <Btn onClick={() => setReq({ type: 'annual', from: today(), to: today(), note: '' })}>Ask for time off</Btn> : <div className="col" style={{ gap: 10 }}>
          <Field label="Type"><select className="input" style={{ padding: 12 }} value={req.type} onChange={e => setReq({ ...req, type: e.target.value })} aria-label="Leave type">{Object.entries(HR.LEAVE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.l}</option>)}</select></Field>
          <Field label="First day"><TextInput type="date" value={req.from} onChange={e => setReq({ ...req, from: e.target.value })} aria-label="First day" /></Field>
          <Field label="Last day"><TextInput type="date" value={req.to} min={req.from} onChange={e => setReq({ ...req, to: e.target.value })} aria-label="Last day" /></Field>
          <Field label="Note (optional)"><TextInput value={req.note} onChange={e => setReq({ ...req, note: e.target.value })} aria-label="Note" /></Field>
          <div className="xs muted">{why ? why : days + ' working day' + (days === 1 ? '' : 's') + ' counted, public holidays and days off left out.'}</div>
          <div className="row" style={{ gap: 8 }}><Btn onClick={() => setReq(null)}>Cancel</Btn><Btn kind="pri" disabled={!!why} onClick={() => { if (run(A.hr.requestLeave(key, req), 'Request sent.')) setReq(null); }}>Send request</Btn></div></div>}
        {leave.length > 0 && <List>{leave.slice(0, 6).map(l => <ListRow key={l.id} icon="cal" title={l.from + ' to ' + l.to} sub={HR.LEAVE_TYPES[l.type].l + ' · ' + l.days + ' day' + (l.days === 1 ? '' : 's') + (l.reason ? ' · ' + l.reason : '')} right={<Pill kind={l.status === 'approved' ? 'ok' : l.status === 'rejected' ? 'bad' : ''}>{l.status === 'rejected' ? 'declined' : l.status}</Pill>} chevron={false} onClick={['pending', 'approved'].includes(l.status) && l.from > today() ? () => run(A.hr.cancelLeave(l.id), 'Cancelled.') : undefined} />)}</List>}
        {leave.some(l => ['pending', 'approved'].includes(l.status) && l.from > today()) && <div className="xs faint">Tap a coming request to cancel it.</div>}</div></Box>}
      {!staff && <Banner kind="info">You work for yourself, so there is no leave to book. Use Availability to say when you can take jobs.</Banner>}
      {tasks.some(t => !t.done) && p.status !== 'offboarded' && <Box title="Getting started"><List>{tasks.map(t => <ListRow key={t.id} icon={t.done ? 'check' : 'clock'} title={t.t} chevron={false} tint={t.done ? { bg: 'var(--ok-bg)', fg: 'var(--ok)' } : undefined} />)}</List></Box>}
      {slips.length > 0 && <Box title="Payslips"><List>{slips.map(({ r, l }) => <ListRow key={r.id} icon="wallet" title={r.period} sub={`Gross ${naira(l.gross)} · tax ${naira(l.tax)} · pension ${naira(l.pensionEmp)}`} right={<b className="num">{naira(l.net)}</b>} chevron={false} onClick={() => HR.saveFile(`payslip-${r.period}.html`, HR.payslipHtml(r, l, p.orgName))} />)}</List><div className="xs faint" style={{ marginTop: 6 }}>Tap one to save it. Shown when finance approves a run. {slips.some(x => x.r.status !== 'paid') ? 'Paid status follows once the transfer is made.' : ''}</div></Box>}
      {tr.length > 0 && <Box title="Training"><List>{tr.map(c => <ListRow key={c.id} icon={c.st === 'done' ? 'check' : 'help'} title={c.title + (c.must ? ' (required)' : '')} sub={c.date ? 'Done ' + c.date + (c.exp ? ' · renew by ' + c.exp : '') : 'Not done yet'} right={c.st === 'expired' || c.st === 'expiring' ? <Pill kind="bad">{c.st === 'expired' ? 'Expired' : 'Renew'}</Pill> : null} chevron={false} />)}</List></Box>}
      {docs.length > 0 && <Box title="My papers"><List>{docs.map((d, i) => { const st = HR.DOC_STATE(d); return <ListRow key={d.id || i} icon="file" title={d.name || d.t || d.type} sub={d.exp ? 'Expires ' + d.exp : 'No expiry'} right={['expired', 'expiring', 'missing'].includes(st) ? <Pill kind="bad">{st === 'missing' ? 'Missing' : st === 'expired' ? 'Expired' : 'Soon'}</Pill> : null} chevron={false} />; })}</List></Box>}
      {(goals.length > 0 || revs.length > 0) && <Box title="Goals and reviews"><List>
        {goals.map(g => <ListRow key={g.id} icon="star" title={g.title} sub={g.due ? 'Due ' + g.due : ''} right={<b>{g.progress}%</b>} chevron={false} onClick={g.progress < 100 ? () => run(A.hr.setGoal(g.id, { progress: Math.min(100, g.progress + 25) })) : undefined} />)}
        {revs.map(r => <ListRow key={r.id} icon="chart" title={'Review: ' + r.period} sub={r.strengths ? 'Went well: ' + r.strengths : ''} right={<b>{r.rating}/5</b>} chevron={false} onClick={!r.ack ? () => run(A.hr.ackReview(r.id), 'Marked as seen.') : undefined} />)}</List><div className="xs faint" style={{ marginTop: 6 }}>Tap a goal to add 25% progress, or a new review to say you have seen it.</div>{revs.filter(r => r.improve).map(r => <div key={r.id} className="card" style={{ padding: 12, marginTop: 8 }}><div className="xs muted">To work on ({r.period})</div>{r.improve}</div>)}</Box>}
      <Box title="Policies"><List>{hr.policies.map(x => { const ok = hr.acks.some(a => a.key === key && a.policy === x.id && a.v === x.v); return <ListRow key={x.id} icon="shield" title={x.title} sub={'Version ' + x.v} right={ok ? <Pill kind="ok">Accepted</Pill> : <Pill kind="bad">To accept</Pill>} onClick={() => setPol(pol === x.id ? null : x.id)} />; })}</List>
        {pol && (() => { const x = hr.policies.find(y => y.id === pol), ok = x && hr.acks.some(a => a.key === key && a.policy === x.id && a.v === x.v); return x ? <div className="card col" style={{ padding: 14, gap: 10, marginTop: 8 }}><b>{x.title}</b><div style={{ whiteSpace: 'pre-wrap' }}>{x.body}</div>{!ok && <Btn kind="pri" onClick={() => run(A.hr.ackPolicy(x.id), 'Thank you. Recorded.')}>I have read and accept this</Btn>}</div> : null; })()}
        {todo.length > 0 && <div className="xs faint" style={{ marginTop: 6 }}>{todo.length} to accept.</div>}</Box>
      {staff && <Register />}
    </div></Page>);
}

/* A restaurant owner or manager decides leave for their own team and sees who is in. */
export function LeaveDesk() {
  const s = useStore(), hr = HR.hrOf(s), rid = restId(s), dir = HR.directory(s).filter(p => p.kind === 'restaurant' && p.org === rid), me = HR.selfKey(s);
  const [no, setNo] = useState(null), [why, setWhy] = useState('');
  const ids = new Set(dir.map(p => p.key)), pend = hr.leave.filter(l => l.status === 'pending' && ids.has(l.key)), now = today();
  const away = dir.filter(p => HR.onLeaveToday(s, p.key)), inNow = hr.att.filter(a => !a.out && a.date === now && ids.has(a.key));
  const nm = k => (dir.find(p => p.key === k) || {}).name || k;
  return (<Page title="Leave and attendance" back><div className="pad col" style={{ gap: 16 }}>
    <Box title="Waiting for you">{pend.length ? <div className="col" style={{ gap: 10 }}>{pend.map(l => <div key={l.id} className="card col" style={{ padding: 14, gap: 8 }}>
      <div className="row between"><b>{nm(l.key)}</b><Pill>{HR.LEAVE_TYPES[l.type].l}</Pill></div><div className="muted">{l.from} to {l.to} · {l.days} working day{l.days === 1 ? '' : 's'}</div>{l.note && <div className="xs muted">"{l.note}"</div>}
      {l.key === me ? <div className="xs faint">You cannot decide your own request. Ask FoodVerse HR.</div> : no === l.id ? <><TextInput placeholder="Reason they will see" value={why} onChange={e => setWhy(e.target.value)} aria-label="Reason" /><div className="row" style={{ gap: 8 }}><Btn onClick={() => { setNo(null); setWhy(''); }}>Back</Btn><Btn kind="pri" onClick={() => { if (run(A.hr.decideLeave(l.id, false, why), 'Declined.')) { setNo(null); setWhy(''); } }}>Decline</Btn></div></> : <div className="row" style={{ gap: 8 }}><Btn kind="pri" onClick={() => run(A.hr.decideLeave(l.id, true), 'Approved.')}>Approve</Btn><Btn onClick={() => setNo(l.id)}>Decline</Btn></div>}</div>)}</div> : <Empty icon="cal" title="Nothing waiting" text="Time-off requests from your team appear here." />}</Box>
    <Box title="Today"><List>{inNow.map(a => <ListRow key={a.id} icon="clock" title={nm(a.key)} sub={'In since ' + hm(a.in) + (a.late ? ' (late)' : '')} chevron={false} />)}{away.map(p => <ListRow key={p.key} icon="cal" title={p.name} sub="On approved leave" chevron={false} />)}{!inNow.length && !away.length && <div className="pad muted">Nobody clocked in or away yet.</div>}</List></Box>
    <DeskCheck />
    <Banner kind="info">Staff are added and paid through FoodVerse HR. Your decisions here are recorded.</Banner>
  </div></Page>);
}
export const MYWORK_SCREENS = { mywork: MyWork };
export const MyWorkRow = ({ nav }) => { const s = useStore(), key = HR.selfKey(s), hr = HR.hrOf(s); const n = key ? hr.policies.filter(x => !hr.acks.some(a => a.key === key && a.policy === x.id && a.v === x.v)).length : 0; return <ListRow icon="user" title="My work" sub={key ? (n ? n + ' to accept' : 'Time off, payslips, training') : 'Not linked yet'} onClick={() => nav.go('mywork')} />; };
