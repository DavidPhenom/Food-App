import React, { useState } from 'react';
import { useStore, A, chefOf, chefBookings } from '../store';
import * as C from '../engine/contract';
import { ALLERGENS } from '../data/seed';
import { Page, Pill, Chip, Toggle, Seg, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, Stars, Ic, Avatar, useNav, toast, naira, NotificationsScreen, HelpScreen, PayoutsScreen, DocumentsScreen } from '../core/ui';
import { fmtDate, fmtTime, ago, clock, countdown, isoDay, addDays } from '../core/format';
import { RuleChips, Clauses, LedgerView, statusPill, when } from './hirekit';

const FD = "'Bricolage Grotesque',system-ui,sans-serif";
const arrivalCode = b => String(parseInt(b.hash.slice(0, 5), 16) % 9000 + 1000);
const me = s => chefOf(s, 'amaka');
const bookingOf = (s, nav) => s.bookings.find(b => b.id === nav.params.booking) || chefBookings(s)[0];
const OPEN = ['requested', 'countered'];
const JOB = ['accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering', 'delivered', 'disputed'];
const Text = ({ value, onChange, rows = 3, placeholder, label }) => <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={rows} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label} /></div>;
const Stat = ({ v, l, c }) => <div className="card grow" style={{ padding: '12px 10px' }}><div className="num" style={{ fontWeight: 800, fontSize: 20, color: c }}>{v}</div><div className="xs muted">{l}</div></div>;

