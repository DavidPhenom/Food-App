import React, { useState } from 'react';
import { useStore, A, royalOrders, todayRest, royalCaterings } from '../store';
import { RCATER_SCREENS, RCATER_MENU, RCATER_NOTES } from './rcater';
import { ALLERGENS } from '../data/seed';
import { Page, Pill, Chip, Toggle, Seg, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, Stars, SuccessMark, Art, Ic, useNav, toast, naira, NotificationsScreen, HelpScreen, PayoutsScreen } from '../core/ui';
import { ago, clock, countdown, DAYS } from '../core/format';

const FD = "'Bricolage Grotesque',system-ui,sans-serif";
const NEW = ['new'], PREP = ['prep'], READY = ['ready', 'pickedup'], DONE = ['delivered', 'declined', 'cancelled', 'rejected'];
const ST = { new: ['New', 'gold'], prep: ['Preparing', 'warn'], ready: ['Ready', 'ok'], pickedup: ['On the way', 'ok'], delivered: ['Delivered', 'ok'], declined: ['Declined', 'danger'], cancelled: ['Cancelled', 'danger'], rejected: ['Rejected', 'danger'] };
const Stat = ({ v, l, c }) => <div className="card grow" style={{ padding: '12px 10px' }}><div className="num" style={{ fontWeight: 800, fontSize: 19, color: c }}>{v}</div><div className="xs muted">{l}</div></div>;
const Text = ({ value, onChange, rows = 3, placeholder, label }) => <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={rows} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label} /></div>;
const stars = o => (o.rating == null ? null : typeof o.rating === 'number' ? o.rating : o.rating.stars);
const DECLINE = ['Out of stock', 'Kitchen is too busy', 'Closing soon', 'Item unavailable', 'Something else'];

/* ---------------- orders ---------------- */
function OrderActions({ o, big }) {
  const [acc, setAcc] = useState(false), [dec, setDec] = useState(false), [mins, setMins] = useState(20), [reason, setReason] = useState(DECLINE[0]);
  const cls = big ? 'btn' : 'btn sm';
  return (
    <>
      {o.status === 'new' && <div className="row" style={{ gap: 8 }}><button type="button" className={cls} style={big ? undefined : { flex: 1 }} onClick={() => setAcc(true)}>Accept</button><button type="button" className={cls + ' danger'} style={big ? { width: 110 } : { flex: 1 }} onClick={() => setDec(true)}>Decline</button></div>}
      {o.status === 'prep' && <button type="button" className={cls} style={big ? undefined : { width: '100%' }} onClick={() => { A.markReady(o.id); toast('Marked ready'); }}><Ic n="check" s={18} />Mark ready</button>}
      {o.status === 'ready' && <button type="button" className={cls + ' sec'} style={big ? undefined : { width: '100%' }} onClick={() => { A.notifyCourier(o.id); toast(o.courier ? `${o.courier.name} notified` : 'Couriers nearby notified'); }}><Ic n="bike" s={18} />{o.courier ? `Nudge ${o.courier.name}` : 'Notify couriers'}</button>}
      {acc && <Sheet close={() => setAcc(false)} label="Accept order"><h2 className="d" style={{ marginBottom: 6 }}>Accept {o.id}</h2><p className="muted sm" style={{ marginBottom: 12 }}>How long will it take to prepare?</p><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{[10, 20, 30, 45].map(m => <Chip key={m} on={mins === m} onClick={() => setMins(m)}>{m} min</Chip>)}</div>{o.allergy && <Banner kind="warn" style={{ marginTop: 12 }}>Customer allergy: {o.allergy}. Confirm your kitchen can handle it.</Banner>}<button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => { A.acceptOrder(o.id, mins); setAcc(false); toast(`Accepted. ${mins} min prep.`); }}>Accept order</button></Sheet>}
      {dec && <Sheet close={() => setDec(false)} tall label="Decline order"><h2 className="d" style={{ marginBottom: 6 }}>Decline {o.id}</h2><p className="muted sm" style={{ marginBottom: 12 }}>The customer is refunded.</p><div className="col" style={{ gap: 8 }}>{DECLINE.map(r => <Chip key={r} on={reason === r} onClick={() => setReason(r)} style={{ height: 'auto', minHeight: 40, padding: '10px 16px', textAlign: 'left' }}>{r}</Chip>)}</div><button type="button" className="btn danger" style={{ marginTop: 14 }} onClick={() => { A.declineOrder(o.id, reason); setDec(false); toast('Order declined'); }}>Decline order</button></Sheet>}
    </>
  );
}

