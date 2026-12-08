import React, { useState, useEffect } from 'react';
import { useStore, A } from '../store';
import { Converter } from './chefinsight';
import { More } from './chefmore';
import { kitJobs } from '../store/kitchen';
import { srvOn, tokenOf, req } from '../store/server';
import * as K from '../data/kitchen';
import { ALLERGENS } from '../data/seed';
import { Note, Page, Chip, Seg, Field, TextInput, Box, Section, Empty, ListRow, List, Banner, Sheet, Ic, useNav, toast, naira, saveFile } from '../core/ui';
import { clock, fmtDate, ago, pl } from '../core/format';

let WHO = 'amaka';   // 'amaka' for the chef app; a caterer's id when the same screens run in the caterer app
const isChef = () => WHO === 'amaka' || String(WHO).startsWith('ch-');
export const kitchenAs = (who, C) => function KitchenAs(props) { const st = useStore(); WHO = typeof who === 'function' ? who(st) : who; return <C {...props} />; };
const DAY = 864e5;
const num = e => e.target.value;
const Card = ({ children, tone, style }) => <div className="card col" style={{ padding: 14, gap: 6, ...(tone ? { background: tone } : null), ...style }}>{children}</div>;
const Lbl = ({ k, children }) => <span className={'pill ' + (k || '')} style={{ fontSize: 11 }}>{children}</span>;
const dayName = (ts, now = Date.now()) => { const d = new Date(ts).toDateString(); return d === new Date(now).toDateString() ? 'Today' : d === new Date(now + DAY).toDateString() ? 'Tomorrow' : fmtDate(new Date(ts).toISOString().slice(0, 10)); };
const useKit = () => { const s = useStore(); return [K.kitOf(s, WHO), s]; };
const Save = ({ onClick, children = 'Save', disabled }) => <button type="button" className="btn" onClick={onClick} disabled={disabled}>{children}</button>;
const Err = ({ e }) => (e ? <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{e}</div> : null);
const run = (r, ok, setErr, close) => { if (r && r.error) { setErr(r.error); return false; } setErr(''); if (ok) toast(ok); if (close) close(); return true; };

/* ================= hub ================= */
export function KitchenHub() {
  const nav = useNav(), [kit, s] = useKit(), [set, setSet] = useState(false);
  const jobs = kitJobs(s, WHO), now = Date.now(), pl = K.planDay(jobs, kit, now), tm = K.planDay(jobs, kit, now + DAY);
  const warn = pl.clashes.length + tm.clashes.length + pl.risks.length + tm.risks.length + K.loadWarnings(jobs, kit, now).length, att = K.attentionOf(kit, now);
  const buy = K.shoppingList(kit.pantry, jobs, now, kit.recipes).length, expiring = kit.pantry.filter(p => ['soon', 'expired'].includes(K.pantryState(p, now))).length;
  const out = kit.readings.filter(r => r.verdict === 'out' && Date.now() - r.ts < 7 * DAY).length;
  return (
    <Page title="My kitchen" back sub="Your own working records">
      <div className="pad col" style={{ gap: 14 }}>
        <Banner kind="info" icon="shield">These are your private records. They help you show how you worked if a customer ever raises a problem. FoodVerse does not set your safety limits: you enter them from your own food-safety plan.</Banner>
        {att.map((a, i) => <Banner key={i} kind="warn" icon="alert">{a.text}</Banner>)}
        <List>
          {isChef() && <ListRow icon="clock" title="Day plan" sub={warn ? `${warn} thing${warn > 1 ? 's' : ''} to look at` : pl.jobs.length + tm.jobs.length ? 'Today and tomorrow look fine' : 'No jobs today or tomorrow'} onClick={() => nav.go('cplan')} />}
          <ListRow icon="snow" title="Food safety records" sub={out ? `${out} reading${out > 1 ? 's' : ''} outside your limit this week` : `${K.todayChecks(kit).length ? 'Checked today' : 'No hygiene check yet today'}`} onClick={() => nav.go('csafety')} />
          <ListRow icon="box" title="Pantry" sub={kit.pantry.length ? `${kit.pantry.length} {pl(kit.pantry.length, 'item')}${expiring ? ` · ${expiring} to use soon` : ''}${buy ? ` · ${buy} to buy` : ''}` : 'Track stock and reorder points'} onClick={() => nav.go('cpantry')} />
          <ListRow icon="file" title="Recipes and costs" sub={kit.recipes.filter(r => !r.archived).length ? `${kit.recipes.filter(r => !r.archived).length} recipes` : 'Cost per portion and a fee floor'} onClick={() => nav.go('crecipes')} />
          <ListRow icon="trash" title="Waste log" sub={kit.waste.length ? `${naira(K.wasteStats(kit.waste).total)} in the last 30 days` : 'See where food money goes'} onClick={() => nav.go('cwaste')} />
        </List>
        <List><ListRow icon="pencil" title="My numbers" sub="Safety limits, prep and travel time, margin" onClick={() => setSet(true)} /></List>
      </div>
      {set && <NumbersSheet kit={kit} close={() => setSet(false)} />}
    </Page>
  );
}

function NumbersSheet({ kit, close }) {
  const [lim, setLim] = useState(() => Object.fromEntries(K.ASSETS.map(a => [a.id, { min: kit.limits[a.id].min, max: kit.limits[a.id].max }])));
  const [f, setF] = useState({ prepMins: kit.prepMins, travelMins: kit.travelMins, bufferMins: kit.bufferMins, maxPerDay: kit.maxPerDay, maxRunDays: kit.maxRunDays, marginPct: kit.marginPct, probeEvery: kit.probeEvery, supplierMin: kit.supplierMin, maxReadingAgeMins: kit.maxReadingAgeMins, holdStaleHrs: kit.holdStaleHrs }), [e, setE] = useState('');
  const [cl, setCl] = useState({ ...kit.coolLimits });
  const save = () => {
    for (const a of K.ASSETS) { const r = A.kitchen.setLimit(WHO, a.id, lim[a.id].min, lim[a.id].max); if (r.error) return setE(`${a.name}: ${r.error}`); }
    const rc = A.kitchen.setCooling(WHO, cl); if (rc.error) return setE(rc.error); const r = A.kitchen.setPlan(WHO, f); if (r.error) return setE(r.error); toast('Saved'); close();
  };
  return (
    <Sheet close={close} tall label="My numbers">
      <h2 className="d" style={{ marginBottom: 6 }}>My numbers</h2>
      <p className="muted sm" style={{ marginBottom: 12 }}>Enter the limits from your own food-safety plan, in degrees Celsius. Leave a box empty if you have no limit; readings are then recorded but not judged.</p>
      <div className="col" style={{ gap: 12 }}>
        {K.ASSETS.map(a => <Field key={a.id} label={a.name}><div className="row" style={{ gap: 8 }}><TextInput inputMode="decimal" placeholder="Lowest °C" aria-label={`${a.name} lowest`} value={lim[a.id].min} onChange={ev => setLim({ ...lim, [a.id]: { ...lim[a.id], min: num(ev) } })} /><TextInput inputMode="decimal" placeholder="Highest °C" aria-label={`${a.name} highest`} value={lim[a.id].max} onChange={ev => setLim({ ...lim, [a.id]: { ...lim[a.id], max: num(ev) } })} /></div></Field>)}
        <Field label="Verify my probe thermometer every (days)"><TextInput inputMode="numeric" value={f.probeEvery} onChange={ev => setF({ ...f, probeEvery: num(ev) })} /></Field>
        {isChef() && <Field label="Prep time before an online job (minutes)" hint="Used to see when two jobs collide."><TextInput inputMode="numeric" value={f.prepMins} onChange={ev => setF({ ...f, prepMins: num(ev) })} /></Field>}
        {isChef() && <Field label="Travel time between on-site jobs (minutes)"><TextInput inputMode="numeric" value={f.travelMins} onChange={ev => setF({ ...f, travelMins: num(ev) })} /></Field>}
        {isChef() && <Field label="Traffic buffer on top of travel (minutes)" hint="Added to the 'Leave by' time."><TextInput inputMode="numeric" value={f.bufferMins} onChange={ev => setF({ ...f, bufferMins: num(ev) })} /></Field>}
        {isChef() && <Field label="Most jobs I want in one day" hint="Optional. You are warned when a day goes above it."><TextInput inputMode="numeric" value={f.maxPerDay} onChange={ev => setF({ ...f, maxPerDay: num(ev) })} /></Field>}
        {isChef() && <Field label="Most days in a row I want to work" hint="Optional. Helps you protect a rest day."><TextInput inputMode="numeric" value={f.maxRunDays} onChange={ev => setF({ ...f, maxRunDays: num(ev) })} /></Field>}
        <Field label="Margin I want on a job (%)" hint="Used for the suggested lowest fee on a recipe."><TextInput inputMode="numeric" value={f.marginPct} onChange={ev => setF({ ...f, marginPct: num(ev) })} /></Field>
        <Field label="Lowest supplier score I accept (%)" hint="Optional. Share of deliveries accepted. Below this, after 5 deliveries, you are told to consider a backup."><TextInput inputMode="numeric" value={f.supplierMin} onChange={ev => setF({ ...f, supplierMin: num(ev) })} /></Field>
        <Field label="Cooling, stage 1: most minutes allowed" hint="From your food-safety plan. Leave empty if you have none."><TextInput inputMode="numeric" value={cl.s1Mins} onChange={ev => setCl({ ...cl, s1Mins: num(ev) })} /></Field>
        <Field label="Cooling, stage 1: must be at or below (°C)"><TextInput inputMode="decimal" value={cl.s1Temp} onChange={ev => setCl({ ...cl, s1Temp: num(ev) })} /></Field>
        <Field label="Cooling, stage 2: most minutes after stage 1"><TextInput inputMode="numeric" value={cl.s2Mins} onChange={ev => setCl({ ...cl, s2Mins: num(ev) })} /></Field>
        <Field label="Cooling, stage 2: must be at or below (°C)"><TextInput inputMode="decimal" value={cl.s2Temp} onChange={ev => setCl({ ...cl, s2Temp: num(ev) })} /></Field>
        <Field label="Oldest a typed reading may be (minutes)" hint="Optional. A reading you took longer ago than this is refused, so you take a fresh one."><TextInput inputMode="numeric" value={f.maxReadingAgeMins} onChange={ev => setF({ ...f, maxReadingAgeMins: num(ev) })} /></Field>
        <Field label="Warn me if my hold list is older than (hours)" hint="Live accounts only. Empty means 12."><TextInput inputMode="numeric" value={f.holdStaleHrs} onChange={ev => setF({ ...f, holdStaleHrs: num(ev) })} /></Field>
        <Err e={e} /><Save onClick={save} />
      </div>
    </Sheet>
  );
}