/* ---------------- dashboard ---------------- */
function Dash() {
  const nav = useNav(), s = useStore(), chef = me(s), bs = chefBookings(s);
  const reqs = bs.filter(b => OPEN.includes(b.status)), jobs = bs.filter(b => JOB.includes(b.status));
  const BookingCard = ({ b, to }) => (
    <button type="button" className="card col" style={{ padding: 14, gap: 8, textAlign: 'left' }} onClick={() => nav.go(to, { booking: b.id })}>
      <div className="row between"><b>{b.alias}</b>{statusPill(b)}</div>
      <div className="xs muted">{b.mode === 'online' ? 'Online, delivered' : 'On-site'} · {when(b)} · {b.area}</div>
      <RuleChips rules={{ ...b.rules, privacy: {}, goals: [] }} />
      <div className="row between sm"><span className="muted">{b.menu.dishes.slice(0, 2).join(', ') || 'Menu in chat'}</span><b className="num">{naira(b.price.chefFee)}</b></div>
    </button>
  );
  return (
    <Page title={`Hello, ${chef.name.replace('Chef ', '').split(' ')[0]}`} sub="Your chef desk" right={<button type="button" className="iconbtn" aria-label="Notifications" onClick={() => nav.go('cnotifs')}><Ic n="bell" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row" style={{ padding: 14, gap: 12 }}>
          <div className="grow"><b>{s.chefAcct.accepting ? 'Accepting bookings' : 'Paused'}</b><div className="xs muted">{s.chefAcct.accepting ? 'Customers can send you requests.' : 'You will not get new requests.'}</div></div>
          <Toggle on={s.chefAcct.accepting} set={v => { A.setChefAccepting(v); toast(v ? 'You are accepting bookings' : 'Requests paused'); }} label="Accepting bookings" />
        </div>
        <div className="row" style={{ gap: 8 }}><Stat v={reqs.length} l="New requests" c={reqs.length ? 'var(--spice)' : undefined} /><Stat v={jobs.length} l="Active jobs" /><Stat v={naira(s.chefAcct.balance)} l="Balance" c="var(--ok)" /></div>
        <Section title="Requests" style={{ margin: '6px 0 0' }}>{null}</Section>
        {!reqs.length && <Empty icon="bell" title="No new requests" text="New bookings appear here with the customer's rules." />}
        {reqs.map(b => <BookingCard key={b.id} b={b} to="crequest" />)}
        <Section title="Upcoming and active" style={{ margin: '6px 0 0' }} action="All jobs" onAction={() => nav.reset('cjobs')}>{null}</Section>
        {!jobs.length && <div className="muted sm" style={{ textAlign: 'center', padding: 12 }}>No active jobs.</div>}
        {jobs.slice(0, 3).map(b => <BookingCard key={b.id} b={b} to="cjob" />)}
      </div>
    </Page>
  );
}

/* ---------------- request: read, tick every rule, accept / decline / counter ---------------- */
const DECLINE = ['I am not available that day', 'I cannot meet an allergen rule safely', 'Too far from my area', 'Menu is outside what I cook', 'Something else'];
function Request() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav), chef = me(s);
  const [acks, setAcks] = useState([]), [dec, setDec] = useState(false), [ctr, setCtr] = useState(false), [reason, setReason] = useState(DECLINE[0]), [fee, setFee] = useState('');
  if (!b) return <Page title="Request" back><Empty icon="contract" title="No request" /></Page>;
  const secs = C.buildClauses(b, chef), hard = secs.flatMap(x => x.items).filter(i => i.kind === 'hard'), soft = secs.find(x => x.n === '3').items;
  const open = OPEN.includes(b.status), all = hard.every(h => acks.includes(h.id));
  const toggle = id => setAcks(a => (a.includes(id) ? a.filter(x => x !== id) : [...a, id]));
  const accept = () => { const r = A.chefAccept(b.id, acks); if (r.error) return toast(r.error, 'error'); toast('Contract signed'); nav.replace('cjob', { booking: b.id }); };
  const counter = () => { const f = parseInt(String(fee).replace(/\D/g, ''), 10); if (!f || f < 1000) return toast('Enter a fee of at least ₦1,000', 'error'); if (f === b.price.chefFee) return toast('That is the same fee', 'error'); const r = A.chefCounter(b.id, f, acks); if (r.error) return toast(r.error, 'error'); setCtr(false); toast('Proposal sent'); nav.reset('cdash'); };
  const decline = () => { A.chefDecline(b.id, reason); setDec(false); toast('Declined. Customer refunded.'); nav.reset('cdash'); };
  const left = b.createdAt + C.RESPOND_HOURS * 36e5 - Date.now();
  const earn = b.price.chefFee + (b.mode === 'onsite' ? b.price.logistics : 0);
  return (
    <Page title={b.alias} sub={`${b.id} · ${b.mode === 'online' ? 'Online' : 'On-site'}`} back footer={open ? (
      <div className="col" style={{ gap: 8 }}>
        <button type="button" className="btn" disabled={!all} onClick={accept}><Ic n="key" s={19} />{all ? 'Sign and accept' : `Tick ${hard.length - acks.filter(a => hard.some(h => h.id === a)).length} more rule${hard.length - acks.length === 1 ? '' : 's'}`}</button>
        <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec" onClick={() => { setFee(String(b.price.chefFee)); setCtr(true); }}>Propose a fee</button><button type="button" className="btn danger" onClick={() => setDec(true)}>Decline</button></div>
      </div>) : null}>
      <div className="pad col" style={{ gap: 14 }}>
        {open ? <Banner kind="gold" icon="clock">Respond within <b>{countdown(left)}</b>. If you do not, the customer is refunded.</Banner> : <Banner kind={b.status === 'declined' || b.status === 'cancelled' ? 'danger' : 'ok'}>This request is {C.STATUS[b.status][0].toLowerCase()}. <button type="button" className="link" onClick={() => nav.replace('cjob', { booking: b.id })}>Open job</button></Banner>}
        <div className="card" style={{ padding: 16 }}>
          <div className="col sm" style={{ gap: 7 }}>
            <div className="row between"><span className="muted">When</span><b>{when(b)}</b></div>
            <div className="row between"><span className="muted">{b.mode === 'online' ? 'Portions' : 'Guests · hours'}</span><b>{b.mode === 'online' ? b.portions : `${b.guests} · ${b.hours}h`}</b></div>
            <div className="row between"><span className="muted">Area</span><b>{b.area}</b></div>
            <div className="row between" style={{ alignItems: 'flex-start' }}><span className="muted">Menu</span><b style={{ textAlign: 'right', maxWidth: 220 }}>{b.menu.dishes.join(', ') || 'Agree in chat'}</b></div>
            {b.menu.notes && <div className="row between" style={{ alignItems: 'flex-start' }}><span className="muted">Note</span><span style={{ textAlign: 'right', maxWidth: 230 }}>{b.menu.notes}</span></div>}
            <Divider />
            <div className="row between"><span className="muted">You earn</span><b className="num" style={{ fontSize: 17 }}>{naira(earn)}</b></div>
            {b.price.groceries > 0 && <div className="row between"><span className="muted">Groceries advance</span><span className="num">{naira(b.price.groceries)}</span></div>}
          </div>
        </div>

        <div className="card" style={{ padding: 16, boxShadow: 'inset 0 0 0 2px var(--danger)' }}>
          <div className="row" style={{ gap: 8 }}><Ic n="shield" c="var(--danger)" s={20} /><b style={{ fontSize: 16 }}>Must-follow rules ({hard.length})</b></div>
          <div className="sm muted" style={{ margin: '4px 0 12px' }}>{open ? 'The customer relies on these for their safety. Tick each one to confirm you can follow it.' : 'Signed by you.'}</div>
          <div className="col" style={{ gap: 8 }}>
            {hard.map(h => { const on = !open || acks.includes(h.id) || b.ack.includes(h.id); return (
              <button key={h.id} type="button" role="checkbox" aria-checked={on} disabled={!open} onClick={() => toggle(h.id)} className="row" style={{ gap: 10, textAlign: 'left', alignItems: 'flex-start', padding: '10px 12px', borderRadius: 14, background: on ? 'var(--ok-bg)' : 'var(--danger-bg)' }}>
                <div style={{ width: 22, height: 22, borderRadius: 7, flex: 'none', display: 'grid', placeItems: 'center', background: on ? 'var(--ok)' : 'var(--surface)', color: '#fff', marginTop: 1 }}>{on && <Ic n="check" s={14} w={3} />}</div>
                <span style={{ fontSize: 13.5, lineHeight: 1.4 }}><b className="num">{h.id}</b> {h.text}</span>
              </button>); })}
          </div>
          {open && <button type="button" className="link" style={{ marginTop: 12 }} onClick={() => setAcks(all ? [] : hard.map(h => h.id))}>{all ? 'Clear ticks' : 'I have read and can follow all of them'}</button>}
        </div>

        <div className="card" style={{ padding: 16 }}>
          <b style={{ fontFamily: FD, fontSize: 17 }}>Preferences</b>
          <div className="col sm muted" style={{ gap: 8, marginTop: 8 }}>{soft.map(i => <div key={i.id}>{i.text}</div>)}</div>
        </div>
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Privacy</b><div style={{ marginTop: 10 }}><RuleChips rules={{ ...b.rules, allergens: [], goals: [] }} /></div><div className="xs muted" style={{ marginTop: 8 }}>You see this customer only as "{b.alias}". {b.mode === 'onsite' ? 'The exact address is revealed on the day.' : 'You never see their address.'}</div></div>
        <List><ListRow icon="contract" title="Read the full contract" sub={`Fingerprint ${b.hash.slice(0, 10)}…`} onClick={() => nav.go('ccontract', { booking: b.id })} /></List>
      </div>
      {dec && <Sheet close={() => setDec(false)} tall label="Decline"><h2 className="d" style={{ marginBottom: 6 }}>Decline this request</h2><p className="muted sm" style={{ marginBottom: 10 }}>The customer is refunded in full.</p><div className="col" style={{ gap: 8 }}>{DECLINE.map(r => <Chip key={r} on={reason === r} onClick={() => setReason(r)} style={{ height: 'auto', minHeight: 40, padding: '10px 16px', whiteSpace: 'normal', textAlign: 'left' }}>{r}</Chip>)}</div><button type="button" className="btn danger" style={{ marginTop: 14 }} onClick={decline}>Decline request</button></Sheet>}
      {ctr && <Sheet close={() => setCtr(false)} label="Propose a fee"><h2 className="d" style={{ marginBottom: 6 }}>Propose a different fee</h2><p className="muted sm" style={{ marginBottom: 10 }}>Current fee {naira(b.price.chefFee)}. You must tick every must-follow rule first. The customer then accepts or declines.</p><Field label="Your fee (₦)"><TextInput inputMode="numeric" value={fee} onChange={e => setFee(e.target.value)} aria-label="Proposed fee" /></Field><button type="button" className="btn" style={{ marginTop: 14 }} onClick={counter}>Send proposal</button></Sheet>}
    </Page>
  );
}

