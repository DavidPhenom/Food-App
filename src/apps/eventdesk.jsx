import React, { useState } from 'react';
import { useStore, A, myCaterings } from '../store';
import * as E from '../data/events';
import * as OPS from '../data/cateringops';
import { Box, Page, Chip, Seg, Field, TextInput, Empty, ListRow, List, Banner, Sheet, Pill, useNav, toast, naira, saveFile } from '../core/ui';
import { fmtDate } from '../core/format';
import { cStatus, catWhen } from './caterkit';
import { CrewDesk } from './crew';
import { RosterCard, LoadCard, ClientStatusCard, VenueCard } from './eventsafety';

const num = e => e.target.value;
const Card = ({ children, style, ...p }) => <div className="card col" style={{ padding: 14, gap: 6, ...style }} {...p}>{children}</div>;
const Err = ({ e }) => (e ? <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{e}</div> : null);
const bar = pct => <div style={{ height: 6, borderRadius: 6, background: 'var(--line, #e7ebe8)', overflow: 'hidden' }} role="img" aria-label={`${pct}% ready`}><div style={{ width: pct + '%', height: '100%', background: 'var(--brand2, #0B6B47)' }} /></div>;
const useDesk = () => { const s = useStore(), mine = myCaterings(s), desks = s.eventDesk || {}; return { s, mine, desks, cfg: E.cfgOf(s) }; };

/* ================= list ================= */
export function EventDesk() {
  const nav = useNav(), { s, mine, desks, cfg } = useDesk(), [tab, setTab] = useState('up'), [lim, setLim] = useState(false), now = Date.now();
  const live = mine.filter(b => E.LIVE.includes(b.status)).sort((a, b) => E.evTs(a) - E.evTs(b));
  const past = mine.filter(b => ['served', 'completed'].includes(b.status)).sort((a, b) => E.evTs(b) - E.evTs(a));
  const cl = E.clashes(mine, desks, cfg), risky = live.filter(b => E.atRisk(b, E.deskOf(s, b.id), cfg, now));
  const exp = () => saveFile('foodverse-events.csv', E.csvOf([...live, ...past], desks), 'Event list saved');
  const withCosts = past.filter(b => E.deskOf(s, b.id).costs.length), noCosts = past.length - withCosts.length;
  const tot = withCosts.reduce((t, b) => { const p = E.profit(b, E.deskOf(s, b.id)); return { rev: t.rev + p.revenue, cost: t.cost + p.cost }; }, { rev: 0, cost: 0 });
  return (
    <Page title="Event desk" back sub="Readiness, staff and costs for every event">
      <div className="pad col" style={{ gap: 12 }}>
        {cl.map((c, i) => <Banner key={i} kind="danger" icon="alert">{fmtDate(c.date)}: {c.text}</Banner>)}
        {risky.map(b => <Banner key={b.id} kind="warn" icon="clock"><b>{b.alias}</b> is {fmtDate(b.date)} with {E.readiness(b, E.deskOf(s, b.id)).open.length} item{E.readiness(b, E.deskOf(s, b.id)).open.length > 1 ? 's' : ''} still open.</Banner>)}
        <Seg options={[{ v: 'up', label: 'Upcoming', count: live.length || undefined }, { v: 'money', label: 'Money' }]} value={tab} onChange={setTab} />
        {tab === 'up' && <>
          {!live.length && <Empty icon="cal" title="No upcoming events" text="Confirmed events show here with a readiness checklist." />}
          {live.map(b => { const d = E.deskOf(s, b.id), r = E.readiness(b, d), ar = E.atRisk(b, d, cfg, now); return (
            <button key={b.id} type="button" className="card col" style={{ padding: 14, gap: 6, textAlign: 'left' }} onClick={() => nav.go('cevent', { catering: b.id })} aria-label={`Open event ${b.id}`}>
              <div className="row between"><b>{b.alias}</b>{ar ? <Pill kind="warn">At risk</Pill> : cStatus(b)}</div>
              <div className="xs muted">{catWhen(b)} · {b.guests} guests{d.staff.length ? ` · ${d.staff.length} staff` : ''}</div>
              {bar(r.pct)}<div className="xs muted">{r.done} of {r.total} ready</div>
            </button>); })}
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec" onClick={() => setLim(true)}>My limits</button><button type="button" className="btn sec" onClick={exp}>Export list</button></div>
        </>}
        {tab === 'money' && <>
          <Card><div className="sm muted">Finished events: what you received and what you spent</div><div className="num" style={{ fontSize: 24, fontWeight: 800 }}>{naira(tot.rev - tot.cost)}</div><div className="xs muted">{naira(tot.rev)} received · {naira(tot.cost)} costs entered{tot.rev > 0 ? ` · margin ${Math.round((tot.rev - tot.cost) / tot.rev * 1000) / 10}%` : ''}</div><div className="xs muted">{withCosts.length ? `Counts ${withCosts.length} finished event${withCosts.length > 1 ? 's' : ''} that have costs entered.` : 'No finished event has costs entered yet.'}{noCosts ? ` ${noCosts} left out until you add their costs.` : ''}</div></Card>
          {!past.length && <Empty icon="chart" title="No finished events" text="Profit per event shows here after service." />}
          {past.map(b => { const p = E.profit(b, E.deskOf(s, b.id)); return <ListRow key={b.id} icon="chart" title={b.alias} sub={`${fmtDate(b.date)} · received ${naira(p.revenue)}${p.known ? ` · costs ${naira(p.cost)}` : ' · costs not entered'}`} right={p.known ? <b className="num">{naira(p.profit)}</b> : <span className="xs muted">Add costs</span>} onClick={() => nav.go('cevent', { catering: b.id })} />; })}
        </>}
      </div>
      {lim && <LimitSheet cfg={cfg} close={() => setLim(false)} />}
    </Page>
  );
}
function LimitSheet({ cfg, close }) {
  const [f, setF] = useState({ maxEventsPerDay: cfg.maxEventsPerDay, maxGuestsPerDay: cfg.maxGuestsPerDay, eventHours: cfg.eventHours, setupHours: cfg.setupHours, riskDays: cfg.riskDays }), [e, setE] = useState('');
  return (
    <Sheet close={close} label="My limits">
      <h2 className="d" style={{ marginBottom: 6 }}>My limits</h2>
      <p className="muted sm" style={{ marginBottom: 12 }}>These are your own numbers. Leave a box empty for no limit. They only raise warnings; they never block an event.</p>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Most events in one day"><TextInput inputMode="numeric" value={f.maxEventsPerDay} onChange={ev => setF({ ...f, maxEventsPerDay: num(ev) })} /></Field>
        <Field label="Most guests across one day"><TextInput inputMode="numeric" value={f.maxGuestsPerDay} onChange={ev => setF({ ...f, maxGuestsPerDay: num(ev) })} /></Field>
        <Field label="How long an event usually lasts (hours)" hint="With this, events on the same day are checked for overlap."><TextInput inputMode="decimal" value={f.eventHours} onChange={ev => setF({ ...f, eventHours: num(ev) })} /></Field>
        <Field label="Setup time before an event (hours)"><TextInput inputMode="decimal" value={f.setupHours} onChange={ev => setF({ ...f, setupHours: num(ev) })} /></Field>
        <Field label="Warn me when an event is within this many days and not ready"><TextInput inputMode="numeric" value={f.riskDays} onChange={ev => setF({ ...f, riskDays: num(ev) })} /></Field>
        <Err e={e} /><button type="button" className="btn" onClick={() => { const r = A.events.cfg(f); if (r.error) return setE(r.error); toast('Saved'); close(); }}>Save</button>
      </div>
    </Sheet>
  );
}

