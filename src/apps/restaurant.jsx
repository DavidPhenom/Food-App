import { LASTCALL_REST } from './lastcall';
import { MoreHub } from './morehub';
import { useEditLock, EditBar, LockFields } from '../core/editlock';
import { StorageCard } from '../core/storage';
import StandingCard from './standing';
import { AppearanceRow } from '../core/themes';
import { VehiclePick } from '../core/vehiclepick';
import * as VH from '../data/vehicle';
import { useNow } from '../core/now';
import { RestOffers } from './offers';
import { Batches } from './rbatches';
import * as OP from '../data/opsrec';
import { Tables } from './rtables';
import { Branches } from './rbranches';
import * as SC from '../data/sched';
import { etaText } from '../data/eta';
import { MyWork, MyWorkRow, LeaveDesk } from './mywork';
import React, { useState, useEffect } from 'react';
import { useStore, A, restCan, staffRoleOf, restId, kitId, royalOrders, ASPECTS, todayRest, royalCaterings, chefBookings } from '../store';
import { RCATER_SCREENS, RCATER_MENU, RCATER_NOTES } from './rcater';
import { KITCHEN_SCREENS, KITCHEN_MENU } from './chef';
import { ALLERGENS } from '../data/seed';
import { DocumentsScreen, Page, Pill, Chip, Toggle, Seg, Field, TextInput, Box, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, Stars, SuccessMark, Art, Ic, useNav, toast, naira, NotificationsScreen, HelpScreen, PayoutsScreen, AllergenChips, Bell } from '../core/ui';
import { ago, clock, countdown, DAYS, pl } from '../core/format';
import { SHIFTS, NEXT, WEEK, rosterChecks } from '../data/roster';
import { fileToDataUrl } from '../core/img';
import { PhotoPick } from '../core/photopick';
import { byHour, hourLabel, ratingDist, orderNet } from '../data/insight';
import { costShares } from '../data/books';
import { LiveConnect } from './account';
import { AttentionBanner, AttentionScreen } from './attention';

const FD = "'Fredoka','Nunito',system-ui,sans-serif";
const NEW = ['new'], PREP = ['prep'], READY = ['ready', 'pickedup'], DONE = ['delivered', 'declined', 'cancelled', 'rejected'];
const ST = { new: ['New', 'gold'], prep: ['Preparing', 'warn'], ready: ['Ready', 'ok'], pickedup: ['On the way', 'ok'], delivered: ['Delivered', 'ok'], declined: ['Declined', 'danger'], cancelled: ['Cancelled', 'danger'], rejected: ['Rejected', 'danger'] };
const Stat = ({ v, l, c }) => <div className="card grow" style={{ padding: '12px 10px' }}><div className="num" style={{ fontWeight: 800, fontSize: 19, color: c }}>{v}</div><div className="xs muted">{l}</div></div>;
const Text = ({ value, onChange, rows = 3, placeholder, label }) => <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={rows} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label} /></div>;
const stars = o => (o.rating == null ? null : typeof o.rating === 'number' ? o.rating : o.rating.stars);
const DECLINE = ['Out of stock', 'Kitchen is too busy', 'Closing soon', 'Item unavailable', 'Something else'];

/* ---------------- orders ---------------- */
function OrderActions({ o, big }) {
  const [acc, setAcc] = useState(false), [dec, setDec] = useState(false), [pt, setPt] = useState(false), [oos, setOos] = useState(false), [mins, setMins] = useState(20), [reason, setReason] = useState(DECLINE[0]), [hp, setHp] = useState('');
  const cls = big ? 'btn' : 'btn sm', pickup = o.mode === 'pickup' || o.mode === 'dinein', now = Date.now();
  return (
    <>
      {(pickup || o.sched) && !['delivered', 'declined', 'cancelled', 'rejected'].includes(o.status) && <div className="xs" role="status" style={{ background: 'var(--surface2, #f4f1ea)', padding: '6px 10px', borderRadius: 10 }}>{pickup && <b>{o.mode === 'dinein' ? `Dine in · ${o.party} guest${o.party > 1 ? 's' : ''} arriving ${SC.hhmm(o.at)} · no courier. ` : 'Pickup · no courier. '}</b>}{o.sched && <>For <b>{SC.whenText(o.sched, now)}</b>. Start cooking at <b>{SC.hhmm(SC.startBy(o))}</b>.</>}</div>}
      {!pickup && !o.courier && ['new', 'prep', 'ready'].includes(o.status) && <VehiclePick value={VH.needOf(o)} units={VH.unitsOf(o.items)} testId={'vehicle-' + o.id} onChange={v => { const r = A.setOrderVehicle(o.id, v); toast(r && r.error ? r.error : 'Only riders on ' + (v === 'Any' ? 'any vehicle' : v === 'Car' ? 'a car' : 'a ' + v.toLowerCase() + ' or bigger') + ' will see this delivery', r && r.error ? 'error' : undefined); }} />}
      {o.status === 'new' && <div className="row" style={{ gap: 8 }}><button type="button" className={cls} style={big ? undefined : { flex: 1 }} onClick={() => setAcc(true)}>Accept</button><button type="button" className={cls + ' danger'} style={big ? { width: 110 } : { flex: 1 }} onClick={() => setDec(true)}>Decline</button></div>}
      {o.status === 'prep' && <div className="col" style={{ gap: 8 }}><button type="button" className={cls} style={big ? undefined : { width: '100%' }} onClick={() => { const r = A.markReady(o.id); toast(r && r.error ? r.error : 'Marked ready', r && r.error ? 'error' : undefined); }}><Ic n="check" s={18} />Mark ready</button><div className="row" style={{ gap: 8 }}><button type="button" className={cls + ' sec'} style={{ flex: 1 }} onClick={() => setPt(true)}><Ic n="clock" s={16} />Update prep time</button><button type="button" className={cls + ' danger'} style={{ flex: 1 }} onClick={() => setOos(true)}><Ic n="alert" s={16} />Item out of stock</button></div></div>}
      {!pickup && ['prep', 'ready'].includes(o.status) && o.cpin && !o.cpinOk && <div className="xs" role="status" style={{ background: 'var(--surface2, #f4f1ea)', padding: '6px 10px', borderRadius: 10 }}>Collection code for the courier: <b style={{ letterSpacing: 3, fontSize: 16 }}>{o.cpin}</b></div>}
      <CourierEta show={!pickup && !o.dine && ['prep', 'ready'].includes(o.status) && !o.courier} />
      {pickup && o.status === 'ready' && <div className="col" style={{ gap: 6 }}><label className="xs muted" htmlFor={'hp' + o.id}>Customer's 4-digit pickup code</label><div className="row" style={{ gap: 8 }}><input id={'hp' + o.id} className="input" inputMode="numeric" maxLength={4} value={hp} onChange={e => setHp(e.target.value.replace(/\D/g, ''))} style={{ flex: 1, minHeight: 44 }} aria-label="Customer pickup code" /><button type="button" className={cls} onClick={async () => { const r = await A.handover(o.id, hp); if (r && r.error) toast(r.error, 'error'); else { toast('Handed over'); setHp(''); } }}>Hand over</button></div></div>}
      {!pickup && o.status === 'ready' && <button type="button" className={cls + ' sec'} style={big ? undefined : { width: '100%' }} onClick={() => { A.notifyCourier(o.id); toast(o.courier ? `${o.courier.name} notified` : 'Couriers nearby notified'); }}><Ic n="bike" s={18} />{o.courier ? `Nudge ${o.courier.name}` : 'Notify couriers'}</button>}
      {acc && <Sheet close={() => setAcc(false)} label="Accept order"><h2 className="d" style={{ marginBottom: 6 }}>Accept {o.id}</h2><p className="muted sm" style={{ marginBottom: 12 }}>How long will it take to prepare?</p><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{[10, 20, 30, 45].map(m => <Chip key={m} on={mins === m} onClick={() => setMins(m)}>{m} min</Chip>)}</div>{o.allergy && <Banner kind="warn" style={{ marginTop: 12 }}>Customer allergy: {o.allergy}. Confirm your kitchen can handle it.</Banner>}<button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => { A.acceptOrder(o.id, mins); setAcc(false); toast(`Accepted. ${mins} min prep.`); }}>Accept order</button></Sheet>}
      {pt && <Sheet close={() => setPt(false)} label="Update prep time"><h2 className="d" style={{ marginBottom: 6 }}>Update prep time</h2><p className="muted sm" style={{ marginBottom: 12 }}>How many more minutes until {o.id} is ready? The customer is told.</p><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{[10, 15, 20, 30, 45, 60].map(m => <Chip key={m} on={mins === m} onClick={() => setMins(m)} icon={false}>{m} min</Chip>)}</div><button type="button" className="btn" style={{ marginTop: 16 }} onClick={() => { A.updatePrep(o.id, mins); setPt(false); toast(`Prep time set to ${mins} min`); }}>Update</button></Sheet>}
      {oos && <Sheet close={() => setOos(false)} tall label="Item out of stock"><h2 className="d" style={{ marginBottom: 6 }}>Which item ran out?</h2><p className="muted sm" style={{ marginBottom: 12 }}>It is removed from this order, refunded to the customer, and hidden from your menu until you switch it back on.</p><div className="col" style={{ gap: 8 }}>{o.items.map((it, i) => <button key={i} type="button" className="card row between" style={{ padding: '12px 14px', textAlign: 'left' }} onClick={() => { const r = A.itemOut(o.id, i); setOos(false); toast(r.error || (r.declined ? 'Order declined: nothing left to cook' : `${it.name} removed. ₦${r.refund.toLocaleString('en-NG')} refunded`), r.error ? 'error' : undefined); }}><span>{it.q}× {it.name}</span><span className="num muted">{naira(it.price * it.q)}</span></button>)}</div></Sheet>}
      {dec && <Sheet close={() => setDec(false)} tall label="Decline order"><h2 className="d" style={{ marginBottom: 6 }}>Decline {o.id}</h2><p className="muted sm" style={{ marginBottom: 12 }}>The customer is refunded.</p><div className="col" style={{ gap: 8 }}>{DECLINE.map(r => <Chip key={r} on={reason === r} onClick={() => setReason(r)} style={{ height: 'auto', minHeight: 40, padding: '10px 16px', textAlign: 'left' }}>{r}</Chip>)}</div><button type="button" className="btn danger" style={{ marginTop: 14 }} onClick={() => { A.declineOrder(o.id, reason); setDec(false); toast('Order declined'); }}>Decline order</button></Sheet>}
    </>
  );
}