/* ---------------- jobs list ---------------- */
function Jobs() {
  const nav = useNav(), s = useStore(), [tab, setTab] = useState('active');
  const all = chefBookings(s), act = all.filter(b => C.ACTIVE.includes(b.status)), past = all.filter(b => !C.ACTIVE.includes(b.status));
  const list = tab === 'active' ? act : past;
  return (
    <Page title="Jobs">
      <div className="pad col" style={{ gap: 12 }}>
        <Seg options={[{ v: 'active', label: `Active (${act.length})` }, { v: 'past', label: `Past (${past.length})` }]} value={tab} onChange={setTab} />
        {!list.length && <Empty icon="contract" title={tab === 'active' ? 'No active jobs' : 'No past jobs'} text="Accepted bookings appear here." />}
        {list.map(b => <button key={b.id} type="button" className="card col" style={{ padding: 14, gap: 8, textAlign: 'left' }} onClick={() => nav.go(OPEN.includes(b.status) ? 'crequest' : 'cjob', { booking: b.id })}>
          <div className="row between"><b>{b.alias}</b>{statusPill(b)}</div>
          <div className="xs muted">{b.id} · {b.mode === 'online' ? 'Online' : 'On-site'} · {when(b)}</div>
          <div className="row between sm"><span className="muted">{b.menu.dishes.slice(0, 2).join(', ') || 'Menu in chat'}</span><b className="num">{naira(b.price.chefFee)}</b></div>
        </button>)}
      </div>
    </Page>
  );
}

