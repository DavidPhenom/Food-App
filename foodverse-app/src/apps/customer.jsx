import React, { useState } from 'react';
import { useStore, A, dishOf, restOf, cartTotals, linePrice, activeOrder, myOrders, stageOf, etaOf } from '../store';
import { matchDish, searchDishes } from '../engine/match';
import { RESTAURANTS, EXTRAS } from '../data/seed';
import { Page, Pill, Chip, Seg, Stepper, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, SuccessMark, MapBg, routePoint, Art, Ic, useNav, toast, naira, NotificationsScreen, HelpScreen } from '../core/ui';
import { clock } from '../core/format';
import { ACCOUNT_SCREENS, ACCOUNT_NOTES, ACCOUNT_MENU } from './account';
import { HIRE_SCREENS, HIRE_NOTES, HIRE_MENU } from './hire';
import { CATER_SCREENS, CATER_NOTES, CATER_MENU } from './cater';
import { FD, Text, DishRow, MatchPill, conflictsOf, restOpen, ORDER_STATUS } from './foodkit';

const CATS = ['All', 'Mains', 'Grills', 'Snacks', 'Sides', 'Bowls', 'Drinks'];

/* ---------------- home ---------------- */
function Home() {
  const nav = useNav(), s = useStore(), u = s.user, [cat, setCat] = useState('All');
  const act = activeOrder(s), al = u.allergens || [];
  const addr = u.addresses.find(a => a.def) || u.addresses[0];
  const list = s.menu.filter(d => d.on && (cat === 'All' || d.cat === cat)).map(d => ({ d, m: matchDish(d, u) }))
    .sort((a, b) => (a.m && a.m.conflicts.length ? 1 : 0) - (b.m && b.m.conflicts.length ? 1 : 0) || (b.m ? b.m.score : 0) - (a.m ? a.m.score : 0));
  return (
    <Page title={null}>
      <div className="pad col" style={{ gap: 16 }}>
        <div className="row between">
          <button type="button" className="col" style={{ textAlign: 'left' }} onClick={() => nav.go('addresses')} aria-label="Change delivery address"><span className="xs muted">Deliver to</span><span className="row" style={{ gap: 4, fontWeight: 700 }}><Ic n="pin" s={16} c="var(--brand2)" />{addr ? addr.label : 'Add address'}<Ic n="down" s={15} /></span></button>
          <button type="button" className="iconbtn" aria-label="Notifications" onClick={() => nav.go('notifications')}><Ic n="bell" /></button>
        </div>
        <div><h1 className="d" style={{ fontSize: 28, lineHeight: 1.1 }}>Hungry, {u.name.split(' ')[0]}?</h1><p className="muted" style={{ marginTop: 4 }}>Food that fits your goals{al.length ? ' and keeps you clear of allergens' : ''}.</p></div>
        <button type="button" className="input" style={{ justifyContent: 'flex-start', color: 'var(--ink3)' }} onClick={() => nav.reset('search')} aria-label="Search dishes"><Ic n="search" s={19} />Try "high protein lunch, no shellfish"</button>
        {act && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: 'inset 0 0 0 2px var(--brand2)' }} onClick={() => nav.go('tracking', { order: act.id })}><div className="ico-tile"><Ic n="bike" s={20} /></div><div className="grow"><b>{ORDER_STATUS[act.status][0]}</b><div className="xs muted">{restOf(act.rest).short} · about {etaOf(act)} min</div></div><Ic n="right" s={17} c="var(--ink3)" /></button>}
        {al.length > 0 && <Banner kind="warn" icon="shield">Allergen guard on: <b>{al.join(', ').toLowerCase()}</b>. Dishes containing them are flagged in red.</Banner>}
        <button type="button" className="card row" style={{ padding: 16, gap: 14, textAlign: 'left', background: 'var(--btn)', color: 'var(--btn-ink)' }} onClick={() => nav.reset('chefs')}>
          <div className="ico-tile" style={{ background: 'rgba(255,255,255,.16)', color: 'inherit' }}><Ic n="chef" s={22} /></div>
          <div className="grow"><b style={{ fontSize: 16 }}>Hire a chef</b><div className="xs" style={{ opacity: .85 }}>A signed contract that enforces your allergies, diet and privacy.</div></div><Ic n="right" s={18} />
        </button>
        <button type="button" className="card row" style={{ padding: 16, gap: 14, textAlign: 'left' }} onClick={() => nav.reset('caterers')}>
          <div className="ico-tile"><Ic n="users" s={22} /></div>
          <div className="grow"><b style={{ fontSize: 16 }}>Hire a caterer</b><div className="xs muted">Weddings, birthdays and office lunches from 10 to 400+ guests, with per-guest allergy rules.</div></div><Ic n="right" s={18} c="var(--ink3)" />
        </button>
      </div>
      <Section title="Restaurants" style={{ margin: '24px 20px 12px' }}>{null}</Section>
      <div className="chips" style={{ gap: 12 }}>
        {RESTAURANTS.map(r => <button key={r.id} type="button" className="card col" style={{ width: 200, flex: 'none', overflow: 'hidden', textAlign: 'left' }} onClick={() => nav.go('restaurant', { id: r.id })} aria-label={`Open ${r.name}`}>
          <div style={{ height: 96 }}><Art k={r.art} h={96} /></div>
          <div style={{ padding: '10px 12px' }}><b>{r.short}</b>{r.id === 'royal' && !s.rest.open && <Pill kind="danger" style={{ marginLeft: 6 }}>Closed</Pill>}<div className="xs muted" style={{ marginTop: 2 }}>★ {r.rating} · {r.time} min · {r.dist}</div></div></button>)}
      </div>
      <Section title="Picked for you" style={{ margin: '24px 20px 12px' }}>{null}</Section>
      <div className="chips">{CATS.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)} icon={false}>{c}</Chip>)}</div>
      <div className="pad col" style={{ gap: 10, marginTop: 12 }}>
        {!list.length && <Empty icon="utensils" title="Nothing here" text="Try another category." />}
        {list.map(({ d }) => <DishRow key={d.id} d={d} s={s} />)}
      </div>
    </Page>
  );
}