/* ================= day plan ================= */
export function DayPlan() {
  const nav = useNav(), [kit, s] = useKit(), [d, setD] = useState(0), [buy, setBuy] = useState(false), [note, setNote] = useState(false);
  const now = Date.now(), jobs = kitJobs(s, WHO, now), day = now + d * DAY, pl = K.planDay(jobs, kit, day, now);
  const list = K.shoppingList(kit.pantry, pl.jobs, now, kit.recipes);
  return (
    <Page title="Day plan" back sub="Jobs, clashes and what to buy">
      <div className="pad col" style={{ gap: 12 }}>
        <Seg options={[{ v: 0, label: 'Today' }, { v: 1, label: 'Tomorrow' }, { v: 2, label: 'Day after' }]} value={d} onChange={setD} />
        {K.loadWarnings(jobs, kit, now).map((c, i) => <Banner key={'l' + i} kind="warn" icon="alert">{c.text} <button type="button" className="link" onClick={() => nav.go('cavail')}>Open availability</button></Banner>)}
        {pl.clashes.map((c, i) => <Banner key={i} kind="danger" icon="alert">{c.text}</Banner>)}
        {pl.risks.map((c, i) => <Banner key={i} kind="warn" icon="clock">{c.text}</Banner>)}
        {!pl.jobs.length && <Empty icon="cal" title="Nothing booked" text="Accepted jobs for this day show here." />}
        {pl.jobs.map(j => (
          <button key={j.id} type="button" className="card col" style={{ padding: 14, gap: 4, textAlign: 'left' }} onClick={() => nav.go('cjob', { booking: j.id })}>
            <div className="row between"><b>{clock(j.ts)} · {j.label}</b><Lbl>{j.mode === 'online' ? 'Online' : 'On-site'}</Lbl></div>
            <div className="xs muted">{j.portions} portions{K.leaveBy(j, kit) ? `Leave by ${clock(K.leaveBy(j, kit))} · ` : ''}{j.mode === 'online' ? (kit.prepMins ? ` · start prepping ${clock(j.win.start)}` : '') : ` · ${j.hours} hour${j.hours === 1 ? '' : 's'}, until ${clock(j.win.end)}`}</div>
            <div className="sm">{j.dishes.slice(0, 3).join(', ') || 'Menu in chat'}</div>
            {kit.clientNotes && kit.clientNotes[j.label] && <div className="xs" style={{ color: 'var(--ink2)' }}>Your note: {kit.clientNotes[j.label].text}</div>}
          </button>
        ))}
        {pl.jobs.filter(j => (j.allergens || []).length).map(j => <CrossContact key={'x' + j.id} job={j} kit={kit} />)}
        {pl.jobs.length > 0 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setNote(true)}>Add a private note about a customer</button>}
        {pl.jobs.length > 0 && <div className="row between card" style={{ padding: 12 }}><span className="sm"><b>{pl.portions}</b> portions across {pl.jobs.length} job{pl.jobs.length > 1 ? 's' : ''}</span><button type="button" className="link" onClick={() => setBuy(true)}>Shopping list ({list.length})</button></div>}
        {!kit.travelMins && pl.jobs.length > 1 && <div className="xs muted">Add your travel time in My numbers so on-site jobs are checked for enough time between them.</div>}
      </div>
      {buy && <ShoppingSheet list={list} close={() => setBuy(false)} />}
      {note && <NoteSheet jobs={pl.jobs} kit={kit} close={() => setNote(false)} />}
    </Page>
  );
}
function NoteSheet({ jobs, kit, close }) {
  const [who, setWho] = useState(jobs[0].label), [t, setT] = useState((kit.clientNotes[jobs[0].label] || {}).text || ''), [e, setE] = useState('');
  return (
    <Sheet close={close} label="Customer note">
      <h2 className="d" style={{ marginBottom: 6 }}>Private note</h2>
      <p className="muted sm" style={{ marginBottom: 10 }}>Only you see this. Use it for preferences like plating or timing. Do not record health details: allergens belong in the booking.</p>
      <div className="col" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{jobs.map(j => <Chip key={j.id} on={who === j.label} onClick={() => { setWho(j.label); setT((kit.clientNotes[j.label] || {}).text || ''); }}>{j.label}</Chip>)}</div>
        <Field label="Note" hint="Leave empty to delete"><TextInput value={t} onChange={ev => setT(num(ev))} /></Field>
        <Err e={e} /><Save onClick={() => run(A.kitchen.note(WHO, who, t), 'Saved', setE, close)} />
      </div>
    </Sheet>
  );
}
function ShoppingSheet({ list, close }) {
  const copy = () => { const t = list.map(x => `- ${x.name}${x.amount ? ' ' + x.amount : ''} (${x.why})`).join('\n'); try { navigator.clipboard.writeText(t); toast('Copied'); } catch (e) { toast('Could not copy'); } };
  return (
    <Sheet close={close} tall label="Shopping list">
      <h2 className="d" style={{ marginBottom: 6 }}>Shopping list</h2>
      <p className="muted sm" style={{ marginBottom: 10 }}>What these jobs need that your pantry does not cover, plus anything low or out of date. Dishes that match one of your recipes show amounts, scaled to the portions on the job. Other ingredients have no amounts, so check quantities yourself.</p>
      {!list.length ? <div className="muted sm">You have everything.</div> : <div className="col" style={{ gap: 8 }}>{list.map((x, i) => <div key={i} className="card row between" style={{ padding: 10 }}><div><b className="sm">{x.name}{x.amount ? ` · ${x.amount}` : ''}</b><div className="xs muted">{x.why}{x.supplier ? ` · ${x.supplier}` : ''}</div></div></div>)}<button type="button" className="btn sec" onClick={copy}>Copy list</button></div>}
    </Sheet>
  );
}