/* ---------------- job workflow ---------------- */
const TEMPLATE = [{ name: 'Chicken thighs', allergens: [] }, { name: 'Long-grain rice', allergens: [] }, { name: 'Tomatoes and peppers', allergens: [] }, { name: 'Onions and garlic', allergens: [] }];
function Job() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav), chef = me(s);
  const [list, setList] = useState(() => (b && b.ingredients.list.length ? b.ingredients.list : [])), [name, setName] = useState(''), [al, setAl] = useState([]), [pk, setPk] = useState(false);
  const [chat, setChat] = useState(false);
  if (!b) return <Page title="Job" back><Empty icon="contract" title="No job" /></Page>;
  const st = b.status, on = b.mode === 'online', checks = C.checklistFor(b), done = checks.filter(c => b.checks[c.id]).length;
  const res = C.checkIngredients(list, b.rules), packaged = (st === 'cooking' ? b.ingredients.list : list).filter(i => i.packaged).length;
  const add = () => { const v = name.trim(); if (!v) return; setList([...list, { name: v, allergens: al, packaged: pk }]); setName(''); setAl([]); setPk(false); };
  const submit = () => { const r = A.submitIngredients(b.id, list); if (r.error) return toast(r.error, 'error'); toast('Sent for approval'); };
  const run = r => { if (r && r.error) toast(r.error, 'error'); else if (r) toast('Done'); };
  const auto = (b.tDelivered || 0) + C.AUTO_RELEASE_HOURS * 36e5;
  return (
    <Page title={b.alias} sub={`${b.id} · ${on ? 'Online' : 'On-site'} · ${when(b)}`} back={() => nav.reset('cjobs')} right={<button type="button" className="iconbtn" aria-label="Chat with customer" onClick={() => setChat(true)}><Ic n="msg" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}><div className="row between">{statusPill(b)}<b className="num">{naira(b.price.chefFee)}</b></div><div className="sm muted" style={{ margin: '10px 0' }}>{b.menu.dishes.join(', ') || 'Menu in chat'}</div><RuleChips rules={b.rules} /></div>

        {OPEN.includes(st) && <Banner kind="gold" icon="clock">{st === 'countered' ? 'Waiting for the customer to accept your fee.' : 'You have not responded yet.'} <button type="button" className="link" onClick={() => nav.replace('crequest', { booking: b.id })}>Open request</button></Banner>}

        {st === 'accepted' && <>
          {b.ingredients.note && <Banner kind="warn">Customer asked for changes: "{b.ingredients.note}"</Banner>}
          <div className="card" style={{ padding: 16 }}>
            <b style={{ fontFamily: FD, fontSize: 17 }}>Ingredient list</b>
            <div className="sm muted" style={{ margin: '4px 0 12px' }}>List everything, including oils, stock cubes and spice mixes. Tick any allergen each one contains. We also scan names for hidden allergens.</div>
            {!list.length && <button type="button" className="btn sec sm" style={{ marginBottom: 12 }} onClick={() => setList(TEMPLATE)}>Start from a basic list</button>}
            {list.map((i, k) => <div key={k} className="row" style={{ gap: 8, padding: '8px 0', borderTop: k ? '1px solid var(--line)' : 0 }}>
              <div className="grow"><b className="sm">{i.name}</b>{i.packaged && <Pill style={{ marginLeft: 6 }} icon="tag">Packaged</Pill>}<div className="xs" style={{ color: i.allergens.length ? 'var(--spice)' : 'var(--ink3)' }}>{i.allergens.length ? 'Contains ' + i.allergens.join(', ').toLowerCase() : 'No declared allergens'}</div></div>
              <button type="button" className="iconbtn" aria-label={`Remove ${i.name}`} onClick={() => setList(list.filter((_, j) => j !== k))}><Ic n="trash" s={16} /></button></div>)}
            <Divider style={{ margin: '10px 0' }} />
            <Field label="Add an ingredient"><TextInput value={name} onChange={e => setName(e.target.value)} placeholder="Seasoning cube (brand)" onKeyDown={e => e.key === 'Enter' && add()} aria-label="Ingredient name" /></Field>
            <div className="xs muted" style={{ margin: '10px 0 6px', fontWeight: 600 }}>Contains</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{ALLERGENS.map(a => <Chip key={a} warn on={al.includes(a)} onClick={() => setAl(al.includes(a) ? al.filter(x => x !== a) : [...al, a])} style={{ height: 34, fontSize: 13, padding: '0 12px' }}>{a}</Chip>)}</div>
            <div className="row between" style={{ padding: '12px 0 4px' }}><span className="sm">Packaged (has a label)</span><Toggle on={pk} set={setPk} label="Packaged" /></div>
            <button type="button" className="btn sec" style={{ marginTop: 8 }} onClick={add} disabled={!name.trim()}><Ic n="plus" s={18} />Add to list</button>
          </div>
          {res.conflicts.map((c, i) => <Banner key={i} kind="danger">{c.text}</Banner>)}
          {res.warnings.map((w, i) => <Banner key={i} kind="warn">{w.text}</Banner>)}
          <button type="button" className="btn" disabled={!list.length || res.conflicts.length > 0} onClick={submit}>Send for customer approval</button>
        </>}

        {st === 'ing_sub' && <div className="card" style={{ padding: 16 }}><Banner kind="gold" icon="clock">Waiting for the customer to approve {b.ingredients.list.length} ingredients.</Banner><div className="col" style={{ marginTop: 10 }}>{b.ingredients.list.map((i, k) => <div key={k} className="row between sm" style={{ padding: '6px 0' }}><span>{i.name}</span><span className="xs muted">{i.allergens.length ? i.allergens.join(', ') : 'none'}</span></div>)}</div></div>}

        {st === 'ing_ok' && <>
          <Banner kind="ok" icon="check">Approved. {b.price.groceries ? `${naira(b.price.groceries)} for groceries was released to you. ` : ''}Buy only what is on the list, with no substitutions.</Banner>
          {!on && b.rules.privacy.idCheck && <div className="card" style={{ padding: 14, background: 'var(--info-bg)', boxShadow: 'none' }}><b>On arrival</b><div className="sm muted" style={{ margin: '4px 0 8px' }}>Show your FoodVerse ID and say this code before the customer opens the door.</div><div className="num" style={{ fontWeight: 800, fontSize: 30, letterSpacing: 6 }}>{arrivalCode(b)}</div></div>}
          <button type="button" className="btn" onClick={() => run(A.startCooking(b.id))}><Ic n="flame" s={19} />Start cooking</button>
        </>}

        {st === 'cooking' && <>
          <div className="card" style={{ padding: 16 }}>
            <div className="row between"><b style={{ fontFamily: FD, fontSize: 17 }}>Safety checklist</b><span className="num sm">{done}/{checks.length}</span></div>
            <Progress v={done / checks.length} style={{ margin: '10px 0' }} />
            {checks.map(c => <button key={c.id} type="button" role="checkbox" aria-checked={!!b.checks[c.id]} onClick={() => A.toggleCheck(b.id, c.id)} className="row" style={{ gap: 10, padding: '9px 0', width: '100%', textAlign: 'left' }}>
              <div style={{ width: 24, height: 24, borderRadius: 8, flex: 'none', display: 'grid', placeItems: 'center', background: b.checks[c.id] ? 'var(--ok)' : 'var(--surface2)', color: '#fff' }}>{b.checks[c.id] && <Ic n="check" s={15} w={3} />}</div>
              <span className="sm grow">{c.label}</span>{c.hard && <Pill kind="danger">Must</Pill>}</button>)}
          </div>
          {b.rules.ingredients.labels && <div className="card row" style={{ padding: 14, gap: 12 }}><div className="ico-tile"><Ic n="camera" s={19} /></div><div className="grow"><b>Label photos</b><div className="xs muted">{b.labels} of {Math.max(1, packaged)} required</div></div><button type="button" className="btn sm" onClick={() => { A.uploadLabel(b.id); toast('Photo added to the contract'); }}>Add photo</button></div>}
          {on ? <button type="button" className="btn" onClick={() => run(A.dispatch(b.id))}><Ic n="bike" s={19} />Seal and hand to courier</button> : <button type="button" className="btn" onClick={() => run(A.finishOnsite(b.id))}><Ic n="check" s={19} />Finish service</button>}
          <div className="xs muted" style={{ textAlign: 'center' }}>Every tick is written to the contract log with a timestamp.</div>
        </>}

        {st === 'delivering' && <Banner kind="ok" icon="bike">Handed to a courier. The customer confirms on arrival and payment is released.</Banner>}
        {st === 'delivered' && <Banner kind="gold" icon="clock">Waiting for the customer to confirm. Payment releases automatically in {countdown(auto - Date.now())}.</Banner>}
        {st === 'completed' && <><Banner kind="ok" icon="wallet">Completed. {naira(b.escrow.chefPaid)} paid to your balance.</Banner>{b.review && <div className="card" style={{ padding: 14 }}><div className="row between"><b>Customer review</b><Stars v={b.review.stars} /></div><p className="sm muted" style={{ marginTop: 6 }}>{b.review.text}</p></div>}</>}
        {st === 'disputed' && <Banner kind="danger" icon="shield">The customer reported "{b.dispute?.reason}". Funds are frozen while FoodVerse reviews the contract log and photos. Reply in chat with anything helpful.</Banner>}
        {['declined', 'cancelled', 'expired'].includes(st) && <Banner kind="danger">{C.STATUS[st][0]}.{b.escrow.chefPaid ? ` You keep ${naira(b.escrow.chefPaid)} under the cancellation terms.` : ''}</Banner>}

        <List>
          <ListRow icon="contract" title="Contract and log" sub={`Fingerprint ${b.hash.slice(0, 10)}…`} onClick={() => nav.go('ccontract', { booking: b.id })} />
          <ListRow icon="msg" title="Chat with customer" onClick={() => setChat(true)} />
        </List>
      </div>
      {chat && <ChatSheet thread={`booking:${b.id}`} me="chef" title={b.alias} sub={`Contract ${b.id}`} onClose={() => setChat(false)} quick={['On my way', 'Ingredient list sent', 'Labels are attached']} />}
    </Page>
  );
}

