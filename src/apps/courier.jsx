import { MoreHub } from './morehub';
import { useEditLock, EditBar, LockFields } from '../core/editlock';
import EmergencyCard from './emergency';
import { ShiftBanner, ShiftsScreen } from './courshifts';
import { StorageCard } from '../core/storage';
import StandingCard from './standing';
import { AppearanceRow } from '../core/themes';
import * as VH from '../data/vehicle';
import * as RC from '../data/ratecard';
import { useNow } from '../core/now';
import { MyWork, MyWorkRow } from './mywork';
import { LiveConnect } from './account';
import React, { useEffect, useRef, useState } from 'react';
import * as FLD from '../data/fleets';
import * as CP from '../data/courierpay';
import { payRules } from '../store/courierops';
import { useStore, A, courierJobs, courierEarnedWeek, restOf, FAIL_REASONS } from '../store';
import { Page, Pill, Chip, Toggle, Seg, Field, TextInput, Box, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, SuccessMark, MapBg, routePoint, Ic, Avatar, useNav, toast, naira, NotificationsScreen, HelpScreen, PayoutsScreen, DocumentsScreen, Bell, BackDock } from '../core/ui';
import { ago, clock } from '../core/format';
import { photoToJpeg } from '../core/photo';
import { AttentionBanner, AttentionScreen } from './attention';
import { courierDays, courierParts } from '../data/insight';

const FD = "'Fredoka','Nunito',system-ui,sans-serif";
const OFFER_SECS = 45;
const where = o => (o.kind === 'chef' ? o.pickupName || 'Chef kitchen' : (restOf(o.rest) || {}).name || 'Restaurant');
const pickupArea = o => (o.kind === 'chef' ? (o.pickup || '').split('·').pop().trim() : (restOf(o.rest) || {}).area || '');
const Stat = ({ v, l, c }) => <div className="card grow" style={{ padding: '12px 10px' }}><div className="num" style={{ fontWeight: 800, fontSize: 19, color: c }}>{v}</div><div className="xs muted">{l}</div></div>;
const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

/* ---------------- dashboard ---------------- */

/* How a chef-delivery quote was worked out, before accepting and again on the finished job. Only chef jobs carry a rate-card quote. */
function RateLines({ o }) {
  const rate = (o.earn && o.earn.rate) || (o.quote ? { lines: o.quote.parts, km: o.quote.km, estimated: o.quote.estimated } : null); if (!rate || !rate.lines || !rate.lines.length) return null;
  return (
    <details style={{ marginTop: 8 }} data-testid="rate-lines">
      <summary className="sm" style={{ cursor: 'pointer', fontWeight: 700 }}>How this is worked out</summary>
      <div className="col" style={{ gap: 4, marginTop: 6 }}>
        {rate.lines.map((l, i) => <div key={i} className="row between xs"><span className="muted">{l.label}</span><span className="num">{l.amt < 0 ? '−' : ''}{naira(Math.abs(l.amt))}</span></div>)}
        {(o.earn && o.earn.parts || []).map((p, i) => <div key={'b' + i} className="row between xs"><span className="muted">{p.label}</span><span className="num">{naira(p.amt)}</span></div>)}
        {rate.estimated && <div className="xs muted">The distance is an estimate because a location is missing. The pay is for the rate card's estimated distance.</div>}
        {rate.fromCustomer != null && rate.subsidy > 0 && <div className="xs muted">Includes a ₦{rate.subsidy.toLocaleString('en-NG')} top-up from FoodVerse.</div>}
      </div>
    </details>
  );
}

function Offer({ o, birth, onAccept, onDecline }) {
  useNow();
  const f = o.offer, mine = !!(f && (f.mine || (f.to && f.to.id === 'me'))), pool = !!(f && f.state === 'pool'), total = mine ? Math.max(1, (A.autoOffer.cfg().secs) || OFFER_SECS) : OFFER_SECS;
  const left = mine && f.until ? Math.max(0, Math.ceil((f.until - Date.now()) / 1000)) : pool ? null : Math.max(0, OFFER_SECS - Math.floor((Date.now() - birth) / 1000));
  return (
    <div className="card col" style={{ padding: 16, gap: 12 }} data-testid={mine ? 'offer-mine' : pool ? 'offer-pool' : 'offer'}>
      {mine && <div className="xs" style={{ fontWeight: 700, color: 'var(--ok)' }}>Offered to you first. If you do not answer in time it goes to the next rider.</div>}
      {pool && <div className="xs muted">Open to every online rider. First to accept gets it.</div>}
      <div className="row between"><div className="row" style={{ gap: 8 }}><Pill kind={o.kind === 'chef' ? 'leaf' : ''} icon={o.kind === 'chef' ? 'chef' : 'store'}>{o.kind === 'chef' ? 'Chef meal' : 'Restaurant'}</Pill>{o.allergy && <Pill kind="warn" icon="alert">Allergy order</Pill>}</div>{left != null && <span className="num sm" data-testid="offer-left" style={{ color: left < 10 ? 'var(--danger)' : 'var(--ink2)' }}>{left}s</span>}</div>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div className="col" style={{ alignItems: 'center', paddingTop: 4 }}><i style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--brand2)' }} /><i style={{ width: 2, height: 30, background: 'var(--line)' }} /><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--spice)' }} /></div>
        <div className="grow"><div><b>{where(o)}</b><div className="xs muted">{pickupArea(o)}</div></div><div style={{ marginTop: 10 }}><b>{o.dropArea}</b><div className="xs muted">{(o.dist || 0).toFixed(1)} km</div></div></div>
        <div style={{ textAlign: 'right' }}><div className="num" style={{ fontWeight: 800, fontSize: 22 }}>{naira(o.courierFee)}</div><div className="xs muted">you earn</div></div>
      </div>
      <RateLines o={o} />
      {left != null && <Progress v={left / total} h={5} />}
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={onAccept}>Accept</button><button type="button" className="btn sec" style={{ width: 110 }} onClick={onDecline}>Decline</button></div>
    </div>
  );
}