/* Kitchen and cashier staff get a plain board for their own job: big tickets, only the actions they need, and no sales or settings. */
function StaffBoard({ role }) {
  useNow();
  const s = useStore(), r = s.rest, all = royalOrders(s).sort((a, b) => a.t0 - b.t0), kit = role === 'kitchen';
  const cols = kit ? [['new', 'To accept', NEW], ['prep', 'Cooking now', PREP]] : [['ready', 'Ready for handover', READY], ['new', 'New orders', NEW]];
  const open = all.filter(o => [...NEW, ...PREP, ...READY].includes(o.status)).length;
  return (
    <Page title={kit ? 'Kitchen' : 'Counter'} sub={r.profile.name} right={<Bell role="restaurant" />}>
      <div className="pad col" style={{ gap: 14 }} data-testid={'staff-' + role}>
        <Banner icon="users">Signed in as {role} staff. {kit ? 'You see what to cook and mark it ready.' : 'You hand orders over and call couriers.'}</Banner>
        {!open && <Empty icon="receipt" title="Nothing waiting" text="New orders appear here with a chime." />}
        {cols.map(([k, label, set]) => { const list = all.filter(o => set.includes(o.status)); return list.length ? <div key={k} className="col" style={{ gap: 10 }}><b className="d" style={{ fontSize: 17 }}>{label} · {list.length}</b>{list.map(o => <div key={o.id} className="card col" style={{ padding: 16, gap: 10 }}>
          <div className="row between"><b style={{ fontSize: 20 }}>#{o.id}</b><span className="xs muted">{o.status === 'prep' ? 'Ready in ' + countdown((o.readyAt || Date.now()) - Date.now()) : ago(o.t0)}</span></div>
          <div className="col" style={{ gap: 2 }}>{o.items.map((i, n) => <div key={n} style={{ fontSize: kit ? 18 : 15 }}><b>{i.q}×</b> {i.name}</div>)}</div>
          {o.allergy && <Pill kind="warn" icon="alert">Allergy: {o.allergy}</Pill>}
          {!kit && <div className="row between sm"><span className="muted">{o.cust}</span><b className="num">{naira(o.total - o.fee)}</b></div>}
          <OrderActions o={o} big />
        </div>)}</div> : null; })}
      </div>
    </Page>
  );
}
function Orders() { const s = useStore(), sr = staffRoleOf(s); return s.session.role === 'restaurant' && (sr === 'kitchen' || sr === 'cashier') ? <StaffBoard role={sr} /> : <OwnerOrders />; }
function OwnerOrders() {
  useNow();
  const nav = useNav(), s = useStore(), r = s.rest, brList = OP.branchesOf(s, restId(s)), [brF, setBrF] = useState(''), all0 = royalOrders(s).sort((a, b) => b.t0 - a.t0), all = brF ? all0.filter(o => (o.branch || (brList[0] && brList[0].id)) === brF) : all0;
  const [tab, setTab] = useState('new'), [pz, setPz] = useState(false), paused = (r.pausedUntil || 0) > Date.now();
  const sets = { new: NEW, prep: PREP, ready: READY, done: DONE };
  const list = all.filter(o => sets[tab].includes(o.status));
  const cnt = k => all.filter(o => sets[k].includes(o.status)).length;
  const t = todayRest(s), brChips = brList.length > 1 ? <div className="chips" role="group" aria-label="Branch" style={{ margin: '0 0 8px' }}><Chip on={!brF} onClick={() => setBrF('')} icon={false}>All branches</Chip>{brList.map(b => <Chip key={b.id} on={brF === b.id} onClick={() => setBrF(b.id)} icon={false}>{b.name}</Chip>)}</div> : null;
  return (
    <Page title="Orders" sub={r.profile.name} right={<Bell role="restaurant" />}>
      <div className="pad col" style={{ gap: 12 }}>
        <AttentionBanner role="restaurant" />
        {['owner', 'manager'].includes(staffRoleOf(s)) && <div className="card row" style={{ padding: 14, gap: 12 }}>
          <div className="grow"><b>{r.open ? (r.busy ? 'Open, busy' : 'Open') : 'Closed'}</b><div className="xs muted">{r.open ? (r.busy ? 'Longer prep times shown to customers.' : 'Taking orders.') : 'Customers cannot order.'}</div></div>
          <div className="col" style={{ gap: 6, alignItems: 'flex-end' }}><Toggle on={r.open} set={v => { A.setOpen(v); toast(v ? 'You are open' : 'You are closed'); }} label="Open for orders" />{r.open && <button type="button" className="xs link" aria-pressed={r.busy} onClick={() => A.setBusy(!r.busy)}>{r.busy ? 'Clear busy' : 'Mark busy'}</button>}</div>
        </div>}
        {r.open && ['owner', 'manager'].includes(staffRoleOf(s)) && <div className="card row" style={{ padding: 14, gap: 12, boxShadow: paused ? 'inset 0 0 0 2px var(--gold)' : undefined }}>
          <div className="ico-tile"><Ic n="clock" s={20} /></div>
          <div className="grow"><b>{paused ? `New orders paused until ${clock(r.pausedUntil)}` : 'Pause new orders'}</b><div className="xs muted">{paused ? 'Orders already accepted keep going. Customers see a pause notice.' : 'Need a breather? Current orders continue, new ones wait.'}</div></div>
          {paused ? <button type="button" className="btn sm" style={{ width: 'auto' }} onClick={() => { A.pauseOrders(null); toast('Taking new orders again'); }}>Resume</button> : <button type="button" className="btn sm sec" style={{ width: 'auto' }} onClick={() => setPz(true)}>Pause</button>}
        </div>}
        {pz && <Sheet close={() => setPz(false)} label="Pause new orders"><h2 className="d" style={{ marginBottom: 6 }}>Pause new orders</h2><p className="muted sm" style={{ marginBottom: 12 }}>For how long? You can resume any time.</p><div className="col" style={{ gap: 8 }}>{[[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours']].map(([m, l]) => <button key={m} type="button" className="card row between" style={{ padding: '12px 14px' }} onClick={() => { A.pauseOrders(m); setPz(false); toast(`New orders paused for ${l}`); }}><b>{l}</b><Ic n="right" s={16} c="var(--ink3)" /></button>)}</div></Sheet>}
        <div className="row" style={{ gap: 8 }}><Stat v={t.orders} l="Orders today" />{restCan(s, 'money') && <Stat v={naira(t.revenue)} l="Sales today" c="var(--ok)" />}</div>
        {brChips}
        <Seg options={[{ v: 'new', label: 'New', count: cnt('new') || undefined }, { v: 'prep', label: 'Preparing', count: cnt('prep') || undefined }, { v: 'ready', label: 'Ready', count: cnt('ready') || undefined }, { v: 'done', label: 'Done' }]} value={tab} onChange={setTab} />
        {!list.length && <Empty icon="receipt" title={`No ${tab === 'done' ? 'finished' : tab === 'prep' ? 'preparing' : tab} orders`} text={tab === 'new' ? 'New orders appear here with a chime.' : 'Nothing here right now.'} />}
        {list.map(o => (
          <div key={o.id} className="card col" style={{ padding: 14, gap: 10 }}>
            <button type="button" className="col" style={{ gap: 8, textAlign: 'left' }} onClick={() => nav.go('rorder', { order: o.id })} aria-label={`Open order ${o.id}`}>
              <div className="row between"><b>#{o.id}</b><Pill kind={ST[o.status][1]}>{ST[o.status][0]}</Pill></div>
              <div className="sm muted">{o.cust} · {o.items.reduce((t, i) => t + i.q, 0)} items · {ago(o.t0)}</div>
              <div className="sm">{o.items.map(i => `${i.q}× ${i.name}`).join(', ')}</div>
              {o.allergy && <Pill kind="warn" icon="alert">Allergy: {o.allergy}</Pill>}
              <div className="row between"><span className="xs muted">{o.status === 'prep' ? `Ready in ${countdown((o.readyAt || Date.now()) - Date.now())}` : o.status === 'declined' ? o.declineReason : o.courier ? `Courier ${o.courier.name}` : ''}</span><b className="num">{naira(o.total - o.fee)}</b></div>
            </button>
            <OrderActions o={o} />
          </div>
        ))}
        {!(r.services.catering || r.services.chef) ? <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('services')}>
          <div className="ico-tile"><Ic n="spark" s={20} /></div>
          <div className="grow"><b>Earn more with catering and chef jobs</b><div className="xs muted">Opt in to take events and private cooking jobs.</div></div><Ic n="right" s={17} c="var(--ink3)" />
        </button> : <>
          {r.services.catering && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('enquiries')}>
            <div className="ico-tile"><Ic n="users" s={20} /></div>
            <div className="grow"><b>Catering enquiries</b><div className="xs muted">{(() => { const c = royalCaterings(s), n = c.filter(b => b.status === 'requested').length, u = c.filter(b => ['confirmed', 'menu_sub', 'ready', 'serving'].includes(b.status)).length; return `${n} new · ${u} upcoming`; })()}</div></div>
            {royalCaterings(s).some(b => b.status === 'requested') && <Pill kind="gold">New</Pill>}<Ic n="right" s={17} c="var(--ink3)" />
          </button>}
          {r.services.chef && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('cjobs')}>
            <div className="ico-tile"><Ic n="chef" s={20} /></div>
            <div className="grow"><b>Chef jobs</b><div className="xs muted">{(() => { const c = chefBookings(s, kitId(restId(s))), n = c.filter(b => ['requested', 'countered'].includes(b.status)).length, u = c.filter(b => ['accepted', 'ing_sub', 'ing_ok', 'cooking', 'delivering', 'delivered'].includes(b.status)).length; return `${n} new · ${u} active`; })()}</div></div>
            {chefBookings(s, kitId(restId(s))).some(b => b.status === 'requested') && <Pill kind="gold">New</Pill>}<Ic n="right" s={17} c="var(--ink3)" />
          </button>}
          {!r.services.chef && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('services')}>
            <div className="ico-tile"><Ic n="chef" s={20} /></div>
            <div className="grow"><b>Take chef jobs too</b><div className="xs muted">Let customers book your kitchen like a private chef.</div></div><Ic n="right" s={17} c="var(--ink3)" />
          </button>}
        </>}
      </div>
    </Page>
  );
}