function ChefContract() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav), [tab, setTab] = useState('terms');
  if (!b) return <Page title="Contract" back><Empty icon="contract" title="No contract" /></Page>;
  return (
    <Page title="Contract" sub={`${b.id} · ${b.alias}`} back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}><b>Fingerprint</b><div className="num sm muted" style={{ wordBreak: 'break-all', marginTop: 6 }}>{b.hash}</div></div>
        <Seg options={[{ v: 'terms', label: 'Terms' }, { v: 'ledger', label: 'Log' }]} value={tab} onChange={setTab} />
        {tab === 'terms' ? <Clauses b={b} chef={me(s)} /> : <LedgerView b={b} />}
      </div>
    </Page>
  );
}

/* ---------------- earnings ---------------- */
function Earn() {
  const nav = useNav(), s = useStore(), bs = chefBookings(s);
  const paid = bs.filter(b => b.escrow.chefPaid > 0 || b.status === 'completed');
  const held = bs.filter(b => C.ACTIVE.includes(b.status)).reduce((t, b) => t + b.price.chefFee, 0);
  const week = paid.filter(b => (b.tDone || b.createdAt) > Date.now() - 7 * 864e5).reduce((t, b) => t + b.escrow.chefPaid, 0);
  return (
    <Page title="Earnings">
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 18 }}>
          <div className="muted sm">Available balance</div><div className="d num" style={{ fontSize: 38, fontWeight: 800 }}>{naira(s.chefAcct.balance)}</div>
          <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => nav.go('cpayouts')}><Ic n="bank" s={19} />Withdraw</button>
        </div>
        <div className="row" style={{ gap: 8 }}><Stat v={naira(held)} l="Coming from active jobs" /><Stat v={naira(week)} l="Paid this week" c="var(--ok)" /></div>
        <Section title="Paid jobs" style={{ margin: '6px 0 0' }}>{null}</Section>
        {!paid.length && <div className="muted sm" style={{ textAlign: 'center', padding: 12 }}>Completed jobs show here.</div>}
        <List>{paid.map(b => <ListRow key={b.id} icon="check" tint={{ bg: 'var(--ok-bg)', fg: 'var(--ok)' }} title={`${b.alias} · ${b.id}`} sub={`${when(b)}`} right={<b className="num">{naira(b.escrow.chefPaid)}</b>} chevron={false} onClick={() => nav.go('cjob', { booking: b.id })} />)}</List>
        <div className="xs muted" style={{ textAlign: 'center' }}>Fee 8% is added on top for the customer, so you keep your full chef fee. Groceries are advanced when ingredients are approved.</div>
      </div>
    </Page>
  );
}

