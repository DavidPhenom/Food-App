import React, { useState } from 'react';
import { useStore, A } from '../store';
import * as E from '../data/events';
import { Chip, Banner, Sheet, Field, TextInput, toast, saveFile } from '../core/ui';
import { fmtDate } from '../core/format';

const Card = ({ children, style, ...p }) => <div className="card col" style={{ padding: 14, gap: 8, ...style }} {...p}>{children}</div>;
const Pill = ({ ok, children }) => <span className={'pill ' + (ok ? '' : 'warn')} style={{ fontSize: 11 }}>{children}</span>;
const num = e => e.target.value;
const Err = ({ e }) => (e ? <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{e}</div> : null);

/* Severe-allergy events need two rostered people who are cleared and hold a valid allergen certificate. No health reasons are ever shown. */
export function RosterCard({ b }) {
  const s = useStore(), d = E.deskOf(s, b.id), R = E.rosterOf(b, d, s.catTeam || []), [ren, setRen] = useState(null), [dt, setDt] = useState(''), [e, setE] = useState('');
  if (!R.need && !R.rows.length) return null;
  return (
    <Card data-testid="roster-card">
      <div className="row between"><b>Allergen cover</b>{R.need ? <Pill ok={R.ok}>{R.ok ? 'Roster is covered' : 'Roster needs attention'}</Pill> : <Pill ok>No severe allergies</Pill>}</div>
      {R.need > 0 && <div className="sm" data-testid="roster-count">{R.n} qualified of {R.need} needed. {R.severe} severe-allergy guest{R.severe === 1 ? '' : 's'} on this event. Qualified means cleared for food work and holding a valid allergen certificate.</div>}
      {R.need > 0 && !R.ok && <Banner kind="danger" icon="alert">Fewer than two qualified staff are rostered for severe-allergy guests.</Banner>}
      {R.rows.map(r => (
        <div key={r.id} className="row between sm" data-testid={`roster-${r.id}`} style={{ gap: 8, flexWrap: 'wrap' }}>
          <span>{r.name}{r.role ? <span className="muted"> · {r.role}</span> : null}</span>
          <span className="row" style={{ gap: 6, alignItems: 'center' }}><Pill ok={r.cert}>{r.cert ? 'Certificate valid' : 'Certificate expired'}</Pill><Pill ok={r.cleared}>{r.cleared ? 'Cleared' : 'Not available'}</Pill>
            {!r.cert && <button type="button" className="link" data-testid={`renew-${r.id}`} onClick={() => { setRen(r.id); setE(''); }}>Record renewal</button>}</span>
        </div>))}
      {ren && <div className="col" style={{ gap: 6 }}><Field label="New expiry date (YYYY-MM-DD)"><TextInput value={dt} onChange={ev => setDt(num(ev))} data-testid="renew-date" /></Field><Err e={e} />
        <button type="button" className="btn sec" data-testid="renew-save" onClick={() => { const r = A.events.teamCert(ren, dt); if (r.error) return setE(r.error); setRen(null); setDt(''); toast('Renewal recorded'); }}>Save renewal</button>
        <div className="xs muted">Only the head chef can record a renewal.</div></div>}
    </Card>
  );
}