function useOffers(s) {
  useNow();
  const births = useRef({});
  const jobs = s.courier.online && !s.courier.active ? courierJobs(s) : [];
  jobs.forEach(o => { if (!births.current[o.id]) births.current[o.id] = Date.now(); });
  useEffect(() => { jobs.forEach(o => { if (!o.offer && Date.now() - births.current[o.id] > OFFER_SECS * 1000) { A.declineJob(o.id); toast('An offer expired'); } }); });
  return { jobs, births: births.current };
}

function LocationCard() {
  useNow();
  const s = useStore(), c = s.courier, [busy, setBusy] = useState(false), [err, setErr] = useState(''), [acc, setAcc] = useState(null);
  useEffect(() => { A.live.access().then(r => r && setAcc(r)); }, [c.online]);
  const fix = () => { setErr(''); if (!navigator.geolocation) { setErr('This browser cannot share a location.'); return; } setBusy(true); navigator.geolocation.getCurrentPosition(p => { setBusy(false); const r = A.setLoc({ lat: p.coords.latitude, lng: p.coords.longitude }); if (r && r.error) setErr(r.error); }, e => { setBusy(false); setErr(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings, then try again.' : 'Could not get your location. Try again outside or with a better signal.'); }, { enableHighAccuracy: true, timeout: 15000 }); };
  const min = c.loc ? Math.max(0, Math.round((Date.now() - c.loc.ts) / 60000)) : 0;
  return (<div className="card col" style={{ padding: 14, gap: 10 }}>
    <div className="row between"><b>Your location</b><span className="xs muted">{c.online ? 'Online' : 'Offline'}</span></div>
    <div className="row between" style={{ gap: 10 }}><div className="grow"><b className="sm">Show me to the customer</b><div className="xs muted">During a delivery, the customer follows your bike on the map. Switch off if you prefer.</div></div><Toggle on={c.custShare !== false} set={v => A.live.setCustShare(v)} label="Show me to the customer" /></div>
    <div className="card col" style={{ padding: 10, gap: 4, boxShadow: 'none', background: 'var(--info-bg)' }}><b className="sm">Who else can see you</b><div className="xs">FoodVerse operations can see your position <b>only while you are online</b>, to keep riders safe and to sort out delivery problems. This stays on even if you hide from customers. It stops as soon as you go offline. Every look is recorded below, and trails are deleted after {(acc && acc.keepDays) || 30} days.</div></div>
    {acc && acc.views.length > 0 && <div className="col" style={{ gap: 4 }}><b className="sm">Recent looks by FoodVerse operations</b>{acc.views.slice(0, 5).map((v, i) => <div key={i} className="xs muted">{new Date(v.ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {v.role} · {v.kind} · "{v.reason}"</div>)}</div>}
    {acc && !acc.views.length && <div className="xs muted">No one has looked at your position yet.</div>}
    <div className="xs muted">{c.share && c.loc ? `Last update ${min < 1 ? 'just now' : min + ' min ago'}.` : 'Share your location to see jobs near you.'}</div>
    {err && <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{err}</div>}
    <div className="row" style={{ gap: 8 }}><button type="button" className="btn pri" disabled={busy} onClick={fix}>{busy ? 'Finding you…' : c.share ? 'Update now' : 'Find jobs near me'}</button>{c.share && <button type="button" className="btn" onClick={() => A.setLoc(null)}>Stop</button>}</div></div>);
}
function FleetCard() {
  const l = A.fl.me(); if (!l) return null; const ok = FLD.canWork(l);
  return (<div className={'card col'} style={{ padding: 14, gap: 4, boxShadow: ok ? undefined : 'inset 0 0 0 2px var(--danger)' }} data-testid="fleet-card"><div className="row between"><b>{l.fleet.name}</b><Pill kind={ok ? 'ok' : 'bad'}>{ok ? 'In good standing' : 'Not allowed to ride'}</Pill></div><div className="sm">Your rider ID: <b className="num" data-testid="rider-id">{l.rider.id}</b></div><div className="xs muted">{ok ? 'This ID is stamped on every delivery you accept, so your fleet and FoodVerse can trace it.' : FLD.whyNot(l)}</div></div>);
}
function Dash() {
  const nav = useNav(), s = useStore(), c = s.courier, { jobs, births } = useOffers(s);
  const active = c.active && s.orders.find(o => o.id === c.active);
  const today = c.history.filter(h => h.live && h.ts >= startOfDay());
  const accept = o => { const r = A.acceptJob(o.id); if (r && r.error) return toast(r.error, 'error'); toast('Job accepted'); nav.go('kactive', { order: o.id }); };
  return (
    <Page title={`Hi, ${c.name.split(' ')[0]}`} sub={c.online ? 'You are online' : 'You are offline'} right={<Bell role="courier" to="knotifs" />}>
      <div className="pad col" style={{ gap: 14 }}>
        <AttentionBanner role="courier" />
        <ShiftBanner />
        <FleetCard />
        <div className="card row" style={{ padding: 14, gap: 12 }}>
          <div className="grow"><b>{c.online ? 'Online' : 'Offline'}</b><div className="xs muted">{c.online ? 'You receive delivery requests nearby.' : 'Go online to see requests.'}</div></div>
          <Toggle on={c.online} set={v => { const r = A.setOnline(v); if (r && r.error) return toast(r.error, 'error'); toast(v ? 'You are online' : 'You are offline'); }} label="Online" />
        </div>
        {active && <button type="button" className="card row" style={{ padding: 16, gap: 12, textAlign: 'left', boxShadow: 'inset 0 0 0 2px var(--brand2)' }} onClick={() => nav.go('kactive', { order: active.id })}>
          <div className="ico-tile"><Ic n="bike" s={20} /></div><div className="grow"><b>Delivery in progress</b><div className="xs muted">{where(active)} to {active.dropArea}</div></div><Ic n="right" s={17} c="var(--ink3)" /></button>}
        {!active && !c.online && <Empty icon="bike" title="You are offline" text="Switch online to start receiving delivery requests." action="Go online" onAction={() => { const r = A.setOnline(true); if (r && r.error) return toast(r.error, 'error'); toast('You are online'); }} />}
        {!active && c.online && <>
          <Section title={`Requests nearby (${jobs.length})`} style={{ margin: '6px 0 0' }} action="See all" onAction={() => nav.go('kjobs')}>{null}</Section>
          {!jobs.length && <div className="card" style={{ padding: 22, textAlign: 'center' }}><Ic n="clock" s={28} c="var(--ink3)" /><div className="muted sm" style={{ marginTop: 8 }}>Waiting for the next request. Orders appear when a kitchen is almost ready.</div></div>}
          {jobs.slice(0, 2).map(o => <Offer key={o.id} o={o} birth={births[o.id]} onAccept={() => accept(o)} onDecline={() => { A.declineJob(o.id); toast('Declined'); }} />)}
        </>}
        <div className="row" style={{ gap: 8 }}><Stat v={today.length} l="Today" /><Stat v={naira(today.reduce((t, h) => t + h.payout, 0))} l="Earned today" c="var(--ok)" /><Stat v={naira(c.balance)} l="Balance" /></div>
        <LocationCard />
        {(c.shifts || []).length > 0 && <details className="card" style={{ padding: 12 }}><summary><b className="sm">My shifts</b> <span className="xs muted">{c.shifts.length} recorded</span></summary><ul className="col" style={{ gap: 4, listStyle: 'none', padding: 0, margin: '8px 0 0' }}>{c.shifts.slice(0, 8).map((x, i) => <li key={i} className="xs">{new Date(x.start).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })} to {x.end ? new Date(x.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'now'} · {x.end ? Math.max(1, Math.round((x.end - x.start) / 60000)) + ' min' : 'open'} · {x.drops || 0} deliveries</li>)}</ul></details>}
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
          <div className="row" style={{ gap: 6 }}>{o.allergy && <Pill kind="warn" icon="alert">Allergy order</Pill>}<Pill>{o.status === 'ready' ? 'Ready now' : 'Preparing'}</Pill>{VH.needOf(o) !== 'Any' && <Pill icon="bike">{VH.needOf(o) === 'Car' ? 'Car needed' : VH.needOf(o) + ' or bigger'}</Pill>}</div>
          <RateLines o={o} />
          {(() => { const vl = o.kind === 'chef' ? null : RC.vehicleLine(A.rateCard.now(), o.dist, (s.courier.vehicle || {}).type); return vl ? <div className="xs muted" data-testid="vehicle-pay">On your {vl.vehicle.toLowerCase()}: {vl.amt > 0 ? '+' : '−'}{naira(Math.abs(vl.amt))} ({vl.amt > 0 ? 'added by FoodVerse' : 'taken off the delivery pay'})</div> : null; })()}
          <button type="button" className="btn sm" style={{ width: '100%' }} disabled={busy || !s.courier.online} onClick={() => { A.acceptJob(o.id); toast('Job accepted'); nav.replace('kactive', { order: o.id }); }}>Accept job</button>
        </div>)}
      </div>
    </Page>
  );
}

/* ---------------- active delivery ---------------- */
const STEPS = [['Head to pickup', 'Go to the kitchen. Be there when the food is ready.', "I've arrived at pickup"], ['Collect the order', 'Check the bag and seal against the receipt.', 'Picked up the order'], ['Deliver to the customer', 'Follow the route. Keep the bag upright.', "I've arrived"], ['Hand over', 'Ask the customer for their 4-digit code.', 'Complete delivery']];
const ISSUES = ['Customer not answering', 'Cannot find the address', 'Customer address is incorrect', 'Order is wrong, missing items or damaged', 'Kitchen is taking too long', 'Vehicle or transport problem', 'App or map problem', 'Accident, harassment or safety concern'];
function Active() {
  useNow();
  const nav = useNav(), s = useStore();
  const o = s.orders.find(x => x.id === (nav.params.order || s.courier.active));
  const [si, setSi] = useState(null), [cc, setCc] = useState(''), [prob, setProb] = useState(null), [pin, setPin] = useState(''), [err, setErr] = useState(''), [chat, setChat] = useState(false), [iss, setIss] = useState(false), [call, setCall] = useState(false), [navS, setNavS] = useState(false);
  const lp = A.locperm.mine(), liveOn = lp.sharing && !!o && !!o.courier && o.status !== 'delivered' && s.courier.online, [gpsMsg, setGpsMsg] = useState(''), oid = o && o.id;
  useEffect(() => {
    if (!liveOn || !oid) return undefined; if (!navigator.geolocation) { setGpsMsg('This browser cannot share a location.'); return undefined; }
    const w = navigator.geolocation.watchPosition(p => { setGpsMsg(''); A.live.point(oid, { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); }, e => setGpsMsg(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings so the customer can follow your delivery.' : 'Waiting for a GPS signal…'), { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(w);
  }, [liveOn, oid]);
  if (!o || !o.courier) return <Page title="Delivery" back><Empty icon="bike" title="No active delivery" text="Accept a request to start." action="See requests" onAction={() => nav.reset('kdash')} /></Page>;
  const step = Math.min(o.cstep ?? 0, 3), done = o.status === 'delivered';
  const t = [.12, .42, .72, .95][step], [x, y] = routePoint(done ? 1 : t);
  const waiting = step === 1 && o.status !== 'ready';
  const dest = step >= 2 ? `${o.drop}` : `${o.pickup || (restOf(o.rest) || {}).addr || where(o)}`;
  const navigate = () => setNavS(true);
  const enc = encodeURIComponent(dest), MAPS = [['Google Maps', 'https://www.google.com/maps/dir/?api=1&destination=' + enc], ['Apple Maps', 'https://maps.apple.com/?daddr=' + enc], ['Waze', 'https://waze.com/ul?q=' + enc + '&navigate=yes']];
  const next = () => { const r = A.courierStep(o.id); if (r && r.error) toast(r.error, 'error'); };
  const finish = async () => { if (pin.length < 4) { setErr('Enter the 4-digit code.'); return; } const r = await A.completeDelivery(o.id, pin); if (r.error) { setErr(r.error); return; } nav.replace('kdone', { order: o.id }); };
  return (
    <Page title={null} flush back={null} footer={null}>
      <div style={{ height: 250, position: 'relative' }}>
        <BackDock label="Back to requests" onClick={() => nav.reset('kdash')} />
        <MapBg h={250}>
          <div style={{ position: 'absolute', left: `${(x / 390) * 100}%`, top: `${(y / 400) * 100}%`, transform: 'translate(-50%,-50%)', width: 34, height: 34, borderRadius: 17, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center', boxShadow: 'var(--e2)', transition: 'all .8s' }}><Ic n="bike" s={18} /></div>
        </MapBg>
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
        <div className="card col sm" style={{ padding: 14, gap: 6 }}><div className="row between"><b>Share live location for this delivery</b>{lp.may ? <Toggle on={s.courier.live !== false} set={v => A.live.setOn(v)} label="Share live location" /> : <span className="pill" data-testid="loc-locked">Always on</span>}</div>
          <div className="xs muted" role="status">{!s.courier.online ? 'You are offline, so your location is not shared.' : lp.may && s.courier.live === false ? 'Off. The customer sees your delivery steps but not where you are.' : gpsMsg || (o.courierLoc ? 'Sharing. Last update ' + Math.max(0, Math.round((Date.now() - o.courierLoc.ts) / 1000)) + ' s ago' + (o.courierLoc.acc ? ' (±' + o.courierLoc.acc + ' m)' : '') + '.' : 'Finding your position…')} Sharing starts when you accept and stops when the delivery ends or you go offline.{!lp.may && ' This is set by FoodVerse for every delivery, so you cannot turn it off. Ask FoodVerse if you need it changed.'}{lp.may && ' FoodVerse has given you the choice (' + lp.why + ').'}</div></div>
        {o.allergy && <Banner kind="warn" icon="alert">Allergy order ({o.allergy}). Keep the bag sealed and away from other food.</Banner>}
        {o.kind === 'chef' && <Banner kind="info" icon="shield">Sealed allergy-safe meal from a contracted chef. Do not open or swap the seal.</Banner>}
        {!done && !o.failed && <div className="card col sm" style={{ padding: 14, gap: 8 }}>
          {!prob ? <button type="button" className="link xs" onClick={() => setProb({ kind: step < 2 ? 'release' : 'no_answer', note: '' })}>{step < 2 ? 'I cannot do this delivery' : 'I could not deliver this order'}</button> : <>
            <b className="sm">{step < 2 ? 'Release this delivery' : 'Report a failed delivery'}</b>
            {step >= 2 && <select aria-label="Why it failed" value={prob.kind} onChange={e => setProb({ ...prob, kind: e.target.value })} style={{ padding: 10, borderRadius: 10 }}>{FAIL_REASONS.map(r => <option key={r[0]} value={r[0]}>{r[1]}</option>)}</select>}
            <textarea aria-label="Details" rows={2} value={prob.note} onChange={e => setProb({ ...prob, note: e.target.value })} placeholder={step < 2 ? 'Why are you releasing it?' : 'What happened? (needed for "Another reason")'} style={{ padding: 10, borderRadius: 10 }} />
            {step >= 2 && <div className="xs muted">Take a photo below first if you can. It is kept with the report.</div>}
            <div className="row" style={{ gap: 8 }}><button type="button" className="btn sm" onClick={() => { Promise.resolve(step < 2 ? A.delivery.release(o.id, prob.note) : A.delivery.fail(o.id, prob.kind, prob.note)).then(r => { if (r.error) toast(r.error, 'error'); else { toast(step < 2 ? 'Delivery released.' : 'Failure reported. Support has been told.'); nav.reset('kdash'); } }) }}>Send</button><button type="button" className="btn sec sm" onClick={() => setProb(null)}>Cancel</button></div></>}
        </div>}
        {o.failed && <Banner kind="warn" icon="alert">Reported as not delivered: {o.failed.label}. Support will follow up.</Banner>}
        {waiting && <Banner kind="gold" icon="clock">The kitchen has not marked this order ready yet. You can pick up once it is.</Banner>}
        {step === 1 && (o.cpin || o.server) && !o.cpinOk && !waiting && <div className="card col sm" style={{ padding: 14, gap: 8 }}><b className="sm">Collection code</b><div className="xs muted">The restaurant shows a 4-digit code on this order. Enter it to confirm you have the right bag.</div><TextInput inputMode="numeric" maxLength={4} value={cc} onChange={e => setCc(e.target.value.replace(/\D/g, ''))} aria-label="Collection code" placeholder="0000" /><button type="button" className="btn sm" onClick={() => { Promise.resolve(A.delivery.collect(o.id, cc)).then(r => { if (r.error) toast(r.error, 'error'); else setCc(''); }); }}>Confirm code</button></div>}
        {step === 3 ? <div className="card" style={{ padding: 16 }}>
          <Field label="Customer's delivery code" error={err}><TextInput inputMode="numeric" maxLength={4} value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setErr(''); }} placeholder="0000" aria-label="Delivery code" style={{ letterSpacing: 8, fontWeight: 800, fontSize: 22 }} /></Field>
          <div className="col" style={{ gap: 6, marginTop: 12 }}><b className="sm">Delivery photo (optional)</b><div className="xs muted">A photo of the bag at the door helps if there is a dispute. Do not include faces.</div>
            {o.pod && o.pod.img && <img src={o.pod.img} alt="Delivery photo" style={{ width: '100%', borderRadius: 12, maxHeight: 180, objectFit: 'cover' }} />}
            <label className="btn sec sm" style={{ textAlign: 'center', position: 'relative', overflow: 'hidden' }}>{o.pod && o.pod.img ? 'Take it again' : 'Take a photo'}<input type="file" accept="image/*" capture="environment" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', fontSize: 0 }} onChange={async e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; try { const d = await photoToJpeg(f); const r = A.pod.set(o.id, d); if (r && r.error) toast(r.error, 'error'); else toast('Photo saved'); } catch (x) { toast('Could not read that photo.', 'error'); } }} /></label>
            {o.pod && o.pod.img && <button type="button" className="link xs" onClick={() => A.pod.clear(o.id)}>Remove photo</button>}</div>
          <button type="button" className="btn" style={{ marginTop: 12 }} onClick={finish}>Complete delivery</button>
        </div> : <button type="button" className="btn" disabled={waiting} onClick={next}>{STEPS[step][2]}<Ic n="next" s={19} /></button>}
        <div className="card" style={{ padding: 14 }}>
          <b>{o.cust}</b><div className="xs muted" style={{ margin: '2px 0 8px' }}>{o.items.map(i => `${i.q}× ${i.name}`).join(', ')}</div>
          <div className="row between sm"><span className="muted">Payment</span><b>{o.pay}</b></div>
          <div className="row between sm"><span className="muted">You earn</span><b className="num">{naira(o.courierFee)}</b></div>
          <RateLines o={o} />
        </div>
        <div className="card col sm" style={{ padding: 14, gap: 6 }}>
          <div className="row between"><span className="muted">Distance</span><b className="num">{o.dist ? o.dist + ' km' : '–'}</b></div>
          <div className="row between"><span className="muted">{step >= 2 ? 'Drop-off' : 'Pickup'}</span><b style={{ textAlign: 'right', maxWidth: '65%' }}>{step >= 2 ? o.dropArea : where(o)}</b></div>
          {step >= 2 && o.dropNote && <div className="row between"><span className="muted">Note</span><b style={{ textAlign: 'right', maxWidth: '65%' }}>{o.dropNote}</b></div>}
          <div className="row between"><span className="muted">Customer</span><b>{o.cust}</b></div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn sec" onClick={navigate}><Ic n="pin" s={18} />Navigate</button>
          <button type="button" className="btn sec" onClick={() => setCall(true)}><Ic n="phone" s={18} />Call</button>
          <button type="button" className="btn sec" onClick={() => setChat(true)}><Ic n="msg" s={18} />Chat</button>
        </div>
        <button type="button" className="btn sec" onClick={() => setIss(true)}><Ic n="flag" s={18} />Report issue</button>
        {A.fl.me() && !done && <button type="button" className="btn sec" data-testid="standin-open" onClick={() => setSi({ id: '', name: '', phone: '', reason: '', err: '' })}><Ic n="users" s={18} />Someone else is delivering</button>}
        {o.courier.sub && <div className="card col sm" style={{ padding: 12, gap: 2 }} data-testid="standin-on"><b>Stand-in on this delivery</b><span>{FLD.standinLine(o.courier)}</span></div>}
      </div>
      {si && <Sheet close={() => setSi(null)} label="Someone else is delivering"><div className="col" style={{ gap: 10, padding: 16 }}>
        <b>Someone else is delivering</b><div className="xs muted">The delivery is stamped with their name, who sent them and why. The customer and your fleet manager can see it.</div>
        {A.fl.standins(A.fl.me().fleet.id).length > 0 && <Field label="Pick someone your fleet has listed"><select className="input" aria-label="Fleet stand-in" data-testid="si-pick" value={si.id} onChange={e => setSi({ ...si, id: e.target.value, err: '' })}><option value="">Someone not on the list</option>{A.fl.standins(A.fl.me().fleet.id).map(x => <option key={x.id} value={x.id}>{x.id} · {x.name}</option>)}</select></Field>}
        {!si.id && <><Field label="Their full name" htmlFor="sin"><TextInput id="sin" value={si.name} onChange={e => setSi({ ...si, name: e.target.value })} /></Field><Field label="Their phone number" htmlFor="sip"><TextInput id="sip" inputMode="tel" value={si.phone} onChange={e => setSi({ ...si, phone: e.target.value })} /></Field><div className="xs" style={{ color: 'var(--danger)' }}>Not on your fleet list: this will be flagged to your fleet manager and FoodVerse.</div></>}
        <Field label="Why (at least 8 characters)" htmlFor="sir"><TextInput id="sir" value={si.reason} onChange={e => setSi({ ...si, reason: e.target.value })} /></Field>
        {si.err && <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{si.err}</div>}
        <button type="button" className="btn pri" data-testid="si-save" onClick={async () => { const r = await A.standin(o.id, { standinId: si.id || undefined, name: si.name, phone: si.phone, reason: si.reason }); if (r && r.error) return setSi({ ...si, err: r.error }); setSi(null); toast('Stand-in recorded on this delivery'); }}>Record stand-in</button></div></Sheet>}
      {call && <Sheet close={() => setCall(false)} label="Call customer"><div style={{ textAlign: 'center', padding: '8px 0' }}><div className="ico-tile" style={{ margin: '0 auto 12px', width: 64, height: 64 }}><Ic n="phone" s={28} /></div><h2 className="d">Calling {o.cust}</h2><p className="muted sm" style={{ margin: '6px 0 16px' }}>Connecting through a private FoodVerse line, so neither of you sees the other's number.</p><Banner kind="info" icon="shield">Demo build: no real call is placed. A launch needs a telephony provider with number masking.</Banner><button type="button" className="btn danger" style={{ marginTop: 14 }} onClick={() => { setCall(false); toast('Call ended'); }}>End call</button></div></Sheet>}
      {navS && <Sheet close={() => setNavS(false)} label="Navigate"><h2 className="d" style={{ marginBottom: 4 }}>{step >= 2 ? 'Go to the customer' : 'Go to the kitchen'}</h2>
        <div className="card row" style={{ padding: 12, gap: 10, marginBottom: 12 }}><Ic n="pin" s={20} /><b className="grow sm">{dest}</b></div>
        <p className="muted sm" style={{ marginBottom: 10 }}>Pick your maps app. On a phone this opens the app you choose, with the route ready. On a computer it opens in a new tab.</p>
        <div className="col" style={{ gap: 8 }}>{MAPS.map(([n, u]) => <a key={n} className="btn sec" href={u} target="_blank" rel="noopener noreferrer" onClick={() => setNavS(false)}><Ic n="pin" s={18} />Open in {n}</a>)}
          <button type="button" className="btn ghost" onClick={() => { try { Promise.resolve(navigator.clipboard.writeText(dest)).catch(() => {}); } catch (e) { /* */ } toast('Address copied'); }}><Ic n="copy" s={18} />Copy address</button></div></Sheet>}
      {chat && <ChatSheet thread={`order:${o.id}`} me="courier" title={o.cust} sub={`Order ${o.id}`} onClose={() => setChat(false)} calls={[{ order: o.id, to: 'customer', label: 'Call ' + String(o.cust || 'customer').split(' ')[0] }, { order: o.id, to: 'restaurant', label: 'Call restaurant' }]} quick={['I have arrived', 'I am outside', 'Please come to the gate']} />}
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
        {o && <><div className="num" style={{ fontWeight: 800, fontSize: 40, color: 'var(--ok)' }}>+{naira(o.earn ? o.earn.total : o.courierFee)}</div><div className="muted sm">Order #{o.id} · {o.dropArea}</div></>}
        {o && o.earn && <div style={{ width: '100%', textAlign: 'left' }}><EarnSplit e={o.earn} /></div>}
        {o && <div style={{ width: '100%', textAlign: 'left' }}><RateLines o={o} /></div>}
        <div className="card row between" style={{ padding: 14, width: '100%' }}><span className="muted">New balance</span><b className="num">{naira(s.courier.balance)}</b></div>
        <button type="button" className="link" onClick={() => nav.reset('kearn')}>View earnings</button>
      </div>
    </Page>
  );
}


/* What was earned, split three ways so nothing is hidden: delivery pay, bonus and tips, then the total. */
const splitOf = h => (h && h.pay != null ? { pay: h.pay, tip: h.tip || 0, bonus: h.bonus || 0, total: h.payout != null ? h.payout : h.total } : { pay: (h && (h.payout != null ? h.payout : h.total)) || 0, tip: 0, bonus: 0, total: (h && (h.payout != null ? h.payout : h.total)) || 0 });
function EarnSplit({ e, title, note }) {
  const x = splitOf(e), parts = (e && e.parts) || [];
  return (<div className="card col" style={{ padding: 14, gap: 8 }} data-testid="earn-split">{title && <b>{title}</b>}
    <div className="row between sm"><span>Delivery pay</span><b className="num">{naira(x.pay)}</b></div>
    <div className="row between sm"><span>Bonus</span><b className="num">{naira(x.bonus)}</b></div>
    {parts.map(p => <div key={p.k} className="row between xs muted" style={{ paddingLeft: 12 }}><span>{p.label}</span><span className="num">{naira(p.amt)}</span></div>)}
    <div className="row between sm"><span>Tips</span><b className="num">{naira(x.tip)}</b></div>
    <div className="row between" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}><b>Total earned</b><b className="num" style={{ fontSize: 18 }}>{naira(x.total)}</b></div>{note && <div className="xs muted">{note}</div>}</div>);
}
const splitSub = x => { const y = splitOf(x); return `Pay ${naira(y.pay)} · Bonus ${naira(y.bonus)} · Tip ${naira(y.tip)}`; };
/* ---------------- earnings ---------------- */
const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function HowBonus() {
  const s = useStore(), r = payRules(s);
  return (<div className="card col" style={{ padding: 14, gap: 4 }} data-testid="how-bonus"><b>How bonuses work</b>{r.on === false ? <div className="xs muted">Bonuses are off right now. Your delivery pay and tips are unchanged.</div> : <>
    {r.peak.map((w, i) => <div key={i} className="row between xs"><span>Deliver between {w.from} and {w.to}</span><b className="num">+{naira(w.amt)}</b></div>)}
    <div className="row between xs"><span>Kitchen keeps you waiting past {r.waitGrace} min (the kitchen pays this, not FoodVerse)</span><b className="num">+{naira(r.waitPerMin)} a minute (up to {naira(r.waitCap)})</b></div>
    {r.milestoneEvery > 0 && <div className="row between xs"><span>Every {r.milestoneEvery}th delivery</span><b className="num">+{naira(r.milestoneAmt)}</b></div>}</>}
    <div className="xs muted">Tips are yours in full. Waiting time counts from when the kitchen said the food would be ready.</div></div>);
}
function WeekSplit() {
  const s = useStore(), c = s.courier, live = c.history.filter(h => h.live), t0 = startOfDay(), wk = t0 - 6 * 864e5;
  const mk = list => CP.sumEarn(list.map(splitOf)), td = mk(live.filter(h => h.ts >= t0)), w = mk(live.filter(h => h.ts >= wk)), carried = Math.max(0, courierEarnedWeek(s) - w.total);
  const col = (l, x) => (<div className="col" style={{ gap: 4, flex: 1 }}><div className="xs muted">{l}</div><div className="num sm"><b>{naira(x.pay)}</b> <span className="xs muted">pay</span></div><div className="num sm"><b>{naira(x.bonus)}</b> <span className="xs muted">bonus</span></div><div className="num sm"><b>{naira(x.tip)}</b> <span className="xs muted">tips</span></div><div className="num" style={{ borderTop: '1px solid var(--line)', paddingTop: 4 }}><b>{naira(x.total)}</b></div></div>);
  return (<div className="card" style={{ padding: 14 }} data-testid="week-split"><b>Where it came from</b><div className="row" style={{ gap: 16, marginTop: 8 }}>{col('Today', td)}{col('Last 7 days', w)}</div>
    {carried > 0 && <div className="xs muted" style={{ marginTop: 8 }}>The weekly total also includes {naira(carried)} carried over from before this app tracked the split.</div>}</div>);
}
function Earn() {
  useNow();
  const nav = useNav(), s = useStore(), c = s.courier, week = courierEarnedWeek(s);
  const live = c.history.filter(h => h.live), todayLive = live.filter(h => h.ts >= startOfDay()).reduce((t, h) => t + h.payout, 0);
  const [span, setSpan] = useState(7), days = courierDays(c.history, span), bars = days.map(d => ({ l: DAYN[new Date(d.ts).getDay()], v: d.v, n: d.n })), parts = courierParts(c.history), pmax = Math.max(...parts.map(p => p.v), 1);
  const max = Math.max(...bars.map(b => b.v), 1);
  return (
    <Page title="Earnings and standing">
      <div className="pad col" style={{ gap: 14 }}>
        <StandingCard role="courier" />
        <div className="card" style={{ padding: 18 }}>
          <div className="muted sm">This week</div><div className="d num" style={{ fontSize: 38, fontWeight: 800 }}>{naira(week)}</div>
          <div className="xs muted">{c.base.deliveries + live.length} deliveries</div>
          <div className="row" style={{ gap: 6, marginTop: 10 }}>{[7, 14].map(n => <button key={n} type="button" className={'chip' + (span === n ? ' on' : '')} aria-pressed={span === n} onClick={() => setSpan(n)}>{n} days</button>)}</div>
          <svg viewBox={`0 0 ${bars.length * (300 / bars.length)} 120`} style={{ width: '100%', marginTop: 8 }} role="img" aria-label={`Daily earnings, last ${span} days`}>
            {bars.map((b, i) => { const w = 300 / bars.length, h = Math.max(b.v ? 3 : 0, (b.v / max) * 82); return <g key={i}><title>{b.l + ': ' + naira(b.v) + ', ' + b.n + ' deliveries'}</title><rect x={i * w + w * .18} y={96 - h} width={w * .64} height={h} rx={5} fill={i === bars.length - 1 ? 'var(--brand2)' : 'var(--surface2)'} />{span === 7 && b.v > 0 && <text x={i * w + w / 2} y={92 - h} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={i === bars.length - 1 ? 'var(--brand2)' : 'var(--ink3)'}>{b.v >= 1000 ? (b.v / 1000).toFixed(1).replace('.0', '') + 'k' : b.v}</text>}<text x={i * w + w / 2} y={113} textAnchor="middle" fontSize={span === 7 ? 10.5 : 8.5} fill="var(--ink3)">{b.l.slice(0, span === 7 ? 3 : 1)}</text></g>; })}
          </svg><div className="xs muted" style={{ marginTop: 4 }}>Bars show deliveries recorded in this app. The weekly total above also includes earnings carried over.</div>
        </div>
        <WeekSplit />
        <HowBonus />
        <div className="card" style={{ padding: 16 }}><b>Earnings by time of day</b>
          {!parts.some(p => p.n) ? <div className="muted sm" style={{ marginTop: 6 }}>Finish a delivery to see which part of the day pays best.</div> : parts.map(p => <div key={p.l} style={{ marginTop: 10 }}><div className="row between sm"><span>{p.l}</span><span><b className="num">{naira(p.v)}</b> <span className="xs muted">· {p.n} {p.n === 1 ? 'delivery' : 'deliveries'}</span></span></div><Progress v={p.v / pmax} h={7} style={{ marginTop: 4 }} /></div>)}
          <div className="xs muted" style={{ marginTop: 8 }}>Morning 5 to 11, afternoon 11 to 4, evening 4 to 9, night 9 to 5. From {c.history.length} recorded deliveries.</div></div>
        <div className="card row" style={{ padding: 16, gap: 12 }}><div className="grow" style={{ minWidth: 0 }}><div className="muted sm">Available</div><div className="num" style={{ fontWeight: 800, fontSize: Math.max(16, Math.min(24, Math.floor(24 * 9 / Math.max(9, naira(c.balance).length)))), whiteSpace: 'nowrap' }}>{naira(c.balance)}</div></div><button type="button" className="btn sm" onClick={() => nav.go('kpayouts')}><Ic n="bank" s={17} />Withdraw</button></div>
        <Section title="Recent" style={{ margin: '6px 0 0' }} action="History" onAction={() => nav.go('khistory')}>{null}</Section>
        <List>{c.history.slice(0, 4).map(h => <ListRow key={h.id} icon="check" tint={{ bg: 'var(--ok-bg)', fg: 'var(--ok)' }} title={h.rest} sub={`${h.id} · ${ago(h.ts)}${h.pay != null ? ' · ' + splitSub(h) : ''}`} right={<b className="num">{naira(h.payout)}</b>} chevron={false} />)}</List>
      </div>
    </Page>
  );
}

function History() {
  useNow();
  const s = useStore(), h = s.courier.history;
  return (
    <Page title="Delivery history" back sub={`${h.length} deliveries`}>
      <div className="pad col" style={{ gap: 12 }}>
        {!h.length && <Empty icon="receipt" title="No deliveries yet" />}
        <List>{h.map(x => <ListRow key={x.id} icon="bike" title={x.rest} sub={`${x.id} · ${clock(x.ts)} · ${ago(x.ts)}${x.pay != null ? ' · ' + splitSub(x) : ''}`} right={<b className="num">{naira(x.payout)}</b>} chevron={false} />)}</List>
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
        <EmergencyCard />
        <List>
          <ListRow icon="bike" title="Vehicle" sub={`${c.vehicle.type} · ${c.vehicle.plate}`} onClick={() => nav.go('kvehicle')} />
          <ListRow icon="file" title="Documents" sub={c.docs.some(d => d.status !== 'verified') ? 'Action needed' : 'All verified'} onClick={() => nav.go('kdocs')} />
          <ListRow icon="bank" title="Payouts" onClick={() => nav.go('kpayouts')} />
        </List>
        <List><AppearanceRow /><ListRow icon="bell" title="Notifications" onClick={() => nav.go('knotifs')} /><ListRow icon="help" title="Help and support" onClick={() => nav.go('khelp')} /></List>
        <StorageCard />
        <div className="card col" style={{ padding: 16, gap: 8 }}><b>{A.acct.on() ? "Your account" : "Live server"}</b><LiveConnect email={s.session.email || ''} name={c.name} /></div>
        <List><ListRow icon="out" title="Sign out" danger chevron={false} onClick={() => setOut(true)} /></List>
      </div>
      {out && <Confirm title="Sign out?" text="You will go offline." confirm="Sign out" onConfirm={() => { A.setOnline(false); A.logout(); }} onClose={() => setOut(false)} />}
    </Page>
  );
}

function Vehicle() {
  const nav = useNav(), s = useStore(), v = s.courier.vehicle;
  const [type, setType] = useState(v.type), [plate, setPlate] = useState(v.plate), [err, setErr] = useState(''), L = useEditLock(true);
  const save = () => { const p = plate.trim().toUpperCase(); if (type !== 'Bicycle' && !/^[A-Z0-9 -]{5,12}$/.test(p)) { setErr('Enter a valid plate number, like LSD-482-KJ.'); return; } A.setVehicle({ type, plate: type === 'Bicycle' ? 'No plate' : p }); toast('Vehicle saved'); L.done(); };
  return (
    <Page title="Vehicle" back footer={<EditBar L={L} testId="vehicle" onSave={save} onCancel={() => { setType(v.type); setPlate(v.plate); setErr(''); }} />}>
      <LockFields L={L}><div className="pad col" style={{ gap: 14 }}>
        <Field label="Vehicle type"><Seg options={['Motorbike', 'Bicycle', 'Tricycle', 'Car']} value={type} onChange={setType} /></Field>
        {type !== 'Bicycle' && <Field label="Plate number" error={err}><TextInput value={plate} onChange={e => { setPlate(e.target.value); setErr(''); }} aria-label="Plate number" /></Field>}
        <Banner kind="info">Vehicle papers and insurance are managed in Documents.</Banner>
      </div></LockFields>
    </Page>
  );
}

function More() {
  return <MoreHub title="More" intro="Tools that help you work faster. Your vehicle, documents and payouts are in Profile." groups={[
    { h: 'Work', rows: [
      { id: 'jobs', icon: 'bike', title: 'Nearby jobs', sub: 'See requests around you', to: 'kjobs' },
      { id: 'shifts', icon: 'clock', title: 'Shifts', sub: 'Plan when you go online', to: 'kshifts' },
      { id: 'hist', icon: 'history', title: 'Delivery history', sub: 'Past deliveries', to: 'khistory' },
    ] },
    { h: 'Stay on top', rows: [
      { id: 'attn', icon: 'bell', title: 'Attention centre', sub: 'Deadlines, sanctions, sound alerts', to: 'kattention' },
      { id: 'mywork', node: nav => <MyWorkRow nav={nav} /> },
    ] },
  ]} />;
}
export const COURIER = {
  root: 'kdash',
  tabs: [
    { id: 'deliveries', label: 'Deliveries', ic: 'bike', to: 'kdash', roots: ['kdash'] },
    { id: 'earnings', label: 'Earnings', ic: 'wallet', to: 'kearn', roots: ['kearn'] },
    { id: 'more', label: 'More', ic: 'more', to: 'kmore', roots: ['kmore', 'kjobs', 'kshifts', 'khistory', 'kattention', 'mywork'] },
    { id: 'profile', label: 'Profile', ic: 'user', to: 'kprofile', roots: ['kprofile'] },
  ],
  badges: s => ({ deliveries: s.courier.online && !s.courier.active ? courierJobs(s).length || null : null }),
  screens: {
    kdash: Dash, kmore: More, kjobs: Jobs, kactive: Active, kdone: Done, kearn: Earn, khistory: History, kprofile: Profile, kvehicle: Vehicle, kshifts: ShiftsScreen,
    notifications: () => <NotificationsScreen role="courier" />, knotifs: () => <NotificationsScreen role="courier" />, help: () => <HelpScreen role="courier" />, khelp: () => <HelpScreen role="courier" />,
    mywork: MyWork, kattention: () => <AttentionScreen role="courier" />, kpayouts: () => <PayoutsScreen role="courier" />, kdocs: () => <DocumentsScreen role="courier" />,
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