/* ---------------- profile ---------------- */
function Profile() {
  const nav = useNav(), s = useStore(), chef = me(s), [ed, setEd] = useState(false), [ki, setKi] = useState(false), [out, setOut] = useState(false);
  const [tag, setTag] = useState(chef.tagline), [bio, setBio] = useState(chef.bio), [pp, setPp] = useState(String(chef.rate.portion)), [ph, setPh] = useState(String(chef.rate.hour));
  const save = () => { const a = parseInt(pp, 10), h = parseInt(ph, 10); if (!tag.trim() || !bio.trim()) return toast('Fill in your tagline and bio', 'error'); if (!(a >= 500) || !(h >= 1000)) return toast('Enter valid rates', 'error'); A.chefProfile({ tagline: tag.trim(), bio: bio.trim(), rate: { ...chef.rate, portion: a, hour: h } }); setEd(false); toast('Profile updated'); };
  const hasF = a => chef.kitchen.freeFrom.includes(a);
  const toggleF = a => { const free = hasF(a) ? chef.kitchen.freeFrom.filter(x => x !== a) : [...chef.kitchen.freeFrom, a]; A.chefKitchen({ freeFrom: free, handles: ALLERGENS.filter(x => !free.includes(x) && (chef.kitchen.handles.includes(x) || x === a)) }); };
  return (
    <Page title="Profile">
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row" style={{ padding: 16, gap: 14 }}><Avatar init={chef.init} hue={chef.hue} s={60} /><div className="grow"><b style={{ fontSize: 17 }}>{chef.name}</b><div className="xs muted">{chef.tagline}</div><div className="row xs" style={{ gap: 6, marginTop: 4 }}><Stars v={chef.rating} s={12} />{chef.rating} · {chef.jobs} jobs</div></div></div>
        <List>
          <ListRow icon="pencil" title="Edit profile and rates" onClick={() => setEd(true)} />
          <ListRow icon="leaf" title="Kitchen allergen declaration" sub={chef.kitchen.freeFrom.length ? `Free from ${chef.kitchen.freeFrom.join(', ').toLowerCase()}` : 'No free-from claims'} onClick={() => setKi(true)} />
          <ListRow icon="cal" title="Availability" onClick={() => nav.go('cavail')} />
          <ListRow icon="star" title="Reviews" onClick={() => nav.go('creviews')} />
        </List>
        <List>
          <ListRow icon="bank" title="Payouts" onClick={() => nav.go('cpayouts')} />
          <ListRow icon="file" title="Documents" sub="ID, certificates, inspection" onClick={() => nav.go('cdocs')} />
          <ListRow icon="bell" title="Notifications" onClick={() => nav.go('cnotifs')} />
          <ListRow icon="help" title="Help and support" onClick={() => nav.go('chelp')} />
        </List>
        <List><ListRow icon="out" title="Sign out" danger onClick={() => setOut(true)} chevron={false} /></List>
      </div>
      {ed && <Sheet close={() => setEd(false)} tall label="Edit profile"><h2 className="d" style={{ marginBottom: 10 }}>Edit profile</h2><div className="col" style={{ gap: 12 }}><Field label="Tagline"><TextInput value={tag} onChange={e => setTag(e.target.value)} aria-label="Tagline" /></Field><Field label="About you"><Text value={bio} onChange={setBio} rows={4} label="About you" /></Field><div className="row" style={{ gap: 10 }}><div className="grow"><Field label="Per portion (₦)"><TextInput inputMode="numeric" value={pp} onChange={e => setPp(e.target.value.replace(/\D/g, ''))} aria-label="Portion rate" /></Field></div><div className="grow"><Field label="Per hour (₦)"><TextInput inputMode="numeric" value={ph} onChange={e => setPh(e.target.value.replace(/\D/g, ''))} aria-label="Hourly rate" /></Field></div></div></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={save}>Save</button></Sheet>}
      {ki && <Sheet close={() => setKi(false)} label="Kitchen declaration"><h2 className="d" style={{ marginBottom: 6 }}>Kitchen declaration</h2><p className="muted sm" style={{ marginBottom: 12 }}>Mark only allergens that never enter your kitchen. Customers rely on this, and FoodVerse inspects it.</p><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{ALLERGENS.map(a => <Chip key={a} on={hasF(a)} onClick={() => toggleF(a)}>{a}-free</Chip>)}</div><button type="button" className="btn" style={{ marginTop: 16 }} onClick={() => setKi(false)}>Done</button></Sheet>}
      {out && <Confirm title="Sign out?" text="You can sign back in any time." confirm="Sign out" onConfirm={() => A.logout()} onClose={() => setOut(false)} />}
    </Page>
  );
}

