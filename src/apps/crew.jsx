import React, { useState } from 'react';
import { useNow } from '../core/now';
import { useStore, A } from '../store';
import { crewMember } from '../store/crew';
import * as CR from '../data/crew';
import * as E from '../data/events';
import * as O from '../data/cateringops';
import * as X from '../data/extras';
import { AppearanceRow, ThemeStrip } from '../core/themes';
import { List, Page, Pill, Box, Banner, Empty, Ic, Progress, Chip, Toggle, TextInput, Confirm, useNav, toast, NotificationsScreen, HelpScreen } from '../core/ui';
import { RosterCard, NoteRow } from './eventsafety';
import { ago } from '../core/format';

/* The app for a helper who has a login of their own. They see the events they are on, talk to the crew, call people who chose to share a number, and log their own quota. */
const Err = ({ e }) => (e ? <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{e}</div> : null);
const Card = ({ children, style, ...p }) => <div className="card col" style={{ padding: 14, gap: 8, ...style }} {...p}>{children}</div>;
const when = e => { try { return new Date(e.date + 'T' + (e.time || '12:00')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + (e.time || ''); } catch (x) { return e.date; } };

/* Available for helper work: while this is on, caterers can invite you to open slots. The first people to accept fill a slot, then it closes. */
function SlotsCard() {
  const s = useStore(), h = (s.helperHub || {}), me = h.me || {}, slots = h.slots || [], [e, setE] = useState(''), [busy, setBusy] = useState(''), [f, setF] = useState(null);
  if (!A.helpers.live()) return null;
  const fld = k => x => setF({ ...(f || { skills: me.skills || '', area: me.area || '', phone: me.phone || '' }), [k]: x.target.value });
  const act = async (id, fn) => { setBusy(id); const r = await fn(id); setBusy(''); setE(r.error || ''); if (r.full) toast('You got the last seat. The slot is now closed.'); };
  return (
    <Card data-testid="helper-slots">
      <div className="row between"><div><b>Available for helper work</b><div className="xs muted">Switch on to be invited to open slots. Only helpers who are on can see them.</div></div>
        <Toggle on={!!me.available} set={async v => { const r = await A.helpers.setProfile({ available: v }); setE(r.error || ''); }} label="Available for helper work" /></div>
      <Err e={e} />
      {me.available && !slots.length && <div className="xs muted">No open slots for you right now. You will get a notification if phone alerts are on.</div>}
      {slots.map(x => (
        <div key={x.id} className="card col" style={{ padding: 10, gap: 4 }} data-testid={`slot-${x.id}`}>
          <div className="row between"><b>{x.title}</b>{x.mine === 'accepted' ? <Pill kind="leaf">{x.must ? 'You are booked' : 'You have a seat'}</Pill> : <Pill kind="gold">{x.left} of {x.needed} left</Pill>}</div>
          <div className="xs muted">{x.owner} · {x.date}{x.time ? ' ' + x.time : ''}{x.role ? ' · ' + x.role : ''}{x.venue ? ' · ' + x.venue : ''}</div>
          {x.note && <div className="xs">{x.note}</div>}
          <div className="row" style={{ gap: 8 }}>
            {x.mine !== 'accepted' && <button type="button" className="btn sm" data-testid={`slot-accept-${x.id}`} disabled={busy === x.id} onClick={() => act(x.id, A.helpers.accept)}>Take this slot</button>}
            <button type="button" className="btn sm sec" disabled={busy === x.id} onClick={() => act(x.id, A.helpers.decline)}>{x.mine === 'accepted' ? 'Pull out' : 'Not for me'}</button></div>
        </div>))}
      <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => setF(f ? null : { skills: me.skills || '', area: me.area || '', phone: me.phone || '' })}>{f ? 'Close profile' : 'Edit what I can do and where'}</button>
      {f && <div className="col" style={{ gap: 6 }}><TextInput aria-label="Skills" placeholder="What you can do" value={f.skills} onChange={fld('skills')} /><TextInput aria-label="Area" placeholder="Area" value={f.area} onChange={fld('area')} /><TextInput aria-label="Phone" placeholder="Phone" value={f.phone} onChange={fld('phone')} /><button type="button" className="btn sm" onClick={async () => { const r = await A.helpers.setProfile(f); setE(r.error || ''); if (!r.error) { setF(null); toast('Saved'); } }}>Save</button></div>}
      {me.onTeam === false && me.available && <div className="xs muted">You are not on any caterer’s team yet. Taking a slot puts you on theirs.</div>}
    </Card>);
}