/* ================= one event ================= */
export function EventWork() {
  const nav = useNav(), { s, mine, desks } = useDesk(), b = mine.find(x => x.id === (nav.params.catering || s.ui.catering)) || mine[0];
  const [cost, setCost] = useState(false), [pick, setPick] = useState(false);
  if (!b) return <Page title="Event" back><Empty icon="cal" title="No event" /></Page>;
  const d = E.deskOf(s, b.id), r = E.readiness(b, d), p = E.profit(b, d), team = s.catTeam || [], cl = E.clashes(mine, desks, E.cfgOf(s)).filter(c => c.ids.includes(b.id));
  const byKind = E.costByKind(d);
  return (
    <Page title={b.alias} sub={`${catWhen(b)} · ${b.guests} guests`} back>
      <div className="pad col" style={{ gap: 14 }}>
        {cl.map((c, i) => <Banner key={i} kind="danger" icon="alert">{c.text}</Banner>)}
        {(() => { const ls = OPS.lessonsFor(mine, desks, b.type, b.id); return ls.length ? <Banner kind="info" icon="alert" data-testid="event-lessons"><b>From your earlier {b.type} events:</b> {ls.slice(0, 2).map(l => l.lesson).join(' · ')}</Banner> : null; })()}
        <div className="row" style={{ gap: 8 }}>{[['crun', 'Run sheet'], ['cpay', 'Helper pay'], ['cdebrief', 'Debrief']].map(([to, t]) => <button key={to} type="button" className="btn sm sec" data-testid={`ev-${to}`} onClick={() => nav.go(to, { catering: b.id })}>{t}</button>)}</div>
        <Card><div className="row between"><b>Ready to serve</b>{cStatus(b)}</div>{bar(r.pct)}<div className="xs muted">{r.done} of {r.total} done</div></Card>
        <div className="col" style={{ gap: 8 }}>
          {E.itemsFor(b).map(i => { const done = E.itemDone(i, b, d); return (
            <button key={i.id} type="button" role="checkbox" aria-checked={done} disabled={!!i.auto} className="card row" style={{ padding: 12, gap: 10, textAlign: 'left', opacity: i.auto ? 0.85 : 1 }} onClick={() => A.events.tick(b.id, i.id, !done)}>
              <span aria-hidden style={{ width: 22, height: 22, borderRadius: 7, border: '2px solid var(--brand2, #0B6B47)', background: done ? 'var(--brand2, #0B6B47)' : 'transparent', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 14, flex: 'none' }}>{done ? '✓' : ''}</span>
              <span className="grow sm">{i.t}{i.auto && <span className="xs muted"> · follows from the event</span>}</span>
            </button>); })}
        </div>
        <Card>
          <div className="row between"><b>Staff for this event</b><button type="button" className="link" onClick={() => setPick(true)}>Add</button></div>
          {!d.staff.length && <div className="xs muted">No one assigned yet.</div>}
          {d.staff.map(m => <div key={m.id} className="row between sm"><span>{m.name}{m.role ? <span className="muted"> · {m.role}</span> : null}</span><button type="button" className="link" onClick={() => A.events.unassign(b.id, m.id)}>Remove</button></div>)}
        </Card>
        <RosterCard b={b} />
        <CrewDesk b={b} />
        <LoadCard b={b} />
        <ClientStatusCard b={b} />
        <VenueCard b={b} />
        <Card>
          <div className="row between"><b>Money</b><button type="button" className="link" onClick={() => setCost(true)}>Add a cost</button></div>
          <div className="row between sm"><span className="muted">You receive</span><b className="num">{naira(p.revenue)}</b></div>
          {Object.entries(byKind).map(([k, v]) => <div key={k} className="row between sm"><span className="muted">{k}</span><span className="num">{naira(v)}</span></div>)}
          {p.known ? <div className="row between sm"><b>Profit so far</b><b className="num">{naira(p.profit)}{p.marginPct != null ? ` · ${p.marginPct}%` : ''}</b></div> : <div className="xs" style={{ color: 'var(--spice)', fontWeight: 600 }}>No costs entered yet, so profit is not known. Add your costs to see it.</div>}
          {d.costs.map(c => <div key={c.id} className="row between xs muted"><span>{c.label || c.kind}</span><span>{naira(c.amount)} <button type="button" className="link" aria-label={`Remove ${c.label || c.kind}`} onClick={() => A.events.removeCost(b.id, c.id)}>Remove</button></span></div>)}
          <div className="xs muted">Counts only the costs you add. What you receive is the contract price less the FoodVerse fee.</div>
        </Card>
        <List><ListRow icon="file" title="Enquiry and rules" sub="Guest rules, menu and contract" onClick={() => nav.go('enquiry', { catering: b.id })} /></List>
      </div>
      {pick && <StaffSheet team={team} d={d} id={b.id} close={() => setPick(false)} />}
      {cost && <CostSheet id={b.id} close={() => setCost(false)} />}
    </Page>
  );
}
function StaffSheet({ team, d, id, close }) {
  const [e, setE] = useState('');
  return (
    <Sheet close={close} label="Assign staff">
      <h2 className="d" style={{ marginBottom: 10 }}>Assign staff</h2>
      {!team.length && <div className="sm muted">Add helpers under My team first.</div>}
      <div className="col" style={{ gap: 8 }}>{team.filter(m => !d.staff.some(x => x.id === m.id)).map(m => <button key={m.id} type="button" className="card row between" style={{ padding: 12, textAlign: 'left' }} onClick={() => { const r = A.events.assign(id, m.id); if (r.error) setE(r.error); else close(); }}><span><b className="sm">{m.name}</b><div className="xs muted">{m.role}</div></span><span className="link">Assign</span></button>)}<Err e={e} /></div>
    </Sheet>
  );
}
function CostSheet({ id, close }) {
  const [k, setK] = useState(E.COST_KINDS[0]), [l, setL] = useState(''), [a, setA] = useState(''), [e, setE] = useState('');
  return (
    <Sheet close={close} label="Add a cost">
      <h2 className="d" style={{ marginBottom: 10 }}>Add a cost</h2>
      <div className="col" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{E.COST_KINDS.map(x => <Chip key={x} on={k === x} onClick={() => setK(x)}>{x}</Chip>)}</div>
        <Field label="What for (optional)"><TextInput value={l} onChange={ev => setL(num(ev))} /></Field>
        <Field label="Amount (₦)"><TextInput inputMode="numeric" value={a} onChange={ev => setA(num(ev))} /></Field>
        <Err e={e} /><button type="button" className="btn" onClick={() => { const r = A.events.addCost(id, k, l, a); if (r.error) return setE(r.error); toast('Cost added'); close(); }}>Add cost</button>
      </div>
    </Sheet>
  );
}