/* ---------------- search ---------------- */
const IDEAS = ['High protein lunch, no shellfish', 'Low carb dinner under 8000', 'Vegetarian snacks', 'Gluten free'];
function Search() {
  const nav = useNav(), s = useStore(), [q, setQ] = useState(s.ui.query || '');
  const r = q.trim() ? searchDishes(s.menu, q, s.user) : null;
  return (
    <Page title="Search" sub="Describe what you want in plain words">
      <div className="pad col" style={{ gap: 12 }}>
        <TextInput icon="search" value={q} onChange={e => { setQ(e.target.value); A.ui({ query: e.target.value }); }} placeholder="High protein lunch, no shellfish" aria-label="Search" right={q && <button type="button" aria-label="Clear search" onClick={() => { setQ(''); A.ui({ query: '' }); }}><Ic n="x" s={17} /></button>} />
        {!r && <><div className="xs muted" style={{ fontWeight: 600 }}>Try</div><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{IDEAS.map(i => <Chip key={i} on={false} onClick={() => setQ(i)}>{i}</Chip>)}</div></>}
        {r && <>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{r.chips.map(c => <Pill key={c} kind="leaf">{c}</Pill>)}</div>
          {r.relaxed && <Banner kind="info">No exact match, so these are the closest dishes that meet your filters.</Banner>}
          {!r.results.length && <Empty icon="search" title="No dishes match" text="Loosen a filter, like the price or an exclusion." />}
          {r.results.map(({ dish }) => <DishRow key={dish.id} d={dish} s={s} />)}
          {r.hiddenNoNutrition > 0 && <div className="xs muted" style={{ textAlign: 'center' }}>{r.hiddenNoNutrition} dishes without nutrition info are not shown in health searches.</div>}
        </>}
      </div>
    </Page>
  );
}

/* ---------------- restaurant ---------------- */
function Restaurant() {
  const nav = useNav(), s = useStore(), r = restOf(nav.params.id || s.ui.rest) || RESTAURANTS[0];
  const [cat, setCat] = useState('All'), open = restOpen(s, r.id);
  const dishes = s.menu.filter(d => d.rest === r.id), cats = ['All', ...new Set(dishes.map(d => d.cat))];
  const list = dishes.filter(d => cat === 'All' || d.cat === cat);
  return (
    <Page title={r.name} sub={`${r.cuisine} · ${r.area}`} back>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="card row" style={{ padding: 14, gap: 16, justifyContent: 'space-around', textAlign: 'center' }}>{[[`★ ${r.rating}`, `${r.reviews} reviews`], [r.time + ' min', 'delivery'], [r.dist, 'away']].map(([a, b]) => <div key={b}><b className="num">{a}</b><div className="xs muted">{b}</div></div>)}</div>
        {!open && <Banner kind="danger">{r.short} is closed right now. You can browse, but not order.</Banner>}
        <div className="chips" style={{ margin: '0 -20px' }}>{cats.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)} icon={false}>{c}</Chip>)}</div>
        {list.map(d => <DishRow key={d.id} d={d} s={s} />)}
      </div>
    </Page>
  );
}