function Orders() {
  const nav = useNav(), s = useStore(), r = s.rest, all = royalOrders(s).sort((a, b) => b.t0 - a.t0);
  const [tab, setTab] = useState('new');
  const sets = { new: NEW, prep: PREP, ready: READY, done: DONE };
  const list = all.filter(o => sets[tab].includes(o.status));
  const cnt = k => all.filter(o => sets[k].includes(o.status)).length;
  const t = todayRest(s);
  return (
    <Page title="Orders" sub={r.profile.name} right={<button type="button" className="iconbtn" aria-label="Notifications" onClick={() => nav.go('notifications')}><Ic n="bell" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="card row" style={{ padding: 14, gap: 12 }}>
          <div className="grow"><b>{r.open ? (r.busy ? 'Open, busy' : 'Open') : 'Closed'}</b><div className="xs muted">{r.open ? (r.busy ? 'Longer prep times shown to customers.' : 'Taking orders.') : 'Customers cannot order.'}</div></div>
          <div className="col" style={{ gap: 6, alignItems: 'flex-end' }}><Toggle on={r.open} set={v => { A.setOpen(v); toast(v ? 'You are open' : 'You are closed'); }} label="Open for orders" />{r.open && <button type="button" className="xs link" aria-pressed={r.busy} onClick={() => A.setBusy(!r.busy)}>{r.busy ? 'Clear busy' : 'Mark busy'}</button>}</div>
        </div>
        <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('enquiries')}>
          <div className="ico-tile"><Ic n="users" s={20} /></div>
          <div className="grow"><b>Catering enquiries</b><div className="xs muted">{(() => { const c = royalCaterings(s), n = c.filter(b => b.status === 'requested').length, u = c.filter(b => ['confirmed', 'menu_sub', 'ready', 'serving'].includes(b.status)).length; return `${n} new · ${u} upcoming`; })()}</div></div>
          {royalCaterings(s).some(b => b.status === 'requested') && <Pill kind="gold">New</Pill>}<Ic n="right" s={17} c="var(--ink3)" />
        </button>
        <div className="row" style={{ gap: 8 }}><Stat v={t.orders} l="Orders today" /><Stat v={naira(t.revenue)} l="Sales today" c="var(--ok)" /></div>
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
      </div>
    </Page>
  );
}

function OrderDetail() {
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
      {chat && <ChatSheet thread={`order:${o.id}`} me="restaurant" title={o.cust} sub={`Order ${o.id}`} onClose={() => setChat(false)} quick={['Your order is being prepared', 'We are out of an item. Can we swap?']} />}
    </Page>
  );
}

/* ---------------- menu ---------------- */
function Menu() {
  const nav = useNav(), s = useStore(), [q, setQ] = useState(''), [cat, setCat] = useState('All');
  const dishes = s.menu.filter(d => d.rest === 'royal'), cats = ['All', ...new Set(dishes.map(d => d.cat))];
  const list = dishes.filter(d => (cat === 'All' || d.cat === cat) && d.name.toLowerCase().includes(q.trim().toLowerCase()));
  const need = dishes.filter(d => !d.ready).length;
  const open = d => { A.ui({ edit: { ...d, new: false } }); nav.go('edit1'); };
  return (
    <Page title="Menu" sub={`${dishes.length} dishes`} right={<button type="button" className="iconbtn" aria-label="Add a dish" onClick={() => { A.ui({ edit: { new: true, name: '', cat: 'Mains', price: '', desc: '', art: 'jollof', tags: [], al: [], on: true } }); nav.go('edit1'); }}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        {need > 0 && <Banner kind="warn">{need} dish{need > 1 ? 'es' : ''} need nutrition info. They are hidden from health searches.</Banner>}
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search your menu" aria-label="Search menu" />
        <div className="chips" style={{ margin: '0 -20px' }}>{cats.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)} icon={false}>{c}</Chip>)}</div>
        {!list.length && <Empty icon="utensils" title="No dishes" text="Try another search or add a dish." />}
        {list.map(d => (
          <div key={d.id} className="card row" style={{ padding: 10, gap: 12, opacity: d.on ? 1 : .6 }}>
            <button type="button" className="row grow" style={{ gap: 12, textAlign: 'left', minWidth: 0 }} onClick={() => open(d)} aria-label={`Edit ${d.name}`}>
              <div style={{ width: 62, height: 62, borderRadius: 14, overflow: 'hidden', flex: 'none' }}><Art k={d.art} h={62} /></div>
              <div style={{ minWidth: 0 }}><b style={{ fontSize: 14.5 }}>{d.name}</b><div className="xs muted">{d.cat} · <span className="num">{naira(d.price)}</span></div>{!d.ready && <Pill kind="warn" style={{ marginTop: 4 }}>Needs nutrition</Pill>}</div>
            </button>
            <Toggle on={d.on} set={v => { A.toggleDish(d.id, v); toast(v ? `${d.name} is available` : `${d.name} is hidden`); }} label={`${d.name} available`} />
          </div>
        ))}
      </div>
    </Page>
  );
}

