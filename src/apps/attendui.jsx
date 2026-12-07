import React, { useEffect, useState } from 'react';
import { useStore, A } from '../store';
import { Pill, Field, TextInput, Box, Section, Empty, Banner, toast } from '../core/ui';
import * as HR from '../data/hr';
import * as AR from '../data/attreg';
import { qrMatrix } from '../core/qr';

const hm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dtf = ts => new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const Btn = ({ kind = '', children, ...p }) => <button type="button" className={'btn ' + kind} {...p}>{children}</button>;
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = m => MON[+m.slice(5) - 1] + ' ' + m.slice(0, 4);

function Qr({ text }) {
  let m = null; try { m = qrMatrix(text); } catch (e) { return null; }
  const n = m.length, q = 3, cells = [];
  m.forEach((row, y) => row.forEach((on, x) => { if (on) cells.push(<rect key={x + ',' + y} x={x + q} y={y + q} width="1" height="1" />); }));
  return <svg role="img" aria-label="Your badge as a QR code" viewBox={`0 0 ${n + 2 * q} ${n + 2 * q}`} style={{ width: 168, height: 168, background: '#fff', borderRadius: 8, display: 'block' }} shapeRendering="crispEdges" fill="#000">{cells}</svg>;
}

/* The worker's daily badge: different for every person and every day. A manager at work checks it before the worker can clock in. */
export function BadgeCard() {
  const s = useStore(), rule = A.hr.geoRule(); useEffect(() => { A.hr.badgeLoad(); }, []);
  const b = A.hr.badge(); if (!rule.badge) return null;
  return (<div className="card col" style={{ padding: 14, gap: 8, alignItems: 'center' }} data-testid="badge-card">
    <b>Your badge for today</b>
    {b ? <><Qr text={'FVB:' + b.code} /><b className="num" style={{ fontSize: 26, letterSpacing: 3 }} data-testid="badge-code">{b.code}</b></> : <div className="muted sm" role="status">Loading your badge…</div>}
    <div className="xs muted" style={{ textAlign: 'center' }}>Show this to your manager at work. It is only yours, and it changes every day. After they check it, you can clock in.</div>
  </div>);
}

/* The manager on site checks a worker's badge. The device must be at the restaurant when the location check is on. */
export function DeskCheck() {
  const s = useStore(), g = s.rest && s.rest.geo; const [code, setCode] = useState(''), [busy, setBusy] = useState(false), [res, setRes] = useState(null);
  if (!g || !g.on || !g.badge) return null;
  const go = () => { setBusy(true); setRes(null); const done = async pos => { const r = await A.hr.deskCheck(code, pos); setBusy(false); setRes(r); if (r.ok) setCode(''); }; if (!navigator.geolocation) return done(null); navigator.geolocation.getCurrentPosition(p => done({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, ts: p.timestamp }), () => done(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }); };
  return (<Box title="Check a worker's badge"><div className="col" style={{ gap: 10 }} data-testid="desk-check">
    <div className="xs muted">Ask the worker to show their badge. Type the 8 letters and numbers. A check lasts 10 minutes and works for one clock-in.</div>
    <Field label="Badge code" htmlFor="badgecode"><TextInput id="badgecode" value={code} autoCapitalize="characters" maxLength={9} placeholder="ABCD-2345" onChange={e => setCode(e.target.value.toUpperCase())} /></Field>
    <Btn kind="pri" disabled={busy || code.replace(/[^A-Z0-9]/g, '').length !== 8} onClick={go}>{busy ? 'Checking…' : 'Check badge'}</Btn>
    {res && (res.ok ? <div role="status" style={{ color: 'var(--ok)' }} data-testid="desk-ok"><b>{res.name}</b> is checked. They can clock in now.</div> : <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{res.error}</div>)}
  </div></Box>);
}