/* ---------------- dish detail ---------------- */
const SPICE = ['Mild', 'Medium', 'Hot'];
function Detail() {
  const nav = useNav(), s = useStore(), d = dishOf(s, nav.params.id || s.ui.dish);
  const [extras, setExtras] = useState([]), [spice, setSpice] = useState('Medium'), [q, setQ] = useState(1), [note, setNote] = useState(''), [warn, setWarn] = useState(false), [swap, setSwap] = useState(false);
  if (!d) return <Page title="Dish" back><Empty icon="utensils" title="Dish not found" /></Page>;
  const m = matchDish(d, s.user), cf = conflictsOf(d, s.user), r = restOf(d.rest), open = restOpen(s, d.rest);
  const ex = extras.reduce((t, e) => t + (EXTRAS.find(x => x[0] === e) || [0, 0])[1], 0), total = (d.price + ex) * q;
  const fav = s.user.favourites.includes(d.id);
  const add = (force = false) => {
    const res = A.addToCart(d.id, { q, extras, spice, note }, force);
    if (res.error) return toast(res.error, 'error');
    if (res.conflict) return setSwap(true);
    toast(`${d.name} added`); nav.go('cart');
  };
  const tryAdd = () => (cf.length && !warn ? setWarn(true) : add());
  return (
    <Page title={null} flush back={null} footer={<button type="button" className="btn" disabled={!d.on || !open} onClick={tryAdd}>{!d.on ? 'Sold out' : !open ? 'Restaurant closed' : `Add to cart · ${naira(total)}`}</button>}>
      <div style={{ position: 'relative', height: 260 }}><Art k={d.art} h={260} />
        <button type="button" className="iconbtn glass" style={{ position: 'absolute', top: 52, left: 20 }} aria-label="Go back" onClick={nav.back}><Ic n="back" /></button>
        <button type="button" className="iconbtn glass" style={{ position: 'absolute', top: 52, right: 20 }} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Save to favourites'} onClick={() => A.toggleFav(d.id)}><Ic n="heart" fill={fav ? 'var(--spice)' : 'none'} c={fav ? 'var(--spice)' : 'currentColor'} /></button>
      </div>
      <div className="pad col" style={{ gap: 16, marginTop: 18 }}>
        <div><div className="row between" style={{ alignItems: 'flex-start' }}><h1 className="d" style={{ fontSize: 26, lineHeight: 1.1 }}>{d.name}</h1><b className="num" style={{ fontSize: 20 }}>{naira(d.price)}</b></div><div className="sm muted" style={{ marginTop: 4 }}>{r.name} · ★ {d.rating}</div></div>
        <p className="muted" style={{ lineHeight: 1.5 }}>{d.desc}</p>
        {cf.length > 0 && <Banner kind="danger" icon="alert">Contains <b>{cf.join(', ').toLowerCase()}</b>, which you listed as an allergy. For serious allergies, <button type="button" className="link" onClick={() => nav.reset('chefs')}>hire a chef under contract</button>.</Banner>}
        {m ? <div className="card" style={{ padding: 16 }}>
          <div className="row between" style={{ marginBottom: 10 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Fit with your goals</b><MatchPill d={d} user={s.user} /></div>
          {m.parts.map(p => <div key={p.k} className="row" style={{ gap: 10, padding: '6px 0', alignItems: 'flex-start' }}><Ic n={p.st === 1 ? 'check' : p.st === .5 ? 'info' : 'alert'} s={18} c={p.st === 1 ? 'var(--ok)' : p.st === .5 ? 'var(--gold)' : 'var(--danger)'} style={{ marginTop: 1 }} /><div className="grow sm"><div className="row between"><b>{p.label}</b><span className="num">{p.value}</span></div><div className="xs muted">{p.note}</div></div></div>)}
        </div> : <Banner kind="info">This restaurant has not added nutrition info yet, so we cannot score it.</Banner>}
        {d.ready && <div className="row" style={{ gap: 8 }}>{[['Calories', d.kcal], ['Protein', d.protein + 'g'], ['Carbs', d.carbs + 'g'], ['Fat', d.fat + 'g']].map(([l, v]) => <div key={l} className="card grow" style={{ padding: '10px 6px', textAlign: 'center' }}><div className="num" style={{ fontWeight: 800 }}>{v}</div><div className="xs muted">{l}</div></div>)}</div>}
        <div><div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Allergens</div><div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{d.al.length ? d.al.map(a => <Pill key={a} kind={cf.includes(a) ? 'danger' : 'warn'} icon="alert">{a}</Pill>) : <Pill kind="ok" icon="check">None declared</Pill>}</div></div>
        <Field label="Extras"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{EXTRAS.map(([n, p]) => <Chip key={n} on={extras.includes(n)} onClick={() => setExtras(extras.includes(n) ? extras.filter(x => x !== n) : [...extras, n])}>{n} +{naira(p)}</Chip>)}</div></Field>
        <Field label="Spice level"><Seg options={SPICE} value={spice} onChange={setSpice} /></Field>
        <Field label="Note for the kitchen"><TextInput value={note} onChange={e => setNote(e.target.value)} placeholder="No onions please" aria-label="Note for the kitchen" /></Field>
        <div className="row between card" style={{ padding: '10px 14px' }}><b>Quantity</b><Stepper value={q} onChange={setQ} max={20} /></div>
      </div>
      {warn && <Confirm title="Contains your allergen" text={`${d.name} contains ${cf.join(', ').toLowerCase()}. The restaurant is told about your allergy, but we cannot guarantee a kitchen is free of it. Add it anyway?`} confirm="Add anyway" cancel="Choose something else" danger onConfirm={() => { setWarn(false); add(); }} onClose={() => setWarn(false)} />}
      {swap && <Confirm title="Start a new cart?" text={`Your cart has items from another restaurant. Adding ${d.name} clears it.`} confirm="Start new cart" onConfirm={() => { setSwap(false); add(true); }} onClose={() => setSwap(false)} />}
    </Page>
  );
}

/* ---------------- cart ---------------- */
function Cart() {
  const nav = useNav(), s = useStore(), c = s.cart, t = cartTotals(s), [code, setCode] = useState(''), [err, setErr] = useState('');
  const r = c.rest && restOf(c.rest), open = c.rest ? restOpen(s, c.rest) : true;
  const bad = c.lines.filter(l => conflictsOf(dishOf(s, l.id) || { al: [] }, s.user).length);
  const apply = () => { const x = A.promo(code); if (x.error) return setErr(x.error); setErr(''); setCode(''); toast(`${x.code} applied`); };
  if (!c.lines.length) return <Page title="Cart"><Empty icon="bag" title="Your cart is empty" text="Add dishes you love and they show up here." action="Browse food" onAction={() => nav.reset('home')} /></Page>;
  return (
    <Page title="Cart" sub={r && r.name} footer={<button type="button" className="btn" disabled={!open} onClick={() => nav.go('checkout')}>{open ? `Checkout · ${naira(t.total)}` : 'Restaurant closed'}</button>}>
      <div className="pad col" style={{ gap: 12 }}>
        {!open && <Banner kind="danger">This restaurant is closed right now.</Banner>}
        {bad.length > 0 && <Banner kind="warn" icon="alert">{bad.length} item{bad.length > 1 ? 's' : ''} contain your allergens. You can remove or keep them at checkout.</Banner>}
        {c.lines.map(l => { const d = dishOf(s, l.id); if (!d) return null; const cf = conflictsOf(d, s.user); return (
          <div key={l.key} className="card row" style={{ padding: 10, gap: 12 }}>
            <div style={{ width: 66, height: 66, borderRadius: 14, overflow: 'hidden', flex: 'none' }}><Art k={d.art} h={66} /></div>
            <div className="grow" style={{ minWidth: 0 }}><b>{d.name}</b>{(l.extras.length > 0 || l.note) && <div className="xs muted">{[...l.extras, l.note].filter(Boolean).join(', ')}</div>}{cf.length > 0 && <Pill kind="danger" icon="alert" style={{ marginTop: 3 }}>{cf.join(', ')}</Pill>}<div className="num sm" style={{ marginTop: 3, fontWeight: 700 }}>{naira(linePrice(s, l))}</div></div>
            <Stepper value={l.q} min={0} onChange={v => A.setQty(l.key, v)} label={`Quantity of ${d.name}`} />
          </div>); })}
        <div className="card" style={{ padding: 14 }}>
          {c.promo ? <div className="row between"><span className="row" style={{ gap: 8 }}><Ic n="tag" s={18} c="var(--ok)" /><b>{c.promo}</b><span className="xs muted">applied</span></span><button type="button" className="link" onClick={() => A.clearPromo()}>Remove</button></div>
            : <><div className="row" style={{ gap: 8 }}><div className="grow"><TextInput icon="tag" value={code} onChange={e => { setCode(e.target.value); setErr(''); }} placeholder="Promo code" aria-label="Promo code" onKeyDown={e => e.key === 'Enter' && apply()} /></div><button type="button" className="btn sm" onClick={apply} disabled={!code.trim()}>Apply</button></div>{err && <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600, marginTop: 6 }}>{err}</div>}<div className="xs faint" style={{ marginTop: 6 }}>Try WELCOME10 or FVHEALTH</div></>}
        </div>
        <div className="card col sm" style={{ padding: 16, gap: 8 }}>
          <div className="row between"><span className="muted">Subtotal</span><span className="num">{naira(t.sub)}</span></div>
          <div className="row between"><span className="muted">Delivery</span><span className="num">{naira(t.fee)}</span></div>
          {t.disc > 0 && <div className="row between"><span className="muted">Promo</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(t.disc)}</span></div>}
          <Divider /><div className="row between"><b>Total</b><b className="num" style={{ fontSize: 18 }}>{naira(t.total)}</b></div>
        </div>
        <button type="button" className="link" style={{ alignSelf: 'center' }} onClick={() => { A.clearCart(); toast('Cart cleared'); }}>Clear cart</button>
      </div>
    </Page>
  );
}

