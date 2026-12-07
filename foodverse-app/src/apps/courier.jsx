import React, { useEffect, useRef, useState } from 'react';
import { useStore, A, courierJobs, courierEarnedWeek, restOf } from '../store';
import { Page, Pill, Chip, Toggle, Seg, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, SuccessMark, MapBg, routePoint, Ic, Avatar, useNav, toast, naira, NotificationsScreen, HelpScreen, PayoutsScreen, DocumentsScreen } from '../core/ui';
import { ago, clock } from '../core/format';

const FD = "'Bricolage Grotesque',system-ui,sans-serif";
const OFFER_SECS = 45;
const where = o => (o.kind === 'chef' ? o.pickupName || 'Chef kitchen' : (restOf(o.rest) || {}).name || 'Restaurant');
const pickupArea = o => (o.kind === 'chef' ? (o.pickup || '').split('·').pop().trim() : (restOf(o.rest) || {}).area || '');
const Stat = ({ v, l, c }) => <div className="card grow" style={{ padding: '12px 10px' }}><div className="num" style={{ fontWeight: 800, fontSize: 19, color: c }}>{v}</div><div className="xs muted">{l}</div></div>;
const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

/* ---------------- dashboard ---------------- */
function Offer({ o, birth, onAccept, onDecline }) {
  const left = Math.max(0, OFFER_SECS - Math.floor((Date.now() - birth) / 1000));
  return (
    <div className="card col" style={{ padding: 16, gap: 12 }}>
      <div className="row between"><div className="row" style={{ gap: 8 }}><Pill kind={o.kind === 'chef' ? 'leaf' : ''} icon={o.kind === 'chef' ? 'chef' : 'store'}>{o.kind === 'chef' ? 'Chef meal' : 'Restaurant'}</Pill>{o.allergy && <Pill kind="warn" icon="alert">Allergy order</Pill>}</div><span className="num sm" style={{ color: left < 10 ? 'var(--danger)' : 'var(--ink2)' }}>{left}s</span></div>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div className="col" style={{ alignItems: 'center', paddingTop: 4 }}><i style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--brand2)' }} /><i style={{ width: 2, height: 30, background: 'var(--line)' }} /><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--spice)' }} /></div>
        <div className="grow"><div><b>{where(o)}</b><div className="xs muted">{pickupArea(o)}</div></div><div style={{ marginTop: 10 }}><b>{o.dropArea}</b><div className="xs muted">{(o.dist || 0).toFixed(1)} km</div></div></div>
        <div style={{ textAlign: 'right' }}><div className="num" style={{ fontWeight: 800, fontSize: 22 }}>{naira(o.courierFee)}</div><div className="xs muted">you earn</div></div>
      </div>
      <Progress v={left / OFFER_SECS} h={5} />
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={onAccept}>Accept</button><button type="button" className="btn sec" style={{ width: 110 }} onClick={onDecline}>Decline</button></div>
    </div>
  );
}

function useOffers(s) {
  const births = useRef({});
  const jobs = s.courier.online && !s.courier.active ? courierJobs(s) : [];
  jobs.forEach(o => { if (!births.current[o.id]) births.current[o.id] = Date.now(); });
  useEffect(() => { jobs.forEach(o => { if (Date.now() - births.current[o.id] > OFFER_SECS * 1000) { A.declineJob(o.id); toast('An offer expired'); } }); });
  return { jobs, births: births.current };
}