/* ================= food safety ================= */
export function Safety() {
  const [kit] = useKit(), [tab, setTab] = useState('temps'), [sheet, setSheet] = useState(null), pr = K.probeState(kit);
  return (
    <Page title="Food safety records" back sub="Added to, never rewritten">
      <div className="pad col" style={{ gap: 12 }}>
        <SealRow />
        {A.kitchen.intact(WHO) ? <Note>Records unchanged since they were written on this device.</Note> : <Banner kind="danger" icon="alert">Some saved records no longer match how they were written (first mismatch: {A.kitchen.firstBroken(WHO) || 'unknown'}). Do not rely on them as evidence.</Banner>}
        <Seg options={[{ v: 'temps', label: 'Temperatures' }, { v: 'checks', label: 'Checks' }, { v: 'inc', label: 'Incidents', count: K.openIncidents(kit).length || undefined }, { v: 'cool', label: 'Cooling', count: kit.cooling.filter(b => ['late', 'breach'].includes(K.coolState(b, null).state)).length || undefined }, { v: 'recv', label: 'Deliveries', count: K.lotsHeld(kit).length || undefined }, { v: 'rep', label: 'Reports' }, { v: 'more', label: 'More' }]} value={tab} onChange={setTab} />
        {tab === 'temps' && <>
          <Card><div className="row between"><b className="sm">Probe thermometer</b><Lbl k={pr.state === 'due' ? 'warn' : ''}>{pr.state === 'ok' ? 'OK' : pr.state === 'due' ? 'Due' : 'Not set'}</Lbl></div><div className="xs muted">{pr.text}</div>{pr.state !== 'unset' && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { A.kitchen.verifyProbe(WHO); toast('Verification recorded'); }}>I verified it today</button>}</Card>
          <button type="button" className="btn" onClick={() => setSheet({ t: 'reading' })}>Record a temperature</button>
          {!kit.readings.length && <Empty icon="snow" title="No readings yet" text="Record the fridge, cool box and cooked food so you can show what you did." />}
          {kit.readings.slice(0, 40).map(r => { const a = K.ASSETS.find(x => x.id === r.asset); return (
            <Card key={r.id}><div className="row between"><b>{a ? a.name : r.asset} · {r.value}°C</b><Lbl k={r.verdict === 'out' || r.verdict === 'none' ? 'warn' : ''}>{r.verdict === 'out' ? 'Outside limit' : r.verdict === 'ok' ? 'Within limit' : 'No limit set, not judged'}</Lbl></div>
              <div className="xs muted">{ago(r.ts)} · {K.limitText(r.limit)}{r.by ? ' · ' + r.by : ''}{r.unit === 'F' && r.entered != null ? ` · typed ${r.entered}°F` : ''}{r.amends ? ' · corrects an earlier reading' : ''}{r.amendedBy ? ' · corrected later' : ''}</div>
              {r.note && <div className="sm">{r.note}</div>}
              {!r.amendedBy && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setSheet({ t: 'amend', r })}>Correct this reading</button>}</Card>); })}
        </>}
        {tab === 'checks' && <>
          <button type="button" className="btn" onClick={() => setSheet({ t: 'check' })}>Start a hygiene check</button>
          {!kit.checks.length && <Empty icon="check" title="No checks yet" text="Do a quick check before each job." />}
          {kit.checks.slice(0, 30).map(c => <Card key={c.id}><div className="row between"><b>{ago(c.ts)}</b><Lbl k={c.clear ? '' : 'warn'}>{c.clear ? 'All clear' : 'Some actions noted'}</Lbl></div>{K.HYGIENE.filter(h => c.answers[h.id] === false).map(h => <div key={h.id} className="xs"><b>{h.t}</b>: {c.notes[h.id]}</div>)}</Card>)}
        </>}
        {tab === 'cool' && <Cooling kit={kit} />}
        {tab === 'recv' && <Deliveries kit={kit} setSheet={setSheet} />}
        {tab === 'more' && <More who={WHO} kit={kit} />}
        {tab === 'rep' && <Reports kit={kit} setSheet={setSheet} />}
        {tab === 'inc' && <>
          <button type="button" className="btn" onClick={() => setSheet({ t: 'inc' })}>Report a problem</button>
          {!kit.incidents.length && <Empty icon="shield" title="No incidents" text="Write down anything that went wrong and what you did." />}
          {kit.incidents.map(i => <Card key={i.id}><div className="row between"><b>{i.kind}</b><Lbl k={i.status === 'open' ? 'warn' : ''}>{i.status === 'open' ? 'Open' : 'Closed'}</Lbl></div><div className="xs muted">{ago(i.ts)}</div><div className="sm">{i.what}</div>{i.actions.map((a, k) => <div key={k} className="xs"><b>Action:</b> {a.text}</div>)}{i.status === 'open' && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setSheet({ t: 'close', i })}>Add the fix and close</button>}</Card>)}
        </>}
      </div>
      {sheet && sheet.t === 'reading' && <ReadingSheet kit={kit} close={() => setSheet(null)} />}
      {sheet && sheet.t === 'amend' && <ReadingSheet kit={kit} amend={sheet.r} close={() => setSheet(null)} />}
      {sheet && sheet.t === 'recv' && <ReceiveSheet kit={kit} close={() => setSheet(null)} />}
      {sheet && sheet.t === 'lot' && <LotSheet rec={sheet.r} act={sheet.a} close={() => setSheet(null)} />}
      {sheet && sheet.t === 'pack' && <PackSheet kit={kit} close={() => setSheet(null)} />}
      {sheet && sheet.t === 'sign' && <SignSheet job={sheet.j} close={() => setSheet(null)} />}
      {sheet && sheet.t === 'check' && <CheckSheet close={() => setSheet(null)} />}
      {sheet && sheet.t === 'inc' && <TextSheet title="Report a problem" kinds={K.INCIDENT_KINDS} close={() => setSheet(null)} />}
      {tab === 'inc' && <Flights kit={kit} />}
      {sheet && sheet.t === 'close' && <TextSheet title="Close this incident" inc={sheet.i} close={() => setSheet(null)} />}
    </Page>
  );
}
function ReadingSheet({ kit, amend, close }) {
  const [asset, setAsset] = useState(amend ? amend.asset : 'fridge'), [v, setV] = useState(''), [note, setNote] = useState(''), [e, setE] = useState(''), [unit, setUnit] = useState('C'), [ago, setAgo] = useState('');
  const lim = kit.limits[asset], p = v === '' ? null : K.parseTemp(String(v).replace(',', '.')), j = p == null ? null : K.judge(K.toCelsius(p, unit), lim);
  const bad = v !== '' && p == null;
  const go = () => { const r = amend ? A.kitchen.amendReading(WHO, amend.id, v, note) : A.kitchen.reading(WHO, asset, v, note, null, { unit, takenAgoMins: ago }); run(r, r && r.verdict === 'out' ? 'Saved. Outside your limit, noted.' : 'Saved', setE, close); };
  return (
    <Sheet close={close} label="Record a temperature">
      <h2 className="d" style={{ marginBottom: 10 }}>{amend ? 'Correct a reading' : 'Record a temperature'}</h2>
      <div className="col" style={{ gap: 12 }}>
        {!amend && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{K.ASSETS.map(a => <Chip key={a.id} on={asset === a.id} onClick={() => setAsset(a.id)}>{a.name}</Chip>)}</div>}
        {!amend && <div className="row" style={{ gap: 6 }} role="radiogroup" aria-label="Unit"><Chip on={unit === 'C'} onClick={() => setUnit('C')}>°C</Chip><Chip on={unit === 'F'} onClick={() => setUnit('F')}>°F</Chip></div>}
        <Field label={`Temperature (°${amend ? 'C' : unit})`} hint={K.limitText(lim) + (unit === 'F' && !amend ? ' (limits are kept in °C; your reading is converted exactly)' : '')}><TextInput inputMode="decimal" value={v} onChange={ev => setV(num(ev))} /></Field>
        {!amend && <Field label="Taken how many minutes ago?" hint={kit.maxReadingAgeMins ? `Readings older than ${kit.maxReadingAgeMins} minutes are refused.` : 'Leave empty if you took it just now.'}><TextInput inputMode="numeric" value={ago} onChange={ev => setAgo(num(ev))} /></Field>}
        {bad && <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>Enter a number between {K.TEMP_MIN} and {K.TEMP_MAX}.</div>}
        {p != null && unit === 'F' && !amend && <div className="xs muted">That is {Math.round(K.toCelsius(p, 'F') * 100) / 100}°C.</div>}
        {j === 'out' && <Banner kind="warn" icon="alert">Outside your limit. Say what you did about it.</Banner>}
        {j === 'none' && <div className="xs muted">No limit set for this, so the reading is recorded but not judged. You can add limits in My numbers.</div>}
        <Field label={amend ? 'Why was the first reading wrong?' : j === 'out' ? 'What did you do?' : 'Note (optional)'}><TextInput value={note} onChange={ev => setNote(num(ev))} /></Field>
        <Err e={e} /><Save onClick={go} />
      </div>
    </Sheet>
  );
}
function CheckSheet({ close }) {
  const [a, setA] = useState({}), [n, setN] = useState({}), [e, setE] = useState('');
  return (
    <Sheet close={close} tall label="Hygiene check">
      <h2 className="d" style={{ marginBottom: 10 }}>Hygiene check</h2>
      <div className="col" style={{ gap: 12 }}>
        {K.HYGIENE.map(h => <div key={h.id} className="col" style={{ gap: 6 }}><div className="sm"><b>{h.t}</b></div>
          <div className="row" style={{ gap: 6 }}><Chip on={a[h.id] === true} onClick={() => setA({ ...a, [h.id]: true })}>Done</Chip><Chip warn on={a[h.id] === false} onClick={() => setA({ ...a, [h.id]: false })}>Not done</Chip></div>
          {a[h.id] === false && <TextInput placeholder="What did you do about it?" aria-label={`Action for ${h.t}`} value={n[h.id] || ''} onChange={ev => setN({ ...n, [h.id]: num(ev) })} />}</div>)}
        <Err e={e} /><Save onClick={() => run(A.kitchen.check(WHO, a, null, n), 'Check saved', setE, close)}>Save check</Save>
      </div>
    </Sheet>
  );
}
function TextSheet({ title, kinds, inc, close }) {
  const [kind, setKind] = useState(''), [what, setWhat] = useState(''), [act, setAct] = useState(''), [e, setE] = useState('');
  const go = () => run(inc ? A.kitchen.closeIncident(WHO, inc.id, act) : A.kitchen.incident(WHO, kind, what, act), 'Saved', setE, close);
  return (
    <Sheet close={close} tall label={title}>
      <h2 className="d" style={{ marginBottom: 10 }}>{title}</h2>
      <div className="col" style={{ gap: 12 }}>
        {inc ? <div className="sm">{inc.kind}: {inc.what}</div> : <><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{kinds.map(k => <Chip key={k} on={kind === k} onClick={() => setKind(k)}>{k}</Chip>)}</div><Field label="What happened?"><TextInput value={what} onChange={ev => setWhat(num(ev))} /></Field></>}
        <Field label={inc ? 'What did you do to fix it and stop it happening again?' : 'What did you do about it? (leave empty to keep it open)'}><TextInput value={act} onChange={ev => setAct(num(ev))} /></Field>
        <div className="xs muted">If someone may have been harmed, tell the customer through the job chat and contact FoodVerse support straight away.</div>
        <Err e={e} /><Save onClick={go}>{inc ? 'Close incident' : 'Save'}</Save>
      </div>
    </Sheet>
  );
}

/* ================= pantry ================= */
export function Pantry() {
  const [kit, s] = useKit(), [ed, setEd] = useState(null), [buy, setBuy] = useState(false), now = Date.now();
  const list = K.shoppingList(kit.pantry, kitJobs(s, WHO, now), now, kit.recipes);
  const order = { expired: 0, out: 1, low: 2, soon: 3, ok: 4 }, items = [...kit.pantry].sort((a, b) => order[K.pantryState(a, now)] - order[K.pantryState(b, now)]);
  return (
    <Page title="Pantry" back sub="Stock, reorder points, use-by dates">
      <div className="pad col" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => setEd({})}>Add an item</button><button type="button" className="btn sec" onClick={() => setBuy(true)}>Shopping list ({list.length})</button></div>
        {!items.length && <Empty icon="box" title="Pantry is empty" text="Add what you keep. You will be told when something runs low or nears its date." />}
        {items.map(p => { const st = K.pantryState(p, now); return (
          <Card key={p.id}><div className="row between"><b>{p.name}</b><Lbl k={st === 'ok' ? '' : 'warn'}>{K.PANTRY_TEXT[st]}</Lbl></div>
            <div className="xs muted">{p.qty} {p.unit}{p.reorder !== '' ? ` · reorder at ${p.reorder}` : ''}{p.useBy ? ` · use by ${fmtDate(p.useBy)}` : ''}{p.supplier ? ` · ${p.supplier}` : ''}</div>
            <div className="row" style={{ gap: 14 }}><button type="button" className="link" onClick={() => setEd(p)}>Edit</button><button type="button" className="link" onClick={() => setEd({ use: p })}>Used some</button></div></Card>); })}
      </div>
      {ed && (ed.use ? <UseSheet p={ed.use} close={() => setEd(null)} /> : <PantrySheet it={ed} close={() => setEd(null)} />)}
      {buy && <ShoppingSheet list={list} close={() => setBuy(false)} />}
    </Page>
  );
}
function PantrySheet({ it, close }) {
  const [f, setF] = useState({ id: it.id, name: it.name || '', qty: it.qty ?? '', unit: it.unit || 'kg', reorder: it.reorder ?? '', useBy: it.useBy || '', supplier: it.supplier || '' }), [e, setE] = useState('');
  const set = k => ev => setF({ ...f, [k]: num(ev) });
  return (
    <Sheet close={close} tall label="Pantry item">
      <h2 className="d" style={{ marginBottom: 10 }}>{it.id ? 'Edit item' : 'Add an item'}</h2>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Name"><TextInput value={f.name} onChange={set('name')} /></Field>
        <div className="row" style={{ gap: 8 }}><Field label="Quantity"><TextInput inputMode="decimal" value={f.qty} onChange={set('qty')} /></Field><Field label="Unit"><TextInput value={f.unit} onChange={set('unit')} /></Field></div>
        <Field label="Reorder when at or below" hint="Optional"><TextInput inputMode="decimal" value={f.reorder} onChange={set('reorder')} /></Field>
        <Field label="Use by" hint="Optional"><TextInput type="date" value={f.useBy} onChange={set('useBy')} /></Field>
        <Field label="Supplier" hint="Optional"><TextInput value={f.supplier} onChange={set('supplier')} /></Field>
        <Err e={e} /><Save onClick={() => run(A.kitchen.savePantry(WHO, f), 'Saved', setE, close)} />
        {it.id && <button type="button" className="btn danger" onClick={() => { A.kitchen.removePantry(WHO, it.id); close(); }}>Remove item</button>}
      </div>
    </Sheet>
  );
}
function UseSheet({ p, close }) {
  const [v, setV] = useState(''), [e, setE] = useState(''), [job, setJob] = useState(''), s = useStore(), jobs = kitJobs(s, WHO, Date.now()).slice(0, 6);
  return (
    <Sheet close={close} label="Used stock"><h2 className="d" style={{ marginBottom: 10 }}>Used {p.name}</h2>
      <div className="col" style={{ gap: 12 }}><Field label={`How much (${p.unit})`} hint={`You have ${p.qty} ${p.unit}`}><TextInput inputMode="decimal" value={v} onChange={ev => setV(num(ev))} /></Field>
        {jobs.length > 0 && <div className="col" style={{ gap: 6 }}><span className="xs muted">Which job was it for? Optional. It makes a later recall check exact.</span><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{jobs.map(j => <Chip key={j.id} on={job === j.id} onClick={() => setJob(job === j.id ? '' : j.id)}>{j.label}</Chip>)}</div></div>}
        <Err e={e} /><Save onClick={() => run(A.kitchen.useStock(WHO, p.id, v, job || null), 'Stock updated', setE, close)} /></div>
    </Sheet>
  );
}