function OrderDetail() {
  useNow();
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === nav.params.order);
  const [chat, setChat] = useState(false);
  if (!o) return <Page title="Order" back><Empty icon="receipt" title="Order not found" /></Page>;
  const stages = ['Received', 'Preparing', 'Ready', 'On the way', 'Delivered'], cur = { new: 0, prep: 1, ready: 2, pickedup: 3, delivered: 4 }[o.status];
  const closed = cur == null;
  return (
    <Page title={`#${o.id}`} sub={o.cust} back right={o.mine ? <button type="button" className="iconbtn" aria-label="Message customer" onClick={() => setChat(true)}><Ic n="msg" /></button> : null}>
      <div className="pad col" style={{ gap: 14 }}>
        {closed ? <Banner kind="danger">{ST[o.status][0]}{o.declineReason ? `: ${o.declineReason}` : ''}</Banner> :
          <div className="card" style={{ padding: 16 }}>{stages.map((l, i) => <div key={l} className="row" style={{ gap: 10, padding: '5px 0' }}><div style={{ width: 22, height: 22, borderRadius: 11, display: 'grid', placeItems: 'center', background: i <= cur ? 'var(--ok)' : 'var(--surface2)', color: '#fff' }}>{i <= cur && <Ic n="check" s={13} w={3} />}</div><span style={{ fontWeight: i === cur ? 700 : 500, color: i <= cur ? 'var(--ink)' : 'var(--ink3)' }}>{l}</span></div>)}</div>}
        {o.allergy && <Banner kind="warn" icon="alert">Customer allergy: <b>{o.allergy}</b>. Use clean utensils and seal the bag.</Banner>}
        {(o.changes || []).length > 0 && <Banner kind="warn" icon="alert"><div>{o.changes.map((x, i) => <div key={i}>{x.text}</div>)}{o.refund ? <b>{naira(o.refund)} refunded to the customer.</b> : null}</div></Banner>}
        {o.group && <Banner kind="info" icon="users">Group order of {o.group.share.length}. One customer pays; the rest settle between themselves.</Banner>}
        <div className="card" style={{ padding: 16 }}>
          <b style={{ fontFamily: FD, fontSize: 17 }}>Items</b>
          <div className="col" style={{ marginTop: 8 }}>{o.items.map((i, k) => <div key={k} className="row between sm" style={{ padding: '7px 0' }}><span>{i.q}× {i.name}</span><span className="num">{naira(i.q * i.price)}</span></div>)}</div>
          <Divider style={{ margin: '8px 0' }} />
          <div className="row between sm"><span className="muted">Subtotal</span><span className="num">{naira(o.sub)}</span></div>
          {o.disc > 0 && <div className="row between sm"><span className="muted">Promo</span><span className="num">-{naira(o.disc)}</span></div>}
          <div className="row between" style={{ marginTop: 6 }}><b>You receive</b><b className="num">{naira(o.total - o.fee)}</b></div>
        </div>
        <div className="card col sm" style={{ padding: 16, gap: 7 }}>
          <div className="row between"><span className="muted">Deliver to</span><b>{o.dropArea}</b></div>
          <div className="row between"><span className="muted">Payment</span><b>{o.pay}</b></div>
          <div className="row between"><span className="muted">Courier</span><b>{o.courier ? o.courier.name : 'Not assigned'}</b></div>
          <div className="row between"><span className="muted">Placed</span><b>{clock(o.t0)}</b></div>
          {stars(o) != null && <div className="row between"><span className="muted">Rating</span><Stars v={stars(o)} s={13} /></div>}
        </div>
        <OrderActions o={o} big />
      </div>
      {chat && <ChatSheet thread={`order:${o.id}`} me="restaurant" title={o.cust} sub={`Order ${o.id}`} onClose={() => setChat(false)} calls={[{ order: o.id, to: 'customer', label: 'Call ' + String(o.cust || 'customer').split(' ')[0] }, { order: o.id, to: 'courier', label: 'Call courier', disabled: !o.courier, why: o.courier ? '' : 'No courier yet' }]} quick={['Your order is being prepared', 'We are out of an item. Can we swap?']} />}
    </Page>
  );
}

