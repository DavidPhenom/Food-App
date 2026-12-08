import React, { useState } from 'react';
import { useNow } from '../core/now';
import { useStore, A, myCaterings, catIdOf } from '../store';
import * as E from '../data/events';
import { Box, Page, Pill, Banner, Ic, Progress, Toggle, TextInput, useNav, naira, toast, Bell } from '../core/ui';
import { catererOf } from '../data/catering';
import { K } from './caterkit';
import { fmtDate } from '../core/format';
import * as O from '../data/cateringops';

const OPEN = ['requested', 'quoted'], DAYMS = 864e5;
const Err = ({ e }) => (e ? <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{e}</div> : null);
const hmm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayWord = (b, now) => { const n = Math.ceil((E.evTs(b) - now) / DAYMS); return n < 0 ? 'past' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'; };

/* What needs the caterer now, worked out only from their own enquiries, events, team and slots. */
export const needsYou = (s, now = Date.now()) => {
  const all = myCaterings(s), cfg = E.cfgOf(s), out = [], team = s.catTeam || [], hub = s.helperHub || {};
  all.filter(b => b.status === 'requested').forEach(b => out.push({ k: 'enq', tone: 'gold', text: `Reply to ${b.alias}: ${b.guests} guests, ${naira(b.price.total)}`, to: 'enquiry', p: { catering: b.id }, w: 1 }));
  all.filter(b => b.status === 'quoted').forEach(b => out.push({ k: 'quote', tone: '', text: `${b.alias}: quote sent, waiting for the customer`, to: 'enquiry', p: { catering: b.id }, w: 9 }));
  all.filter(b => E.LIVE.includes(b.status) && E.evTs(b) - now > -DAYMS).forEach(b => { const d = E.deskOf(s, b.id), r = E.readiness(b, d), days = (E.evTs(b) - now) / DAYMS;
    if (E.atRisk(b, d, cfg, now)) out.push({ k: 'risk', tone: 'danger', text: `${b.alias} ${dayWord(b, now)}: ${r.open.length} thing${r.open.length === 1 ? '' : 's'} still open`, to: 'cevent', p: { catering: b.id }, w: 0 });
    if (days <= 14 && !(d.staff || []).length) out.push({ k: 'nostaff', tone: 'gold', text: `No helpers on ${b.alias} (${dayWord(b, now)})`, to: 'cevent', p: { catering: b.id }, w: 2 }); });
  all.filter(b => O.debriefDue(b, E.deskOf(s, b.id), now)).forEach(b => out.push({ k: 'debrief', tone: '', text: `${b.alias}: write the debrief while it is fresh`, to: 'cdebrief', p: { catering: b.id }, w: 6 }));
  (hub.mine || []).filter(x => x.status === 'open').forEach(x => out.push({ k: 'slot', tone: 'gold', text: `${x.title}: ${x.filled} of ${x.needed} seats filled`, to: 'cslots', p: {}, w: 3 }));
  const soon = new Set(); all.filter(b => E.LIVE.includes(b.status) && E.evTs(b) - now > -DAYMS && E.evTs(b) - now < 14 * DAYMS).forEach(b => (E.deskOf(s, b.id).staff || []).forEach(x => soon.add(x.id)));
  const bad = team.filter(m => m.id && soon.has(m.id) && !E.certValid(m, now)); if (bad.length) out.push({ k: 'cert', tone: 'danger', text: `${bad.length} helper${bad.length === 1 ? ' has' : 's have'} no valid food-handler certificate`, to: 'cteam', p: {}, w: 4 });
  return out.sort((a, b) => a.w - b.w);
};


export function Home() {
  useNow();
  const nav = useNav(), s = useStore(), now = Date.now(), c = catererOf(catIdOf(s)) || catererOf('bellfield'), all = myCaterings(s), fresh = all.filter(b => OPEN.includes(b.status)),
    up = all.filter(b => E.LIVE.includes(b.status) && E.evTs(b) - now > -DAYMS).sort((a, b) => E.evTs(a) - E.evTs(b)), next = up[0], todo = needsYou(s, now), hub = s.helperHub || {}, openSlots = (hub.mine || []).filter(x => x.status === 'open').length,
    bal = (s.catAcct && s.catAcct.balance) || 0, owed = up.concat(all.filter(x => O.DONE.includes(x.status))).filter((x, i, a) => a.findIndex(y => y.id === x.id) === i).reduce((t, x) => t + O.payTotals(O.payRows(E.deskOf(s, x.id))).owed, 0), nextRun = next && O.runNext(O.runPlan(next, (E.deskOf(s, next.id).run || {}))), dueDeb = all.filter(x => O.debriefDue(x, E.deskOf(s, x.id))).length, nd = next && E.deskOf(s, next.id), nr = next && E.readiness(next, nd);
  return (
    <Page title={`Hello, ${c.name.split(' ')[0]}`} sub={new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} right={<Bell role="caterer" to="cnotifs" />}>
      <div className="pad col" style={{ gap: 14 }} data-testid="caterer-home">
        <Box title="Needs you now" hint={todo.length ? `${todo.length} thing${todo.length === 1 ? '' : 's'}, most urgent first` : undefined}>
          {!todo.length ? <div className="sm muted" data-testid="home-clear">Nothing is waiting on you. {all.length ? '' : 'Customers find you under Hire a caterer.'}</div> :
            <div className="col" style={{ gap: 6 }} data-testid="home-todo">{todo.slice(0, 6).map((t, i) => (
              <button key={i} type="button" className="row between" style={{ textAlign: 'left', padding: '8px 0', borderBottom: i < Math.min(todo.length, 6) - 1 ? '1px solid var(--line, #E5E5E0)' : 'none', gap: 8 }} onClick={() => nav.go(t.to, t.p)}>
                <span className="sm">{t.text}</span><Ic n="right" s={17} c="var(--ink3)" /></button>))}{todo.length > 6 && <div className="xs muted">and {todo.length - 6} more</div>}</div>}
        </Box>
        {next && <button type="button" className="card col" data-testid="home-next" style={{ padding: 14, gap: 6, textAlign: 'left' }} onClick={() => nav.go('cevent', { catering: next.id })}>
          <div className="row between"><b>Next: {next.alias}</b><Pill kind={nr.open.length ? 'gold' : 'leaf'}>{dayWord(next, now)}</Pill></div>
          <div className="xs muted">{K.eventLabel(next)} · {next.guests} guests{next.venue ? ' · ' + next.venue : ''}</div>
          <Progress v={nr.pct / 100} /><div className="xs muted">{nr.done} of {nr.total} ready{nr.open.length ? ` · next up: ${nr.open[0].t}` : ''}</div>
          <div className="xs muted">{(nd.staff || []).length} helper{(nd.staff || []).length === 1 ? '' : 's'} on this event</div></button>}
        <div className="row" style={{ gap: 10 }} data-testid="home-money">
          <button type="button" className="card col grow" style={{ padding: 12, gap: 2, textAlign: 'left' }} onClick={() => nav.go('cwallet')}><span className="xs muted">Ready to withdraw</span><b className="num" style={{ fontSize: 18 }}>{naira(bal)}</b></button>
          <button type="button" className="card col grow" style={{ padding: 12, gap: 2, textAlign: 'left' }} onClick={() => nav.go('cwallet')}><span className="xs muted">Helper pay still to settle</span><b className="num" style={{ fontSize: 18 }}>{naira(owed)}</b></button>
        </div>
        {up.length > 1 && <Box title="Coming up" hint={`${up.length - 1} more event${up.length === 2 ? '' : 's'} after the next one`}><div className="col" style={{ gap: 4 }} data-testid="home-later">{up.slice(1, 4).map(b => { const r = E.readiness(b, E.deskOf(s, b.id)); return (
          <button key={b.id} type="button" className="row between" style={{ textAlign: 'left', padding: '6px 0', gap: 8 }} onClick={() => nav.go('cevent', { catering: b.id })}>
            <span className="col"><b className="sm">{b.alias}</b><span className="xs muted">{K.eventLabel(b)} · {b.guests} guests · {r.done} of {r.total} ready</span></span><Pill kind={r.open.length ? 'gold' : 'leaf'}>{dayWord(b, now)}</Pill></button>); })}</div></Box>}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} data-testid="home-quick">
          {[['Helper slots', 'cslots'], ['My team', 'cteam'], ['Wallet', 'cwallet']].map(([l, to]) => <button key={to} type="button" className="chip" style={{ padding: '8px 14px' }} onClick={() => nav.go(to)}>{l}</button>)}
        </div>
        {fresh.map(b => (
          <button key={b.id} type="button" className="card col" style={{ padding: 14, gap: 8, textAlign: 'left' }} onClick={() => nav.go('enquiry', { catering: b.id })}>
            <div className="row between"><b>{b.alias}</b><Pill kind="gold">{b.status === 'requested' ? 'New' : 'Quoted'}</Pill></div>
            <div className="xs muted">{K.eventLabel(b)} · {b.guests} guests</div>
            <div className="row between sm"><span className="muted">Customer pays</span><b className="num">{naira(b.price.total)}</b></div>
          </button>))}
      </div>
    </Page>
  );
}