/* ================= recipes ================= */
export function Recipes() {
  const [kit] = useKit(), [ed, setEd] = useState(null), [all, setAll] = useState(false), [sc, setSc] = useState(null);
  const list = kit.recipes.filter(r => all || !r.archived);
  return (
    <Page title="Recipes and costs" back sub="Cost per portion and a fee floor">
      <div className="pad col" style={{ gap: 12 }}>
        <button type="button" className="btn" onClick={() => setEd({})}>New recipe</button>
        <Converter />
        {!kit.marginPct && <Note>Add the margin you want in My numbers to see a suggested lowest fee.</Note>}
        {!list.length && <Empty icon="file" title="No recipes yet" text="Add ingredients and costs. Allergens are gathered for you, and a job with a dish of the same name shows your cost on the request." />}
        {list.map(r => { const c = K.recipeCost(r), mf = K.minFee(K.costPer(r), kit.marginPct); return (
          <Card key={r.id} style={r.archived ? { opacity: 0.6 } : null}><div className="row between"><b>{r.name}</b><span className="xs muted">Version {r.v || 1}</span></div>
            <div className="sm">{naira(K.costPer(r))} per portion · makes {r.yield} · total {naira(c)}{mf != null ? <> · lowest fee per portion <b>{naira(mf)}</b></> : null}</div>
            <div className="xs muted">{K.recipeAllergens(r).length ? 'Contains: ' + K.recipeAllergens(r).join(', ') : 'No allergens marked by you. Always check labels.'}</div>
            <div className="row" style={{ gap: 14 }}><button type="button" className="link" onClick={() => setEd(r)}>Edit</button><button type="button" className="link" onClick={() => setSc(r)}>Scale</button><button type="button" className="link" onClick={() => A.kitchen.archiveRecipe(WHO, r.id, !r.archived)}>{r.archived ? 'Restore' : 'Archive'}</button></div></Card>); })}
        {kit.recipes.some(r => r.archived) && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Hide archived' : 'Show archived'}</button>}
      </div>
      {sc && <ScaleSheet r={sc} close={() => setSc(null)} />}
      {ed && <RecipeSheet r={ed} close={() => setEd(null)} margin={kit.marginPct} />}
    </Page>
  );
}
const blankLine = () => ({ name: '', qty: '', unit: 'g', unitCost: '', allergens: [] });
function RecipeSheet({ r, close, margin }) {
  const [f, setF] = useState({ id: r.id, name: r.name || '', yield: r.yield || '', method: r.method || '', lines: r.lines ? r.lines.map(l => ({ ...l })) : [blankLine()] }), [e, setE] = useState('');
  const setL = (i, p) => setF({ ...f, lines: f.lines.map((l, k) => (k === i ? { ...l, ...p } : l)) });
  const cost = K.recipeCost({ lines: f.lines.filter(l => l.name) }), per = Number(f.yield) > 0 ? Math.round(cost / Number(f.yield)) : 0, mf = K.minFee(per, margin);
  return (
    <Sheet close={close} tall label="Recipe">
      <h2 className="d" style={{ marginBottom: 10 }}>{r.id ? 'Edit recipe' : 'New recipe'}</h2>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Dish name" hint="Use the same name as on your menu so jobs can pick up the cost."><TextInput value={f.name} onChange={ev => setF({ ...f, name: num(ev) })} /></Field>
        <Field label="Portions it makes"><TextInput inputMode="numeric" value={f.yield} onChange={ev => setF({ ...f, yield: num(ev) })} /></Field>
        {f.lines.map((l, i) => <div key={i} className="card col" style={{ padding: 10, gap: 8 }}>
          <TextInput placeholder="Ingredient" aria-label={`Ingredient ${i + 1}`} value={l.name} onChange={ev => setL(i, { name: num(ev) })} />
          <div className="row" style={{ gap: 6 }}><TextInput inputMode="decimal" placeholder="Amount" aria-label={`Amount ${i + 1}`} value={l.qty} onChange={ev => setL(i, { qty: num(ev) })} /><TextInput placeholder="Unit" aria-label={`Unit ${i + 1}`} value={l.unit} onChange={ev => setL(i, { unit: num(ev) })} /><TextInput inputMode="decimal" placeholder="₦ per unit" aria-label={`Cost per unit ${i + 1}`} value={l.unitCost} onChange={ev => setL(i, { unitCost: num(ev) })} /></div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{ALLERGENS.map(a => <Chip key={a} on={l.allergens.includes(a)} onClick={() => setL(i, { allergens: l.allergens.includes(a) ? l.allergens.filter(x => x !== a) : [...l.allergens, a] })}>{a}</Chip>)}</div>
          {f.lines.length > 1 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setF({ ...f, lines: f.lines.filter((_, k) => k !== i) })}>Remove ingredient</button>}</div>)}
        <button type="button" className="btn sec" onClick={() => setF({ ...f, lines: [...f.lines, blankLine()] })}>Add ingredient</button>
        <Field label="Method (optional)"><TextInput value={f.method} onChange={ev => setF({ ...f, method: num(ev) })} /></Field>
        <div className="card sm" style={{ padding: 12 }}>Cost per portion <b>{naira(per)}</b>{mf != null && <> · lowest fee that keeps your {margin}% margin <b>{naira(mf)}</b></>}</div>
        {r.id && <div className="xs muted">Changing ingredients, amounts or costs saves a new version and keeps the old one.</div>}
        <Err e={e} /><Save onClick={() => run(A.kitchen.saveRecipe(WHO, f), 'Recipe saved', setE, close)} />
      </div>
    </Sheet>
  );
}

/* ================= waste ================= */
export function Waste() {
  const [kit] = useKit(), [add, setAdd] = useState(false), st = K.wasteStats(kit.waste);
  return (
    <Page title="Waste log" back sub="Where food money goes">
      <div className="pad col" style={{ gap: 12 }}>
        <Card><div className="d num" style={{ fontSize: 28, fontWeight: 800 }}>{naira(st.total)}</div><div className="xs muted">Wasted in the last 30 days · {st.count} entr{st.count === 1 ? 'y' : 'ies'}</div>{st.top && <div className="sm">Biggest cause: <b>{st.top.reason}</b> ({naira(st.top.value)})</div>}</Card>
        <button type="button" className="btn" onClick={() => setAdd(true)}>Log waste</button>
        {!kit.waste.length && <Empty icon="trash" title="Nothing logged" text="Writing waste down is the quickest way to spot what to buy or cook less of." />}
        {kit.waste.slice(0, 50).map(w => <Card key={w.id}><div className="row between"><b>{w.item}{w.qty ? ` · ${w.qty}` : ''}</b><b className="num">{naira(w.value)}</b></div><div className="xs muted">{w.reason} · {ago(w.ts)}</div>{w.note && <div className="sm">{w.note}</div>}</Card>)}
      </div>
      {add && <WasteSheet close={() => setAdd(false)} />}
    </Page>
  );
}
function WasteSheet({ close }) {
  const [f, setF] = useState({ item: '', qty: '', value: '', reason: '', note: '' }), [e, setE] = useState('');
  return (
    <Sheet close={close} tall label="Log waste">
      <h2 className="d" style={{ marginBottom: 10 }}>Log waste</h2>
      <div className="col" style={{ gap: 12 }}>
        <Field label="What was wasted?"><TextInput value={f.item} onChange={ev => setF({ ...f, item: num(ev) })} /></Field>
        <div className="row" style={{ gap: 8 }}><Field label="Amount"><TextInput value={f.qty} onChange={ev => setF({ ...f, qty: num(ev) })} /></Field><Field label="Cost (₦)"><TextInput inputMode="numeric" value={f.value} onChange={ev => setF({ ...f, value: num(ev) })} /></Field></div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{K.WASTE_REASONS.map(x => <Chip key={x} on={f.reason === x} onClick={() => setF({ ...f, reason: x })}>{x}</Chip>)}</div>
        <Field label="Note (optional)"><TextInput value={f.note} onChange={ev => setF({ ...f, note: num(ev) })} /></Field>
        <Err e={e} /><Save onClick={() => run(A.kitchen.waste(WHO, f.item, f.qty, f.value, f.reason, f.note), 'Logged', setE, close)} />
      </div>
    </Sheet>
  );
}