/* ---------------- menu ---------------- */
function Menu() {
  const nav = useNav(), s = useStore(), [q, setQ] = useState(''), [cat, setCat] = useState('All'), [qi, setQi] = useState(null), [qe, setQe] = useState('');
  const dishes = s.menu.filter(d => d.rest === restId(s)), cats = ['All', ...new Set(dishes.map(d => d.cat))];
  const list = dishes.filter(d => (cat === 'All' || d.cat === cat) && d.name.toLowerCase().includes(q.trim().toLowerCase()));
  const need = dishes.filter(d => !d.ready).length;
  const open = d => { A.ui({ edit: { ...d, new: false } }); nav.go('edit1'); };
  return (
    <Page title="Menu" sub={`${dishes.length} {pl(dishes.length, 'dish', 'dishes')}`} right={<button type="button" className="iconbtn" aria-label="Add a dish" onClick={() => { A.ui({ edit: { new: true, name: '', cat: 'Mains', price: '', desc: '', art: 'jollof', tags: [], al: [], on: true } }); nav.go('edit1'); }}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        {need > 0 && <Banner kind="warn">{need} dish{need > 1 ? 'es' : ''} need nutrition info. They are hidden from health searches.</Banner>}
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search your menu" aria-label="Search menu" />
        <div className="chips" style={{ margin: '0 -20px' }}>{cats.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)} icon={false}>{c}</Chip>)}</div>
        {!list.length && <Empty icon="utensils" title="No dishes" text="Try another search or add a dish." />}
        {list.map(d => (
          <div key={d.id} className="card row" style={{ padding: 10, gap: 12, flexWrap: 'wrap', opacity: d.on ? 1 : .6 }}>
            <button type="button" className="row" style={{ gap: 12, textAlign: 'left', minWidth: 0, flex: '1 1 170px' }} onClick={() => open(d)} aria-label={`Edit ${d.name}`}>
              <div style={{ width: 62, height: 62, borderRadius: 14, overflow: 'hidden', flex: 'none' }}><Art k={d.art} photo={d.photo} h={62} /></div>
              <div style={{ minWidth: 0 }}><b style={{ fontSize: 14.5 }}>{d.name}</b><div className="xs muted">{d.cat} · <span className="num">{naira(d.price)}</span></div>{!d.ready && <span className="pill warn" style={{ marginTop: 4 }}>Needs nutrition</span>}</div>
            </button>
            {!d.ready && <button type="button" className="btn sm sec" style={{ width: 'auto' }} onClick={() => setQi({ id: d.id, name: d.name, kcal: '', protein: '', carbs: '', fat: '', fiber: '', al: d.al || [] })}>Add info</button>}
            <Toggle on={d.on} set={v => { A.toggleDish(d.id, v); toast(v ? `${d.name} is available` : `${d.name} is hidden`); }} label={`${d.name} available`} />
          </div>
        ))}
      </div>
      {qi && <Sheet close={() => { setQi(null); setQe(''); }} tall label="Add nutrition info"><h2 className="d" style={{ marginBottom: 4 }}>{qi.name}</h2><p className="muted sm" style={{ marginBottom: 12 }}>Add the five numbers and any allergens. Health-focused customers can then find this dish.</p>
        <div className="row" style={{ gap: 10 }}>{[['kcal', 'Calories'], ['protein', 'Protein (g)']].map(([k, l]) => <div className="grow" key={k}><Field label={l}><TextInput inputMode="decimal" value={qi[k]} onChange={e => setQi({ ...qi, [k]: e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') })} /></Field></div>)}</div>
        <div className="row" style={{ gap: 10 }}>{[['carbs', 'Carbs (g)'], ['fat', 'Fat (g)'], ['fiber', 'Fibre (g)']].map(([k, l]) => <div className="grow" key={k}><Field label={l}><TextInput inputMode="decimal" value={qi[k]} onChange={e => setQi({ ...qi, [k]: e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') })} /></Field></div>)}</div>
        <Field label="Contains allergens" hint="Seasoning cubes, oils and sauces count."><AllergenChips list={ALLERGENS} value={qi.al} onToggle={a => setQi({ ...qi, al: qi.al.includes(a) ? qi.al.filter(x => x !== a) : [...qi.al, a] })} /></Field>
        <Banner kind="warn" icon="alert"><b>Only enter numbers you know are true.</b> Take them from your recipe, a lab test or the packaging. Do not guess or copy another dish. Customers choose food by these numbers and by the allergens you tick, and a wrong figure can harm them. Enter 0 where something is truly zero.</Banner>
        <label className="row" style={{ gap: 10, margin: '10px 0', alignItems: 'flex-start' }}><input type="checkbox" checked={!!qi.ok} onChange={e => setQi({ ...qi, ok: e.target.checked })} style={{ marginTop: 3 }} /><span className="sm">I confirm these numbers and allergens are accurate for this dish as I make it.</span></label>
        {qe && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }}>{qe}</div>}
        <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => { const ks = ['kcal', 'protein', 'carbs', 'fat', 'fiber']; if (ks.some(k => qi[k] === '' || !Number.isFinite(parseFloat(qi[k])))) return setQe('Fill in all five numbers. Use 0 if it is truly zero.'); if (!(parseFloat(qi.kcal) > 0)) return setQe('Calories must be above 0.'); if (!qi.ok) return setQe('Tick the box to confirm the numbers are accurate.'); A.quickInfo(qi.id, { ...Object.fromEntries(ks.map(k => [k, parseFloat(qi[k])])), al: qi.al }); setQi(null); setQe(''); toast(`${qi.name} is now searchable`); }}>Save</button></Sheet>}
    </Page>
  );
}

const CATS = ['Mains', 'Snacks', 'Sides', 'Drinks', 'Grills'];
const ARTS = ['jollof', 'egusi', 'snail', 'akara', 'moimoi', 'chapman', 'suya', 'tilapia', 'ofada', 'pepper', 'efo', 'plantain'];
function Edit1() {
  const nav = useNav(), s = useStore(), e = s.ui.edit, [err, setErr] = useState({}), [pe, setPe] = useState('');
  if (!e) return <Page title="Dish" back><Empty icon="utensils" title="Nothing to edit" action="Back to menu" onAction={() => nav.reset('menu')} /></Page>;
  const set = p => A.ui({ edit: { ...e, ...p } });
  const next = () => { const er = {}; if (!String(e.name).trim()) er.name = 'Give the dish a name.'; const p = parseInt(e.price, 10); if (!(p >= 500)) er.price = 'Price must be at least ₦500.'; if (String(e.desc).trim().length < 10) er.desc = 'Add a short description (10+ characters).'; setErr(er); if (Object.keys(er).length) return; nav.go('edit2'); };
  return (
    <Page title={e.new ? 'New dish' : 'Edit dish'} sub="Step 1 of 2 · Basics" back={() => nav.reset('menu')} footer={<button type="button" className="btn" onClick={next}>Continue<Ic n="next" s={19} /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Progress v={.5} />
        <Field label="Dish name" error={err.name}><TextInput value={e.name} onChange={ev => set({ name: ev.target.value })} placeholder="Jollof Rice & Grilled Chicken" aria-label="Dish name" /></Field>
        <Field label="Category"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{CATS.map(c => <Chip key={c} on={e.cat === c} onClick={() => set({ cat: c })}>{c}</Chip>)}</div></Field>
        <Field label="Price (₦)" error={err.price}><TextInput inputMode="numeric" value={e.price} onChange={ev => set({ price: ev.target.value.replace(/\D/g, '') })} placeholder="6500" aria-label="Price" /></Field>
        <Field label="Description" error={err.desc}><Text value={e.desc} onChange={v => set({ desc: v })} placeholder="What makes it special?" label="Description" /></Field>
        <Field label="Picture" hint="Use your own photo, or pick an illustration. Photos are shrunk to fit this demo's storage."><div className="col" style={{ gap: 10 }}>
          {e.photo && <div style={{ position: 'relative', height: 160, borderRadius: 16, overflow: 'hidden' }}><Art k={e.art} photo={e.photo} h={160} /><button type="button" className="btn sm" style={{ position: 'absolute', right: 8, top: 8, width: 'auto', background: 'rgba(0,0,0,.6)' }} onClick={() => set({ photo: null })}>Remove photo</button></div>}
          <div className="row" style={{ gap: 8 }}>
            <PhotoPick has={!!e.photo} label="dish" onPhoto={d => { set({ photo: d }); setPe(''); }} />

          </div>
          {pe && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }}>{pe}</div>}
          <div className="xs muted" style={{ fontWeight: 600 }}>{e.photo ? 'Illustration used if you remove the photo' : 'Or choose an illustration'}</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{ARTS.map(a => <button key={a} type="button" aria-pressed={e.art === a} aria-label={`Illustration ${a}`} onClick={() => set({ art: a })} style={{ width: 62, height: 62, borderRadius: 14, overflow: 'hidden', boxShadow: e.art === a ? '0 0 0 3px var(--brand2)' : 'none' }}><Art k={a} h={62} /></button>)}</div></div></Field>
        <div className="card row" style={{ padding: 14, gap: 12 }}><div className="grow"><b>Available now</b><div className="xs muted">Hide it without deleting.</div></div><Toggle on={e.on} set={v => set({ on: v })} label="Available now" /></div>
      </div>
    </Page>
  );
}

function Edit2() {
  const nav = useNav(), s = useStore(), e = s.ui.edit, [err, setErr] = useState(''), [del, setDel] = useState(false);
  if (!e) return <Page title="Dish" back><Empty icon="utensils" title="Nothing to edit" action="Back to menu" onAction={() => nav.reset('menu')} /></Page>;
  const set = p => A.ui({ edit: { ...e, ...p } });
  const num = k => <div className="grow" key={k}><Field label={{ kcal: 'Calories', protein: 'Protein (g)', carbs: 'Carbs (g)', fat: 'Fat (g)', fiber: 'Fibre (g)' }[k]}><TextInput inputMode="decimal" value={e[k] ?? ''} onChange={ev => set({ [k]: ev.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') })} aria-label={k} /></Field></div>;
  const hasA = a => (e.al || []).includes(a), hasT = t => (e.tags || []).includes(t);
  const save = () => {
    const nut = ['kcal', 'protein', 'carbs', 'fat', 'fiber'].map(k => e[k]); const some = nut.some(v => v !== '' && v != null), all = nut.every(v => v !== '' && v != null);
    if (some && !all) { setErr('Fill in all five nutrition values, or leave them all empty.'); return; }
    const dish = { ...e, price: parseInt(e.price, 10), name: String(e.name).trim(), desc: String(e.desc).trim() };
    ['kcal', 'protein', 'carbs', 'fat', 'fiber'].forEach(k => { if (all) dish[k] = parseFloat(e[k]); else delete dish[k]; });
    delete dish.new; const id = A.saveDish(dish); A.ui({ edit: null }); nav.replace('saved', { dish: id, isNew: !!e.new });
  };
  return (
    <Page title={e.new ? 'New dish' : 'Edit dish'} sub="Step 2 of 2 · Nutrition and allergens" back footer={<div className="col" style={{ gap: 8 }}><button type="button" className="btn" onClick={save}>Save dish</button>{!e.new && <button type="button" className="btn ghost" style={{ color: 'var(--danger)' }} onClick={() => setDel(true)}>Delete dish</button>}</div>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Progress v={1} />
        <Banner kind="info">Complete nutrition lets health-focused customers find this dish. Allergens are shown on every screen.</Banner>
        <p className="xs" style={{ color: 'var(--warn, #9a6b00)', fontWeight: 600 }}>Only enter numbers you know are true (recipe, lab test or packaging). Do not guess. A wrong figure can harm customers who rely on it. Use 0 where something is truly zero, or leave all five empty.</p>
        <div className="row" style={{ gap: 10 }}>{num('kcal')}{num('protein')}</div><div className="row" style={{ gap: 10 }}>{num('carbs')}{num('fat')}{num('fiber')}</div>
        {err && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600, marginTop: -6 }}>{err}</div>}
        <Field label="Contains allergens" hint="Be thorough. Seasoning cubes, oils and sauces count."><AllergenChips list={ALLERGENS} value={e.al || []} onToggle={a => set({ al: hasA(a) ? e.al.filter(x => x !== a) : [...(e.al || []), a] })} onAdd={a => set({ al: [...(e.al || []), a] })} /></Field>
        <Field label="Tags"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{['High protein', 'Low carb', 'Vegetarian', 'Spicy'].map(t => <Chip key={t} on={hasT(t)} onClick={() => set({ tags: hasT(t) ? e.tags.filter(x => x !== t) : [...(e.tags || []), t] })}>{t}</Chip>)}</div></Field>
      </div>
      {del && <Confirm title={`Delete ${e.name}?`} text="It disappears from your menu and customer searches. Past orders are not affected." confirm="Delete dish" danger onConfirm={() => { A.deleteDish(e.id); A.ui({ edit: null }); toast('Dish deleted'); nav.reset('menu'); }} onClose={() => setDel(false)} />}
    </Page>
  );
}

function Saved() {
  const nav = useNav(), s = useStore(), d = s.menu.find(x => x.id === nav.params.dish);
  return (
    <Page title={null} footer={<div className="col" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => nav.reset('menu')}>Back to menu</button><button type="button" className="btn sec" onClick={() => { A.ui({ edit: { new: true, name: '', cat: 'Mains', price: '', desc: '', art: 'jollof', tags: [], al: [], on: true } }); nav.reset('edit1'); }}>Add another dish</button></div>}>
      <div className="pad col" style={{ alignItems: 'center', textAlign: 'center', gap: 12, paddingTop: 80 }}>
        <SuccessMark /><h1 className="d" style={{ fontSize: 26 }}>{nav.params.isNew ? 'Dish added' : 'Dish updated'}</h1>
        {d && <><div className="muted">{d.name} · <span className="num">{naira(d.price)}</span></div>{d.ready ? <Pill kind="ok" icon="check">Visible in health searches</Pill> : <button type="button" className="pill warn" style={{ border: 0, cursor: 'pointer', height: 40, padding: '0 16px' }} onClick={() => { A.ui({ edit: { ...d, new: false } }); nav.go('edit2'); }}><Ic n="alert" s={15} w={2.4} />Add nutrition to appear in health searches<Ic n="right" s={15} /></button>}</>}
      </div>
    </Page>
  );
}

/* ---------------- analytics ---------------- */
function Analytics() {
  const s = useStore(), t = todayRest(s), orders = royalOrders(s).filter(o => o.status !== 'declined' && o.status !== 'new');
  const counts = {}; orders.forEach(o => o.items.forEach(i => { counts[i.name] = (counts[i.name] || 0) + i.q; }));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5), topMax = top[0] ? top[0][1] : 1;
  const day0 = new Date().setHours(0, 0, 0, 0), done = royalOrders(s).filter(o => o.status === 'delivered');
  const bars = Array.from({ length: 7 }, (_, i) => { const a = day0 - (6 - i) * 864e5, d = new Date(a); return { l: DAYS[d.getDay()].slice(0, 3), v: done.filter(o => o.t0 >= a && o.t0 < a + 864e5).reduce((x, o) => x + orderNet(o), 0) }; });
  const hz = byHour(done), pk = hz.peak, hmax = Math.max(...hz.hours.map(h => h.n), 1), costs = staffRoleOf(s) === 'owner' ? costShares(s, restId(s), 30) : null;
  const max = Math.max(...bars.map(b => b.v), 1);
  const rated = royalOrders(s).map(stars).filter(x => x != null), avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 4.6, rd = ratingDist(rated), rmax = Math.max(...rd.d, 1);
  return (
    <Page title="Analytics" sub="Today and this week">
      <div className="pad col" style={{ gap: 14 }}>
        <StandingCard role="restaurant" />
        <div className="row" style={{ gap: 8 }}><Stat v={naira(t.revenue)} l="Sales today" c="var(--ok)" /><Stat v={t.orders} l="Orders" /><Stat v={t.orders ? Math.round(t.completed / t.orders * 100) + '%' : '0%'} l="Completed" /></div>
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Sales, last 7 days</b><div className="xs muted">Delivered orders recorded in this app</div>
          <svg viewBox="0 0 300 130" style={{ width: '100%', marginTop: 8 }} role="img" aria-label="Sales for the last 7 days">{bars.map((b, i) => { const h = Math.max(3, (b.v / max) * 90); return <g key={i}><rect x={i * 43 + 8} y={104 - h} width={28} height={h} rx={7} fill={i === 6 ? 'var(--brand2)' : 'var(--surface2)'} /><text x={i * 43 + 22} y={122} textAnchor="middle" fontSize="10.5" fill="var(--ink3)">{b.l}</text></g>; })}</svg>
        </div>
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Top dishes</b>
          {!top.length && <div className="muted sm" style={{ marginTop: 8 }}>Sell something to see your best sellers.</div>}
          {top.map(([n, c]) => <div key={n} style={{ marginTop: 12 }}><div className="row between sm"><span>{n}</span><b className="num">{c}</b></div><Progress v={c / topMax} h={7} style={{ marginTop: 4 }} /></div>)}
        </div>
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Busy hours</b>
          {!hz.total ? <div className="muted sm" style={{ marginTop: 8 }}>Deliver some orders to see when you are busiest.</div> : <><div className="sm" style={{ marginTop: 6 }}>Busiest at <b>{hourLabel(pk.h)}</b> · {pk.n} {pk.n === 1 ? 'order' : 'orders'}</div>
            <svg viewBox="0 0 288 78" style={{ width: '100%', marginTop: 8 }} role="img" aria-label="Orders by hour of the day">{hz.hours.map((h, i) => { const ht = h.n ? Math.max(3, h.n / hmax * 52) : 0; return <g key={i}><title>{hourLabel(h.h) + ': ' + h.n}</title><rect x={i * 12 + 1} y={56 - ht} width={10} height={ht} rx={3} fill={h.h === pk.h ? 'var(--brand2)' : 'var(--surface2)'} />{h.h % 6 === 0 && <text x={i * 12 + 6} y={72} textAnchor="middle" fontSize="9" fill="var(--ink3)">{h.h}</text>}</g>; })}</svg>
            <div className="xs muted">From {hz.total} delivered orders. Hours are Lagos time.</div></>}
        </div>
        <div className="card" style={{ padding: 16 }}><div className="row" style={{ gap: 12 }}><div className="d num" style={{ fontSize: 32, fontWeight: 800 }}>{avg.toFixed(1)}</div><div><Stars v={avg} s={15} /><div className="xs muted" style={{ marginTop: 3 }}>Average customer rating{rd.n ? ` · ${rd.n} rated` : ' · no ratings yet'}</div></div></div>
          {rd.n > 0 && <div style={{ marginTop: 10 }}>{[5, 4, 3, 2, 1].map(n => <div key={n} className="row" style={{ gap: 8, marginTop: 5 }}><span className="xs num" style={{ width: 22 }}>{n}★</span><div className="grow"><Progress v={rd.d[n - 1] / rmax} h={7} /></div><span className="xs num muted" style={{ width: 20, textAlign: 'right' }}>{rd.d[n - 1]}</span></div>)}</div>}
        </div>
        {costs && costs.orders > 0 && <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Cost check, last 30 days</b>
          <div className="row" style={{ gap: 8, marginTop: 10 }}><Stat v={costs.net ? (costs.cogs / costs.net * 100).toFixed(0) + '%' : '—'} l="Food cost" /><Stat v={costs.net ? (costs.labour / costs.net * 100).toFixed(0) + '%' : '—'} l="Labour cost" /></div>
          <div className="xs muted" style={{ marginTop: 8 }}>Food cost covers {costs.costed} of {costs.units} items sold; dishes without a recipe cost nothing here, so it reads low. Labour is only what FoodVerse admin recorded as expenses.</div></div>}
      </div>
    </Page>
  );
}

/* ---------------- settings & sub-screens ---------------- */
function Settings() {
  const nav = useNav(), s = useStore(), r = s.rest, [out, setOut] = useState(false);
  return (
    <Page title="Settings">
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card row" style={{ padding: 16, gap: 14 }}><div className="ico-tile" style={{ width: 52, height: 52, borderRadius: 16 }}><Ic n="store" s={26} /></div><div className="grow"><b style={{ fontSize: 17 }}>{r.profile.name}</b><div className="xs muted">{r.profile.cuisine}</div></div><Pill kind={r.open ? 'ok' : ''}>{r.open ? 'Open' : 'Closed'}</Pill></div>
        {staffRoleOf(s) !== 'owner' && <Banner icon="users">You are signed in as {staffRoleOf(s)} staff. Some settings are for the owner only.</Banner>}
        {['owner', 'manager'].includes(staffRoleOf(s)) && <div className="card row" style={{ padding: 14, gap: 12 }}><div className="grow"><b>{r.open ? 'Open for orders' : 'Closed'}</b><div className="xs muted">{r.open ? 'Customers can order now. Switch off to close. Orders already accepted keep going.' : 'Customers can browse but not order. Switch on when you are ready.'}</div></div><Toggle on={r.open} set={v => { A.setOpen(v); toast(v ? 'You are open' : 'You are closed'); }} label="Open for orders" /></div>}
        <List>
          <ListRow icon="store" title="Restaurant profile" onClick={() => nav.go('rprofile')} />
          <ListRow icon="clock" title="Opening hours" onClick={() => nav.go('rhours')} />
          <ListRow icon="file" title="Documents" sub="Certificates, inspection and renewals" onClick={() => nav.go('rdocs')} />
          <ListRow icon="spark" title="Services" sub={`Catering ${r.services.catering ? 'on' : 'off'} · Chef jobs ${r.services.chef ? 'on' : 'off'}`} onClick={() => nav.go('services')} />
          {restCan(s, 'team') && <ListRow icon="users" title="Team" sub={`${r.team.length} {pl(r.team.length, 'member')}`} onClick={() => nav.go('rteam')} />}
          {restCan(s, 'team') && <ListRow icon="home" title="Branches" sub={OP.branchesOf(s, restId(s)).length ? OP.branchesOf(s, restId(s)).length + ' branch(es)' : 'Add your branches'} onClick={() => nav.go('rbranches')} />}
          {restCan(s, 'team') && <ListRow icon="utensils" title="Dine in and tables" sub={r.dine && r.dine.on ? `${r.dine.seats} seats · bookings on` : 'Bookings off'} onClick={() => nav.go('rtables')} />}
          {restCan(s, 'money') && <ListRow icon="bank" title="Payouts" sub={`Balance ${naira(r.balance)}`} onClick={() => nav.go('payouts')} />}
        </List>
        <List><AppearanceRow /><ListRow icon="bell" title="Notifications" onClick={() => nav.go('notifications')} /><ListRow icon="help" title="Help and support" onClick={() => nav.go('help')} /></List>
        <StorageCard />
        <div className="card col" style={{ padding: 16, gap: 8 }}><b>{A.acct.on() ? "Your account and phone push" : "Live server and phone push"}</b><LiveConnect email={s.session.email || ''} name={r.profile.name} /><div className="xs muted">Sign in with the account FoodVerse created for this restaurant, to take real orders and get phone push.</div></div>
        <List><ListRow icon="out" title="Sign out" danger chevron={false} onClick={() => setOut(true)} /></List>
      </div>
      {out && <Confirm title="Sign out?" text="Open orders keep running. Sign back in any time." confirm="Sign out" onConfirm={() => A.logout()} onClose={() => setOut(false)} />}
    </Page>
  );
}

function More() {
  return <MoreHub title="More" intro="Tools that help you run the day. Things you set once, like your profile, hours and payouts, are in Settings." groups={[
    { h: 'Sell more', rows: [
      { id: 'lc', icon: 'leaf', title: 'Last Call', sub: s => `${(s.lastcall ? s.lastcall.bags : []).filter(b => b.rest === restId(s) && b.status === 'open' && b.to > Date.now()).length} on sale · sell leftover food`, to: 'rlastcall' },
      { id: 'offers', icon: 'tag', title: 'Discounts', show: s => restCan(s, 'offers'), sub: s => `${(s.offers || []).filter(o => (o.by === 'rest:' + restId(s) || o.by === 'cat:royal') && o.on).length} active`, to: 'roffers' },
      { id: 'reviews', icon: 'star', title: 'Reviews', sub: 'What customers say', to: 'rreviews' },
    ] },
    { h: 'Run the kitchen', rows: [
      { id: 'batch', icon: 'box', title: 'Ingredients and batches', show: s => restCan(s, 'team'), sub: s => `${(s.rest.lots || []).length} recorded`, to: 'rbatch' },
      { id: 'roster', icon: 'cal', title: 'Shift plan', show: s => restCan(s, 'team'), sub: 'Who works which day', to: 'rroster' },
      { id: 'leave', icon: 'cal', title: 'Leave and attendance', show: s => restCan(s, 'team'), sub: s => `${(s.hr && s.hr.leave || []).filter(l => l.status === 'pending' && String(l.key).startsWith('rt:' + restId(s) + ':')).length} waiting`, to: 'rleave' },
    ] },
    { h: 'Stay on top', rows: [
      { id: 'attn', icon: 'bell', title: 'Attention centre', sub: 'Deadlines, complaints, sanctions, sound alerts', to: 'attention' },
      { id: 'mywork', node: nav => <MyWorkRow nav={nav} /> },
    ] },
  ]} />;
}

function RProfile() {
  const nav = useNav(), s = useStore(), p = s.rest.profile, [f, setF] = useState({ ...p }), [err, setErr] = useState({}), L = useEditLock(true);
  const save = () => { const er = {}; if (!f.name.trim()) er.name = 'Enter your restaurant name.'; if (!/^\+?[0-9 ]{10,16}$/.test(f.phone.trim())) er.phone = 'Enter a valid phone number.'; if (f.addr.trim().length < 8) er.addr = 'Enter your full address.'; setErr(er); if (Object.keys(er).length) return; A.updateRest({ ...f, name: f.name.trim() }); toast('Profile saved'); L.done(); };
  const u = k => e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: '' }); };
  return (
    <Page title="Restaurant profile" back footer={<EditBar L={L} testId="rprofile" saveLabel="Save changes" onSave={save} onCancel={() => { setF({ ...p }); setErr({}); }} />}>
      <LockFields L={L}><div className="pad col" style={{ gap: 14 }}>
        <Box title="Business" hint="What customers see on your page.">
          <Field label="Name" error={err.name}><TextInput value={f.name} onChange={u('name')} aria-label="Name" /></Field>
          <Field label="Cuisine"><TextInput value={f.cuisine} onChange={u('cuisine')} aria-label="Cuisine" /></Field>
          <Field label="About"><Text value={f.desc} onChange={v => setF({ ...f, desc: v })} label="About" /></Field>
        </Box>
        <Box title="Contact" hint="Where you are and how FoodVerse reaches you.">
          <Field label="Address" error={err.addr}><TextInput value={f.addr} onChange={u('addr')} aria-label="Address" /></Field>
          <Field label="Phone" error={err.phone}><TextInput type="tel" value={f.phone} onChange={u('phone')} aria-label="Phone" /></Field>
        </Box>
      </div></LockFields>
    </Page>
  );
}

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
function Hours() {
  const s = useStore(), h = s.rest.hours, days = Object.keys(h), L = useEditLock(true);
  const set = (d, p) => { const n = { ...h[d], ...p }; if (n.on && n.close <= n.open) { toast('Closing time must be after opening time', 'error'); return; } A.setHours(d, p); };
  return (
    <Page title="Opening hours" back sub="Customers only see you as open inside these hours" footer={<EditBar L={L} testId="hours" saveLabel="Done" onSave={() => { L.done(); toast('Hours saved'); }} />}>
      <LockFields L={L}><div className="pad col" style={{ gap: 10 }}>
        {days.map(d => <div key={d} className="card" style={{ padding: 14 }}>
          <div className="row between"><b>{d}</b><Toggle on={h[d].on} set={v => A.setHours(d, { on: v })} label={`${d} open`} /></div>
          {h[d].on ? <div className="row" style={{ gap: 10, marginTop: 10 }}>
            <div className="input grow" style={{ height: 44 }}><select value={h[d].open} onChange={e => set(d, { open: e.target.value })} aria-label={`${d} opens`}>{TIMES.map(t => <option key={t}>{t}</option>)}</select></div><span className="muted">to</span>
            <div className="input grow" style={{ height: 44 }}><select value={h[d].close} onChange={e => set(d, { close: e.target.value })} aria-label={`${d} closes`}>{TIMES.map(t => <option key={t}>{t}</option>)}</select></div>
          </div> : <div className="xs muted" style={{ marginTop: 4 }}>Closed all day</div>}
        </div>)}
      </div></LockFields>
    </Page>
  );
}

function CourierEta({ show }) {
  const [e, setE] = useState(null);
  useEffect(() => { if (!show) return; let on = true, t; const go = async () => { const r = await A.courierEta(); if (on) { setE(r); t = setTimeout(go, 20000); } }; go(); return () => { on = false; clearTimeout(t); }; }, [show]);
  if (!show || !e) return null;
  return <div className="xs" role="status" data-testid="courier-eta" style={{ background: 'var(--surface2, #f4f1ea)', padding: '6px 10px', borderRadius: 10 }}><b>Courier estimate.</b> {etaText(e)} <span className="muted">This is a straight-line estimate, not a promise.</span></div>;
}
function SiteCode() {
  const [c, setC] = useState(null);
  useEffect(() => { let on = true, t; const go = async () => { const r = await A.siteCode(); if (on) { setC(r); t = setTimeout(go, 2000); } }; go(); return () => { on = false; clearTimeout(t); }; }, []);
  return (<div className="card col" style={{ padding: 12, gap: 4, alignItems: 'center' }} aria-live="off"><div className="xs muted">Code for staff signing in now</div><b className="num" style={{ fontSize: 30, letterSpacing: 4 }} data-testid="site-code">{c && c.code ? c.code.slice(0, 3) + ' ' + c.code.slice(3) : '…'}</b><div className="xs muted">{c && c.error ? c.error : c && c.left != null ? 'Changes in ' + c.left + ' s' : ''}</div></div>);
}
function GeoCard() {
  const s = useStore(), r = s.rest, g = r.geo || { on: false, radius: 150 }, team = r.team, [busy, setBusy] = useState(false);
  const say = x => toast(x.error || 'Saved', x.error ? 'error' : undefined);
  const here = () => { if (!navigator.geolocation) return toast('This browser cannot share a location.', 'error'); setBusy(true); navigator.geolocation.getCurrentPosition(p => { setBusy(false); if (p.coords.accuracy > 100) return toast('Location is only accurate to about ' + Math.round(p.coords.accuracy) + ' m. Try again outdoors or near a window.', 'error'); say(A.geoCfg({ lat: p.coords.latitude, lng: p.coords.longitude })); }, e => { setBusy(false); toast(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings.' : 'Could not get your location.', 'error'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }); };
  return (<div className="card col" style={{ padding: 16, gap: 10 }}>
    <div className="row between"><div className="grow"><b>Sign in at work only</b><div className="xs muted">Staff who work on site can only clock in when they are at the restaurant.</div></div><Toggle on={!!g.on} set={v => say(A.geoCfg({ on: v }))} label="Sign in at work only" /></div>
    <div className="xs muted">{g.lat != null ? 'Restaurant spot saved.' : 'Restaurant spot not set.'} Stand at the restaurant, then tap the button.</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="btn" disabled={busy} onClick={here}>{busy ? 'Finding you…' : 'Use where I am now'}</button></div>
    <Field label="Allowed distance"><Seg options={[{ v: 50, label: '50 m' }, { v: 100, label: '100 m' }, { v: 150, label: '150 m' }, { v: 300, label: '300 m' }]} value={g.radius} onChange={v => say(A.geoCfg({ radius: v }))} /></Field>
    {g.on && <div className="row between"><div className="grow"><b>Ask for an on-site code</b><div className="xs muted">A code that changes every minute, shown on this screen. Staff must type it to sign in, so a faked location is not enough.</div></div><Toggle on={!!g.siteCode} set={v => say(A.geoCfg({ siteCode: v }))} label="Ask for an on-site code" /></div>}
    {g.on && <div className="row between"><div className="grow"><b>Ask for a daily badge check</b><div className="xs muted">Every worker gets their own badge code each day. A manager on site checks it before the worker can clock in, so nobody can clock in for someone else.</div></div><Toggle on={!!g.badge} set={v => say(A.geoCfg({ badge: v }))} label="Ask for a daily badge check" /></div>}
    {g.on && g.siteCode && <SiteCode />}
    {g.on && team.length > 0 && <div className="col" style={{ gap: 6 }}><div className="xs muted">Switch on for people who work from home, so they can clock in from anywhere.</div>{team.map(t => <div key={t.id} className="row between"><span>{t.name}</span><span className="row xs muted" style={{ gap: 8 }}>Works remotely<Toggle on={!!t.remote} set={v => say(A.teamRemote(t.id, v))} label={"Works from home: " + t.name} /></span></div>)}</div>}
    <div className="xs faint">Phones report location from their own GPS. A modified phone can fake it, so treat this as a check, not proof. The on-site code makes faking harder, but a person could still pass the code to a friend. Only the distance at sign-in is saved, never a trail.</div>
  </div>);
}
function Team() {
  const s = useStore(), team = s.rest.team, [add, setAdd] = useState(false), [rm, setRm] = useState(null);
  const [n, setN] = useState(''), [role, setRole] = useState('Kitchen'), [c, setC] = useState(''), [err, setErr] = useState(''), [pwd, setPwd] = useState('');
  const submit = () => { if (n.trim().length < 2) return setErr('Enter a name.'); if (!/^([^\s@]+@[^\s@]+\.[^\s@]{2,}|\+?[0-9 ]{10,16})$/.test(c.trim())) return setErr('Enter a valid email or phone number.'); const r = A.addTeam({ name: n.trim(), role, contact: c.trim(), password: pwd || undefined }); if (r.error) return setErr(r.error); setAdd(false); setN(''); setC(''); setPwd(''); setErr(''); toast(pwd ? 'Member added with a sign-in' : 'Invite sent'); };
  return (
    <Page title="Team" back right={<button type="button" className="iconbtn" aria-label="Add a member" onClick={() => setAdd(true)}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        <GeoCard />
        {!team.length && <Empty icon="users" title="No team yet" text="Invite a manager or kitchen staff." action="Invite someone" onAction={() => setAdd(true)} />}
        <List>{team.map(t => <ListRow key={t.id} icon="user" title={t.name} sub={`${t.role} · ${t.contact}${s.accounts.some(a => a.staffOf && a.email === String(t.contact).trim().toLowerCase()) ? ' · can sign in' : ''}`} right={<button type="button" className="iconbtn" aria-label={`Remove ${t.name}`} onClick={() => setRm(t)}><Ic n="trash" s={17} /></button>} chevron={false} />)}</List>
      </div>
      {add && <Sheet close={() => setAdd(false)} label="Add team member"><h2 className="d" style={{ marginBottom: 10 }}>Invite a team member</h2><div className="col" style={{ gap: 12 }}><Field label="Name"><TextInput value={n} onChange={e => setN(e.target.value)} aria-label="Name" /></Field><Field label="Role"><Seg options={['Manager', 'Kitchen', 'Cashier']} value={role} onChange={setRole} /></Field><Field label="Email or phone" error={err}><TextInput value={c} onChange={e => { setC(e.target.value); setErr(''); }} aria-label="Contact" /></Field>{/@/.test(c) && <Field label="Sign-in password (optional)"><TextInput value={pwd} onChange={e => { setPwd(e.target.value); setErr(''); }} aria-label="Sign-in password" placeholder="8 or more characters" /></Field>}</div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={submit}>Send invite</button></Sheet>}
      {rm && <Confirm title={`Remove ${rm.name}?`} text="They lose access straight away." confirm="Remove" danger onConfirm={() => { const x = A.removeTeam(rm.id); setRm(null); toast(x.error || 'Removed', x.error ? 'error' : undefined); }} onClose={() => setRm(null)} />}
    </Page>
  );
}

function Roster() {
  const s = useStore(), team = s.rest.team, ro = s.rest.roster || {}, ck = rosterChecks(team, ro, s.rest.hours);
  return (
    <Page title="Shift plan" back right={team.length ? <button type="button" className="chip-btn" onClick={() => A.clearRoster()}>Clear week</button> : null}>
      <div className="pad col" style={{ gap: 12 }}>
        {!team.length && <Empty icon="users" title="No team yet" text="Add your team first, then plan their week." />}
        <div className="xs faint">Tap a day to change it: Off, Morning 07:00–15:00, Evening 15:00–23:00, Full day 10:00–22:00. The plan is for your own use and does not change anyone's access.</div>
        {team.map(m => { const r = ro[m.id] || {}, p = ck.per[m.id]; return (<div key={m.id} className="card col" style={{ padding: 12, gap: 8 }}>
          <div className="row between"><b>{m.name}</b><span className="xs faint">{m.role} · {p.days} days · {p.hrs} h</span></div>
          <div className="row" style={{ gap: 4 }}>{WEEK.map(d => { const v = r[d] || 'off'; return <button key={d} type="button" className="btn" aria-label={`${m.name} ${d}: ${SHIFTS[v].l}`} onClick={() => A.setShift(m.id, d, NEXT[v])} style={{ flex: 1, padding: '6px 0', minHeight: 44, fontSize: 11, lineHeight: 1.2, background: v === 'off' ? undefined : 'var(--brand, #0f6b4a)', color: v === 'off' ? undefined : '#fff' }}>{d}<br />{v === 'off' ? '–' : v === 'am' ? 'AM' : v === 'pm' ? 'PM' : 'All'}</button>; })}</div>
        </div>); })}
        {ck.flags.length > 0 && <div className="card col" style={{ padding: 12, gap: 6 }}><b>Check these</b>{ck.flags.map(f => <div key={f.k} className="xs"><b>{f.t}.</b> <span className="faint">{f.sub}</span></div>)}</div>}
        {team.length > 0 && !ck.flags.length && <div className="xs faint">No gaps or long weeks found.</div>}
        <div className="xs faint">These are scheduling checks only. Confirm hours and rest days against your staff agreements and Nigerian labour rules.</div>
      </div>
    </Page>
  );
}

const SEED_REV = [['Tomiwa A.', 5, 'Jollof was smoky and hot. Packed well.'], ['Chinedu O.', 4, 'Great egusi, a bit late on a busy night.'], ['Halima B.', 5, 'They respected my peanut allergy note.']];
function RReviews() {
  const s = useStore(), live = royalOrders(s).filter(o => stars(o) != null).map(o => [o.cust, stars(o), (o.rating && o.rating.text) || '', o]), [rp, setRp] = useState({});
  const rows = [...live, ...SEED_REV], avg = rows.reduce((t, r) => t + r[1], 0) / rows.length;
  return (
    <Page title="Reviews" back>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="card row" style={{ padding: 16, gap: 16 }}><div className="d num" style={{ fontSize: 40, fontWeight: 800 }}>{avg.toFixed(1)}</div><div><Stars v={avg} s={16} /><div className="xs muted" style={{ marginTop: 4 }}>{rows.length} recent reviews</div></div></div>
        {rows.map((r, i) => <div key={i} className="card" style={{ padding: 14 }}><div className="row between"><b>{r[0]}</b><Stars v={r[1]} s={13} /></div><p className="sm muted" style={{ marginTop: 6, lineHeight: 1.45 }}>{r[2] || 'No comment.'}</p>{r[3] && r[3].rating && r[3].rating.aspects && Object.keys(r[3].rating.aspects).length > 0 && <div className="xs muted">{ASPECTS.filter(([k]) => r[3].rating.aspects[k]).map(([k, l]) => l + ' ' + r[3].rating.aspects[k] + '/5').join(' · ')}</div>}{r[3] && r[3].rating && r[3].rating.reply && <div className="xs" style={{ marginTop: 6 }}><b>Your reply:</b> {r[3].rating.reply.text}</div>}{r[3] && typeof r[3].rating === 'object' && !r[3].rating.reply && <div className="row" style={{ gap: 6, marginTop: 8 }}><input aria-label={'Reply to ' + r[0]} value={rp[r[3].id] || ''} onChange={e => setRp({ ...rp, [r[3].id]: e.target.value })} placeholder="Reply to this review" style={{ flex: 1, padding: 8, borderRadius: 8 }} maxLength={400} /><button type="button" className="btn sec sm" onClick={() => { const x = A.respondReview(r[3].id, rp[r[3].id]); if (x && x.error) toast(x.error, 'error'); else toast('Reply sent'); }}>Reply</button></div>}</div>)}
      </div>
    </Page>
  );
}

function Locked() { return <Page title="Owner only" back><div className="pad"><Empty icon="lock" title="Not available for your role" text="Ask the restaurant owner if you need this." /></div></Page>; }
const gated = (perm, C) => function Gated(p) { const s = useStore(); return restCan(s, perm) ? <C {...p} /> : <Locked />; };
export const RESTAURANT = {
  root: 'orders',
  tabs: [
    { id: 'orders', label: 'Orders', ic: 'receipt', to: 'orders', roots: ['orders', 'enquiries', 'services', 'cjobs', 'cdash'] },
    { id: 'menu', label: 'Menu', ic: 'utensils', to: 'menu', roots: ['menu'] },
    { id: 'analytics', label: 'Analytics', ic: 'chart', to: 'analytics', roots: ['analytics'], show: s => restCan(s, 'analytics') },
    { id: 'more', label: 'More', ic: 'more', to: 'more', roots: ['more', 'rlastcall', 'roffers', 'rreviews', 'rbatch', 'rroster', 'rleave', 'attention', 'mywork'] },
    { id: 'settings', label: 'Settings', ic: 'gear', to: 'settings', roots: ['settings'] },
  ],
  badges: s => ({ orders: (s.orders.filter(o => o.rest === restId(s) && o.status === 'new').length + royalCaterings(s).filter(b => b.status === 'requested').length + chefBookings(s, kitId(restId(s))).filter(b => ['requested', 'countered'].includes(b.status)).length) || null }),
  screens: {
    ...LASTCALL_REST, mywork: MyWork, rleave: gated('team', LeaveDesk), attention: () => <AttentionScreen role="restaurant" />, rdocs: () => <DocumentsScreen role="restaurant" />,
    orders: Orders, rorder: OrderDetail, menu: Menu, edit1: Edit1, edit2: Edit2, saved: Saved, analytics: gated('analytics', Analytics), settings: Settings, more: More, rprofile: RProfile, rhours: Hours, roffers: gated('offers', RestOffers), rteam: gated('team', Team), rbatch: gated('team', Batches), rtables: gated('team', Tables), rbranches: gated('team', Branches), rroster: gated('team', Roster), rreviews: RReviews, ...RCATER_SCREENS, ...KITCHEN_SCREENS,
    notifications: () => <NotificationsScreen role="restaurant" />, help: () => <HelpScreen role="restaurant" />, payouts: gated('money', () => <PayoutsScreen role="restaurant" />),
  },
  menu: [['orders', 'Orders'], ['rorder', 'Order detail', s => ({ order: (royalOrders(s).find(o => o.status === 'new') || royalOrders(s)[0] || {}).id })], ['menu', 'Menu'], ['rlastcall', 'Last Call'], ['edit1', 'Add or edit dish', s => { A.ui({ edit: { new: true, name: '', cat: 'Mains', price: '', desc: '', art: 'jollof', tags: [], al: [], on: true } }); return {}; }], ['analytics', 'Analytics'], ['settings', 'Settings'], ['rprofile', 'Profile'], ['rhours', 'Opening hours'], ['rteam', 'Team'], ['rtables', 'Dine in and tables'], ['rbranches', 'Branches'], ['rreviews', 'Reviews'], ['payouts', 'Payouts'], ['notifications', 'Notifications'], ['help', 'Help'], ...RCATER_MENU, ...KITCHEN_MENU],
};
export const RESTAURANT_NOTES = {
  ...RCATER_NOTES,
  orders: ['Orders are grouped by what the kitchen must do next. Accept asks for a prep time.', 'Customer allergies are shown on every order card.', 'Open and busy switches change what customers see.'],
  rorder: ['Full order with a progress timeline and the chat with the customer.', 'The restaurant sees the delivery area, not the full address.'],
  menu: ['Search, filter by category and toggle availability in one tap.', 'Dishes without nutrition info are flagged because they are hidden from health searches.'],
  edit1: ['Two-step editor. Validation runs before you can continue.'],
  edit2: ['Nutrition is all-or-nothing so health matching stays accurate. Allergens feed the warnings customers see.'],
  saved: ['Confirmation says whether the dish is visible in health searches.'],
  analytics: ['Sales bars, top dishes and rating in one scroll.'],
  settings: ['Profile, hours, team, reviews and payouts.'],
  rhours: ['Closing must be after opening.'],
  roffers: ['You fund these offers. Customers see the lower price at once; pause or remove any time.'],
  rteam: ['Invite and remove staff, with confirmation.'],
  rbranches: ['Add branches, pause one that cannot take orders, and see how each is doing today.'],
  rtables: ['Set how many seats you have, see who is booked and seat guests with their code.'],
  rbatch: ['Record each batch with its lot number and date, list the ingredients in each dish, and recall a batch to tell the customers who got it.'],
};