function Dash() {
  const nav = useNav(), s = useStore(), c = s.courier, { jobs, births } = useOffers(s);
  const active = c.active && s.orders.find(o => o.id === c.active);
  const today = c.history.filter(h => h.live && h.ts >= startOfDay());
  const accept = o => { A.acceptJob(o.id); toast('Job accepted'); nav.go('kactive', { order: o.id }); };
  return (
    <Page title={`Hi, ${c.name.split(' ')[0]}`} sub={c.online ? 'You are online' : 'You are offline'} right={<button type="button" className="iconbtn" aria-label="Notifications" onClick={() => nav.go('knotifs')}><Ic n="bell" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row" style={{ padding: 14, gap: 12 }}>
          <div className="grow"><b>{c.online ? 'Online' : 'Offline'}</b><div className="xs muted">{c.online ? 'You receive delivery requests nearby.' : 'Go online to see requests.'}</div></div>
          <Toggle on={c.online} set={v => { A.setOnline(v); toast(v ? 'You are online' : 'You are offline'); }} label="Online" />
        </div>
        <div className="row" style={{ gap: 8 }}><Stat v={today.length} l="Today" /><Stat v={naira(today.reduce((t, h) => t + h.payout, 0))} l="Earned today" c="var(--ok)" /><Stat v={naira(c.balance)} l="Balance" /></div>
        {active && <button type="button" className="card row" style={{ padding: 16, gap: 12, textAlign: 'left', boxShadow: 'inset 0 0 0 2px var(--brand2)' }} onClick={() => nav.go('kactive', { order: active.id })}>
          <div className="ico-tile"><Ic n="bike" s={20} /></div><div className="grow"><b>Delivery in progress</b><div className="xs muted">{where(active)} to {active.dropArea}</div></div><Ic n="right" s={17} c="var(--ink3)" /></button>}
        {!active && !c.online && <Empty icon="bike" title="You are offline" text="Switch online to start receiving delivery requests." action="Go online" onAction={() => { A.setOnline(true); toast('You are online'); }} />}
        {!active && c.online && <>
          <Section title={`Requests nearby (${jobs.length})`} style={{ margin: '6px 0 0' }} action="See all" onAction={() => nav.go('kjobs')}>{null}</Section>
          {!jobs.length && <div className="card" style={{ padding: 22, textAlign: 'center' }}><Ic n="clock" s={28} c="var(--ink3)" /><div className="muted sm" style={{ marginTop: 8 }}>Waiting for the next request. Orders appear when a kitchen is almost ready.</div></div>}
          {jobs.slice(0, 2).map(o => <Offer key={o.id} o={o} birth={births[o.id]} onAccept={() => accept(o)} onDecline={() => { A.declineJob(o.id); toast('Declined'); }} />)}
        </>}
      </div>
    </Page>
  );
}

function Jobs() {
  const nav = useNav(), s = useStore(), jobs = courierJobs(s), busy = !!s.courier.active;
  return (
    <Page title="Nearby jobs" back sub="Closest first">
      <div className="pad col" style={{ gap: 12 }}>
        {busy && <Banner kind="gold">Finish your current delivery before taking another.</Banner>}
        {!s.courier.online && <Banner kind="warn">You are offline. Go online to accept jobs.</Banner>}
        {!jobs.length && <Empty icon="bike" title="No jobs right now" text="New requests appear here as kitchens finish cooking." />}
        {jobs.map(o => <div key={o.id} className="card col" style={{ padding: 14, gap: 8 }}>
          <div className="row between"><b>{where(o)}</b><b className="num">{naira(o.courierFee)}</b></div>
          <div className="sm muted">to {o.dropArea} · {(o.dist || 0).toFixed(1)} km · {o.items.reduce((t, i) => t + i.q, 0)} items</div>
          <div className="row" style={{ gap: 6 }}>{o.allergy && <Pill kind="warn" icon="alert">Allergy order</Pill>}<Pill>{o.status === 'ready' ? 'Ready now' : 'Preparing'}</Pill></div>
          <button type="button" className="btn sm" style={{ width: '100%' }} disabled={busy || !s.courier.online} onClick={() => { A.acceptJob(o.id); toast('Job accepted'); nav.replace('kactive', { order: o.id }); }}>Accept job</button>
        </div>)}
      </div>
    </Page>
  );
}

/* ---------------- active delivery ---------------- */
const STEPS = [['Head to pickup', 'Go to the kitchen. Be there when the food is ready.', "I've arrived at pickup"], ['Collect the order', 'Check the bag and seal against the receipt.', 'Picked up the order'], ['Deliver to the customer', 'Follow the route. Keep the bag upright.', "I've arrived"], ['Hand over', 'Ask the customer for their 4-digit code.', 'Complete delivery']];
const ISSUES = ['Customer not answering', 'Cannot find the address', 'Order is wrong or damaged', 'Kitchen is taking too long', 'Safety concern'];
function Active() {
  const nav = useNav(), s = useStore();
  const o = s.orders.find(x => x.id === (nav.params.order || s.courier.active));
  const [pin, setPin] = useState(''), [err, setErr] = useState(''), [chat, setChat] = useState(false), [iss, setIss] = useState(false);
  if (!o || !o.courier) return <Page title="Delivery" back><Empty icon="bike" title="No active delivery" text="Accept a request to start." action="See requests" onAction={() => nav.reset('kdash')} /></Page>;
  const step = Math.min(o.cstep ?? 0, 3), done = o.status === 'delivered';
  const t = [.12, .42, .72, .95][step], [x, y] = routePoint(done ? 1 : t);
  const waiting = step === 1 && o.status !== 'ready';
  const next = () => { const r = A.courierStep(o.id); if (r && r.error) toast(r.error, 'error'); };
  const finish = () => { if (pin.length < 4) { setErr('Enter the 4-digit code.'); return; } const r = A.completeDelivery(o.id, pin); if (r.error) { setErr(r.error); return; } nav.replace('kdone', { order: o.id }); };
  return (
    <Page title={null} flush back={null} footer={null}>
      <div style={{ height: 250, position: 'relative' }}>
        <MapBg h={250}>
          <div style={{ position: 'absolute', left: `${(x / 390) * 100}%`, top: `${(y / 400) * 100}%`, transform: 'translate(-50%,-50%)', width: 34, height: 34, borderRadius: 17, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center', boxShadow: 'var(--e2)', transition: 'all .8s' }}><Ic n="bike" s={18} /></div>
        </MapBg>
        <button type="button" className="iconbtn glass" style={{ position: 'absolute', top: 52, left: 20 }} aria-label="Back to requests" onClick={() => nav.reset('kdash')}><Ic n="back" /></button>
      </div>
      <div className="pad col" style={{ gap: 14, marginTop: -20, position: 'relative' }}>
        <div className="card" style={{ padding: 16, boxShadow: 'var(--e2)' }}>
          <div className="row between"><span className="xs muted">Step {step + 1} of 4</span><span className="num xs muted">#{o.id}</span></div>
          <h2 className="d" style={{ margin: '4px 0' }}>{STEPS[step][0]}</h2>
          <p className="sm muted">{STEPS[step][1]}</p>
          <Progress v={(step + 1) / 4} style={{ margin: '12px 0' }} />
          {step < 2 && <div className="row" style={{ gap: 10 }}><Ic n="store" s={20} c="var(--brand2)" /><div className="grow"><b>{where(o)}</b><div className="xs muted">{o.pickup || (restOf(o.rest) || {}).addr}</div></div></div>}
          {step >= 2 && <div className="row" style={{ gap: 10 }}><Ic n="pin" s={20} c="var(--spice)" /><div className="grow"><b>{o.dropArea}</b><div className="xs muted">{o.drop}</div></div></div>}
        </div>
        {o.allergy && <Banner kind="warn" icon="alert">Allergy order ({o.allergy}). Keep the bag sealed and away from other food.</Banner>}
        {o.kind === 'chef' && <Banner kind="info" icon="shield">Sealed allergy-safe meal from a contracted chef. Do not open or swap the seal.</Banner>}
        {waiting && <Banner kind="gold" icon="clock">The kitchen has not marked this order ready yet. You can pick up once it is.</Banner>}
        {step === 3 ? <div className="card" style={{ padding: 16 }}>
          <Field label="Customer's delivery code" error={err}><TextInput inputMode="numeric" maxLength={4} value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setErr(''); }} placeholder="0000" aria-label="Delivery code" style={{ letterSpacing: 8, fontWeight: 800, fontSize: 22 }} /></Field>
          <button type="button" className="btn" style={{ marginTop: 12 }} onClick={finish}>Complete delivery</button>
        </div> : <button type="button" className="btn" disabled={waiting} onClick={next}>{STEPS[step][2]}<Ic n="next" s={19} /></button>}
        <div className="card" style={{ padding: 14 }}>
          <b>{o.cust}</b><div className="xs muted" style={{ margin: '2px 0 8px' }}>{o.items.map(i => `${i.q}× ${i.name}`).join(', ')}</div>
          <div className="row between sm"><span className="muted">Payment</span><b>{o.pay}</b></div>
          <div className="row between sm"><span className="muted">You earn</span><b className="num">{naira(o.courierFee)}</b></div>
        </div>
        <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec" onClick={() => setChat(true)}><Ic n="msg" s={18} />Message</button><button type="button" className="btn sec" onClick={() => setIss(true)}><Ic n="flag" s={18} />Report issue</button></div>
      </div>
      {chat && <ChatSheet thread={`order:${o.id}`} me="courier" title={o.cust} sub={`Order ${o.id}`} onClose={() => setChat(false)} quick={['I have arrived', 'I am outside', 'Please come to the gate']} />}
      {iss && <Sheet close={() => setIss(false)} tall label="Report an issue"><h2 className="d" style={{ marginBottom: 10 }}>Report an issue</h2><div className="col" style={{ gap: 8 }}>{ISSUES.map(i => <button key={i} type="button" className="card row between" style={{ padding: '13px 14px', textAlign: 'left' }} onClick={() => { A.courierIssue(o.id, i); setIss(false); toast('Reported. Support will contact you.'); }}><span>{i}</span><Ic n="right" s={16} c="var(--ink3)" /></button>)}</div></Sheet>}
    </Page>
  );
}

function Done() {
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === nav.params.order);
  return (
    <Page title={null} footer={<button type="button" className="btn" onClick={() => nav.reset('kdash')}>Next delivery</button>}>
      <div className="pad col" style={{ alignItems: 'center', textAlign: 'center', gap: 12, paddingTop: 70 }}>
        <SuccessMark />
        <h1 className="d" style={{ fontSize: 28 }}>Delivered</h1>
        {o && <><div className="num" style={{ fontWeight: 800, fontSize: 40, color: 'var(--ok)' }}>+{naira(o.courierFee)}</div><div className="muted sm">Order #{o.id} · {o.dropArea}</div></>}
        <div className="card row between" style={{ padding: 14, width: '100%' }}><span className="muted">New balance</span><b className="num">{naira(s.courier.balance)}</b></div>
        <button type="button" className="link" onClick={() => nav.reset('kearn')}>View earnings</button>
      </div>
    </Page>
  );
}

/* ---------------- earnings ---------------- */
const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function Earn() {
  const nav = useNav(), s = useStore(), c = s.courier, week = courierEarnedWeek(s);
  const live = c.history.filter(h => h.live), todayLive = live.filter(h => h.ts >= startOfDay()).reduce((t, h) => t + h.payout, 0);
  const W = [.12, .15, .1, .18, .14, .19, .12], rest = Math.max(0, week - todayLive);
  const bars = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return { l: DAYN[d.getDay()], v: i === 6 ? todayLive : Math.round(rest * W[i] / (1 - W[6]) / 100) * 100 }; });
  const max = Math.max(...bars.map(b => b.v), 1);
  return (
    <Page title="Earnings">
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 18 }}>
          <div className="muted sm">This week</div><div className="d num" style={{ fontSize: 38, fontWeight: 800 }}>{naira(week)}</div>
          <div className="xs muted">{c.base.deliveries + live.length} deliveries</div>
          <svg viewBox="0 0 300 120" style={{ width: '100%', marginTop: 12 }} role="img" aria-label="Daily earnings, last 7 days">
            {bars.map((b, i) => { const h = Math.max(3, (b.v / max) * 82); return <g key={i}><rect x={i * 43 + 8} y={96 - h} width={28} height={h} rx={7} fill={i === 6 ? 'var(--brand2)' : 'var(--surface2)'} /><text x={i * 43 + 22} y={113} textAnchor="middle" fontSize="10.5" fill="var(--ink3)">{b.l}</text></g>; })}
          </svg>
        </div>
        <div className="card row" style={{ padding: 16, gap: 12 }}><div className="grow"><div className="muted sm">Available</div><div className="num" style={{ fontWeight: 800, fontSize: 24 }}>{naira(c.balance)}</div></div><button type="button" className="btn sm" onClick={() => nav.go('kpayouts')}><Ic n="bank" s={17} />Withdraw</button></div>
        <Section title="Recent" style={{ margin: '6px 0 0' }} action="History" onAction={() => nav.go('khistory')}>{null}</Section>
        <List>{c.history.slice(0, 4).map(h => <ListRow key={h.id} icon="check" tint={{ bg: 'var(--ok-bg)', fg: 'var(--ok)' }} title={h.rest} sub={`${h.id} · ${ago(h.ts)}`} right={<b className="num">{naira(h.payout)}</b>} chevron={false} />)}</List>
      </div>
    </Page>
  );
}