/* A short line on the chef dashboard: only shows when something needs attention. */
export function KitchenNudge() {
  const nav = useNav(), [kit, s] = useKit(), now = Date.now(), jobs = kitJobs(s, WHO, now);
  const items = [...K.planDay(jobs, kit, now, now).clashes, ...K.planDay(jobs, kit, now + DAY, now).clashes, ...K.planDay(jobs, kit, now, now).risks, ...K.planDay(jobs, kit, now + DAY, now).risks, ...K.loadWarnings(jobs, kit, now), ...K.attentionOf(kit, now)];
  if (!items.length) return null;
  return <button type="button" className="card row" style={{ padding: 12, gap: 10, textAlign: 'left' }} onClick={() => nav.go('ckitchen')}><Ic n="alert" s={20} c="var(--spice)" /><div className="grow"><b className="sm">{items.length} thing{items.length > 1 ? 's' : ''} in My kitchen need a look</b><div className="xs muted">{items[0].text}</div></div></button>;
}

function ScaleSheet({ r, close }) {
  const [p, setP] = useState(String(r.yield)), ok = Number(p) > 0, rows = ok ? K.scaleLines(r, p) : [];
  return (
    <Sheet close={close} tall label="Scale recipe">
      <h2 className="d" style={{ marginBottom: 6 }}>{r.name}: scale</h2>
      <p className="muted sm" style={{ marginBottom: 10 }}>Amounts change in proportion. Cooking times and seasoning do not always scale evenly, so taste and check as you go.</p>
      <div className="col" style={{ gap: 10 }}>
        <Field label={`Portions (recipe makes ${r.yield})`}><TextInput inputMode="numeric" value={p} onChange={ev => setP(num(ev))} /></Field>
        {rows.map((l, i) => { const c = K.convertUnit(l.qty, l.unit); return <div key={i} className="card row between" style={{ padding: 10 }}><b className="sm">{l.name}</b><span className="sm num">{l.qty} {l.unit}{c ? ` (${c.qty} ${c.unit})` : ''} · {naira(l.cost)}</span></div>; })}
        {ok && <div className="sm">Total cost <b>{naira(rows.reduce((t, l) => t + l.cost, 0))}</b></div>}
      </div>
    </Sheet>
  );
}

/* On a request: the chef's own cost for any dish that matches one of their recipes, so a quote or counter-offer can be checked against it. */
export function KitchenCost({ b }) {
  const [kit] = useKit(), c = K.costForJob(kit.recipes, (b.menu && b.menu.dishes) || [], b.portions || b.guests || 1);
  if (!c.matched) return null;
  const mf = K.minFee(c.total, kit.marginPct), fee = b.price.chefFee;
  return (
    <div className="card col sm" style={{ padding: 12, gap: 4 }} data-testid="kit-cost">
      <b>Your cost for this menu</b>
      <div>{naira(c.total)} for {b.portions || b.guests || 1} portions{c.complete ? '' : ` (only ${c.matched} of ${c.rows.length} {pl(c.rows.length, 'dish', 'dishes')} have a recipe)`}</div>
      {mf != null && <div className={fee < mf ? '' : 'muted'} style={fee < mf ? { color: 'var(--danger)', fontWeight: 600 } : null}>{fee < mf ? `Below your ${kit.marginPct}% margin. Lowest fee that keeps it: ${naira(mf)}.` : `Fee covers your ${kit.marginPct}% margin.`}</div>}
      <div className="xs muted">Groceries may be reimbursed separately, so compare with that in mind.</div>
    </div>
  );
}

function SealRow() {
  const [kit] = useKit(), role = isChef() ? 'chef' : 'caterer', [seals, setSeals] = useState(null), [busy, setBusy] = useState(false), [e, setE] = useState('');
  const load = () => A.kitchen.seals(role).then(setSeals);
  React.useEffect(() => { load(); }, [kit.readings.length, kit.checks.length]);
  if (seals === null || (!seals.length && !require_live())) return null;
  const last = seals[0], same = last && last.hash === K.headHash(kit);
  const go = async () => { setBusy(true); const r = await A.kitchen.seal(WHO, role); setBusy(false); if (r.error) return setE(r.error); setE(''); toast('Sealed by FoodVerse'); load(); };
  return (
    <Card>
      <b className="sm">Seal with FoodVerse</b>
      <div className="xs muted">{last ? (same ? `Sealed ${ago(last.ts)}. Nothing has changed since.` : `Last sealed ${ago(last.ts)}. Records have been added since.`) : 'Not sealed yet.'} FoodVerse stamps only a fingerprint with its own clock, so you can show these records existed unchanged at that time. It never receives the records.</div>
      <Err e={e} /><button type="button" className="btn sec" disabled={busy || same} onClick={go}>{busy ? 'Sealing…' : same ? 'Up to date' : 'Seal now'}</button>
    </Card>
  );
}
const require_live = () => { try { return srvOn(); } catch (x) { return false; } };

