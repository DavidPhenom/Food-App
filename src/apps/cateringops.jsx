import React, { useState } from 'react';
import { useNow } from '../core/now';
import { useStore, A, myCaterings } from '../store';
import * as E from '../data/events';
import * as O from '../data/cateringops';
import { Box, Page, Pill, Banner, Empty, Ic, useNav, naira, toast, saveFile } from '../core/ui';

const Err = ({ e }) => (e ? <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{e}</div> : null);
const dlabel = b => `${b.alias || b.type} · ${b.date}`;
const hm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const num = { inputMode: 'numeric', className: 'input num', style: { width: 78, textAlign: 'center' } };

function Picker({ list, value, onChange, empty }) {
  if (!list.length) return <Empty icon="cal" title="No event yet" text={empty} />;
  return <select className="input" aria-label="Event" data-testid="ops-event" value={value} onChange={e => onChange(e.target.value)}>{list.map(b => <option key={b.id} value={b.id}>{dlabel(b)}</option>)}</select>;
}
const useEvList = filter => { const nav = useNav(), s = useStore(), all = myCaterings(s).filter(filter), [id0, setId] = useState(nav.params.catering || ''); return { s, all, id0, setId }; };
const useEv = (filter, sort, prefer) => {
  const nav = useNav(), s = useStore(), all = myCaterings(s).filter(filter).sort(sort), [id, setId] = useState(nav.params.catering || '');
  const b = all.find(x => x.id === id) || (prefer && all.find(x => prefer(x, s))) || all[0]; return { s, all, b, setId };
};