/* What HR changed: the time the worker's own entry showed, the time after correction, the gap, who, when, why. */
const mins = ms => { const m = Math.round(ms / 6e4), a = Math.abs(m); return (m < 0 ? 'earlier by ' : m > 0 ? 'later by ' : 'no change, ') + (a >= 60 ? Math.floor(a / 60) + ' h ' + (a % 60 ? a % 60 + ' min' : '') : a + ' min'); };
function Diff({ e, list, hm, dt }) {
  const d = e.data || {}, o = list.find(x => x.n === e.ref), rows = [];
  if (d.from && typeof d.from === 'object') { if (d.from.in != null && d.in != null && d.from.in !== d.in) rows.push(['Clock-in', d.from.in, d.in]); if (d.from.out != null && d.out != null && d.from.out !== d.out) rows.push(['Clock-out', d.from.out, d.out]); }
  else if (d.from != null && d.to != null) rows.push([o ? AR.TYPES[o.type] : 'Entry', d.from, d.to]);
  return (<div className="card col" style={{ padding: 8, gap: 3, background: 'var(--surface2)' }} data-testid="corr-diff">
    {rows.length ? rows.map(r => <div key={r[0]} className="xs"><b>{r[0]}</b>: worker entered <b className="num">{hm(r[1])}</b>, HR corrected to <b className="num">{hm(r[2])}</b> ({mins(r[2] - r[1])})</div>) : <div className="xs">Entry marked as corrected; the time itself was not changed.</div>}
    <div className="xs muted">Corrected {dt(e.at)}{e.by ? ' by ' + e.by : ''}{e.note ? ' · Reason: ' + e.note : ''}</div></div>);
}
/* The register. Workers see their own; HR sees everyone's. Entries are never edited: a correction is a new entry. */
export function Register({ keys, hr, who }) {
  const s = useStore(), mineKey = HR.selfKey(s), list = (hr ? A.hr.register() : A.hr.register(mineKey)).filter(e => !keys || keys.includes(e.key)), corrs = hr ? A.hr.corrs() : A.hr.corrs(mineKey), chain = A.hr.chain();
  const months = AR.monthsOf(list), years = [...new Set(months.map(m => m.slice(0, 4)))], [yr, setYr] = useState(''), [mo, setMo] = useState(''), [ask, setAsk] = useState(null), [f, setF] = useState({ note: '', time: '' }), [dec, setDec] = useState(null), [why, setWhy] = useState('');
  useEffect(() => { A.hr.regLoad(); }, []);
  const y = yr || years[0] || '', shown = list.filter(e => AR.dayOf(e.at).startsWith(mo || y)).sort((a, b) => b.n - a.n), byDay = {}; shown.forEach(e => { (byDay[AR.dayOf(e.at)] = byDay[AR.dayOf(e.at)] || []).push(e); });
  const attIn = HR.hrOf(s).att.filter(a => a.out && (!keys || keys.includes(a.key)) && (hr || a.key === mineKey) && a.date.startsWith(mo || y)), hours = attIn.reduce((t, a) => t + HR.hoursOf(a), 0);
  const nm = k => (who && who(k)) || '';
  const send = async e => { let want = null; if (f.time && /^\d{2}:\d{2}$/.test(f.time)) { const d = new Date(e.at); const [h, m] = f.time.split(':'); d.setHours(+h, +m, 0, 0); want = d.getTime(); } const r = await A.hr.corrAsk(e.n, f.note, want); if (r.error) toast(r.error, 'error'); else { toast('Sent to HR. The register entry stays as it is until HR decides.'); setAsk(null); setF({ note: '', time: '' }); } };
  const decide = async (c, ok) => { const r = await A.hr.corrDecide(c.id, ok, why); if (r.error) toast(r.error, 'error'); else { toast(ok ? 'Approved. A correction entry was added.' : 'Declined.'); setDec(null); setWhy(''); } };
  const open = corrs.filter(c => c.status === 'open');
  return (<Box title={hr ? 'Attendance register' : 'My attendance register'}><div className="col" style={{ gap: 10 }} data-testid="register">
    <div className={'card row'} style={{ padding: 10, gap: 8, alignItems: 'center' }} role="status">{chain.ok ? <Pill kind="ok">Intact</Pill> : <Pill kind="bad">Problem</Pill>}<span className="xs">{chain.ok ? `${list.length} entr${list.length === 1 ? 'y' : 'ies'}. Nothing has been changed or removed. Kept on ${A.hr.regSource() === 'server' ? 'the FoodVerse server' : 'this device only'}.` : chain.why}</span></div>
    {!list.length ? <Empty icon="clock" title="No entries yet" text="Every clock in, break and clock out is written here as it happens." /> : <>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Year">{years.map(x => <button key={x} type="button" className={'chip' + (y === x ? ' on' : '')} aria-pressed={y === x} onClick={() => { setYr(x); setMo(''); }}>{x}</button>)}</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Month"><button type="button" className={'chip' + (!mo ? ' on' : '')} aria-pressed={!mo} onClick={() => setMo('')}>All of {y}</button>{months.filter(m => m.startsWith(y)).map(m => <button key={m} type="button" className={'chip' + (mo === m ? ' on' : '')} aria-pressed={mo === m} onClick={() => setMo(m)}>{MON[+m.slice(5) - 1].slice(0, 3)}</button>)}</div>
      <div className="xs muted">{mo ? monthName(mo) : y}: {attIn.length} day{attIn.length === 1 ? '' : 's'} worked · {hours.toFixed(1)} hours</div>
      {Object.keys(byDay).map(dk => <div key={dk} className="card col" style={{ padding: 12, gap: 6 }}><b className="sm">{new Date(dk + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
        {byDay[dk].map(e => { const c = corrs.find(x => x.ref === e.n); return (<div key={e.n} className="col" style={{ gap: 2 }}><div className="row between" style={{ gap: 8 }}><span className="sm">{hr && nm(e.key) ? nm(e.key) + ' · ' : ''}{AR.TYPES[e.type]}</span><b className="num">{hm(e.at)}</b></div>
          <div className="xs muted">#{e.n}{e.geo ? ' · ' + e.geo.d + ' m from site' : ''}{e.badge ? ' · badge checked' : ''}{c ? ' · correction ' + c.status : ''}</div>{e.type === 'amend' && <Diff e={e} list={list} hm={hm} dt={dtf} />}
          {!hr && ['in', 'out'].includes(e.type) && !c && (ask === e.n ? <div className="col" style={{ gap: 6, marginTop: 4 }}><TextInput aria-label="What is wrong" placeholder="What is wrong? (at least 8 characters)" value={f.note} onChange={x => setF({ ...f, note: x.target.value })} /><label className="xs">Right time (optional)<input className="input" type="time" aria-label="Right time" value={f.time} onChange={x => setF({ ...f, time: x.target.value })} style={{ marginLeft: 8 }} /></label><div className="row" style={{ gap: 8 }}><Btn onClick={() => setAsk(null)}>Cancel</Btn><Btn kind="pri" onClick={() => send(e)}>Send to HR</Btn></div></div> : <button type="button" className="link xs" style={{ alignSelf: 'flex-start' }} onClick={() => { setAsk(e.n); setF({ note: '', time: '' }); }}>Ask HR to correct this</button>)}</div>); })}</div>)}</>}
    {hr && open.length > 0 && <div className="col" style={{ gap: 8 }} data-testid="corr-inbox"><b>Correction requests ({open.length})</b>{open.map(c => { const e = list.find(x => x.n === c.ref); return (<div key={c.id} className="card col" style={{ padding: 12, gap: 6 }}><div className="row between"><b>{nm(c.key) || c.key}</b><span className="xs muted">{c.id}</span></div><div className="xs">Entry #{c.ref}{e ? ' · ' + AR.TYPES[e.type] + ' ' + new Date(e.at).toLocaleString('en-GB') : ''}{c.want ? ' · wants ' + new Date(c.want).toLocaleString('en-GB') : ''}</div><div className="xs muted">"{c.note}"</div>
      {dec === c.id ? <><TextInput aria-label="Reason for the decision" placeholder="Reason (at least 8 characters)" value={why} onChange={x => setWhy(x.target.value)} /><div className="row" style={{ gap: 8 }}><Btn kind="pri" onClick={() => decide(c, true)}>Approve</Btn><Btn onClick={() => decide(c, false)}>Decline</Btn><Btn onClick={() => setDec(null)}>Back</Btn></div></> : <Btn onClick={() => { setDec(c.id); setWhy(''); }}>Decide</Btn>}</div>); })}</div>}
    <div className="xs faint">Entries cannot be edited or deleted by anyone. A correction adds a new line that points at the old one.</div>
  </div></Box>);
}