const CATS = ['Mains', 'Snacks', 'Sides', 'Drinks', 'Grills'];
const ARTS = ['jollof', 'egusi', 'snail', 'akara', 'moimoi', 'chapman', 'suya', 'tilapia', 'ofada', 'pepper', 'efo', 'plantain'];
function Edit1() {
  const nav = useNav(), s = useStore(), e = s.ui.edit, [err, setErr] = useState({});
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
        <Field label="Picture" hint="Photo upload comes with the live service. Pick an illustration for now."><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{ARTS.map(a => <button key={a} type="button" aria-pressed={e.art === a} aria-label={`Illustration ${a}`} onClick={() => set({ art: a })} style={{ width: 62, height: 62, borderRadius: 14, overflow: 'hidden', boxShadow: e.art === a ? '0 0 0 3px var(--brand2)' : 'none' }}><Art k={a} h={62} /></button>)}</div></Field>
        <div className="card row" style={{ padding: 14, gap: 12 }}><div className="grow"><b>Available now</b><div className="xs muted">Hide it without deleting.</div></div><Toggle on={e.on} set={v => set({ on: v })} label="Available now" /></div>
      </div>
    </Page>
  );
}

function Edit2() {
  const nav = useNav(), s = useStore(), e = s.ui.edit, [err, setErr] = useState(''), [del, setDel] = useState(false);
  if (!e) return <Page title="Dish" back><Empty icon="utensils" title="Nothing to edit" action="Back to menu" onAction={() => nav.reset('menu')} /></Page>;
  const set = p => A.ui({ edit: { ...e, ...p } });
  const num = k => <div className="grow" key={k}><Field label={{ kcal: 'Calories', protein: 'Protein (g)', carbs: 'Carbs (g)', fat: 'Fat (g)', fiber: 'Fibre (g)' }[k]}><TextInput inputMode="numeric" value={e[k] ?? ''} onChange={ev => set({ [k]: ev.target.value.replace(/\D/g, '') })} aria-label={k} /></Field></div>;
  const hasA = a => (e.al || []).includes(a), hasT = t => (e.tags || []).includes(t);
  const save = () => {
    const nut = ['kcal', 'protein', 'carbs', 'fat', 'fiber'].map(k => e[k]); const some = nut.some(v => v !== '' && v != null), all = nut.every(v => v !== '' && v != null);
    if (some && !all) { setErr('Fill in all five nutrition values, or leave them all empty.'); return; }
    const dish = { ...e, price: parseInt(e.price, 10), name: String(e.name).trim(), desc: String(e.desc).trim() };
    ['kcal', 'protein', 'carbs', 'fat', 'fiber'].forEach(k => { if (all) dish[k] = parseInt(e[k], 10); else delete dish[k]; });
    delete dish.new; const id = A.saveDish(dish); A.ui({ edit: null }); nav.replace('saved', { dish: id, isNew: !!e.new });
  };
  return (
    <Page title={e.new ? 'New dish' : 'Edit dish'} sub="Step 2 of 2 · Nutrition and allergens" back footer={<div className="col" style={{ gap: 8 }}><button type="button" className="btn" onClick={save}>Save dish</button>{!e.new && <button type="button" className="btn ghost" style={{ color: 'var(--danger)' }} onClick={() => setDel(true)}>Delete dish</button>}</div>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Progress v={1} />
        <Banner kind="info">Complete nutrition lets health-focused customers find this dish. Allergens are shown on every screen.</Banner>
        <div className="row" style={{ gap: 10 }}>{num('kcal')}{num('protein')}</div><div className="row" style={{ gap: 10 }}>{num('carbs')}{num('fat')}{num('fiber')}</div>
        {err && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600, marginTop: -6 }}>{err}</div>}
        <Field label="Contains allergens" hint="Be thorough. Seasoning cubes, oils and sauces count."><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{ALLERGENS.map(a => <Chip key={a} warn on={hasA(a)} onClick={() => set({ al: hasA(a) ? e.al.filter(x => x !== a) : [...(e.al || []), a] })}>{a}</Chip>)}</div></Field>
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
        {d && <><div className="muted">{d.name} · <span className="num">{naira(d.price)}</span></div>{d.ready ? <Pill kind="ok" icon="check">Visible in health searches</Pill> : <Pill kind="warn" icon="alert">Add nutrition to appear in health searches</Pill>}</>}
      </div>
    </Page>
  );
}

