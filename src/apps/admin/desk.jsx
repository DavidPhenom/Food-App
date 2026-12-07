import React, { useMemo, useState } from 'react';
import { A, DESK_TEMPLATES, TICKET_TAGS, SLA_DEFAULT } from '../../store';
import { toast } from '../../core/ui';
import { useAdmin, Badge, Btn, Card, Seg, Table, Kpi, Drawer, Ask, Field } from './ui';
import { Notes, ChartBox } from './extra';
import { dts, age, span } from './data';
import { OwnerControl } from './team';

/* Support desk: tickets from every Help screen, who is working each, how long it has waited, and an overview for leads.
   First-reply targets by priority: safety 1 hour, money 4 hours, everything else 8 hours. */
const PRI = { high: ['bad', 'Safety'], medium: ['gold', 'Money'], normal: ['grey', 'Normal'] };
export const mins = ts => Math.max(0, Math.round((Date.now() - ts) / 60000));
export function deskRows(s) {
  const owners = s.admin.owners || {}, SLA = s.admin.sla || SLA_DEFAULT;
  return (s.admin.tickets || []).map(t => { const ow = owners[t.id], since = t.firstReply ? t.lastIn : t.ts, waited = t.status === 'open' ? mins(since) : 0, target = SLA[t.pri] || 480;
    return { ...t, owner: ow ? ow.email : null, ownerName: ow ? ow.name : null, waited, target, breach: t.status === 'open' && waited > target, near: t.status === 'open' && waited > target * .75 && waited <= target, replyMins: t.firstReply ? Math.round((t.firstReply - t.ts) / 60000) : null }; })
    .sort((a, b) => (b.breach - a.breach) || ((a.status === 'solved') - (b.status === 'solved')) || (a.pri === 'high' ? -1 : b.pri === 'high' ? 1 : 0) || b.waited - a.waited);
}
const stTone = { open: 'blue', waiting: 'gold', solved: 'ok' }, stName = { open: 'Needs an agent', waiting: 'Waiting on customer', solved: 'Solved' };