/* ---------------- checkout ---------------- */
const TIPS = [0, 200, 500, 1000];
function Checkout() {
  const nav = useNav(), s = useStore(), u = s.user, t = cartTotals(s), c = s.cart;
  const [addrId, setAddr] = useState((u.addresses.find(a => a.def) || u.addresses[0] || {}).id), [payId, setPay] = useState((u.payments.find(p => p.def) || u.payments[0] || {}).id);
  const [tip, setTip] = useState(500), [when, setWhen] = useState('now'), [ack, setAck] = useState(false), [busy, setBusy] = useState(false);
  const bad = c.lines.filter(l => conflictsOf(dishOf(s, l.id) || { al: [] }, u).length);
  const open = c.rest ? restOpen(s, c.rest) : true;
  if (!c.lines.length) return <Page title="Checkout" back><Empty icon="bag" title="Nothing to check out" action="Browse food" onAction={() => nav.reset('home')} /></Page>;
  const place = () => {
    if (!addrId) return toast('Add a delivery address first', 'error');
    if (!payId) return toast('Add a payment method first', 'error');
    if (bad.length && !ack) return toast('Please confirm the allergy warning', 'error');
    setBusy(true);
    setTimeout(() => { const r = A.placeOrder({ addressId: addrId, payId, tip, when }); setBusy(false); if (r.error) return toast(r.error, 'error'); nav.replace('confirmed', { order: r.id }); }, 700);
  };
  return (
    <Page title="Checkout" back footer={<button type="button" className="btn" disabled={busy || !open} onClick={place}>{busy ? 'Placing order…' : `Place order · ${naira(t.total + tip)}`}</button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Section title="Deliver to" action="Manage" onAction={() => nav.go('addresses')} style={{ margin: 0 }}>{null}</Section>
        {!u.addresses.length && <Banner kind="warn">No saved addresses. <button type="button" className="link" onClick={() => nav.go('addresses')}>Add one</button></Banner>}
        {u.addresses.map(a => <button key={a.id} type="button" role="radio" aria-checked={addrId === a.id} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: addrId === a.id ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => setAddr(a.id)}><Ic n="pin" s={20} c="var(--brand2)" /><div className="grow"><b>{a.label}</b><div className="xs muted">{a.line}</div>{a.notes && <div className="xs faint">{a.notes}</div>}</div>{addrId === a.id && <Ic n="check" s={19} c="var(--brand2)" />}</button>)}
        <Field label="When"><Seg options={[{ v: 'now', label: 'As soon as possible' }, { v: 'later', label: 'In about an hour' }]} value={when} onChange={setWhen} /></Field>
        <Section title="Pay with" action="Manage" onAction={() => nav.go('payments')} style={{ margin: 0 }}>{null}</Section>
        {u.payments.map(p => <button key={p.id} type="button" role="radio" aria-checked={payId === p.id} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: payId === p.id ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => setPay(p.id)}><Ic n={p.kind === 'card' ? 'wallet' : p.kind === 'ussd' ? 'phone' : 'bank'} s={20} c="var(--brand2)" /><div className="grow"><b>{p.label}</b><div className="xs muted">{p.sub}</div></div>{payId === p.id && <Ic n="check" s={19} c="var(--brand2)" />}</button>)}
        <Field label="Tip your courier"><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{TIPS.map(v => <Chip key={v} on={tip === v} onClick={() => setTip(v)} icon={false}>{v ? naira(v) : 'No tip'}</Chip>)}</div></Field>
        {u.allergens.length > 0 && <Banner kind={bad.length ? 'danger' : 'ok'} icon={bad.length ? 'alert' : 'shield'}>{bad.length ? <>Your cart has {bad.length} item{bad.length > 1 ? 's' : ''} with your allergens.</> : <>No dishes in your cart contain {u.allergens.join(', ').toLowerCase()}. The restaurant also receives your allergy note.</>}</Banner>}
        {bad.length > 0 && <button type="button" role="checkbox" aria-checked={ack} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start' }} onClick={() => setAck(!ack)}><div style={{ width: 24, height: 24, borderRadius: 8, flex: 'none', display: 'grid', placeItems: 'center', background: ack ? 'var(--btn)' : 'var(--surface2)', color: 'var(--btn-ink)' }}>{ack && <Ic n="check" s={15} w={3} />}</div><span className="sm">I understand and want to order these items anyway.</span></button>}
        <div className="card col sm" style={{ padding: 16, gap: 8 }}>
          <div className="row between"><span className="muted">Subtotal</span><span className="num">{naira(t.sub)}</span></div><div className="row between"><span className="muted">Delivery</span><span className="num">{naira(t.fee)}</span></div>
          {t.disc > 0 && <div className="row between"><span className="muted">Promo</span><span className="num">-{naira(t.disc)}</span></div>}<div className="row between"><span className="muted">Tip</span><span className="num">{naira(tip)}</span></div>
          <Divider /><div className="row between"><b>Total</b><b className="num" style={{ fontSize: 18 }}>{naira(t.total + tip)}</b></div>
        </div>
      </div>
    </Page>
  );
}