/* Van load: a suggested bottom-to-top layout and a checklist that must be complete before the load is signed. */
export function LoadCard({ b }) {
  const s = useStore(), d = E.deskOf(s, b.id), [e, setE] = useState(''), miss = E.loadMissing(d), team = (s.catTeam || []).filter(m => !d.staff.length || d.staff.some(x => x.id === m.id)), [who, setWho] = useState('owner');
  return (
    <Card data-testid="load-card">
      <b>Van load</b>
      <div className="xs muted">A suggested way to pack the van. It suggests; the chef decides.</div>
      <ol className="sm" style={{ margin: 0, paddingLeft: 18 }} data-testid="load-layout">{E.LOAD_LAYOUT.map((x, i) => <li key={i}>{x}</li>)}</ol>
      <b className="sm">Driver checklist</b>
      {E.LOAD_CHECK.map((c, i) => { const on = !!(d.load.ticks || {})[i]; return (
        <button key={i} type="button" role="checkbox" aria-checked={on} data-testid={`load-${i}`} className="row" style={{ gap: 10, textAlign: 'left', padding: '6px 0' }} onClick={() => A.events.loadTick(b.id, i, !on)}>
          <span aria-hidden style={{ width: 20, height: 20, borderRadius: 6, border: '2px solid var(--brand2, #0B6B47)', background: on ? 'var(--brand2, #0B6B47)' : 'transparent', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 12, flex: '0 0 auto' }}>{on ? '✓' : ''}</span><span className="sm">{c}</span></button>); })}
      {team.length > 0 && <div className="input"><select value={who} onChange={ev => setWho(ev.target.value)} aria-label="Who is signing" data-testid="load-who"><option value="owner">Signing as: owner</option>{team.map(m => <option key={m.id} value={m.id}>Signing as: {m.name}</option>)}</select></div>}
      <Err e={e} />
      {d.load.signed ? <div className="sm" data-testid="load-signed" style={{ color: 'var(--ok, #0B6B47)', fontWeight: 600 }}>Load signed by {d.load.signed.by}.</div> : <div className="xs muted">{miss} item{miss === 1 ? '' : 's'} not ticked.</div>}
      <button type="button" className="btn" data-testid="load-sign" onClick={() => { const r = A.events.loadSign(b.id, who); if (r.error) return setE(r.error); setE(''); toast('Load signed'); }}>Sign the load</button>
    </Card>
  );
}

