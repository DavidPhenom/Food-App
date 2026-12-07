import React, { useMemo, useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import { useAdmin, Badge, Btn, Card, Kpi, Seg, Ask, Table, Drawer } from './ui';
import * as D from './data';
import { OwnerControl } from './team';

const SEV = { high: ['red', 'Urgent'], med: ['amber', 'Soon'], low: ['blue', 'When free'] };
const left = (ms) => { const m = Math.round(Math.abs(ms) / 60000); return m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };

export function Exceptions() {
  const { s, open, go } = useAdmin(), me = s.session.email;
  const all = useMemo(() => D.exceptions(s), [s]);
  const [f, setF] = useState('open'), [cat, setCat] = useState('all'), [snz, setSnz] = useState(null), [view, setView] = useState(null), [note, setNote] = useState('');
  const live = all.filter(x => !x.snoozed), snoozed = all.filter(x => x.snoozed);
  const cats = ['all', ...Array.from(new Set(all.map(x => x.cat)))];
  const rows = (f === 'snoozed' ? snoozed : f === 'mine' ? live.filter(x => x.owner === me) : f === 'free' ? live.filter(x => !x.owner) : live).filter(x => cat === 'all' || x.cat === cat);
  const run = (r, ok) => { if (r && r.error) return toast(r.error, 'error'); if (ok) toast(ok); };
  const jump = x => { if (x.open) open(x.open[0], x.open[1]); else if (x.go) go(x.go); };
  const cur = view && all.find(x => x.key === view);
  return (<div className="av-stack">
    <div className="av-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
      <Kpi icon="alert" label="Open problems" value={live.length} tone={live.length ? 'amber' : 'green'} sub={`${snoozed.length} snoozed`} />
      <Kpi icon="bolt" label="Urgent" value={live.filter(x => x.sev === 'high').length} tone={live.some(x => x.sev === 'high') ? 'red' : 'green'} sub="Act now" />
      <Kpi icon="clock" label="Past their deadline" value={live.filter(x => x.overdue).length} tone={live.some(x => x.overdue) ? 'red' : 'green'} sub="Target: urgent 2h, soon 24h" />
      <Kpi icon="user" label="Nobody owns" value={live.filter(x => !x.owner).length} tone={live.some(x => !x.owner) ? 'amber' : 'green'} sub={`${live.filter(x => x.owner === me).length} are yours`} />
    </div>
    <details className="av-explain av-card" style={{ padding: 12 }}><summary>How the Exception centre works</summary><p>It is a single to-do list for the whole console. Disputes, stuck payouts, expiring documents, overdue approvals and similar problems appear here by themselves, and leave by themselves once the cause is fixed. A signal is a reason to look, not proof that anyone did wrong.</p>
      <p><b>Claim</b> means "I am handling this". It puts your name on the item so two admins do not work the same problem. Claiming changes nothing else: no money moves and the person involved is not told. Others can still open it and add notes, and anyone can take it over or you can release it. Claims and releases are kept in the item's history.</p>
      <p>Priority and deadlines: Urgent should be dealt with within 2 hours, Soon within 24 hours. Snooze hides an item for a set time, with a reason, and it returns if still unresolved.</p></details>
    <div className="av-toolbar"><Seg value={f} onChange={setF} items={[['open', 'All open', live.length], ['free', 'Unowned', live.filter(x => !x.owner).length], ['mine', 'Mine', live.filter(x => x.owner === me).length], ['snoozed', 'Snoozed', snoozed.length]]} />
      <span className="av-sub" style={{ flexBasis: '100%' }}>{{ open: 'All open: every problem that is active right now, whoever owns it.', free: 'Unowned: nobody has claimed these yet. Start here so nothing is missed.', mine: 'Mine: items you have claimed and are responsible for.', snoozed: 'Snoozed: hidden for now on purpose. They come back when the timer ends.' }[f]}</span>
      <Seg value={cat} onChange={setCat} items={cats.map(c => [c, c === 'all' ? 'Every area' : c])} /></div>
    <Card pad={false} title="Problems that need a person" sub="Collected from every part of the console. An item disappears by itself when its cause is fixed. A signal here is a reason to look, not proof that anyone did anything wrong.">
      <Table rows={rows} empty={f === 'open' ? 'Nothing needs attention. Everything is within its target.' : 'Nothing here.'} onRow={x => setView(x.key)} tone={x => ({ high: 'red', med: 'amber', low: 'blue' }[x.sev])} cols={[
        { k: 'sev', h: 'Priority', w: 90, r: x => <Badge kind={SEV[x.sev][0]} dot>{SEV[x.sev][1]}</Badge> },
        { k: 't', h: 'Problem', r: x => <>{x.escalated && <Badge kind="bad" dot>Woke from snooze: now urgent</Badge>} <b>{x.title}</b><div className="sub">{x.cat} · {x.sub}</div>{x.snoozed && <div className="sub">Snoozed by {(s.admin.team.find(m => m.email === x.snoozedBy) || {}).name || x.snoozedBy}: {x.snoozeReason}</div>}{!x.owner && x.notes.some(n => n.handover) && <div className="sub" style={{ color: 'var(--amber)' }}>Handed back: {x.notes.filter(n => n.handover).slice(-1)[0].text.replace('Hand-over: ', '').slice(0, 90)}</div>}</> },
        { k: 'a', h: 'Open for', w: 110, r: x => <>{D.age(x.since || Date.now())}{x.deadline && <div className="sub" style={{ color: x.overdue ? 'var(--danger)' : undefined }}>{x.overdue ? 'Overdue by ' + left(Date.now() - x.deadline) : 'Due in ' + left(x.deadline - Date.now())}</div>}</> },
        { k: 'o', h: 'Owner', w: 120, r: x => (x.owner ? <Badge kind={x.owner === me ? 'blue' : 'grey'}>{x.owner === me ? 'You' : x.owner.split('@')[0]}</Badge> : <span className="sub">Unassigned</span>) },
        { k: 'x', h: '', right: true, r: x => <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }} onClick={e => e.stopPropagation()}>
          {x.snoozed ? <Btn sm onClick={() => run(A.exc.wake(x.key), 'Back on the list')}>Wake</Btn> : <>
            {x.owner !== me && <Btn sm onClick={() => run(A.exc.claim(x.key), 'You own it')}>Claim</Btn>}
            <Btn sm onClick={() => setSnz({ key: x.key, hours: 4, reason: '', sev: x.sev, overdue: x.overdue })}>Snooze</Btn></>}
          {(x.open || x.go) && <Btn sm kind="pri" onClick={() => jump(x)}>Open</Btn>}</span> },
      ]} />
    </Card>
    {snz && <Ask title="Snooze this problem" text="It leaves the list until the time is up, then returns if it is still a problem. Your reason is kept in the history." label="Snooze" field="Reason" required onYes={reason => { const r = A.exc.snooze(snz.key, snz.hours, reason, snz.sev, snz.overdue); if (r && r.error) { toast(r.error, 'error'); return false; } toast('Snoozed for ' + snz.hours + ' hours'); setSnz(null); }} onNo={() => setSnz(null)}
      extra={<div className="av-field"><span>For</span><Seg value={String(snz.hours)} onChange={h => setSnz({ ...snz, hours: +h })} items={[['1', '1 hour'], ['4', '4 hours'], ['24', '1 day'], ['72', '3 days']]} /></div>} />}
    {cur && <Drawer title={cur.title} sub={`${cur.cat} · ${SEV[cur.sev][1]}`} onClose={() => setView(null)} foot={(cur.open || cur.go) ? <Btn kind="pri" onClick={() => { setView(null); jump(cur); }}>Open the record</Btn> : null}>
      <h4>What to do</h4><p>{cur.next}</p>
      <h4>Details</h4><p>{cur.sub}</p>
      <h4>Owner</h4><p><OwnerControl id={cur.key} owner={cur.owner} since={cur.ownerSince} who={(s.admin.team.find(m => m.email === cur.owner) || {}).name} />{cur.assignedBy && <span className="av-hint"> Assigned by {cur.assignedBy}</span>}</p>
      {cur.escalated && <div className="av-note bad"><b>This was snoozed and became urgent.</b> It woke up by itself and the person who snoozed it was told.</div>}
      {cur.snoozed && <div className="av-note">Snoozed by {cur.snoozedBy} {D.age(cur.snoozedAt)} ago: {cur.snoozeReason}</div>}
      {cur.notes.filter(n => n.handover).length > 0 && <div className="av-note gold"><b>Latest hand-over note</b><br />{cur.notes.filter(n => n.handover).slice(-1)[0].text.replace('Hand-over: ', '')}</div>}
      <h4>History</h4>{!cur.history.length ? <p className="av-hint">No claims or snoozes yet.</p> : <ul className="av-list tight">{cur.history.slice().reverse().map((h, i) => <li key={i}><div className="row-static"><span className="grow"><b>{h.action}</b><em>{h.by}{h.text ? ' · ' + h.text : ''}</em></span><time>{D.age(h.ts)}</time></div></li>)}</ul>}
      <h4>Notes</h4>
      {!cur.notes.length && <p className="av-hint">No notes yet.</p>}
      <ul className="av-list tight">{cur.notes.map((n, i) => <li key={i}><div className="row-static"><span className="grow"><b>{n.text}</b><em>{n.by}</em></span><time>{D.age(n.ts)}</time></div></li>)}</ul>
      <div className="row" style={{ gap: 8, marginTop: 10 }}><input className="av-input" value={note} onChange={e => setNote(e.target.value)} placeholder="Add a note for the next person" aria-label="Note" /><Btn onClick={() => { const r = A.exc.note(cur.key, note); if (r && r.error) toast(r.error, 'error'); else setNote(''); }}>Add</Btn></div>
    </Drawer>}
  </div>);
}