/* ---------------- analytics ---------------- */
function Analytics() {
  const s = useStore(), t = todayRest(s), orders = royalOrders(s).filter(o => o.status !== 'declined' && o.status !== 'new');
  const counts = {}; orders.forEach(o => o.items.forEach(i => { counts[i.name] = (counts[i.name] || 0) + i.q; }));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5), topMax = top[0] ? top[0][1] : 1;
  const W = [.13, .12, .14, .16, .15, .18], rest = 6.2 * Math.max(t.revenue, 1);
  const bars = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return { l: DAYS[d.getDay()].slice(0, 3), v: i === 6 ? t.revenue : Math.round(rest * W[i] / 1000) * 1000 }; });
  const max = Math.max(...bars.map(b => b.v), 1);
  const rated = royalOrders(s).map(stars).filter(x => x != null), avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 4.6;
  return (
    <Page title="Analytics" sub="Today and this week">
      <div className="pad col" style={{ gap: 14 }}>
        <div className="row" style={{ gap: 8 }}><Stat v={naira(t.revenue)} l="Sales today" c="var(--ok)" /><Stat v={t.orders} l="Orders" /><Stat v={t.orders ? Math.round(t.completed / t.orders * 100) + '%' : '0%'} l="Completed" /></div>
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Sales, last 7 days</b>
          <svg viewBox="0 0 300 130" style={{ width: '100%', marginTop: 8 }} role="img" aria-label="Sales for the last 7 days">{bars.map((b, i) => { const h = Math.max(3, (b.v / max) * 90); return <g key={i}><rect x={i * 43 + 8} y={104 - h} width={28} height={h} rx={7} fill={i === 6 ? 'var(--brand2)' : 'var(--surface2)'} /><text x={i * 43 + 22} y={122} textAnchor="middle" fontSize="10.5" fill="var(--ink3)">{b.l}</text></g>; })}</svg>
        </div>
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Top dishes</b>
          {!top.length && <div className="muted sm" style={{ marginTop: 8 }}>Sell something to see your best sellers.</div>}
          {top.map(([n, c]) => <div key={n} style={{ marginTop: 12 }}><div className="row between sm"><span>{n}</span><b className="num">{c}</b></div><Progress v={c / topMax} h={7} style={{ marginTop: 4 }} /></div>)}
        </div>
        <div className="card row" style={{ padding: 16, gap: 12 }}><div className="d num" style={{ fontSize: 32, fontWeight: 800 }}>{avg.toFixed(1)}</div><div><Stars v={avg} s={15} /><div className="xs muted" style={{ marginTop: 3 }}>Average customer rating</div></div></div>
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
        <List>
          <ListRow icon="store" title="Restaurant profile" onClick={() => nav.go('rprofile')} />
          <ListRow icon="clock" title="Opening hours" onClick={() => nav.go('rhours')} />
          <ListRow icon="cal" title="Catering enquiries" sub="Events and guest rules" onClick={() => nav.go('enquiries')} />
          <ListRow icon="users" title="Team" sub={`${r.team.length} members`} onClick={() => nav.go('rteam')} />
          <ListRow icon="star" title="Reviews" onClick={() => nav.go('rreviews')} />
          <ListRow icon="bank" title="Payouts" sub={`Balance ${naira(r.balance)}`} onClick={() => nav.go('payouts')} />
        </List>
        <List><ListRow icon="bell" title="Notifications" onClick={() => nav.go('notifications')} /><ListRow icon="help" title="Help and support" onClick={() => nav.go('help')} /></List>
        <List><ListRow icon="out" title="Sign out" danger chevron={false} onClick={() => setOut(true)} /></List>
      </div>
      {out && <Confirm title="Sign out?" text="Open orders keep running. Sign back in any time." confirm="Sign out" onConfirm={() => A.logout()} onClose={() => setOut(false)} />}
    </Page>
  );
}