function History() {
  const s = useStore(), h = s.courier.history;
  return (
    <Page title="Delivery history" back sub={`${h.length} deliveries`}>
      <div className="pad col" style={{ gap: 12 }}>
        {!h.length && <Empty icon="receipt" title="No deliveries yet" />}
        <List>{h.map(x => <ListRow key={x.id} icon="bike" title={x.rest} sub={`${x.id} · ${clock(x.ts)} · ${ago(x.ts)}`} right={<b className="num">{naira(x.payout)}</b>} chevron={false} />)}</List>
      </div>
    </Page>
  );
}

/* ---------------- profile & vehicle ---------------- */
function Profile() {
  const nav = useNav(), s = useStore(), c = s.courier, [out, setOut] = useState(false);
  return (
    <Page title="Profile">
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row" style={{ padding: 16, gap: 14 }}><Avatar init="CA" hue={210} s={58} /><div className="grow"><b style={{ fontSize: 17 }}>{c.name}</b><div className="xs muted">{c.vehicle.type} · {c.vehicle.plate}</div></div><Pill kind={c.online ? 'ok' : ''}>{c.online ? 'Online' : 'Offline'}</Pill></div>
        <List>
          <ListRow icon="bike" title="Vehicle" sub={`${c.vehicle.type} · ${c.vehicle.plate}`} onClick={() => nav.go('kvehicle')} />
          <ListRow icon="file" title="Documents" sub={c.docs.some(d => d.status !== 'verified') ? 'Action needed' : 'All verified'} onClick={() => nav.go('kdocs')} />
          <ListRow icon="bank" title="Payouts" onClick={() => nav.go('kpayouts')} />
          <ListRow icon="history" title="Delivery history" onClick={() => nav.go('khistory')} />
        </List>
        <List><ListRow icon="bell" title="Notifications" onClick={() => nav.go('knotifs')} /><ListRow icon="help" title="Help and support" onClick={() => nav.go('khelp')} /></List>
        <List><ListRow icon="out" title="Sign out" danger chevron={false} onClick={() => setOut(true)} /></List>
      </div>
      {out && <Confirm title="Sign out?" text="You will go offline." confirm="Sign out" onConfirm={() => { A.setOnline(false); A.logout(); }} onClose={() => setOut(false)} />}
    </Page>
  );
}