function Tickets() {
  const { s, can } = useAdmin(), me = s.session.email, lead = can('*') || can('assign'), rows = useMemo(() => deskRows(s), [s]);
  const [f, setF] = useState('open'), [cur, setCur] = useState(null), [q, setQ] = useState(''), [tg, setTg] = useState('');
  const open = rows.filter(r => r.status !== 'solved'), mine = open.filter(r => r.owner === me), un = open.filter(r => !r.owner);
  const list = rows.filter(r => (f === 'open' ? r.status === 'open' : f === 'mine' ? r.owner === me && r.status !== 'solved' : f === 'un' ? !r.owner && r.status !== 'solved' : f === 'wait' ? r.status === 'waiting' : f === 'late' ? r.breach : f === 'solved' ? r.status === 'solved' : true) && (!tg || (r.tags || []).includes(tg)) && (!q || (r.id + r.who + r.topic + r.text).toLowerCase().includes(q.toLowerCase())));
  const team = s.admin.team.filter(m => m.role === 'support' || m.role === 'lead' || m.role === 'super'), done = rows.filter(r => r.replyMins != null);
  const avg = done.length ? Math.round(done.reduce((a, r) => a + r.replyMins, 0) / done.length) : null, th = cur && rows.find(r => r.id === cur);
  return (<div className="av-stack">
    <div className="av-note blue"><b>How the Support desk works.</b> Every request sent from a Help screen lands here. An agent <b>claims</b> it (or a lead assigns it), replies, and either waits for the person or marks it solved with a note. A customer replying reopens it. First-reply targets: safety within 1 hour, money within 4, everything else within 8. Late tickets float to the top. Every reply, claim and hand-over is in the audit log with the agent's name.</div>
    <div className="av-kpis"><Kpi icon="msg" label="Needs an agent" value={rows.filter(r => r.status === 'open').length} tone="blue" /><Kpi icon="user" label="Unassigned" value={un.length} tone="amber" /><Kpi icon="alert" label="Past target" value={rows.filter(r => r.breach).length} tone="red" /><Kpi icon="clock" label="Average first reply" value={avg == null ? '–' : avg + 'm (' + span(avg) + ')'} tone="indigo" /></div>
    <div className="av-toolbar"><Seg value={f} onChange={setF} items={[['open', 'Needs an agent', rows.filter(r => r.status === 'open').length], ['mine', 'Mine', mine.length], ['un', 'Unassigned', un.length], ['wait', 'Waiting on customer', rows.filter(r => r.status === 'waiting').length], ['late', 'Past target', rows.filter(r => r.breach).length], ['solved', 'Solved'], ['all', 'All']]} /><select className="av-select" value={tg} onChange={e => setTg(e.target.value)} aria-label="Filter by tag"><option value="">All tags</option>{TICKET_TAGS.map(t => <option key={t}>{t}</option>)}</select><label className="av-search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search tickets" aria-label="Search tickets" /></label></div>
    <Card pad={false} title="Tickets" sub="Late and safety tickets first"><Table rows={list} empty="Nothing here. New requests from the Help screens appear in this list." onRow={r => setCur(r.id)} tone={r => (r.breach ? 'red' : r.near ? 'amber' : undefined)} cols={[
      { k: 'id', h: 'Ticket', r: r => <><b className="mono">{r.id}</b><div className="sub">{dts(r.ts)}</div><Badge kind={PRI[r.pri][0]}>{PRI[r.pri][1]}</Badge>{(r.tags || []).map(t => <Badge key={t} kind="indigo">{t}</Badge>)}{r.csat && <div className="sub">{'★'.repeat(r.csat.stars)}{'☆'.repeat(5 - r.csat.stars)} rated</div>}</> },
      { k: 'w', h: 'From', r: r => <><b>{r.who}</b><div className="sub">{r.role}</div></> },
      { k: 't', h: 'Request', r: r => <><b>{r.topic}</b><div className="sub">{r.text.slice(0, 110)}{r.text.length > 110 ? '…' : ''}</div></> },
      { k: 'o', h: 'Owner', r: r => r.owner ? <Badge kind={r.owner === me ? 'blue' : 'grey'}>{r.owner === me ? 'You' : r.ownerName}</Badge> : <Badge kind="amber">Unassigned</Badge> },
      { k: 's', h: 'Status', r: r => <><Badge kind={stTone[r.status]} dot>{stName[r.status]}</Badge>{r.status === 'open' && <div className="sub" style={{ color: r.breach ? 'var(--danger)' : undefined }}>{r.breach ? 'Past target · ' : ''}waiting {r.waited}m ({span(r.waited)}) · target {span(r.target)}</div>}</> }]} /></Card>
    {lead && <Card pad={false} title="Agents at a glance" sub="So work is shared fairly. Counts start a conversation, not a verdict."><Table rows={team.map(m => { const mt = rows.filter(r => r.owner === m.email), solved = rows.filter(r => r.status === 'solved' && r.by === m.email), rp = rows.filter(r => r.by === m.email && r.replyMins != null); return { id: m.email, m, holding: mt.filter(r => r.status !== 'solved').length, late: mt.filter(r => r.breach).length, solved: solved.length, avg: rp.length ? Math.round(rp.reduce((a, r) => a + r.replyMins, 0) / rp.length) : null }; })} cols={[
      { k: 'n', h: 'Agent', r: x => <><b>{x.m.name}</b><div className="sub">{x.m.role}</div></> }, { k: 'h', h: 'Holding now', right: true, r: x => x.holding }, { k: 'l', h: 'Of those past target', right: true, r: x => x.late ? <Badge kind="bad">{x.late}</Badge> : 0 }, { k: 's', h: 'Solved', right: true, r: x => x.solved }, { k: 'a', h: 'Average first reply', right: true, r: x => x.avg == null ? '–' : x.avg + 'm (' + span(x.avg) + ')' }]} /></Card>}
    {th && <TicketDrawer t={th} onClose={() => setCur(null)} lead={lead} />}
  </div>);
}