function Board() {
  useNow();
  const nav = useNav(), s = useStore(), me = crewMember(s), list = A.crew.events();
  if (!me) return <Page title="Crew"><Empty icon="alert" title="No crew record" text="This sign-in is not linked to a helper. Ask the caterer." /></Page>;
  return (
    <Page title={`Hello, ${me.name.split(' ')[0]}`} sub={me.role || 'Crew'}>
      <div className="pad col" style={{ gap: 12 }} data-testid="crew-board">
        {me.head && <Pill kind="gold">Head chef</Pill>}
        <SlotsCard />
        {!list.length && <Banner kind="info" icon="cal">You are not on any event yet. When a caterer adds you, it shows here.</Banner>}
        {list.map(e => { const d = E.deskOf(s, e.id), q = CR.quotaOf(d, me.id); return (
          <button key={e.id} type="button" className="card col" data-testid={`crew-ev-${e.id}`} style={{ padding: 14, gap: 6, textAlign: 'left' }} onClick={() => nav.go('cwork', { ev: e.id })}>
            <div className="row between"><b>{e.type}</b>{e.mine ? <Pill kind="leaf">You are on this</Pill> : <Pill>Open to all crew</Pill>}</div>
            <div className="xs muted">{when(e)} · {e.guests} guests{e.venue ? ' · ' + e.venue : ''}</div>
            {e.mine && q.target > 0 && <><Progress v={q.done / q.target} /><div className="xs muted">Your quota: {q.done} of {q.target}</div></>}
          </button>); })}
      </div>
    </Page>
  );
}

function Quota({ ev, me, d, head }) {
  const [n, setN] = useState('10'), [e, setE] = useState(''), q = CR.quotaOf(d, me.id), tot = CR.quotaTotals(d);
  const log = k => { const r = A.crew.logQuota(ev, k); if (r.error) return setE(r.error); setE(''); };
  const rows = (d.staff || []);
  return (
    <Card data-testid="crew-quota">
      <b>Quota</b>
      <div className="xs muted">The portions each person is to prepare. Everyone can see the totals; you log your own.</div>
      {me.id === 'owner' ? null : q.target > 0 ? <><Progress v={q.done / q.target} /><div className="sm" data-testid="my-quota">You: <b className="num">{q.done}</b> of <b className="num">{q.target}</b> portions</div>
        <div className="row" style={{ gap: 6, alignItems: 'center' }}><button type="button" className="btn sec" aria-label="Take away" onClick={() => log(-Math.max(1, +n || 1))}>−</button><input className="input num" style={{ width: 80, textAlign: 'center' }} inputMode="numeric" aria-label="Portions" value={n} onChange={x => setN(x.target.value.replace(/\D/g, '').slice(0, 4))} /><button type="button" className="btn" data-testid="quota-add" onClick={() => log(Math.max(1, +n || 1))}>Add portions</button></div></>
        : <div className="sm muted">No quota has been set for you yet. The head chef or owner sets it.</div>}
      <Err e={e} />
      <div className="sm" data-testid="quota-total">Whole event: <b className="num">{tot.done}</b> of <b className="num">{tot.target}</b></div>
      {rows.map(r => { const x = CR.quotaOf(d, r.id); return <div key={r.id} className="row between sm" data-testid={`quota-${r.id}`}><span>{r.name}</span><span className="row" style={{ gap: 8, alignItems: 'center' }}><span className="num">{x.done}/{x.target}</span>{head && <HeadSet ev={ev} id={r.id} cur={x.target} />}</span></div>; })}
    </Card>
  );
}
function HeadSet({ ev, id, cur }) {
  const [v, setV] = useState(String(cur || '')), [e, setE] = useState('');
  return <span className="row" style={{ gap: 4 }}><input className="input num" style={{ width: 64 }} inputMode="numeric" aria-label="Set quota" data-testid={`setq-${id}`} value={v} onChange={x => setV(x.target.value.replace(/\D/g, '').slice(0, 4))} /><button type="button" className="link" data-testid={`setq-go-${id}`} onClick={() => { const r = A.crew.setQuota(ev, id, v === '' ? 0 : +v); if (r.error) { setE(r.error); toast(r.error, 'error'); } else setE(''); }}>Set</button>{e ? <span className="xs" style={{ color: 'var(--danger)' }}>!</span> : null}</span>;
}