function Vehicle() {
  const nav = useNav(), s = useStore(), v = s.courier.vehicle;
  const [type, setType] = useState(v.type), [plate, setPlate] = useState(v.plate), [err, setErr] = useState('');
  const save = () => { const p = plate.trim().toUpperCase(); if (type !== 'Bicycle' && !/^[A-Z0-9 -]{5,12}$/.test(p)) { setErr('Enter a valid plate number, like LSD-482-KJ.'); return; } A.setVehicle({ type, plate: type === 'Bicycle' ? 'No plate' : p }); toast('Vehicle saved'); nav.back(); };
  return (
    <Page title="Vehicle" back footer={<button type="button" className="btn" onClick={save}>Save</button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Field label="Vehicle type"><Seg options={['Motorbike', 'Bicycle', 'Car']} value={type} onChange={setType} /></Field>
        {type !== 'Bicycle' && <Field label="Plate number" error={err}><TextInput value={plate} onChange={e => { setPlate(e.target.value); setErr(''); }} aria-label="Plate number" /></Field>}
        <Banner kind="info">Vehicle papers and insurance are managed in Documents.</Banner>
      </div>
    </Page>
  );
}

export const COURIER = {
  root: 'kdash',
  tabs: [
    { id: 'deliveries', label: 'Deliveries', ic: 'bike', to: 'kdash', roots: ['kdash'] },
    { id: 'earnings', label: 'Earnings', ic: 'wallet', to: 'kearn', roots: ['kearn'] },
    { id: 'profile', label: 'Profile', ic: 'user', to: 'kprofile', roots: ['kprofile'] },
  ],
  badges: s => ({ deliveries: s.courier.online && !s.courier.active ? courierJobs(s).length || null : null }),
  screens: {
    kdash: Dash, kjobs: Jobs, kactive: Active, kdone: Done, kearn: Earn, khistory: History, kprofile: Profile, kvehicle: Vehicle,
    notifications: () => <NotificationsScreen role="courier" />, knotifs: () => <NotificationsScreen role="courier" />, help: () => <HelpScreen role="courier" />, khelp: () => <HelpScreen role="courier" />,
    kpayouts: () => <PayoutsScreen role="courier" />, kdocs: () => <DocumentsScreen role="courier" />,
  },
  menu: [['kdash', 'Requests'], ['kjobs', 'Nearby jobs'], ['kactive', 'Active delivery', s => ({ order: (s.orders.find(o => o.courier && o.status !== 'delivered' && o.courier.name === s.courier.name) || courierJobs(s)[0] || {}).id })], ['kearn', 'Earnings'], ['khistory', 'History'], ['kprofile', 'Profile'], ['kvehicle', 'Vehicle'], ['kdocs', 'Documents'], ['kpayouts', 'Payouts'], ['knotifs', 'Notifications'], ['khelp', 'Help']],
};
export const COURIER_NOTES = {
  kdash: ['Requests carry a 45 second countdown and expire on their own.', 'Allergy orders are flagged before you accept.', 'One active delivery at a time.'],
  kjobs: ['Full list of nearby jobs, closest first.'],
  kactive: ['Four steps with one primary action. Pickup is blocked until the kitchen marks the order ready.', 'Delivery needs the customer\'s <b>4-digit code</b>, so food cannot be marked delivered by mistake.', 'Chef meals show a sealed allergy-safe warning.'],
  kdone: ['Payout is added to the balance the moment the code is accepted.'],
  kearn: ['Seven-day bars with today highlighted. Withdraw opens the shared payouts flow.'],
  khistory: ['Every delivery with its payout.'],
  kprofile: ['Vehicle, documents and payouts in one place.'],
  kvehicle: ['Plate numbers are validated.'],
};