function TicketDrawer({ t, onClose, lead }) {
  const { s } = useAdmin(), me = s.session.email, [txt, setTxt] = useState(''), [solve, setSolve] = useState(false), [ask, setAsk] = useState(false);
  const thread = (s.admin.msgs || []).filter(m => m.thread === 'T:' + t.id), ow = (s.admin.owners || {})[t.id];
  const send = () => { const r = A.desk.reply(t.id, txt, solve); if (r && r.error) return toast(r.error, 'error'); setTxt(''); setSolve(false); toast(solve ? 'Sent and marked solved' : 'Reply sent'); };
  return (<Drawer title={t.id} sub={`${t.who} · ${t.topic}`} onClose={onClose} badge={<><Badge kind={PRI[t.pri][0]}>{PRI[t.pri][1]}</Badge><Badge kind={stTone[t.status]} dot>{stName[t.status]}</Badge></>}
    foot={t.status === 'solved' ? <Btn onClick={() => { A.desk.reopen(t.id); toast('Reopened'); }}>Reopen</Btn> : <><Btn onClick={() => setAsk(true)}>Solve without a reply</Btn><Btn kind="pri" icon="send" disabled={!txt.trim()} onClick={send}>{solve ? 'Send and solve' : 'Send reply'}</Btn></>}>
    <h4>Tags</h4><div className="row wrap" style={{ gap: 6 }}>{TICKET_TAGS.map(g => { const on = (t.tags || []).includes(g); return <button key={g} type="button" className="av-chip" aria-pressed={on} style={on ? { background: 'var(--brand2)', color: '#fff' } : undefined} onClick={() => { const r = A.desk.tag(t.id, g, !on); if (r && r.error) toast(r.error, 'error'); }}>{g}</button>; })}</div>
    <h4>Owner</h4><OwnerControl owner={ow ? ow.email : null} who={ow ? ow.name : null} id={t.id} kind="gov" since={ow ? ow.ts : null} />
    <h4>Conversation</h4>
    <div>{thread.map(m => <div key={m.id} className={'av-bubble ' + m.dir}><b>{m.dir === 'in' ? t.who : (s.admin.team.find(x => x.email === m.by) || {}).name || m.by}</b><span>{dts(m.ts)}</span><p style={{ whiteSpace: 'pre-wrap' }}>{m.text}</p></div>)}{!thread.length && <p className="av-hint">No messages yet.</p>}</div>
    {t.note && <p className="av-hint"><b>How it was solved:</b> {t.note} ({(s.admin.team.find(x => x.email === t.by) || {}).name || t.by})</p>}
    {t.status !== 'solved' && <><h4>Reply</h4>
      <select className="av-select" value="" onChange={e => { const x = DESK_TEMPLATES.find(z => z[0] === e.target.value); if (x) setTxt(x[1]); }} aria-label="Use a template"><option value="">Use a template…</option>{DESK_TEMPLATES.map(x => <option key={x[0]}>{x[0]}</option>)}</select>
      <select className="av-select" style={{ marginLeft: 8 }} value="" onChange={e => { const a = (s.admin.kb || []).find(z => z.id === e.target.value); if (a) setTxt(txt ? txt + '\n\n' + a.body : a.body); }} aria-label="Insert a knowledge article"><option value="">Insert an article…</option>{(s.admin.kb || []).map(a => <option key={a.id} value={a.id}>{a.title}</option>)}</select>
      <textarea className="av-input" rows={4} style={{ marginTop: 8 }} value={txt} onChange={e => setTxt(e.target.value)} placeholder="Write to the person. Check names, numbers and amounts before you send a template." aria-label="Reply" />
      <label className="av-check"><input type="checkbox" checked={solve} onChange={e => setSolve(e.target.checked)} />This answers it: mark as solved</label>
      <p className="av-hint">They get a notification with a Reply button. If they reply, the ticket reopens.</p></>}
    <h4>Internal notes</h4><p className="av-hint" style={{ marginTop: 0 }}>Only the team sees these. The person never does.</p><Notes id={t.id} />
    {t.csat && <p className="av-hint"><b>Their rating:</b> {'★'.repeat(t.csat.stars)}{'☆'.repeat(5 - t.csat.stars)}{t.csat.text ? ' · "' + t.csat.text + '"' : ''}</p>}
    {ask && <Ask title={'Solve ' + t.id + ' without a reply?'} text="Write how it was resolved. The person is told it is solved. Nobody else needs to chase it." field="How it was resolved" required label="Mark solved" onNo={() => setAsk(false)} onYes={n => { const r = A.desk.solve(t.id, n); if (r && r.error) { toast(r.error, 'error'); return false; } setAsk(false); toast('Solved'); }} />}
  </Drawer>);
}