/* ================= deliveries, lots, scorecards ================= */
function Deliveries({ kit, setSheet }) {
  const now = Date.now(), cards = K.scorecards(kit, now), nav = useNav(), s = useStore(), jobs = kitJobs(s, WHO, now);
  const [open, setOpen] = useState(null);
  return (<>
    <button type="button" className="btn" onClick={() => setSheet({ t: 'recv' })}>Receive a delivery</button>
    <HoldSync kit={kit} />
    {K.lotsHeld(kit).map(r => <Banner key={r.id} kind="danger" icon="alert">{r.item} (lot {r.lot}) is on hold. It cannot be used until you release it. <button type="button" className="link" onClick={() => setSheet({ t: 'lot', r, a: 'release' })}>Release</button> · <button type="button" className="link" onClick={() => setSheet({ t: 'lot', r, a: 'discard' })}>Discard</button></Banner>)}
    {!kit.receipts.length && <Empty icon="box" title="No deliveries yet" text="Record what arrives, its lot number and temperature. If something is recalled you can see where it went." />}
    {cards.length > 0 && <Box title="Suppliers, last 90 days" hint="Counted from your own receiving records. Set a floor in My numbers to be told when a supplier falls below it.">
      {cards.map(c => <div key={c.name} className="xs" style={{ padding: '4px 0' }}><b>{c.name}</b>: {c.n} deliver{c.n === 1 ? 'y' : 'ies'}, {c.rejected} rejected, {c.late} late, {c.nolabel} label problem{c.nolabel === 1 ? '' : 's'}{c.avgTemp != null ? `, average ${c.avgTemp}°C` : ''}. {c.low ? <Lbl>Too few to judge</Lbl> : c.backup ? <Lbl k="warn">Below your floor, consider a backup</Lbl> : null}</div>)}
      </Box>}
    {kit.receipts.length > 0 && <Box title="Recent deliveries">
    {kit.receipts.slice(0, 30).map(r => { const st = K.lotState(kit, r.id), w = open === r.id ? K.whereUsed(kit, r, jobs) : null; return (
      <Card key={r.id}><div className="row between"><b>{r.item}</b><Lbl k={!r.accepted || st === 'held' ? 'warn' : ''}>{!r.accepted ? 'Rejected' : st === 'held' ? 'On hold' : st === 'discarded' ? 'Discarded' : 'Accepted'}</Lbl></div>
        <div className="xs muted">{ago(r.ts)} · {r.supplier || 'No supplier named'} · lot {r.lot}{r.lotGenerated ? ' (made here, label missing, lower confidence)' : ''}{r.temp !== '' && r.temp != null ? ` · ${r.temp}°C` : ''}{r.by ? ' · ' + r.by : ''}</div>
        {r.reason && <div className="sm">Reason: {r.reason}</div>}
        {r.accepted && st !== 'discarded' && <div className="row" style={{ gap: 12 }}>
          {st === 'held' ? <><button type="button" className="link" onClick={() => setSheet({ t: 'lot', r, a: 'release' })}>Release</button><button type="button" className="link" onClick={() => setSheet({ t: 'lot', r, a: 'discard' })}>Discard</button></> : <button type="button" className="link" onClick={() => setSheet({ t: 'lot', r, a: 'quarantine' })}>Put on hold</button>}
          <button type="button" className="link" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Hide' : 'Where was it used?'}</button></div>}
        {w && <div className="xs">{w.jobs.length ? w.jobs.map(j => <div key={j.id}>{dayName(j.ts)}: {j.label} (from {j.basis})</div>) : 'No booked job matches this item.'}<div className="muted">{w.note}{w.lowConfidence ? ' This lot number was made here, so treat the result as less certain.' : ''}</div></div>}
      </Card>); })}
    </Box>}
  </>);
}
function ReceiveSheet({ kit, close }) {
  const [f, setF] = useState({ item: '', supplier: '', lot: '', temp: '', unit: 'C', qty: '', accepted: true, reason: '', onTime: true, labelOk: true }), [e, setE] = useState('');
  const up = (k, v) => setF({ ...f, [k]: v }), p = f.temp === '' ? null : K.parseTemp(String(f.temp).replace(',', '.')), j = p == null ? null : K.judge(K.toCelsius(p, f.unit), kit.limits.coolbox);
  return (
    <Sheet close={close} tall label="Receive a delivery">
      <h2 className="d" style={{ marginBottom: 10 }}>Receive a delivery</h2>
      <div className="col" style={{ gap: 12 }}>
        <Field label="What arrived"><TextInput value={f.item} onChange={ev => up('item', num(ev))} /></Field>
        <Field label="Supplier"><TextInput value={f.supplier} onChange={ev => up('supplier', num(ev))} /></Field>
        <Field label="Lot number" hint="Leave blank if the label is missing. A lot number is made here and marked less certain."><TextInput value={f.lot} onChange={ev => up('lot', num(ev))} /></Field>
        <ScanButton onCode={c => up('lot', c)} />
        <div className="row" style={{ gap: 6 }}><Chip on={f.unit === 'C'} onClick={() => up('unit', 'C')}>°C</Chip><Chip on={f.unit === 'F'} onClick={() => up('unit', 'F')}>°F</Chip></div>
        <Field label="Temperature on arrival (optional)" hint={'Checked against your cool box limit: ' + K.limitText(kit.limits.coolbox)}><TextInput inputMode="decimal" value={f.temp} onChange={ev => up('temp', num(ev))} /></Field>
        {j === 'out' && <Banner kind="danger" icon="alert">Outside your limit. Reject this delivery.</Banner>}
        <Field label="Amount to add to your pantry (optional)"><TextInput inputMode="decimal" value={f.qty} onChange={ev => up('qty', num(ev))} /></Field>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><Chip on={f.onTime} onClick={() => up('onTime', !f.onTime)}>On time</Chip><Chip on={f.accepted} onClick={() => up('accepted', true)}>Accept</Chip><Chip warn on={!f.accepted} onClick={() => up('accepted', false)}>Reject</Chip></div>
        {!f.accepted && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{K.RECEIVE_REASONS.map(r => <Chip key={r} on={f.reason === r} onClick={() => up('reason', r)}>{r}</Chip>)}</div>}
        <Err e={e} /><Save onClick={() => { const r = A.kitchen.receive(WHO, f); run(r, r && r.lotGenerated ? 'Saved with a lot number made here' : 'Saved', setE, close); }}>Save delivery</Save>
      </div>
    </Sheet>
  );
}
function LotSheet({ rec, act, close }) {
  const [note, setNote] = useState(''), [sure, setSure] = useState(false), [e, setE] = useState('');
  const title = act === 'quarantine' ? 'Put on hold' : act === 'release' ? 'Release this lot' : 'Discard this lot';
  const needSure = act === 'discard';
  return (
    <Sheet close={close} label={title}>
      <h2 className="d" style={{ marginBottom: 6 }}>{title}</h2>
      <div className="sm muted" style={{ marginBottom: 10 }}>{rec.item}, lot {rec.lot}. {act === 'quarantine' ? 'While on hold it cannot be used from your pantry.' : ''}</div>
      <div className="col" style={{ gap: 12 }}>
        <Field label={act === 'quarantine' ? 'Why are you holding it?' : 'What did you check or decide?'}><TextInput value={note} onChange={ev => setNote(num(ev))} /></Field>
        {needSure && <Chip warn on={sure} onClick={() => setSure(!sure)}>{sure ? 'Confirmed: discard this lot' : 'Tap to confirm discarding'}</Chip>}
        <Err e={e} /><Save disabled={needSure && !sure} onClick={() => run(A.kitchen.lotAction(WHO, rec.id, act, note), 'Saved', setE, close)}>{title}</Save>
      </div>
    </Sheet>
  );
}

/* ================= reports: passport, replay, pack ================= */
function Reports({ kit, setSheet }) {
  const s = useStore(), now = Date.now(), jobs = kitJobs(s, WHO, now), past = (s.bookings || []).filter(b => b.chefId === WHO).map(b => ({ id: b.id, label: b.alias || b.id, ts: new Date(b.date + 'T' + (b.time || '12:00') + ':00').getTime(), allergens: ((b.rules && b.rules.allergens) || []).map(a => (a && a.name) || a) })).filter(j => !isNaN(j.ts)).sort((a, b) => b.ts - a.ts).slice(0, 8);
  const [rep, setRep] = useState(null), pat = K.incidentPattern(kit, now), iss = K.readinessFor(kit, now);
  void jobs;
  return (<>
    <Box title="Ready for an inspection?" hint="A plain text file with a fingerprint at the end, so any later change to it can be detected.">
      <div><Lbl k={iss.length ? 'warn' : ''}>{iss.length ? iss.length + ' to fix' : 'Nothing found'}</Lbl></div>
      {iss.slice(0, 6).map((i, k) => <div key={k} className="xs">• {i.text}</div>)}
      <button type="button" className="btn" onClick={() => setSheet({ t: 'pack' })}>Build a records pack</button>
    </Box>
    {pat && <Banner kind="warn" icon="alert">{pat.n} “{pat.kind}” reports in 90 days. Is there one cause to fix?</Banner>}
    <Box title="Event reports" hint="Sign a one-page summary for the customer, or replay the day.">
    {!past.length && <Empty icon="cal" title="No jobs yet" text="After a job you can sign a one-page safety summary for the customer." />}
    {past.map(j => { const sig = (s.passports || {})[j.id]; return (
      <Card key={j.id}><div className="row between"><b>{j.label}</b><Lbl k={sig ? '' : 'warn'}>{sig ? 'Signed' : 'Not signed'}</Lbl></div>
        <div className="xs muted">{dayName(j.ts, now)}{sig ? ' · ref ' + sig.ref.slice(0, 10) : ''}</div>
        <div className="row" style={{ gap: 12 }}><button type="button" className="link" onClick={() => setSheet({ t: 'sign', j })}>{sig ? 'Sign again' : 'Review and sign'}</button><button type="button" className="link" onClick={() => setRep(rep === j.id ? null : j.id)}>{rep === j.id ? 'Hide day' : 'Replay the day'}</button></div>
        {rep === j.id && <div className="col" style={{ gap: 4 }}>{K.replayFor(kit, j).map((e, k) => <div key={k} className="xs" style={e.bad ? { color: 'var(--danger)' } : null}>{clock(e.ts)} · <b>{e.kind}</b> · {e.text}</div>)}{!K.replayFor(kit, j).length && <div className="xs muted">No records on this day.</div>}</div>}
      </Card>); })}
    </Box>
  </>);
}
function SignSheet({ job, close }) {
  const [kit] = useKit(), [note, setNote] = useState(''), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const p = K.passportFor(kit, job, job.allergens || []);
  return (
    <Sheet close={close} tall label="Event safety summary">
      <h2 className="d" style={{ marginBottom: 6 }}>Event safety summary</h2>
      <div className="sm muted" style={{ marginBottom: 10 }}>{job.label}. The customer sees these counts and your sign-off. No staff names or guest health details are shared.</div>
      <div className="col" style={{ gap: 8 }}>
        <Card><div className="sm">{p.body.readings} temperature readings, {p.body.readingsOutside} outside your limits{p.body.readingsNotJudged ? `, ${p.body.readingsNotJudged} with no limit set` : ''}</div><div className="sm">{p.body.checks} hygiene checks, {p.body.checksAllClear} all clear</div><div className="sm">{p.body.cleandowns} clean-downs{p.body.allergens.length ? (p.body.cleandownPassed ? ', one passed' : ', none passed') : ''}</div><div className="sm">{p.body.incidents} incidents, {p.body.incidentsOpen} still open</div></Card>
        {p.issues.map((i, k) => <Banner key={k} kind="warn" icon="alert">{i}</Banner>)}
        {p.issues.length > 0 && <Field label="How did you handle these points?"><TextInput value={note} onChange={ev => setNote(num(ev))} /></Field>}
        <Err e={e} />
        <Save disabled={busy} onClick={async () => { setBusy(true); const r = await A.kitchen.signoff(WHO, job.id, job.allergens || [], isChef() ? 'chef' : 'caterer', note); setBusy(false); if (r && r.warn) toast(r.warn); run(r, r && r.warn ? null : 'Signed and sent to the customer', setE, close); }}>Sign and send</Save>
      </div>
    </Sheet>
  );
}
function PackSheet({ kit, close }) {
  const [days, setDays] = useState(30), [txt, setTxt] = useState(''), now = Date.now();
  const make = () => { const t = A.kitchen.pack(WHO, isChef() ? 'Chef kitchen' : 'Caterer kitchen', now - days * DAY, now); setTxt(t); };
  return (
    <Sheet close={close} tall label="Records pack">
      <h2 className="d" style={{ marginBottom: 10 }}>Records pack</h2>
      <div className="col" style={{ gap: 12 }}>
        <Seg options={[{ v: 7, label: '7 days' }, { v: 30, label: '30 days' }, { v: 90, label: '90 days' }]} value={days} onChange={setDays} />
        <Save onClick={make}>Build pack</Save>
        {txt && <><div className="xs" style={{ whiteSpace: 'pre-wrap', maxHeight: 220, overflow: 'auto' }}>{txt.slice(0, 1500)}{txt.length > 1500 ? '\n…' : ''}</div>
          <div className="xs muted">{K.verifyPack(txt) ? 'Fingerprint checks out.' : 'Fingerprint does not match.'}</div>
          <Save onClick={() => saveFile('foodverse-records-pack.txt', txt, 'Pack saved')}>Save file</Save></>}
      </div>
    </Sheet>
  );
}

function CrossContact({ job, kit }) {
  const x = K.crossContact(job, job.allergens, kit.recipes, kit.cleandowns), [e, setE] = useState(''), [m, setM] = useState('');
  if (!x) return null;
  return (
    <Card><b className="sm">Allergen-safe prep order: {job.label}</b>
      <div className="xs muted">Protected: {job.allergens.join(', ')}. This is a suggested order from your saved recipes. You decide.</div>
      {x.steps.map((st, i) => <div key={i} className="xs" style={st.warn ? { color: 'var(--danger)' } : null}>{i + 1}. {st.t}</div>)}
      {x.blocked && <Banner kind="warn" icon="alert">Allergen-free prep should not start until a clean-down is recorded as passed.</Banner>}
      {x.last && <div className="xs muted">Last clean-down: {x.last.result === 'pass' ? 'passed' : 'failed'} {ago(x.last.ts)}{x.last.by ? ' by ' + x.last.by : ''}</div>}
      <TextInput placeholder="How did you check? (swab, visual, cloth wipe)" aria-label="Clean-down method" value={m} onChange={ev => setM(num(ev))} />
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => run(A.kitchen.cleandown(WHO, job.id, m, 'pass'), 'Clean-down recorded', setE)}>Clean-down passed</button><button type="button" className="btn ghost" onClick={() => run(A.kitchen.cleandown(WHO, job.id, m, 'fail'), 'Recorded as failed. Clean again.', setE)}>Failed</button></div>
      <Err e={e} /></Card>
  );
}