/* ---------------- availability ---------------- */
const WK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function Avail() {
  const s = useStore(), bs = chefBookings(s).filter(b => JOB.includes(b.status));
  const booked = new Set(bs.map(b => b.date)), days = Array.from({ length: 28 }, (_, i) => addDays(i));
  return (
    <Page title="Availability" back sub="Your weekly pattern and days off">
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Weekly days</b><div className="row" style={{ gap: 6, margin: '12px 0 4px' }}>{[1, 2, 3, 4, 5, 6, 0].map(d => <button key={d} type="button" aria-pressed={s.chefAcct.days.includes(d)} aria-label={`${WK[d]} ${s.chefAcct.days.includes(d) ? 'on' : 'off'}`} onClick={() => A.chefDay(d)} style={{ flex: 1, padding: '10px 0', borderRadius: 11, fontWeight: 700, fontSize: 12.5, background: s.chefAcct.days.includes(d) ? 'var(--btn)' : 'var(--surface2)', color: s.chefAcct.days.includes(d) ? 'var(--btn-ink)' : 'var(--ink3)' }}>{WK[d]}</button>)}</div></div>
        <div className="card" style={{ padding: 16 }}>
          <b style={{ fontFamily: FD, fontSize: 17 }}>Next 4 weeks</b><div className="xs muted" style={{ margin: '2px 0 12px' }}>Tap a day to block it. Days with a booking cannot be blocked.</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 6 }}>
            {WK.map(w => <div key={w} className="xs faint" style={{ textAlign: 'center' }}>{w[0]}</div>)}
            {Array.from({ length: days[0].getDay() }, (_, i) => <i key={'p' + i} />)}
            {days.map(d => { const iso = isoDay(d), off = !s.chefAcct.days.includes(d.getDay()), bl = s.chefAcct.blocked.includes(iso), bk = booked.has(iso);
              return <button key={iso} type="button" disabled={bk || off} aria-label={`${iso} ${bk ? 'booked' : bl ? 'blocked' : off ? 'weekly day off' : 'available'}`} aria-pressed={bl} onClick={() => A.chefBlock(iso)} style={{ height: 40, borderRadius: 10, fontWeight: 600, fontSize: 13, background: bk ? 'var(--leaf)' : bl ? 'var(--danger-bg)' : 'var(--surface2)', color: bk ? 'var(--leaf-ink)' : bl ? 'var(--danger)' : off ? 'var(--ink3)' : 'var(--ink)', opacity: off ? .45 : 1 }}>{d.getDate()}</button>; })}
          </div>
          <div className="row xs muted" style={{ gap: 14, marginTop: 12 }}><span><Ic n="check" s={11} /> Booked</span><span style={{ color: 'var(--danger)' }}>Blocked</span></div>
        </div>
      </div>
    </Page>
  );
}