export function SupportDesk() {
  const { s, can } = useAdmin(), [tab, setTab] = useState('tickets'), lead = can('*') || can('assign');
  return (<div className="av-stack"><Seg value={tab} onChange={setTab} items={[['tickets', 'Tickets'], ['reports', 'Reports'], ['kb', 'Knowledge base', (s.admin.kb || []).length], ...(lead ? [['sla', 'Service levels']] : [])]} />
    {tab === 'tickets' && <Tickets />}{tab === 'reports' && <DeskReports />}{tab === 'kb' && <KnowledgeBase />}{tab === 'sla' && lead && <ServiceLevels />}</div>);
}

function DeskReports() {
  const { s } = useAdmin(), rows = useMemo(() => deskRows(s), [s]), rated = rows.filter(r => r.csat), csat = rated.length ? (rated.reduce((a, r) => a + r.csat.stars, 0) / rated.length).toFixed(1) : '–';
  const solved = rows.filter(r => r.status === 'solved'), met = rows.filter(r => r.replyMins != null && r.replyMins <= r.target), withReply = rows.filter(r => r.replyMins != null);
  const by = (k, f = x => x) => { const m = {}; rows.forEach(r => { const key = f(r[k]) || 'Other'; m[key] = (m[key] || 0) + 1; }); return Object.entries(m).map(([l, v]) => ({ l, v })); };
  const days = Array.from({ length: 14 }, (_, i) => { const d0 = new Date(Date.now() - (13 - i) * 864e5); d0.setHours(0, 0, 0, 0); return { l: d0.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), t0: d0.getTime(), v: 0 }; }); rows.forEach(r => { const b = days.find(d => r.ts >= d.t0 && r.ts < d.t0 + 864e5); if (b) b.v++; });
  const stars = [1, 2, 3, 4, 5].map(n => ({ l: n + ' star' + (n > 1 ? 's' : ''), v: rated.filter(r => r.csat.stars === n).length }));
  return (<div className="av-stack">
    <div className="av-kpis"><Kpi icon="msg" label="Tickets" value={rows.length} tone="blue" /><Kpi icon="check" label="Answered within target" value={withReply.length ? Math.round(met.length / withReply.length * 100) + '%' : '–'} sub={met.length + ' of ' + withReply.length} tone="indigo" /><Kpi icon="star" label="Satisfaction" value={csat === '–' ? '–' : csat + ' / 5'} sub={rated.length + ' rated'} tone="amber" /><Kpi icon="trend" label="Solved" value={solved.length} tone="blue" /></div>
    <div className="av-grid2"><Card title="Tickets per day" sub="Last 14 days"><ChartBox data={days} aria="Tickets per day" what="Tickets" item="Day" types={['bars', 'line', 'table']} /></Card>
      <Card title="What people ask about" sub="By topic"><ChartBox data={by('topic')} aria="Tickets by topic" what="Tickets" item="Topic" types={['donut', 'bars', 'table']} start="donut" /></Card></div>
    <div className="av-grid2"><Card title="Who asks" sub="By app"><ChartBox data={by('role')} aria="Tickets by app" what="Tickets" item="App" types={['donut', 'bars', 'table']} start="bars" /></Card>
      <Card title="Satisfaction ratings" sub="After a ticket is solved the person is asked for 1 to 5 stars"><ChartBox data={stars} aria="Ratings" what="Ratings" item="Rating" types={['bars', 'table']} /></Card></div>
  </div>);
}