/* The event day worked backwards from the minute service starts. */
export function RunSheet() {
  useNow();
  const { s, all, setId, id0 } = useEvList(x => E.LIVE.includes(x.status) || O.DONE.includes(x.status));
  const [e, setE] = useState(''), [lbl, setLbl] = useState(''), [tm, setTm] = useState('');
  const list = [...all.filter(x => E.evTs(x) > Date.now() - 12 * 36e5).sort((a, c) => E.evTs(a) - E.evTs(c)), ...all.filter(x => E.evTs(x) <= Date.now() - 12 * 36e5).sort((a, c) => E.evTs(c) - E.evTs(a))], b = list.find(x => x.id === id0) || list[0];
  if (!b) return <Page title="Run sheet" back><div className="pad"><Empty icon="cal" title="No event yet" text="Once you have a confirmed event, its run sheet appears here." /></div></Page>;
  const d = E.deskOf(s, b.id), p = d.run || {}, steps = O.runPlan(b, p), next = O.runNext(steps), staff = d.staff || [];
  const set = k => ev => { const r = A.events.runSet(b.id, { [k]: ev.target.value }); setE(r.error || ''); };
  return (
    <Page title="Run sheet" sub="Worked back from when service starts" back>
      <div className="pad col" style={{ gap: 12 }} data-testid="run-sheet">
        <Picker list={list} value={b.id} onChange={setId} />
        <Box title="Your times (minutes)" hint="The sheet is built from these. They are your estimates, not rules.">
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            {[['cook', 'Cooking takes', ''], ['pack', 'Pack up', O.RUN_DEFAULTS.pack], ['load', 'Load the van', O.RUN_DEFAULTS.load], ['travel', 'Travel', O.RUN_DEFAULTS.travel], ['setup', 'Set up', O.RUN_DEFAULTS.setup], ['service', 'Service lasts', 180]].map(([k, t, df]) => (
              <label key={k} className="col xs muted" style={{ gap: 2 }}>{t}<input {...num} data-testid={`run-${k}`} placeholder={String(df || '—')} value={p[k] == null ? '' : p[k]} onChange={set(k)} /></label>))}
          </div>
          <Err e={e} />
        </Box>
        {next && <Banner kind="info" icon="clock" data-testid="run-next">Next: <b>{hm(next.at)} {next.label}</b>{next.owner ? ' · ' + ((staff.find(x => x.id === next.owner) || {}).name || '') : ''}</Banner>}
        <Box title={`${b.alias || b.type}: ${b.guests || '?'} guests`} hint={b.venue || undefined}>
          <div className="col" style={{ gap: 0 }} data-testid="run-steps">{steps.map(st => (
            <div key={st.id} className="row" style={{ gap: 8, padding: '8px 0', borderBottom: '1px solid var(--line, #E5E5E0)', alignItems: 'center', opacity: st.done ? 0.55 : 1 }}>
              <input type="checkbox" aria-label={'Done: ' + st.label} data-testid={`run-done-${st.id}`} checked={st.done} onChange={x => A.events.runDone(b.id, st.id, x.target.checked)} />
              <b className="num sm" style={{ width: 46 }}>{hm(st.at)}</b>
              <span className="sm grow" style={{ minWidth: 0, textDecoration: st.done ? 'line-through' : 'none' }}>{st.label}</span>
              <select className="input" aria-label={'Who: ' + st.label} data-testid={`run-who-${st.id}`} style={{ width: 110, fontSize: 12 }} value={st.owner} onChange={x => A.events.runOwner(b.id, st.id, x.target.value)}><option value="">Anyone</option>{staff.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              {st.custom && <button type="button" className="link xs" aria-label="Remove step" onClick={() => A.events.runDrop(b.id, st.id)}>×</button>}
            </div>))}</div>
          <div className="row" style={{ gap: 6, marginTop: 8 }}><input className="input grow" aria-label="Extra step" data-testid="run-extra-label" placeholder="Add a step, e.g. Collect ice" value={lbl} onChange={x => setLbl(x.target.value)} /><input className="input" type="time" aria-label="Step time" data-testid="run-extra-time" style={{ width: 110 }} value={tm} onChange={x => setTm(x.target.value)} /><button type="button" className="btn sm" data-testid="run-extra-add" onClick={() => { const r = A.events.runAdd(b.id, lbl, tm); setE(r.error || ''); if (!r.error) { setLbl(''); setTm(''); } }}>Add</button></div>
          <button type="button" className="btn sec" style={{ marginTop: 8 }} data-testid="run-save" onClick={() => saveFile('run-sheet-' + b.id + '.txt', O.runText(b, steps, staff), 'Run sheet saved')}>Save as a text file to share</button>
        </Box>
      </div>
    </Page>
  );
}

/* Hours and rate per helper, who has been paid, and a one-tap way to put the total into the event's costs. */
export function PaySheet() {
  const { s, all, b, setId } = useEv(x => !['declined', 'cancelled', 'requested', 'quoted'].includes(x.status), (a, c) => E.evTs(c) - E.evTs(a));
  const [e, setE] = useState('');
  if (!b) return <Page title="Helper pay" back><div className="pad"><Empty icon="users" title="No event yet" text="Add helpers to an event first, then record what they are owed here." /></div></Page>;
  const d = E.deskOf(s, b.id), min = E.cfgOf(s).minRate, rows = O.payRows(d, min), tot = O.payTotals(rows);
  const row = (id, k) => ev => { const r = A.events.payRow(b.id, id, { [k]: ev.target.value }); setE(r.error || ''); };
  return (
    <Page title="Helper pay" sub="What each helper is owed for this event" back>
      <div className="pad col" style={{ gap: 12 }} data-testid="pay-sheet">
        <Picker list={all} value={b.id} onChange={setId} />
        <Banner kind="info" icon="alert">This is your own record. FoodVerse does not pay helpers and does not check these numbers. Mark someone paid after you have paid them yourself.</Banner>
        <Box title="Your own minimum hourly rate" hint="Optional. Blank by default: FoodVerse does not set a wage rule for you. If you set one, anyone below it is flagged."><div className="row" style={{ gap: 8, alignItems: 'center' }}><span className="muted">₦</span><input {...num} aria-label="Minimum hourly rate" data-testid="pay-min" style={{ ...num.style, width: 110 }} placeholder="not set" value={min === '' || min == null ? '' : min} onChange={ev => { const r = A.events.cfg({ minRate: ev.target.value }); setE(r && r.error || ''); }} /><span className="xs muted">per hour</span></div></Box>
        {!rows.length ? <Empty icon="users" title="No helpers on this event" text="Add them from the event page or take them from a helper slot." /> : <>
          <div className="col" style={{ gap: 8 }}>{rows.map(r => (
            <div key={r.id} className="card col" style={{ padding: 10, gap: 6 }} data-testid={`pay-${r.id}`}>
              {r.low && <div className="xs" data-testid={`pay-low-${r.id}`} style={{ color: 'var(--danger)', fontWeight: 600 }}>Below the minimum rate you set.</div>}
              <div className="row between"><b>{r.name}</b>{r.paid ? <Pill kind="leaf">Paid {new Date(r.paid).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</Pill> : r.owed != null ? <Pill kind="gold">Owed {naira(r.owed)}</Pill> : <Pill>Not set</Pill>}</div>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <label className="xs muted col" style={{ gap: 2 }}>Hours<input {...num} aria-label={'Hours for ' + r.name} data-testid={`pay-h-${r.id}`} value={r.hours} onChange={row(r.id, 'hours')} /></label>
                <span className="muted">×</span>
                <label className="xs muted col" style={{ gap: 2 }}>₦ per hour<input {...num} style={{ ...num.style, width: 96 }} aria-label={'Rate for ' + r.name} data-testid={`pay-r-${r.id}`} value={r.rate} onChange={row(r.id, 'rate')} /></label>
                <div className="grow" />
                <button type="button" className="btn sm sec" data-testid={`pay-paid-${r.id}`} onClick={() => { const x = A.events.payPaid(b.id, r.id, !r.paid); setE(x.error || ''); }}>{r.paid ? 'Undo paid' : 'Mark paid'}</button>
              </div>
            </div>))}</div>
          <Box title="Totals"><div className="row between sm"><span className="muted">Still owed</span><b className="num" data-testid="pay-owed">{naira(tot.owed)}</b></div><div className="row between sm"><span className="muted">Paid</span><b className="num">{naira(tot.paid)}</b></div>{tot.missing > 0 && <div className="xs muted">{tot.missing} helper{tot.missing === 1 ? ' has' : 's have'} no hours or rate yet.</div>}</Box>
          <Err e={e} />
          <button type="button" className="btn" data-testid="pay-to-costs" onClick={() => { const r = A.events.payToCosts(b.id); if (r.error) setE(r.error); else { setE(''); toast(r.n + ' helper cost' + (r.n === 1 ? '' : 's') + ' added to this event'); } }}>Add helper pay to this event’s costs</button>
          <button type="button" className="btn sec" onClick={() => saveFile('helper-pay-' + b.id + '.txt', O.payText(b, rows), 'Pay sheet saved')}>Save as a text file</button>
        </>}
      </div>
    </Page>
  );
}

/* A few honest lines while it is fresh, and the lessons from earlier events of the same kind. */
export function Debrief() {
  const { s, all, b, setId } = useEv(x => E.LIVE.includes(x.status) || O.DONE.includes(x.status), (a, c) => E.evTs(c) - E.evTs(a), (x, st) => O.debriefDue(x, E.deskOf(st, x.id)));
  const [f, setF] = useState(null), [e, setE] = useState('');
  if (!b) return <Page title="Debrief" back><div className="pad"><Empty icon="cal" title="No event yet" text="After an event, write down how it went here." /></div></Page>;
  const d = E.deskOf(s, b.id), saved = d.debrief, cur = f && f.id === b.id ? f : { id: b.id, actualGuests: saved ? saved.actualGuests : '', leftover: saved ? saved.leftover : '', went: saved ? saved.went : '', issues: saved ? saved.issues : '', lesson: saved ? saved.lesson : '' };
  const desks = Object.fromEntries(all.map(x => [x.id, E.deskOf(s, x.id)])), lessons = O.lessonsFor(all, desks, b.type, b.id), stats = O.turnoutStats(all, desks), due = all.filter(x => O.debriefDue(x, E.deskOf(s, x.id)));
  const up = k => ev => { setE(''); setF({ ...cur, [k]: ev.target.value }); };
  return (
    <Page title="Debrief" sub="What happened, and what to do next time" back>
      <div className="pad col" style={{ gap: 12 }} data-testid="debrief">
        {due.length > 0 && <Banner kind="info" icon="alert" data-testid="debrief-due">{due.length} finished event{due.length === 1 ? ' has' : 's have'} no debrief yet.</Banner>}
        <Picker list={all} value={b.id} onChange={x => { setF(null); setId(x); }} />
        {stats && <Box title={`Averages from your ${stats.n} debrief${stats.n === 1 ? '' : 's'}`} hint="What happened before, from your own numbers. Not a forecast."><div className="sm" data-testid="debrief-stats">On average {stats.turnoutPct}% of booked guests came.{stats.leftoverPer10 != null ? ` About ${stats.leftoverPer10} leftover portions for every 10 guests (from ${stats.leftoverN} event${stats.leftoverN === 1 ? '' : 's'}).` : ''}</div></Box>}
        {lessons.length > 0 && <Box title={`Your lessons from earlier ${b.type} events`}><div className="col" style={{ gap: 6 }} data-testid="debrief-lessons">{lessons.map(l => <div key={l.id} className="sm"><b>{l.alias}</b> <span className="xs muted">{l.date}</span><div>{l.lesson}</div></div>)}</div></Box>}
        <Box title={b.alias || b.type} hint={`${b.guests || '?'} guests booked`}>
          <div className="col" style={{ gap: 8 }}>
            <div className="row" style={{ gap: 10 }}><label className="xs muted col" style={{ gap: 2 }}>Guests who came<input {...num} data-testid="deb-guests" value={cur.actualGuests} onChange={up('actualGuests')} /></label><label className="xs muted col" style={{ gap: 2 }}>Leftover portions<input {...num} data-testid="deb-left" value={cur.leftover} onChange={up('leftover')} /></label></div>
            <textarea className="input" rows={2} aria-label="What went well" data-testid="deb-went" placeholder="What went well" value={cur.went} onChange={up('went')} />
            <textarea className="input" rows={2} aria-label="What went wrong" data-testid="deb-issues" placeholder="What went wrong or was late" value={cur.issues} onChange={up('issues')} />
            <textarea className="input" rows={2} aria-label="Next time" data-testid="deb-lesson" placeholder="Next time I will…" value={cur.lesson} onChange={up('lesson')} />
            <Err e={e} />
            <button type="button" className="btn pri" data-testid="deb-save" onClick={() => { const r = A.events.debriefSave(b.id, cur); if (r.error) setE(r.error); else { setE(''); setF(null); toast('Debrief saved'); } }}>{saved ? 'Update debrief' : 'Save debrief'}</button>
            {saved && <button type="button" className="btn sec" onClick={() => saveFile('debrief-' + b.id + '.txt', O.debriefText(b, saved), 'Debrief saved')}>Save as a text file</button>}
          </div>
        </Box>
      </div>
    </Page>
  );
}