function Reviews() {
  const s = useStore(), chef = me(s), mine = chefBookings(s).filter(b => b.review);
  const rows = [...mine.map(b => ({ n: b.alias, s: b.review.stars, t: b.review.text })), ...chef.reviews];
  const avg = rows.length ? rows.reduce((t, r) => t + r.s, 0) / rows.length : 0;
  return (
    <Page title="Reviews" back>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="card row" style={{ padding: 16, gap: 16 }}><div className="d num" style={{ fontSize: 40, fontWeight: 800 }}>{avg.toFixed(1)}</div><div><Stars v={avg} s={16} /><div className="xs muted" style={{ marginTop: 4 }}>{rows.length} reviews</div></div></div>
        {rows.map((r, i) => <div key={i} className="card" style={{ padding: 14 }}><div className="row between"><b>{r.n}</b><Stars v={r.s} s={13} /></div><p className="sm muted" style={{ marginTop: 6, lineHeight: 1.45 }}>{r.t || 'No comment.'}</p></div>)}
      </div>
    </Page>
  );
}

export const CHEF = {
  root: 'cdash',
  tabs: [
    { id: 'requests', label: 'Requests', ic: 'bell', to: 'cdash', roots: ['cdash'] },
    { id: 'jobs', label: 'Jobs', ic: 'contract', to: 'cjobs', roots: ['cjobs'] },
    { id: 'earnings', label: 'Earnings', ic: 'wallet', to: 'cearn', roots: ['cearn'] },
    { id: 'profile', label: 'Profile', ic: 'user', to: 'cprofile', roots: ['cprofile'] },
  ],
  badges: s => ({ requests: chefBookings(s).filter(b => OPEN.includes(b.status)).length || null }),
  screens: {
    cdash: Dash, crequest: Request, cjobs: Jobs, cjob: Job, ccontract: ChefContract, cearn: Earn, cprofile: Profile, cavail: Avail, creviews: Reviews,
    notifications: () => <NotificationsScreen role="chef" />, cnotifs: () => <NotificationsScreen role="chef" />, chelp: () => <HelpScreen role="chef" />, help: () => <HelpScreen role="chef" />,
    cpayouts: () => <PayoutsScreen role="chef" />, cdocs: () => <DocumentsScreen role="chef" />,
  },
  menu: [
    ['cdash', 'Dashboard'], ['crequest', 'Request and rules', s => ({ booking: (chefBookings(s).find(b => OPEN.includes(b.status)) || chefBookings(s)[0] || {}).id })],
    ['cjobs', 'Jobs'], ['cjob', 'Job workflow', s => ({ booking: (chefBookings(s).find(b => b.status === 'accepted') || chefBookings(s)[0] || {}).id })],
    ['ccontract', 'Contract and log', s => ({ booking: (chefBookings(s)[0] || {}).id })], ['cearn', 'Earnings'], ['cprofile', 'Profile'], ['cavail', 'Availability'], ['creviews', 'Reviews'], ['cpayouts', 'Payouts'], ['cdocs', 'Documents'], ['cnotifs', 'Notifications'], ['chelp', 'Help'],
  ],
};
export const CHEF_NOTES = {
  cdash: ['Requests show the customer only by alias.', 'The accepting switch pauses new requests without cancelling jobs.'],
  crequest: ['The chef must <b>tick every MUST FOLLOW clause</b> before the Accept button works. Each tick is signed into the contract log.', 'Counter-offers keep the safety rules intact and only change the fee.', 'Privacy rules are shown so the chef knows what is expected.'],
  cjobs: ['Active and past jobs.'],
  cjob: ['The workflow follows the contract: ingredients, customer approval, cooking checklist, label photos, then seal and hand off.', 'Ingredient names are scanned for hidden allergens. A conflict <b>blocks submission</b>.', 'Dispatch is blocked until the checklist and label photos are complete.'],
  ccontract: ['Same contract and tamper-evident log the customer sees.'],
  cearn: ['Groceries are advanced on ingredient approval. The rest releases when the customer confirms, or after 24 hours.'],
  cprofile: ['The kitchen declaration drives the "safe fit" labels customers see.'],
  cavail: ['Weekly pattern plus one-off blocked days. Booked days are locked.'],
  creviews: ['Ratings from completed contracts.'],
};