function KnowledgeBase() {
  const { s } = useAdmin(), list = s.admin.kb || [], [ed, setEd] = useState(null);
  const save = () => { const r = A.desk.kbSave(ed); if (r && r.error) return toast(r.error, 'error'); setEd(null); toast('Saved'); };
  return (<div className="av-stack"><div className="av-note blue"><b>Knowledge base.</b> Short answers agents can drop into a reply. Switch <b>Show in Help</b> on and the article also appears in the Help screen of every app, so people can find the answer before they write to us.</div>
    <Card title="Articles" right={<Btn kind="pri" sm icon="plus" onClick={() => setEd({ title: '', cat: 'General', body: '', published: false })}>New article</Btn>} pad={false}>
      <Table rows={list} empty="No articles yet." cols={[{ k: 't', h: 'Article', r: a => <><b>{a.title}</b><div className="sub">{a.cat} · {a.body.slice(0, 100)}{a.body.length > 100 ? '…' : ''}</div></> }, { k: 'p', h: 'Show in Help', w: 120, r: a => <input type="checkbox" checked={!!a.published} aria-label={'Show ' + a.title + ' in Help'} onChange={e => A.desk.kbPublish(a.id, e.target.checked)} /> }, { k: 'e', h: '', w: 80, r: a => <Btn sm onClick={() => setEd({ ...a })}>Edit</Btn> }]} /></Card>
    {ed && <Ask title={ed.id ? 'Edit article' : 'New article'} label="Save" onNo={() => setEd(null)} onYes={() => { save(); return false; }} extra={<><Field label="Title"><input className="av-input" value={ed.title} onChange={e => setEd({ ...ed, title: e.target.value })} aria-label="Article title" /></Field><Field label="Category"><input className="av-input" value={ed.cat} onChange={e => setEd({ ...ed, cat: e.target.value })} aria-label="Article category" /></Field><Field label="Answer"><textarea className="av-input" rows={5} value={ed.body} onChange={e => setEd({ ...ed, body: e.target.value })} aria-label="Article answer" /></Field><label className="av-check"><input type="checkbox" checked={!!ed.published} onChange={e => setEd({ ...ed, published: e.target.checked })} />Show in the Help screens</label></>} />}
  </div>);
}

function ServiceLevels() {
  const { s } = useAdmin(), cur = s.admin.sla || SLA_DEFAULT, [v, setV] = useState({ ...cur });
  return (<Card title="First-reply targets" sub="Minutes before an unanswered ticket counts as late. Late tickets rise to the top and show in red."><div className="av-formgrid">{[['high', 'Safety'], ['medium', 'Money'], ['normal', 'Everything else']].map(([k, l]) => <Field key={k} label={l + ' (minutes)'}><input type="number" min="5" max="4320" className="av-input" value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} aria-label={l + ' target'} /></Field>)}</div>
    <Btn kind="pri" onClick={() => { const r = A.desk.setSla(v); if (r && r.error) toast(r.error, 'error'); else toast('Saved'); }}>Save targets</Btn><p className="av-hint">Changes are recorded in the audit log with your name.</p></Card>);
}