function Chat({ ev, me, d }) {
  const s = useStore(), [vis, setVis] = useState('team'), [to, setTo] = useState(''), [t, setT] = useState(''), [e, setE] = useState(''), [re, setRe] = useState(null), msgs = A.crew.thread(ev); void s;
  const others = (d.staff || []).filter(x => x.id !== me.id);
  const send = () => { const r = A.crew.post(ev, vis, vis === 'person' ? to : null, t, re ? re.id : undefined); if (r.error) return setE(r.error); setE(''); setT(''); setRe(null); };
  const label = m => (m.vis === 'team' ? 'Everyone' : m.vis === 'head' ? 'Head chef and owner' : 'Private' + (m.to === me.id ? ' to you' : m.from.id === me.id ? ' to ' + (((d.staff || []).find(x => x.id === m.to) || {}).name || 'owner') : ''));
  return (
    <Card data-testid="crew-chat">
      <b>Crew chat</b>
      <div className="xs muted">Choose who can read each message. Everyone on this event, the head chef and owner only, or one person.</div>
      <div className="col" style={{ gap: 6, maxHeight: 260, overflowY: 'auto' }} data-testid="chat-list">
        {!msgs.length && <div className="sm muted">No messages yet.</div>}
        {msgs.map(m => <div key={m.id} data-cid={m.id} className="col" style={{ gap: 2, padding: '6px 8px', borderRadius: 10, background: m.from.id === me.id ? 'var(--ok-bg, #E6F4EC)' : 'var(--surface2, #F2F2EF)' }}><div className="xs muted"><b>{m.from.name}{m.from.head ? ' (head chef)' : ''}</b> · {label(m)} · {ago(m.ts)}</div>{m.re && (() => { const q = msgs.find(x => x.id === m.re); return <button type="button" data-testid="quote" onClick={() => { const el = document.querySelector(`[data-cid="${m.re}"]`); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }} style={{ textAlign: 'left', background: 'rgba(0,0,0,.05)', border: 0, borderLeft: '3px solid var(--brand2)', borderRadius: 8, padding: '4px 8px', fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>{q ? <><b>{q.from.name}</b>: {q.text}</> : 'An earlier message'}</button>; })()}<div className="sm" style={{ overflowWrap: 'anywhere' }}>{m.text}</div><button type="button" className="link xs" aria-label={`Reply to ${m.from.name}`} data-testid="reply-btn" onClick={() => setRe({ id: m.id, name: m.from.name, text: m.text })} style={{ alignSelf: 'flex-start' }}>Reply</button></div>)}
      </div>
      {re && <div className="row" data-testid="reply-bar" style={{ gap: 8, alignItems: 'center', background: 'var(--surface2)', borderLeft: '3px solid var(--brand2)', borderRadius: 10, padding: '6px 10px' }}><div style={{ minWidth: 0, flex: 1 }}><div className="xs" style={{ fontWeight: 700 }}>Replying to {re.name}</div><div className="xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{re.text}</div></div><button type="button" className="iconbtn" aria-label="Cancel reply" onClick={() => setRe(null)} style={{ width: 30, height: 30 }}><Ic n="x" s={15} /></button></div>}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{Object.keys(CR.VIS).map(k => <Chip key={k} on={vis === k} onClick={() => setVis(k)}>{CR.VIS[k]}</Chip>)}</div>
      {vis === 'person' && <div className="input"><select aria-label="Send to" data-testid="chat-to" value={to} onChange={x => setTo(x.target.value)}><option value="">Choose a person</option><option value="owner">Owner</option>{others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>}
      <TextInput placeholder="Write a message" aria-label="Message" data-testid="chat-text" value={t} maxLength={CR.MSG_MAX} onChange={x => setT(x.target.value)} />
      <Err e={e} />
      <button type="button" className="btn" data-testid="chat-send" onClick={send}>Send</button>
    </Card>
  );
}

function Calls({ ev }) {
  const list = A.crew.contacts(ev);
  return (
    <Card data-testid="crew-calls">
      <b>Call</b>
      <div className="xs muted">Only people who chose to share their number, and the head chef, appear here. Calls use your phone.</div>
      {!list.length && <div className="sm muted">Nobody has shared a number for this event yet.</div>}
      {list.map(c => <div key={c.id} className="row between sm"><span>{c.name}{c.role ? <span className="muted"> · {c.role}</span> : null}</span><a className="btn sec" style={{ width: 'auto', padding: '6px 14px' }} href={c.tel} data-testid={`call-${c.id}`}><Ic n="phone" s={16} /> Call</a></div>)}
    </Card>
  );
}

function Briefing({ b }) {
  const s = useStore(), venue = b.venue || b.venueName || ''; void s;
  const card = venue ? A.venue.card(venue) : { groups: [] };
  return (
    <Card data-testid="crew-venue">
      <b>Venue briefing</b>
      {!venue && <div className="sm muted">No venue is recorded for this event.</div>}
      {venue && !card.groups.length && <div className="sm muted">No notes for {venue} yet.</div>}
      {card.groups.map(g => <div key={g.cat}><b className="sm">{g.cat}</b>{g.notes.map(n => <NoteRow key={n.id} venue={venue} n={n} />)}</div>)}
    </Card>
  );
}

/* The caterer's run sheet for this event. A helper can tick the steps the caterer gave to them; the head chef and owner can tick any. */
function Run({ b, me }) {
  const s = useStore(), d = E.deskOf(s, b.id), [e, setE] = useState(''); if (!d.run) return null;
  const steps = O.runPlan(b, d.run), next = O.runNext(steps), hm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const nm = id => ((d.staff || []).find(x => x.id === id) || {}).name || '';
  return (
    <Card data-testid="crew-run"><div className="row between"><b>Run sheet</b>{next && <span className="xs muted">Next {hm(next.at)}</span>}</div>
      <div className="col" style={{ gap: 0 }}>{steps.map(st => { const mine = st.owner === me.id, can = mine || me.head; return (
        <div key={st.id} className="row" style={{ gap: 8, padding: '7px 0', borderBottom: '1px solid var(--line, #E5E5E0)', alignItems: 'center', opacity: st.done ? 0.55 : 1 }}>
          <input type="checkbox" aria-label={'Done: ' + st.label} data-testid={`crew-run-${st.id}`} disabled={!can} checked={st.done} onChange={x => { const r = A.events.runDone(b.id, st.id, x.target.checked); setE(r && r.error || ''); }} />
          <b className="num sm" style={{ width: 46 }}>{hm(st.at)}</b><span className="sm grow" style={{ textDecoration: st.done ? 'line-through' : 'none' }}>{st.label}</span>
          {st.owner && <span className={'pill ' + (mine ? 'leaf' : '')}>{mine ? 'You' : nm(st.owner)}</span>}
        </div>); })}</div>
      <div className="xs muted">Times are the caterer’s estimates. You can tick the steps given to you.</div><Err e={e} /></Card>);
}

function Load({ b }) {
  const s = useStore(), d = E.deskOf(s, b.id), [e, setE] = useState('');
  return (
    <Card data-testid="crew-load">
      <b>Van load</b>
      {E.LOAD_CHECK.map((c, i) => { const on = !!(d.load.ticks || {})[i]; return (
        <button key={i} type="button" role="checkbox" aria-checked={on} className="row" style={{ gap: 10, textAlign: 'left', padding: '6px 0' }} onClick={() => { const r = A.events.loadTick(b.id, i, !on); if (r.error) setE(r.error); }}>
          <span aria-hidden style={{ width: 20, height: 20, borderRadius: 6, border: '2px solid var(--brand2, #0B6B47)', background: on ? 'var(--brand2, #0B6B47)' : 'transparent', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 12, flex: '0 0 auto' }}>{on ? '✓' : ''}</span><span className="sm">{c}</span></button>); })}
      <Err e={e} />
      {d.load.signed ? <div className="sm" style={{ color: 'var(--ok, #0B6B47)', fontWeight: 600 }}>Load signed by {d.load.signed.by}.</div> : <button type="button" className="btn sec" data-testid="crew-load-sign" onClick={() => { const r = A.events.loadSign(b.id); if (r.error) setE(r.error); else toast('Load signed'); }}>Sign the load as me</button>}
    </Card>
  );
}

function Work() {
  useNow();
  const nav = useNav(), s = useStore(), me = crewMember(s), id = nav.params.ev, ev = A.crew.events().find(x => x.id === id), b = (s.caterings || []).find(x => x.id === id);
  if (!me || !ev || !b) return <Page title="Event" back><Empty icon="cal" title="Event not available" text="You may no longer be on it." /></Page>;
  const d = E.deskOf(s, id), head = me.head === true, mine = ev.mine;
  return (
    <Page title={ev.type} sub={when(ev)} back>
      <div className="pad col" style={{ gap: 12 }} data-testid="crew-work">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><Pill>{ev.guests} guests</Pill>{ev.venue ? <Pill>{ev.venue}</Pill> : null}{head && <Pill kind="gold">You are head chef</Pill>}{!mine && <Pill>Viewing only</Pill>}</div>
        {!mine && <Banner kind="info" icon="eye">The owner opened this event to the whole crew. You can read the plan. You are not on it, so you cannot post or log.</Banner>}
        <Quota ev={id} me={me} d={d} head={head && mine} />
        {mine && <Chat ev={id} me={me} d={d} />}
        {mine && <Calls ev={id} />}
        <Box title="Who is on this event" flush>
          <div className="col" style={{ padding: 12, gap: 4 }} data-testid="crew-roster">{(d.staff || []).map(x => <div key={x.id} className="row between sm"><span>{x.name}{x.role ? <span className="muted"> · {x.role}</span> : null}</span>{x.id === me.id && <Pill kind="leaf">You</Pill>}</div>)}{!(d.staff || []).length && <span className="sm muted">Nobody is assigned yet.</span>}</div>
        </Box>
        <Briefing b={b} />
        {mine && <Run b={b} me={me} />}
        {mine && <Load b={b} />}
        {head && mine && <><RosterCard b={b} /><Card data-testid="crew-visible"><b>Who can see this event</b><div className="xs muted">As head chef you can open it to every helper, or keep it to the people assigned.</div><div className="row between"><span className="sm">Open to all crew</span><Toggle on={d.visible === 'all'} set={v => A.crew.setVisible(id, v ? 'all' : 'rostered')} label="Open to all crew" /></div></Card></>}
      </div>
    </Page>
  );
}

function Me() {
  const s = useStore(), me = crewMember(s), [ph, setPh] = useState((me && me.contact) || ''), [e, setE] = useState(''), [out, setOut] = useState(false);
  if (!me) return <Page title="Me"><Empty icon="alert" title="No crew record" /></Page>;
  const on = me.shareContact === true;
  return (
    <Page title="Me" sub={me.name}>
      <div className="pad col" style={{ gap: 12 }} data-testid="crew-me">
        <ThemeStrip />
        <Card><b>{me.name}</b><div className="sm muted">{me.role || 'Crew'}{me.head ? ' · Head chef' : ''}</div><div className="sm muted">{me.email}</div></Card>
        <Card data-testid="crew-share">
          <div className="row between"><b>Share my number with the crew</b><Toggle on={on} set={v => { const r = A.crew.setShare(v, ph); if (r.error) setE(r.error); else setE(''); }} label="Share my number" /></div>
          <div className="xs muted">Only people on the same event can see it, and only while this is on.</div>
          <TextInput inputMode="tel" placeholder="+234 …" aria-label="My phone number" data-testid="share-phone" value={ph} onChange={x => setPh(x.target.value)} />
          <Err e={e} />
        </Card>
        <MentorCard />
        <List><AppearanceRow /></List>
        <button type="button" className="btn sec" onClick={() => setOut(true)}>Sign out</button>
        {out && <Confirm title="Sign out?" text="You can sign back in any time." confirm="Sign out" onConfirm={() => A.logout()} onClose={() => setOut(false)} />}
      </div>
    </Page>
  );
}

export const CREW = {
  root: 'cboard',
  tabs: [
    { id: 'board', label: 'Events', ic: 'cal', to: 'cboard', roots: ['cboard', 'cwork'] },
    { id: 'me', label: 'Me', ic: 'user', to: 'cme', roots: ['cme'] },
  ],
  screens: { cboard: Board, cwork: Work, cme: Me, notifications: () => <NotificationsScreen role="crew" />, help: () => <HelpScreen role="crew" /> },
  menu: [['cboard', 'Events'], ['cme', 'Me']],
};
export const CREW_NOTES = {
  cboard: ['A helper signs in with the login the caterer gave them. They see the events they are on, and events the owner or head chef opened to all crew.'],
  cwork: ['Quota, chat and calls. A message can go to the whole event, to the head chef and owner only, or to one person; people outside that choice never see it. Phone numbers show only if their owner shared them.', 'The head chef also sees certificates, clearance and who can see the event.'],
  cme: ['Sharing a number is the helper’s own choice and can be turned off at any time.'],
};

/* The owner's side of the same page: set quotas, read every message, open the event to the crew. */
export function CrewDesk({ b }) {
  const s = useStore(), d = E.deskOf(s, b.id), me = { id: 'owner', name: 'Owner' };
  return (
    <div className="col" style={{ gap: 12 }} data-testid="crew-desk">
      <Quota ev={b.id} me={me} d={d} head />
      <Chat ev={b.id} me={me} d={d} />
      <Card data-testid="crew-visible"><b>Who can see this event</b><div className="xs muted">Open it to every helper, or keep it to the people assigned.</div><div className="row between"><span className="sm">Open to all crew</span><Toggle on={d.visible === 'all'} set={v => A.crew.setVisible(b.id, v ? 'all' : 'rostered')} label="Open to all crew" /></div></Card>
    </div>
  );
}

/* Mentoring between people on the team. Who is speaking is whoever is signed in, so nobody can sign for someone else. */
export function MentorCard() {
  const s = useStore(), a = A.crew.actor(), list = A.crew.mentoring(), canAdd = a && (!a.crew || a.head);
  const [m, setM] = useState(''), [t, setT] = useState(''), [sk, setSk] = useState(X.SKILLS[0]), [e, setE] = useState(''), [note, setNote] = useState({});
  const people = [{ id: 'owner', name: 'Owner' }, ...(s.catTeam || []).map(x => ({ id: x.id, name: x.name }))];
  if (!a) return null;
  return (
    <Card data-testid="crew-mentor">
      <b>Mentoring</b>
      <div className="xs muted">One person teaches another a skill. You write as whoever you are signed in as. Only the mentor signs it off, after practice notes from two different days. It records who taught what; it is not a qualification.</div>
      {canAdd && <div className="col" style={{ gap: 6 }}><div className="row" style={{ gap: 6 }}><div className="input" style={{ flex: 1 }}><select aria-label="Mentee" data-testid="mt-mentee" value={m} onChange={x => setM(x.target.value)}><option value="">Mentee</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div><div className="input" style={{ flex: 1 }}><select aria-label="Mentor" data-testid="mt-mentor" value={t} onChange={x => setT(x.target.value)}><option value="">Mentor</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div></div>
        <div className="input"><select aria-label="Skill" value={sk} onChange={x => setSk(x.target.value)}>{X.SKILLS.map(k => <option key={k}>{k}</option>)}</select></div>
        <button type="button" className="btn sec" data-testid="mt-add" onClick={() => { const r = A.crew.mentorAdd(m, t, sk); if (r.error) return setE(r.error); setE(''); setM(''); setT(''); }}>Start mentoring</button></div>}
      <Err e={e} />
      {!list.length && <div className="sm muted">No mentoring yet.</div>}
      {list.map(x => <div key={x.id} className="col" style={{ gap: 4, padding: '8px 0', borderTop: '1px solid var(--line, #E5E5E0)' }} data-testid={`mt-${x.id}`}>
        <div className="row between"><b className="sm">{x.skill}</b><span className="xs" style={{ fontWeight: 600, color: x.status === 'signed' ? 'var(--ok, #0B6B47)' : 'var(--muted)' }}>{x.status === 'signed' ? `Signed off by ${x.signedByName}` : 'In progress'}</span></div>
        <div className="xs muted">{x.menteeName} learning from {x.mentorName}</div>
        {x.notes.map((n, i) => <div key={i} className="xs">{n.byName || n.by}: {n.text} · {ago(n.ts)}</div>)}
        {x.status !== 'signed' && (a.id === x.mentee || a.id === x.mentor) && <><TextInput placeholder="What was practised" aria-label="Practice note" data-testid={`mt-note-${x.id}`} value={note[x.id] || ''} onChange={y => setNote({ ...note, [x.id]: y.target.value })} />
          <div className="row" style={{ gap: 12 }}><button type="button" className="link" data-testid={`mt-addnote-${x.id}`} onClick={() => { const r = A.crew.mentorNote(x.id, note[x.id]); if (r.error) return setE(r.error); setE(''); setNote({ ...note, [x.id]: '' }); }}>Add note</button>{a.id === x.mentor && <button type="button" className="link" data-testid={`mt-sign-${x.id}`} onClick={() => { const r = A.crew.mentorSign(x.id); setE(r.error || ''); }}>Sign off as {a.name}</button>}</div></>}
      </div>)}
    </Card>
  );
}