/* What the customer sees: counts and the chef's sign-off. No staff names, no guest health details. */
export function PassportCustomer({ b }) {
  const s = useStore(), [live, setLive] = useState(null), local = (s.passports || {})[b.id];
  useEffect(() => { if (srvOn() && tokenOf('customer')) req('GET', '/contracts/' + b.id + '/passport', null, 'customer').then(r => setLive(r && r.passport)).catch(() => {}); }, [b.id]);
  const p = live || local; if (!p) return null;
  let sm = p.summary; if (typeof sm === 'string') { try { sm = JSON.parse(sm); } catch (e) { sm = null; } } if (!sm) return null;
  return (
    <div className="card col" style={{ padding: 16, gap: 6 }} data-testid="passport">
      <div className="row between"><b>Safety summary from your cook</b><span className="pill" style={{ fontSize: 11 }}>Signed</span></div>
      <div className="sm">{sm.readings} temperature readings, {sm.readingsOutside} outside the cook's own limits</div>
      <div className="sm">{sm.checks} hygiene checks, {sm.checksAllClear} all clear</div>
      {sm.allergens && sm.allergens.length > 0 && <div className="sm">Allergen rules for this job: {sm.allergens.join(', ')}. Clean-down {sm.cleandownPassed ? 'passed' : 'not recorded as passed'}.</div>}
      <div className="sm">{sm.incidents} incident{sm.incidents === 1 ? '' : 's'} reported</div>
      {(p.issues || []).map((i, k) => <div key={k} className="xs" style={{ color: 'var(--ink2)' }}>Open point: {i}</div>)}
      {p.note && <div className="xs">Cook's note: {p.note}</div>}
      <div className="xs muted">Reference {String(p.ref).slice(0, 16)}. These are the cook's own records, not a FoodVerse inspection.</div>
    </div>
  );
}

/* ================= cooling ================= */
function Cooling({ kit }) {
  const [, tick] = useState(0), [item, setItem] = useState(''), [e, setE] = useState(''), [sheet, setSheet] = useState(null), L = kit.coolLimits, none = !L.s1Mins && !L.s1Temp && !L.s2Mins && !L.s2Temp;
  React.useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30000); return () => clearInterval(t); }, []);
  const now = Date.now();
  return (<>
    {none && <div className="xs muted">No cooling limits set. Batches are logged with times but not judged. Add your own in My numbers.</div>}
    <Box title="Start a batch" hint="Start the clock when cooked food goes to cool.">
      <div className="row" style={{ gap: 8 }}><TextInput placeholder="What is cooling? e.g. Jollof, 20 portions" aria-label="What is cooling" value={item} onChange={ev => setItem(num(ev))} /><button type="button" className="btn" onClick={() => { const r = A.kitchen.coolStart(WHO, item); if (run(r, 'Cooling started', setE)) setItem(''); }}>Start</button></div>
      <Err e={e} />
    </Box>
    <Box title="Batches" hint="The deadline comes from saved times, so it survives closing the app.">
    {!kit.cooling.length && <div className="xs muted">Nothing cooling.</div>}
    {kit.cooling.slice(0, 20).map(b => { const c = K.coolState(b, null, now), st = c.stage;
      return (<Card key={b.id}><div className="row between"><b>{b.item}</b><Lbl k={['late', 'breach'].includes(c.state) ? 'warn' : ''}>{{ running: 'Cooling', late: 'Time is up', breach: 'Went wrong', done: 'Done', accepted: 'Accepted', discarded: 'Discarded', packed: 'Packed' }[c.state]}</Lbl></div>
        <div className="xs muted">Started {ago(b.start)}{b.by ? ' · ' + b.by : ''}{c.state === 'running' || c.state === 'late' ? (c.remaining == null ? ` · stage ${st}, no time limit set` : ` · stage ${st}: ${c.remaining >= 0 ? K.fmtLeft(c.remaining) + ' left' : K.fmtLeft(-c.remaining) + ' over'}`) : ''}</div>
        {[b.s1, b.s2].map((x, i) => x && <div key={i} className="xs">Stage {i + 1}: {x.temp}°C, {ago(x.ts)}{x.late ? ' · late' : ''}{x.out ? ' · too warm' : ''}{x.note ? ' · ' + x.note : ''}</div>)}
        {b.decision && <div className="xs">Decision: {b.decision.action === 'discard' ? 'discard' : 'accept'}. {b.decision.note}</div>}
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          {!b.decision && !b.packed && st < 3 && <button type="button" className="link" onClick={() => setSheet({ b, stage: st })}>Log stage {st}</button>}
          {['breach', 'late'].includes(c.state) && <button type="button" className="link" onClick={() => setSheet({ b, decide: true })}>Record my decision</button>}
          {['done', 'accepted'].includes(c.state) && <button type="button" className="link" onClick={() => run(A.kitchen.coolPack(WHO, b.id), 'Marked as packed', setE)}>Pack</button>}
          {!['done', 'accepted', 'packed', 'discarded'].includes(c.state) && <button type="button" className="link" onClick={() => run(A.kitchen.coolPack(WHO, b.id), 'Marked as packed', setE)}>Pack</button>}
        </div>{['running', 'late'].includes(c.state) && <CoolCoach b={b} kit={kit} />}</Card>); })}
    </Box>
    <CoachCheck />
    {sheet && <CoolSheet s={sheet} close={() => setSheet(null)} />}
  </>);
}

/* Cooling coach: a rough estimate from your readings. It never replaces the clock, a real reading or your limit. */
function ImportLogger() {
  const [t, setT] = useState(''), [m, setM] = useState(''), [bad, setBad] = useState(false), [room, setRoom] = useState('');
  const run = txt => { const r = A.kitchen.importLogger(WHO, txt, room); setBad(!!r.error); setM(r.error ? r.error + (r.errors && r.errors.length > 1 ? ' ' + r.errors.slice(1).join(' ') : '') : `Imported ${r.batches} batch${r.batches === 1 ? '' : 'es'} (${r.readings} readings).${r.errors.length ? ' ' + r.errors.join(' ') : ''}`); if (!r.error) setT(''); };
  return (
    <div className="col" style={{ gap: 6 }} data-testid="logger-import">
      <b className="sm">Check it against real logger data</b>
      <div className="xs muted">Paste or choose a CSV from a temperature logger: a time column and a temperature column, and optionally a batch name and an ambient temperature. Each batch needs at least 4 readings.</div>
      <textarea className="input" rows={3} aria-label="Logger data" data-testid="logger-text" placeholder={'time,temp,batch\n2026-11-20 12:00,80,Jollof'} value={t} onChange={x => setT(x.target.value)} />
      <input className="input" inputMode="decimal" aria-label="Room temperature" data-testid="logger-room" placeholder="Room temperature °C (if the file has no ambient column)" value={room} onChange={x => setRoom(x.target.value)} />
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec" data-testid="logger-go" disabled={!t.trim()} onClick={() => run(t)}>Import</button><label className="btn sec" style={{ width: 'auto', cursor: 'pointer' }}>Choose file<input type="file" accept=".csv,.txt,text/csv" style={{ display: 'none' }} aria-label="Choose a logger file" onChange={e => { const f = e.target.files && e.target.files[0]; if (!f) return; if (f.size > 2e6) { setBad(true); setM('That file is over 2 MB.'); return; } const r = new FileReader(); r.onload = () => run(String(r.result)); r.readAsText(f); }} /></label></div>
      {m && <div className="xs" role="status" data-testid="logger-result" style={{ color: bad ? 'var(--danger)' : 'var(--ok, #0B6B47)', fontWeight: 600 }}>{m}</div>}
    </div>
  );
}
/* Is the coach any good on this kitchen's own data? */
function CoachCheck() {
  const kit = useStore().kitchen && K.kitOf(useStore(), WHO), v = A.kitchen.coachCheck(WHO); void kit;
  const col = { unvalidated: 'var(--muted)', passed: 'var(--ok, #0B6B47)', failed: 'var(--danger)' }[v.state];
  return (
    <Box title="Is the cooling coach accurate?" hint="Compares what the coach would have said with what really happened on your finished batches.">
      <div className="sm" data-testid="coach-validation" style={{ color: col, fontWeight: 600 }}>{v.text}</div>
      {v.predictions > 0 && <div className="xs muted" data-testid="coach-stats">{v.predictions} predictions on {v.batches} stages · average error {Math.round(v.mae)} min · tends to {v.bias > 0 ? 'say it will take longer' : 'say it will be quicker'} by {Math.abs(Math.round(v.bias))} min · {v.falseAlarms} false alarm{v.falseAlarms === 1 ? '' : 's'}{v.worst ? ` · worst: ${v.worst.item}, ${Math.abs(v.worst.errMin)} min off` : ''}</div>}
      <div className="xs muted">Needs {K.COACH_PILOT.batches} finished stages, an average error under {K.COACH_PILOT.maeMins} minutes and no overrun left unflagged. These are the app's pilot settings, not a food-safety rule.</div>
      <ImportLogger />
      {v.predictions > 0 && <button type="button" className="link" style={{ textAlign: 'left' }} data-testid="coach-csv" onClick={() => saveFile('cooling-coach-check.csv', A.kitchen.coachCsv(WHO), 'Check file saved')}>Save the comparison (CSV) for review</button>}
    </Box>
  );
}
function CoolCoach({ b, kit }) {
  const [open, setOpen] = useState(false), [v, setV] = useState(''), [m, setM] = useState(''), [amb, setAmb] = useState(b.ambient == null ? '' : String(b.ambient)), [e, setE] = useState('');
  const c = K.coachOf(b, b.ambient, K.coachMargin(kit)), n = (b.readings || []).length;
  return (
    <div className="col" style={{ gap: 8, borderTop: '1px solid var(--line, #e7ebe8)', paddingTop: 8 }} data-testid={`coach-${b.id}`}>
      <button type="button" className="link" style={{ textAlign: 'left' }} aria-expanded={open} data-testid="coach-open" onClick={() => setOpen(!open)}>Cooling coach · {A.kitchen.coachCheck(WHO).state === 'passed' ? 'passed pilot check' : 'not validated'}{n ? ` · ${n} reading${n === 1 ? '' : 's'}` : ''}{!open && c.status ? ' · ' + K.COACH_TEXT[c.status] : ''}</button>
      {open && <>
        <div className="xs muted">A rough estimate from your readings. It never replaces the cooling clock, a real reading or your limit. Check it against real cooling data before you rely on it. The check at the bottom of this page does that on your own batches.</div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div style={{ width: 96 }}><TextInput inputMode="decimal" placeholder="Temp °C" aria-label="Reading temperature" data-testid="coach-temp" value={v} onChange={ev => setV(num(ev))} /></div>
          <div style={{ width: 120 }}><TextInput inputMode="numeric" placeholder="Minutes in (blank = now)" aria-label="Minutes since the start" data-testid="coach-mins" value={m} onChange={ev => setM(num(ev))} /></div>
          <div style={{ width: 110 }}><TextInput inputMode="decimal" placeholder="Room °C" aria-label="Surrounding temperature" data-testid="coach-amb" value={amb} onChange={ev => setAmb(num(ev))} /></div>
          <button type="button" className="btn sec" data-testid="coach-add" onClick={() => { const r = A.kitchen.coolReading(WHO, b.id, v, m, amb); if (r.error) return setE(r.error); setE(''); setV(''); setM(''); }}>Add reading</button>
        </div>
        <Err e={e} />
        {(b.readings || []).map((r, i) => <div key={i} className="xs">{Math.round(r.t / 60)} min after the start: {r.v} °C</div>)}
        {n > 0 && <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => A.kitchen.clearReadings(WHO, b.id)}>Clear readings</button>}
        {c.err && <div className="sm" data-testid="coach-none"><b>No estimate.</b> {c.err}</div>}
        {c.done && <div className="sm" data-testid="coach-done"><b>Already at or below {c.target} °C.</b> Log the stage above to stop the clock.</div>}
        {c.status && <div className="col" style={{ gap: 4 }} data-testid="coach-result">
          <div className="row" style={{ gap: 8, alignItems: 'center' }}><b>About {K.fmtLeft(c.tt * 1000)} to reach {c.target} °C</b><Lbl k={c.status === 'ontrack' ? '' : 'warn'}>{K.COACH_TEXT[c.status]}</Lbl></div>
          <div className="xs muted">Your limit: {K.fmtLeft(c.limitSec * 1000)} · {c.margin >= 0 ? `margin ${K.fmtLeft(c.margin * 1000)}` : `over by ${K.fmtLeft(-c.margin * 1000)}`}. Based on your last two readings and {b.ambient} °C around the batch.</div>
          {c.status !== 'ontrack' && <div className="xs">{K.COACH_OPTIONS}</div>}
        </div>}
      </>}
    </div>
  );
}