function RProfile() {
  const nav = useNav(), s = useStore(), p = s.rest.profile, [f, setF] = useState({ ...p }), [err, setErr] = useState({});
  const save = () => { const er = {}; if (!f.name.trim()) er.name = 'Enter your restaurant name.'; if (!/^\+?[0-9 ]{10,16}$/.test(f.phone.trim())) er.phone = 'Enter a valid phone number.'; if (f.addr.trim().length < 8) er.addr = 'Enter your full address.'; setErr(er); if (Object.keys(er).length) return; A.updateRest({ ...f, name: f.name.trim() }); toast('Profile saved'); nav.back(); };
  const u = k => e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: '' }); };
  return (
    <Page title="Restaurant profile" back footer={<button type="button" className="btn" onClick={save}>Save changes</button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Field label="Name" error={err.name}><TextInput value={f.name} onChange={u('name')} aria-label="Name" /></Field>
        <Field label="Cuisine"><TextInput value={f.cuisine} onChange={u('cuisine')} aria-label="Cuisine" /></Field>
        <Field label="Address" error={err.addr}><TextInput value={f.addr} onChange={u('addr')} aria-label="Address" /></Field>
        <Field label="Phone" error={err.phone}><TextInput type="tel" value={f.phone} onChange={u('phone')} aria-label="Phone" /></Field>
        <Field label="About"><Text value={f.desc} onChange={v => setF({ ...f, desc: v })} label="About" /></Field>
      </div>
    </Page>
  );
}

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
function Hours() {
  const s = useStore(), h = s.rest.hours, days = Object.keys(h);
  const set = (d, p) => { const n = { ...h[d], ...p }; if (n.on && n.close <= n.open) { toast('Closing time must be after opening time', 'error'); return; } A.setHours(d, p); };
  return (
    <Page title="Opening hours" back sub="Customers only see you as open inside these hours">
      <div className="pad col" style={{ gap: 10 }}>
        {days.map(d => <div key={d} className="card" style={{ padding: 14 }}>
          <div className="row between"><b>{d}</b><Toggle on={h[d].on} set={v => A.setHours(d, { on: v })} label={`${d} open`} /></div>
          {h[d].on ? <div className="row" style={{ gap: 10, marginTop: 10 }}>
            <div className="input grow" style={{ height: 44 }}><select value={h[d].open} onChange={e => set(d, { open: e.target.value })} aria-label={`${d} opens`}>{TIMES.map(t => <option key={t}>{t}</option>)}</select></div><span className="muted">to</span>
            <div className="input grow" style={{ height: 44 }}><select value={h[d].close} onChange={e => set(d, { close: e.target.value })} aria-label={`${d} closes`}>{TIMES.map(t => <option key={t}>{t}</option>)}</select></div>
          </div> : <div className="xs muted" style={{ marginTop: 4 }}>Closed all day</div>}
        </div>)}
      </div>
    </Page>
  );
}