function Confirmed() {
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === (nav.params.order || s.ui.order));
  return (
    <Page title={null} footer={<div className="col" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => nav.replace('tracking', { order: o && o.id })}>Track order</button><button type="button" className="btn ghost" onClick={() => nav.reset('home')}>Back to home</button></div>}>
      <div className="pad col" style={{ alignItems: 'center', textAlign: 'center', gap: 12, paddingTop: 80 }}>
        <SuccessMark /><h1 className="d" style={{ fontSize: 28 }}>Order placed</h1>
        {o && <><div className="muted">#{o.id} · {restOf(o.rest).name}</div><div className="card col sm" style={{ padding: 16, width: '100%', gap: 8, textAlign: 'left' }}><div className="row between"><span className="muted">Arrives in about</span><b>{etaOf(o)} min</b></div><div className="row between"><span className="muted">Paid</span><b className="num">{naira(o.total)}</b></div>{o.allergy && <div className="row between"><span className="muted">Allergy note sent</span><b>{o.allergy}</b></div>}</div></>}
      </div>
    </Page>
  );
}

/* ---------------- tracking ---------------- */
const STAGES = ['Order received', 'Preparing your food', 'Courier picked up', 'On the way', 'Delivered'];
function Tracking() {
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === (nav.params.order || s.ui.order)) || activeOrder(s) || myOrders(s)[0];
  const [chat, setChat] = useState(false), [cancel, setCancel] = useState(false);
  if (!o) return <Page title="Tracking" back><Empty icon="bike" title="No orders to track" action="Browse food" onAction={() => nav.reset('home')} /></Page>;
  const st = stageOf(o), fin = ['declined', 'cancelled', 'rejected'].includes(o.status), eta = etaOf(o);
  const [x, y] = routePoint(o.status === 'pickedup' ? .7 : o.status === 'delivered' ? 1 : o.status === 'ready' ? .2 : .05);
  const cur = o.status === 'delivered' ? 4 : o.status === 'pickedup' ? 3 : o.courier && o.status === 'ready' ? 2 : st === 1 ? 1 : 0;
  return (
    <Page title={null} flush>
      <div style={{ height: 250, position: 'relative' }}>
        <MapBg h={250}><div style={{ position: 'absolute', left: `${(x / 390) * 100}%`, top: `${(y / 400) * 100}%`, transform: 'translate(-50%,-50%)', width: 34, height: 34, borderRadius: 17, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center', boxShadow: 'var(--e2)', transition: 'all .8s' }}><Ic n={o.status === 'pickedup' ? 'bike' : 'store'} s={18} /></div></MapBg>
        <button type="button" className="iconbtn glass" style={{ position: 'absolute', top: 52, left: 20 }} aria-label="Go back" onClick={() => nav.canBack ? nav.back() : nav.reset('home')}><Ic n="back" /></button>
      </div>
      <div className="pad col" style={{ gap: 14, marginTop: -20, position: 'relative' }}>
        <div className="card" style={{ padding: 16, boxShadow: 'var(--e2)' }}>
          <div className="row between"><Pill kind={ORDER_STATUS[o.status][1]}>{ORDER_STATUS[o.status][0]}</Pill><span className="num xs muted">#{o.id}</span></div>
          {!fin && o.status !== 'delivered' && <><div className="d" style={{ fontSize: 30, fontWeight: 800, margin: '8px 0 2px' }}>{eta} min</div><div className="sm muted">from {restOf(o.rest).name}</div></>}
          {o.status === 'delivered' && <div className="d" style={{ fontSize: 24, fontWeight: 800, margin: '8px 0' }}>Enjoy your meal</div>}
          {fin && <div className="sm muted" style={{ marginTop: 8 }}>{o.status === 'cancelled' ? 'You cancelled this order. Your refund is on its way.' : `${restOf(o.rest).short} could not take this order${o.declineReason ? ` (${o.declineReason.toLowerCase()})` : ''}. You were refunded in full.`}</div>}
          {!fin && <div className="col" style={{ marginTop: 14, gap: 0 }}>{STAGES.map((l, i) => <div key={l} className="row" style={{ gap: 10, padding: '5px 0' }}><div style={{ width: 20, height: 20, borderRadius: 10, display: 'grid', placeItems: 'center', background: i <= cur ? 'var(--ok)' : 'var(--surface2)', color: '#fff' }}>{i <= cur && <Ic n="check" s={12} w={3} />}</div><span className="sm" style={{ fontWeight: i === cur ? 700 : 500, color: i <= cur ? 'var(--ink)' : 'var(--ink3)' }}>{l}</span></div>)}</div>}
        </div>
        {o.status === 'pickedup' && <div className="card row between" style={{ padding: 16, background: 'var(--info-bg)', boxShadow: 'none' }}><div><b>Delivery code</b><div className="xs muted">Tell the courier when they arrive.</div></div><b className="num" style={{ fontSize: 28, letterSpacing: 5 }}>{o.pin}</b></div>}
        {o.courier && !fin && o.status !== 'delivered' && <div className="card row" style={{ padding: 14, gap: 12 }}><div className="ico-tile"><Ic n="bike" s={20} /></div><div className="grow"><b>{o.courier.name}</b><div className="xs muted">Your courier</div></div><button type="button" className="btn sm" onClick={() => setChat(true)}><Ic n="msg" s={16} />Message</button></div>}
        {o.allergy && <Banner kind="info" icon="shield">Allergy note shared with the kitchen: <b>{o.allergy}</b>.</Banner>}
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Order</b>{o.items.map((i, k) => <div key={k} className="row between sm" style={{ padding: '6px 0' }}><span>{i.q}× {i.name}</span><span className="num">{naira(i.q * i.price)}</span></div>)}<Divider style={{ margin: '8px 0' }} /><div className="row between"><b>Total</b><b className="num">{naira(o.total)}</b></div></div>
        {o.status === 'delivered' && !o.rating && <button type="button" className="btn" onClick={() => nav.go('rate', { order: o.id })}><Ic n="star" s={18} />Rate this order</button>}
        {o.status === 'new' && <button type="button" className="btn danger" onClick={() => setCancel(true)}>Cancel order</button>}
        {(fin || o.status === 'delivered') && <button type="button" className="btn sec" onClick={() => { A.reorder(o.id); toast('Added to your cart'); nav.reset('cart'); }}>Order again</button>}
      </div>
      {chat && <ChatSheet thread={`order:${o.id}`} me="customer" title={o.courier ? o.courier.name : 'Courier'} sub={`Order ${o.id}`} onClose={() => setChat(false)} quick={['I am at the gate', 'Please call me', 'Leave it with security']} />}
      {cancel && <Confirm title="Cancel this order?" text="The restaurant has not accepted yet, so you get a full refund." confirm="Cancel order" cancel="Keep order" danger onConfirm={() => { A.cancelOrder(o.id); setCancel(false); toast('Order cancelled'); }} onClose={() => setCancel(false)} />}
    </Page>
  );
}

export const CUSTOMER = {
  root: 'home',
  tabs: [
    { id: 'discover', label: 'Discover', ic: 'compass', to: 'home', roots: ['home', 'search'] },
    { id: 'chefs', label: 'Chefs', ic: 'chef', to: 'chefs', roots: ['chefs', 'caterers'] },
    { id: 'cart', label: 'Cart', ic: 'bag', to: 'cart', roots: ['cart'] },
    { id: 'orders', label: 'Orders', ic: 'receipt', to: 'orders', roots: ['orders', 'bookings', 'caterings'] },
    { id: 'profile', label: 'Profile', ic: 'user', to: 'profile', roots: ['profile'] },
  ],
  badges: s => ({ cart: s.cart.lines.reduce((t, l) => t + l.q, 0) || null }),
  screens: { home: Home, search: Search, restaurant: Restaurant, detail: Detail, cart: Cart, checkout: Checkout, confirmed: Confirmed, tracking: Tracking, notifications: () => <NotificationsScreen role="customer" />, help: () => <HelpScreen role="customer" />, ...ACCOUNT_SCREENS, ...HIRE_SCREENS, ...CATER_SCREENS },
  menu: [['home', 'Home'], ['search', 'AI search'], ['restaurant', 'Restaurant', { id: 'royal' }], ['detail', 'Dish detail', { id: 'egusi' }], ['cart', 'Cart'], ['checkout', 'Checkout'], ['tracking', 'Live tracking', s => ({ order: (activeOrder(s) || myOrders(s)[0] || {}).id })], ['notifications', 'Notifications'], ['help', 'Help'], ...ACCOUNT_MENU, ...HIRE_MENU, ...CATER_MENU],
};
export const CUSTOMER_NOTES = {
  home: ['Dishes are <b>ranked by your goals</b>. Anything with your allergens drops to the bottom and is flagged red.', 'An active order pins to the top. Hire a chef is one tap away.'],
  search: ['Plain-language search: goals, price caps and exclusions like "no shellfish" become visible filter chips.', 'Dishes without nutrition info stay out of health searches, with a note.'],
  restaurant: ['Closed restaurants can be browsed but not ordered from.'],
  detail: ['Match score is broken into protein, carbs and <b>your allergens</b>. Adding a flagged dish needs a deliberate confirmation.', 'Extras, spice and kitchen notes feed the cart line.'],
  cart: ['Allergen conflicts are flagged per line. Promo codes validate (WELCOME10, FVHEALTH).', 'Mixing restaurants asks before clearing the cart.'],
  checkout: ['Address, payment, schedule and tip. If the cart contains your allergens you must tick an acknowledgement.', 'Your allergy note is sent to the kitchen automatically.'],
  confirmed: ['Confirmation shows the ETA and the allergy note that was sent.'],
  tracking: ['Stage list, live ETA and a rider on the map. Delivery code appears once the courier picks up.', 'Cancel is only possible before the restaurant accepts.'],
  ...ACCOUNT_NOTES, ...HIRE_NOTES, ...CATER_NOTES,
};