/* Flight recorder: the entries around an incident kept as one protected record with a reference. */
function Flights({ kit }) {
  const [inc, setInc] = useState(''), [n, setN] = useState(2), [e, setE] = useState(''), [chk, setChk] = useState({}), [reg, setReg] = useState(null), [busy, setBusy] = useState(false), [rv, setRv] = useState({});
  const fl = kit.flights || [];
  return (
    <Box title="Protect a record" hint="Keeps the entries around an incident as one record with a reference. Any later change is detected.">
      {!kit.incidents.length ? <div className="xs muted">Write an incident first.</div> : <>
        <div className="input"><select value={inc} onChange={ev => setInc(ev.target.value)} aria-label="Incident to protect" data-testid="flight-pick"><option value="">Choose an incident</option>{kit.incidents.map(i => <option key={i.id} value={i.id}>{i.kind} · {ago(i.ts)}</option>)}</select></div>
        <div className="row" style={{ gap: 6 }}>{[2, 5].map(x => <Chip key={x} on={n === x} onClick={() => setN(x)}>{x} entries each side</Chip>)}</div>
        <Err e={e} />
        <button type="button" className="btn" data-testid="flight-protect" onClick={() => { const r = A.kitchen.protect(WHO, inc, n); if (r.error) return setE(r.error); setE(''); toast(`Protected as ${r.ref}`); }}>Protect this record</button>
      </>}
      <div className="col" style={{ gap: 6 }} data-testid="register">
        <button type="button" className="btn sec" disabled={busy} data-testid="register-check" onClick={async () => { setBusy(true); const r = await A.kitchen.register(WHO); setReg(r); setBusy(false); }}>Check against the register</button>
        {reg && <div className="sm" role="status" data-testid="register-result" style={{ color: reg.ok ? 'var(--ok, #0B6B47)' : 'var(--danger)', fontWeight: 600 }}>
          {reg.ok ? (reg.mode === 'register' ? `Matches the register: ${reg.count} protected record${reg.count === 1 ? '' : 's'}, none missing or changed.` : 'Device check only: the records and their chain match. The register could not be reached, so a record deleted together with its chain could not be seen.') : `Problem: ${[reg.deleted.length ? `${reg.deleted.length} deleted (${reg.deleted.join(', ')})` : '', reg.changed.length ? `${reg.changed.length} changed (${reg.changed.join(', ')})` : '', reg.chainBroken ? `chain broken at ${reg.chainBroken}` : ''].filter(Boolean).join('; ')}.`}
          {reg.unregistered && reg.unregistered.length > 0 && <span className="muted"> {reg.unregistered.length} not yet sent to the register.</span>}{reg.error && <span className="muted"> {reg.error}</span>}</div>}
        <div className="xs muted">Each protected record is also copied, as a short fingerprint, to the FoodVerse register. The register only adds; it cannot change or remove an entry. It proves a record existed and what it said. It is not a court-certified evidence store.</div>
      </div>
      {fl.map(f => <div key={f.ref} data-testid="flight-row"><Card><div className="row between"><b>{f.ref}</b><Lbl k={chk[f.ref] === false ? 'warn' : ''}>{chk[f.ref] == null ? 'Protected' : chk[f.ref] ? 'Intact' : 'Changed since it was protected'}</Lbl></div>
        <div className="xs muted">{f.entries.length} entries around {f.incident} · {ago(f.ts)} · {f.by}</div>
        <div className="xs" style={{ maxHeight: 96, overflow: 'auto' }}>{f.entries.map(x => <div key={x.id}>{x.incident ? '▶ ' : ''}{new Date(x.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {x.summary}</div>)}</div>
        <button type="button" className="link" style={{ textAlign: 'left' }} data-testid="flight-verify" onClick={() => setChk({ ...chk, [f.ref]: A.kitchen.verifyFlight(WHO, f.ref).ok })}>Check it has not changed</button>
        {A.kitchen.receipt(WHO, f.ref) ? <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}><button type="button" className="link" data-testid={`receipt-save-${f.ref}`} onClick={() => saveFile(`receipt-${f.ref}.json`, JSON.stringify(A.kitchen.receipt(WHO, f.ref), null, 2), 'Receipt saved')}>Save the register receipt</button><button type="button" className="link" data-testid={`receipt-verify-${f.ref}`} onClick={async () => { const r = await A.kitchen.verifyReceipt(WHO, f.ref); setRv({ ...rv, [f.ref]: r.error || r.text }); }}>Verify the receipt</button></div> : <div className="xs muted">No register receipt yet. It arrives once this record has been sent to the register.</div>}
        {rv[f.ref] && <div className="xs" role="status" data-testid={`receipt-result-${f.ref}`}>{rv[f.ref]}</div>}</Card></div>)}
    </Box>
  );
}
function CoolSheet({ s, close }) {
  const [t, setT] = useState(''), [n, setN] = useState(''), [e, setE] = useState(''), [sure, setSure] = useState('discard');
  return (
    <Sheet close={close} label="Cooling"><h2 className="d" style={{ marginBottom: 10 }}>{s.decide ? 'Your decision' : `Stage ${s.stage}: ${s.b.item}`}</h2>
      <div className="col" style={{ gap: 12 }}>
        {!s.decide && <Field label="Temperature now (°C)"><TextInput inputMode="decimal" value={t} onChange={ev => setT(num(ev))} /></Field>}
        {s.decide && <div className="row" style={{ gap: 6 }}><Chip warn on={sure === 'discard'} onClick={() => setSure('discard')}>Discard</Chip><Chip on={sure === 'accept'} onClick={() => setSure('accept')}>Accept it</Chip></div>}
        <Field label={s.decide ? 'Why?' : 'Note (needed if it missed your limit)'}><TextInput value={n} onChange={ev => setN(num(ev))} /></Field>
        <Err e={e} /><Save onClick={() => run(s.decide ? A.kitchen.coolDecide(WHO, s.b.id, sure, n) : A.kitchen.coolStage(WHO, s.b.id, s.stage, t, n), 'Saved', setE, close)} />
      </div></Sheet>
  );
}

/* ================= scan, hold sync ================= */
/* Uses the browser's own barcode reader where there is one. Where there is not, the button is hidden and typing still works. */
function ScanButton({ onCode }) {
  const [on, setOn] = useState(false), [err, setErr] = useState(''), ref = React.useRef(null);
  const ok = typeof window !== 'undefined' && 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  React.useEffect(() => {
    if (!on) return undefined; let stop = false, stream = null, timer = null;
    (async () => { try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); if (ref.current) { ref.current.srcObject = stream; await ref.current.play(); } const det = new window.BarcodeDetector();
      const loop = async () => { if (stop) return; try { const r = await det.detect(ref.current); if (r && r[0] && r[0].rawValue) { onCode(String(r[0].rawValue).slice(0, 40)); setOn(false); return; } } catch (e) { /* keep trying */ } timer = setTimeout(loop, 400); }; loop(); }
      catch (e) { setErr('Could not open the camera. Type the lot number instead.'); setOn(false); } })();
    return () => { stop = true; clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); };
  }, [on]);
  if (!ok) return null;
  return (<div className="col" style={{ gap: 6 }}>{on ? <><video ref={ref} muted playsInline style={{ width: '100%', borderRadius: 12 }} aria-label="Camera view" /><button type="button" className="link" onClick={() => setOn(false)}>Stop scanning</button></> : <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { setErr(''); setOn(true); }}>Scan the label</button>}<Err e={err} /></div>);
}
function HoldSync({ kit }) {
  const [msg, setMsg] = useState(''), live = srvOn() && tokenOf(isChef() ? 'chef' : 'caterer'), st = K.holdsStale(kit), role = isChef() ? 'chef' : 'caterer';
  if (!live) return null;
  return (<div className="col" style={{ gap: 4 }}>
    {st && <Banner kind="warn" icon="alert">Your hold list was last updated {st.hours} hours ago. Update it before using stock.</Banner>}
    <div className="row between"><span className="xs muted">{kit.holdsSyncedAt ? 'Hold list updated ' + ago(kit.holdsSyncedAt) : 'Hold list not shared with your other devices yet'}</span><button type="button" className="link" onClick={async () => { const r = await A.kitchen.syncHolds(WHO, role); setMsg(r.error || 'Updated'); }}>Update hold list</button></div>
    {msg && <div className="xs muted" role="status">{msg}</div>}</div>);
}