/* Open a slot: say what you need, who you want, and who must be there. Helpers who switched on "available" are the only ones you can pick. */
export function Slots() {
  const nav = useNav(), s = useStore(), live = A.helpers.live(), hub = s.helperHub || {}, pool = hub.pool || [], mine = hub.mine || [], evs = myCaterings(s).filter(b => E.LIVE.includes(b.status));
  const [f, setF] = useState({ title: '', date: '', time: '', role: '', venue: '', note: '', needed: 2, ev: '' }), [pick, setPick] = useState({}), [must, setMust] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  React.useEffect(() => { if (live) A.helpers.refresh(); }, [live]);
  const ids = Object.keys(pick).filter(k => pick[k]), mustIds = ids.filter(k => must[k]), need = +f.needed || 0, extra = ids.length - need;
  const up = k => e => { setErr(''); setF({ ...f, [k]: e.target.value }); };
  const chooseEv = id => { const b = evs.find(x => x.id === id); setF(id && b ? { ...f, ev: id, title: f.title || b.alias, date: b.date || f.date, time: b.time || f.time, venue: b.venue || f.venue } : { ...f, ev: '' }); };
  const submit = async () => { if (f.title.trim().length < 2) return setErr('Give the slot a title.'); if (!(need >= 1)) return setErr('How many helpers do you need?'); if (ids.length < need) return setErr(`Pick at least ${need} people. Picking a few more than you need helps the slot fill quickly.`); if (mustIds.length > need) return setErr('More must-have people than seats.');
    setBusy(true); const r = await A.helpers.openSlot({ ...f, needed: need, invite: ids, must: mustIds }); setBusy(false); if (r.error) return setErr(r.error); toast('Slot opened. The people you picked have been told.'); setPick({}); setMust({}); setF({ title: '', date: '', time: '', role: '', venue: '', note: '', needed: 2, ev: '' }); };
  return (
    <Page title="Helper slots" sub="Pick people, first to accept fill it" back>
      <div className="pad col" style={{ gap: 12 }} data-testid="slots-page">
        {!live && <Banner kind="info" icon="alert">Helper slots need the live server, because helpers sign in on their own phones. Connect on the Live server page. Nothing here works in demo mode.</Banner>}
        <Box title="Open a slot" hint="Only people who switched on “Available for helper work” are listed.">
          <div className="col" style={{ gap: 8 }}>
            {evs.length > 0 && <select className="input" aria-label="For which event" data-testid="slot-event" value={f.ev} onChange={e => chooseEv(e.target.value)}><option value="">Not tied to an event</option>{evs.map(b => <option key={b.id} value={b.id}>{b.alias} · {b.date}</option>)}</select>}
            <TextInput aria-label="Slot title" data-testid="slot-title" placeholder="Title, e.g. Wedding service staff" value={f.title} onChange={up('title')} />
            <div className="row" style={{ gap: 8 }}><input className="input grow" type="date" aria-label="Date" data-testid="slot-date" value={f.date} onChange={up('date')} /><input className="input" type="time" aria-label="Time" style={{ width: 120 }} value={f.time} onChange={up('time')} /></div>
            <TextInput aria-label="Role" placeholder="Role (server, cook, driver)" value={f.role} onChange={up('role')} />
            <TextInput aria-label="Venue" placeholder="Venue (optional)" value={f.venue} onChange={up('venue')} />
            <TextInput aria-label="Note" placeholder="Note for helpers (optional)" value={f.note} onChange={up('note')} />
            <div className="row between"><span className="sm"><b>How many helpers do you need?</b></span><div className="row" style={{ gap: 6 }}><button type="button" className="btn sm sec" aria-label="Fewer" onClick={() => setF({ ...f, needed: Math.max(1, need - 1) })}>−</button><b className="num" data-testid="slot-needed" style={{ minWidth: 24, textAlign: 'center' }}>{need}</b><button type="button" className="btn sm sec" aria-label="More" onClick={() => setF({ ...f, needed: Math.min(50, need + 1) })}>+</button></div></div>
            <div className="sm"><b>Who do you want to invite?</b></div>
            {!pool.length ? <div className="xs muted" data-testid="pool-empty">{live ? 'Nobody has switched on “Available for helper work” yet. Helpers join from the log-in page (“Want helper work?”) and switch it on in their app.' : 'Connect to the live server to see who is available.'}</div> :
              <div className="col" style={{ gap: 4 }} data-testid="pool-list">{pool.map(h => (
                <div key={h.id} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--line, #E5E5E0)', gap: 8 }}>
                  <label className="row" style={{ gap: 8, alignItems: 'center', flex: 1, minWidth: 0 }}><input type="checkbox" data-testid={`pick-${h.id}`} checked={!!pick[h.id]} onChange={e => { setErr(''); setPick({ ...pick, [h.id]: e.target.checked }); if (!e.target.checked) setMust({ ...must, [h.id]: false }); }} /><span style={{ minWidth: 0 }}><b className="sm">{h.name}</b>{h.onMyTeam ? <span className="pill leaf" style={{ marginLeft: 6 }}>My team</span> : null}<span className="xs muted" style={{ display: 'block' }}>{[h.skills, h.area].filter(Boolean).join(' · ') || 'No details given'}</span></span></label>
                  {pick[h.id] && <label className="xs row" style={{ gap: 4, alignItems: 'center' }}><input type="checkbox" data-testid={`must-${h.id}`} checked={!!must[h.id]} onChange={e => setMust({ ...must, [h.id]: e.target.checked })} />Must be on it</label>}
                </div>))}</div>}
            <div className="xs muted" data-testid="slot-sum">{ids.length} invited · {mustIds.length} must-have{mustIds.length ? ' (their seats are held for them)' : ''} · {Math.max(0, need - mustIds.length)} seat{need - mustIds.length === 1 ? '' : 's'} for whoever accepts first{ids.length >= need && extra > 0 ? ` · ${extra} more invited than seats` : ''}. The slot closes by itself when all seats are taken.</div>
            <Err e={err} />
            <button type="button" className="btn pri" data-testid="slot-open" disabled={busy || !live} onClick={submit}>Open the slot and tell them</button>
          </div>
        </Box>
        <Box title="Your slots">
          {!mine.length ? <div className="sm muted">No slots yet.</div> : mine.map(x => (
            <div key={x.id} className="card col" style={{ padding: 10, gap: 4, marginBottom: 6 }} data-testid={`myslot-${x.id}`}>
              <div className="row between"><b>{x.title}</b><Pill kind={x.status === 'filled' ? 'leaf' : x.status === 'cancelled' ? '' : 'gold'}>{x.status === 'filled' ? 'Full, closed' : x.status === 'cancelled' ? 'Cancelled' : `${x.filled} of ${x.needed} filled`}</Pill></div>
              <div className="xs muted">{x.date}{x.time ? ' ' + x.time : ''}{x.role ? ' · ' + x.role : ''}</div>
              <div className="xs">{x.accepted.length ? 'On it: ' + x.accepted.map(a => a.name + (a.must ? ' (must-have)' : '')).join(', ') : 'Nobody yet'}</div>
              <div className="xs muted">Invited: {x.invited.map(i => i.name + (i.declined ? ' (declined)' : '')).join(', ')}</div>
              {x.status !== 'cancelled' && <button type="button" className="link" style={{ textAlign: 'left', color: 'var(--danger)' }} onClick={async () => { const r = await A.helpers.cancelSlot(x.id); if (r.error) setErr(r.error); }}>Cancel this slot</button>}
            </div>))}
        </Box>
      </div>
    </Page>
  );
}