/* Client status: three plain statuses and a link that expires. Nothing about guests, staff or temperatures reaches it. */
export function ClientStatusCard({ b }) {
  const s = useStore(), d = E.deskOf(s, b.id), [hrs, setHrs] = useState('24'), [view, setView] = useState(null), [e, setE] = useState('');
  return (
    <Card data-testid="status-card">
      <b>Client status link</b>
      <div className="xs muted">Your client sees three plain statuses only: dietary checks, food safety and delivery. No temperatures, guest details or staff names. You are told first when something needs attention.</div>
      <div className="row" style={{ gap: 8 }}><div style={{ width: 96 }}><TextInput inputMode="numeric" value={hrs} onChange={ev => setHrs(num(ev))} aria-label="Link lasts this many hours" data-testid="link-hours" /></div><span className="sm" style={{ alignSelf: 'center' }}>hours</span>
        <button type="button" className="btn sec" data-testid="link-create" onClick={() => { const r = A.events.linkCreate(b.id, hrs); if (r.error) return setE(r.error); setE(''); toast('Link created'); }}>Create link</button></div>
      <Err e={e} />
      {d.links.slice(0, 5).map(l => { const st = E.linkState(l); return (
        <div key={l.token} className="col" style={{ gap: 4 }} data-testid="link-row">
          <div className="row between sm"><code style={{ fontSize: 11, wordBreak: 'break-all' }}>{l.token}</code><Pill ok={st === 'ok'}>{{ ok: 'Active', expired: 'Expired', revoked: 'Withdrawn' }[st]}</Pill></div>
          <div className="xs muted">Expires {new Date(l.expires).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · opened {(l.log || []).filter(x => x.result === 'viewed').length} time(s) · {(l.log || []).filter(x => x.result !== 'viewed').length} refused</div>
          {A.events.publicUrl && A.events.publicUrl(l.token) && st === 'ok' && <div className="xs" data-testid="link-public" style={{ wordBreak: 'break-all' }}>Public page: {A.events.publicUrl(l.token)}</div>}
          <div className="row" style={{ gap: 12 }}><button type="button" className="link" data-testid="link-preview" onClick={() => setView(A.events.statusView(l.token))}>See what the client sees</button>
            {st === 'ok' && <button type="button" className="link" data-testid="link-revoke" onClick={() => A.events.linkRevoke(b.id, l.token)}>Withdraw</button>}</div>
        </div>); })}
      {view && <Sheet close={() => setView(null)} label="Client view">
        <h2 className="d" style={{ marginBottom: 10 }}>Event status</h2>
        {view.error ? <div className="sm" data-testid="client-error">{view.error}</div> : <div className="col" style={{ gap: 10 }} data-testid="client-view">
          <div className="sm muted">{view.type} · {fmtDate(view.when.split(' ')[0])}</div>
          {view.statuses.map(x => <div key={x.k} className="card row between" style={{ padding: 12 }}><b className="sm">{x.title}</b><Pill ok={x.tone === 'ok'}>{x.text}</Pill></div>)}
          <div className="xs muted">Your account manager has been told about anything marked for attention.</div></div>}
      </Sheet>}
    </Card>
  );
}

/* Venue memory: team notes about a venue become a short briefing for the next crew. */
export function NoteRow({ venue, n, canRemove }) {
  const [flag, setFlag] = useState(false), [why, setWhy] = useState(''), [e, setE] = useState(''), st = E.noteState(n), tone = { confirmed: '', unconfirmed: 'warn', stale: 'warn', disputed: 'warn' }[st.k];
  return (
    <div className="col" style={{ gap: 4, padding: '4px 0' }} data-testid={`note-${n.id}`}>
      <div className="row between sm"><span>{n.text} <span className="muted">· {n.by}</span></span>{canRemove && <button type="button" className="link" aria-label="Remove note" onClick={() => A.venue.remove(venue, n.id)}>Remove</button>}</div>
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><span className={'pill ' + tone} style={{ fontSize: 11 }} data-testid={`note-state-${n.id}`}>{st.text}</span>
        <button type="button" className="link" data-testid={`note-confirm-${n.id}`} onClick={() => { const r = A.venue.confirm(venue, n.id); setE(r.error || ''); }}>Still true</button>
        <button type="button" className="link" data-testid={`note-flag-${n.id}`} onClick={() => setFlag(!flag)}>Wrong</button></div>
      {flag && <div className="col" style={{ gap: 4 }}><input className="input" aria-label="What is wrong" data-testid={`note-why-${n.id}`} placeholder="What is wrong?" value={why} onChange={x => setWhy(x.target.value)} /><button type="button" className="btn sec" data-testid={`note-flag-go-${n.id}`} onClick={() => { const r = A.venue.flag(venue, n.id, why); if (r.error) return setE(r.error); setE(''); setFlag(false); setWhy(''); }}>Flag this note</button></div>}
      <Err e={e} />
    </div>
  );
}
export function VenueCard({ b }) {
  const s = useStore(), venue = b.venue || b.venueName || (b.address && b.address.line) || '', [venueIn, setVenueIn] = useState(venue), [cat, setCat] = useState('Access'), [t, setT] = useState(''), [e, setE] = useState('');
  const card = A.venue.card(venueIn); void s;
  const by = (s.catTeam || [])[0] ? 'Team' : 'Owner';
  return (
    <Card data-testid="venue-card">
      <b>Venue briefing</b>
      <div className="xs muted">Notes are written by people and are not checked by FoodVerse. Someone other than the author confirms a note, anyone can flag it, and a note nobody has seen for 180 days shows as stale.</div>
      <TextInput placeholder="Venue name" aria-label="Venue" data-testid="venue-name" value={venueIn} onChange={ev => setVenueIn(num(ev))} />
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{E.VENUE_CATS.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)}>{c}</Chip>)}</div>
      <TextInput placeholder="e.g. The loading dock is 120 m from the kitchen. Bring a trolley." aria-label="Venue note" data-testid="venue-text" value={t} onChange={ev => setT(num(ev))} />
      <Err e={e} />
      <button type="button" className="btn sec" data-testid="venue-add" onClick={() => { const r = A.venue.add(venueIn, cat, t, by); if (r.error) return setE(r.error); setE(''); setT(''); }}>Add note</button>
      {card.groups.map(g => <div key={g.cat} data-testid={`venue-${g.cat}`}><b className="sm">{g.cat}</b>{g.notes.map(n => <NoteRow key={n.id} venue={venueIn} n={n} canRemove />)}</div>)}
      {card.groups.length > 0 && <button type="button" className="link" style={{ textAlign: 'left' }} data-testid="venue-print" onClick={() => saveFile('venue-briefing.txt', A.venue.text(venueIn), 'Briefing card saved')}>Save the briefing card to print</button>}
    </Card>
  );
}