function Team() {
  const s = useStore(), team = s.rest.team, [add, setAdd] = useState(false), [rm, setRm] = useState(null);
  const [n, setN] = useState(''), [role, setRole] = useState('Kitchen'), [c, setC] = useState(''), [err, setErr] = useState('');
  const submit = () => { if (n.trim().length < 2) return setErr('Enter a name.'); if (!/^([^\s@]+@[^\s@]+\.[^\s@]{2,}|\+?[0-9 ]{10,16})$/.test(c.trim())) return setErr('Enter a valid email or phone number.'); A.addTeam({ name: n.trim(), role, contact: c.trim() }); setAdd(false); setN(''); setC(''); setErr(''); toast('Invite sent'); };
  return (
    <Page title="Team" back right={<button type="button" className="iconbtn" aria-label="Add a member" onClick={() => setAdd(true)}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        {!team.length && <Empty icon="users" title="No team yet" text="Invite a manager or kitchen staff." action="Invite someone" onAction={() => setAdd(true)} />}
        <List>{team.map(t => <ListRow key={t.id} icon="user" title={t.name} sub={`${t.role} · ${t.contact}`} right={<button type="button" className="iconbtn" aria-label={`Remove ${t.name}`} onClick={() => setRm(t)}><Ic n="trash" s={17} /></button>} chevron={false} />)}</List>
      </div>
      {add && <Sheet close={() => setAdd(false)} label="Add team member"><h2 className="d" style={{ marginBottom: 10 }}>Invite a team member</h2><div className="col" style={{ gap: 12 }}><Field label="Name"><TextInput value={n} onChange={e => setN(e.target.value)} aria-label="Name" /></Field><Field label="Role"><Seg options={['Manager', 'Kitchen', 'Cashier']} value={role} onChange={setRole} /></Field><Field label="Email or phone" error={err}><TextInput value={c} onChange={e => { setC(e.target.value); setErr(''); }} aria-label="Contact" /></Field></div><button type="button" className="btn" style={{ marginTop: 14 }} onClick={submit}>Send invite</button></Sheet>}
      {rm && <Confirm title={`Remove ${rm.name}?`} text="They lose access straight away." confirm="Remove" danger onConfirm={() => { A.removeTeam(rm.id); setRm(null); toast('Removed'); }} onClose={() => setRm(null)} />}
    </Page>
  );
}

const SEED_REV = [['Tomiwa A.', 5, 'Jollof was smoky and hot. Packed well.'], ['Chinedu O.', 4, 'Great egusi, a bit late on a busy night.'], ['Halima B.', 5, 'They respected my peanut allergy note.']];
function RReviews() {
  const s = useStore(), live = royalOrders(s).filter(o => stars(o) != null).map(o => [o.cust, stars(o), (o.rating && o.rating.text) || '']);
  const rows = [...live, ...SEED_REV], avg = rows.reduce((t, r) => t + r[1], 0) / rows.length;
  return (
    <Page title="Reviews" back>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="card row" style={{ padding: 16, gap: 16 }}><div className="d num" style={{ fontSize: 40, fontWeight: 800 }}>{avg.toFixed(1)}</div><div><Stars v={avg} s={16} /><div className="xs muted" style={{ marginTop: 4 }}>{rows.length} recent reviews</div></div></div>
        {rows.map((r, i) => <div key={i} className="card" style={{ padding: 14 }}><div className="row between"><b>{r[0]}</b><Stars v={r[1]} s={13} /></div><p className="sm muted" style={{ marginTop: 6, lineHeight: 1.45 }}>{r[2] || 'No comment.'}</p></div>)}
      </div>
    </Page>
  );
}

export const RESTAURANT = {
  root: 'orders',
  tabs: [
    { id: 'orders', label: 'Orders', ic: 'receipt', to: 'orders', roots: ['orders', 'enquiries'] },
    { id: 'menu', label: 'Menu', ic: 'utensils', to: 'menu', roots: ['menu'] },
    { id: 'analytics', label: 'Analytics', ic: 'chart', to: 'analytics', roots: ['analytics'] },
    { id: 'settings', label: 'Settings', ic: 'gear', to: 'settings', roots: ['settings'] },
  ],
  badges: s => ({ orders: (s.orders.filter(o => o.rest === 'royal' && o.status === 'new').length + royalCaterings(s).filter(b => b.status === 'requested').length) || null }),
  screens: {
    orders: Orders, rorder: OrderDetail, menu: Menu, edit1: Edit1, edit2: Edit2, saved: Saved, analytics: Analytics, settings: Settings, rprofile: RProfile, rhours: Hours, rteam: Team, rreviews: RReviews, ...RCATER_SCREENS,
    notifications: () => <NotificationsScreen role="restaurant" />, help: () => <HelpScreen role="restaurant" />, payouts: () => <PayoutsScreen role="restaurant" />,
  },
  menu: [['orders', 'Orders'], ['rorder', 'Order detail', s => ({ order: (royalOrders(s).find(o => o.status === 'new') || royalOrders(s)[0] || {}).id })], ['menu', 'Menu'], ['edit1', 'Add or edit dish', s => { A.ui({ edit: { new: true, name: '', cat: 'Mains', price: '', desc: '', art: 'jollof', tags: [], al: [], on: true } }); return {}; }], ['analytics', 'Analytics'], ['settings', 'Settings'], ['rprofile', 'Profile'], ['rhours', 'Opening hours'], ['rteam', 'Team'], ['rreviews', 'Reviews'], ['payouts', 'Payouts'], ['notifications', 'Notifications'], ['help', 'Help'], ...RCATER_MENU],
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
  rteam: ['Invite and remove staff, with confirmation.'],
};
