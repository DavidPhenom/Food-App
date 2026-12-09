import * as OP from '../data/opsrec';
import { useNow } from '../core/now';
import * as GEO from '../data/geo';
import { payCode } from './admin/data';
import * as FLC from '../data/fleets';
import React, { useState, useEffect, useRef } from 'react';
import { say, announce, Spell, useAccess, useVoice } from '../core/access';
import { voiceIntent, spellOut } from '../core/voicecmd';
import { toSignup } from './auth';
import { JoinGroup } from './customer2';
import { Reserve, MyTables } from './creserve';
import { LASTCALL_CUSTOMER } from './lastcall';
import * as LC from '../data/lastcall';
import { useStore, A, offersFor, isSuspended, listed, dishOf, restOf, cartTotals, linePrice, activeOrder, myOrders, stageOf, etaOf, restId } from '../store';
import * as SC from '../data/sched';
import { matchDish, searchDishes } from '../engine/match';
import { RESTAURANTS, EXTRAS } from '../data/seed';
import { Page, Pill, Chip, Seg, Stepper, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, SuccessMark, MapBg, routePoint, Art, Ic, useNav, toast, naira, NotificationsScreen, HelpScreen, Bell, BackDock } from '../core/ui';
import { clock, pl } from '../core/format';
import { ACCOUNT_SCREENS, ACCOUNT_NOTES, ACCOUNT_MENU } from './account';
import { HIRE_SCREENS, HIRE_NOTES, HIRE_MENU } from './hire';
import { CATER_SCREENS, CATER_NOTES, CATER_MENU } from './cater';
import { CUSTOMER2_SCREENS, AskFab } from './customer2';
import { restPaused } from './foodkit';
import { AllergyNote, FD, Text, DishRow, MatchPill, conflictsOf, restOpen, ORDER_STATUS, restSay, dishSay } from './foodkit';

const CATS = ['All', 'Mains', 'Grills', 'Snacks', 'Sides', 'Bowls', 'Drinks'];

/* ---------------- home ---------------- */
const CAT_ICON = { All: 'utensils', Mains: 'utensils', Grills: 'flame', Snacks: 'bag', Sides: 'leaf', Bowls: 'leaf', Drinks: 'utensils' };
/* Big, food-first picks: dishes that fit the person's goals and allergens, one swipe each. */
function FoodHero({ picks, nav }) {
  if (!picks.length) return null;
  return (<section aria-label="Picked for you" className="col" style={{ gap: 8, margin: '0 -20px' }}>
    <div className="row between" style={{ padding: '0 20px' }}><h2 className="d" style={{ fontSize: 18 }}>Picked for you</h2><span className="xs muted">Swipe for more</span></div>
    <div className="row" style={{ gap: 12, overflowX: 'auto', scrollSnapType: 'x mandatory', padding: '2px 20px 8px' }} data-testid="food-hero">
      {picks.map(({ d, m }) => (
        <button key={d.id} type="button" className="card col" aria-label={`Open ${d.name}`} onClick={() => { A.ui({ dish: d.id }); nav.go('detail', { id: d.id }); }} style={{ flex: 'none', width: 236, padding: 0, overflow: 'hidden', textAlign: 'left', scrollSnapAlign: 'start' }}>
          <div style={{ height: 150, position: 'relative' }}><Art k={d.art} photo={d.photo} h={150} />
            {m && m.score >= 70 && <span style={{ position: 'absolute', top: 8, left: 8 }}><Pill kind="ok">{m.score}% match</Pill></span>}</div>
          <div className="col" style={{ padding: '10px 12px 12px', gap: 2 }}><b style={{ fontSize: 15, lineHeight: 1.2 }}>{d.name}</b><span className="xs muted">{[d.kcal ? d.kcal + ' kcal' : '', d.time || d.mins ? (d.time || d.mins) + ' min' : ''].filter(Boolean).join(' · ')}</span><b className="num" style={{ marginTop: 4 }}>{naira(d.price)}</b></div>
        </button>))}
    </div></section>);
}
function CatTiles({ cat, setCat, onPick }) {
  return (<div className="row" role="group" aria-label="Browse by type of food" style={{ gap: 10, overflowX: 'auto', margin: '0 -20px', padding: '2px 20px 4px' }} data-testid="cat-tiles">
    {CATS.filter(c => c !== 'All').map(c => <button key={c} type="button" aria-pressed={cat === c} onClick={() => { setCat(c); onPick && onPick(c); }} className="col" style={{ flex: 'none', alignItems: 'center', gap: 4, minWidth: 64, minHeight: 44 }}><span className="ico-tile" style={{ width: 52, height: 52, borderRadius: 18, boxShadow: cat === c ? 'inset 0 0 0 2px var(--brand2)' : undefined }}><Ic n={CAT_ICON[c] || 'utensils'} s={22} /></span><span className="xs" style={{ fontWeight: cat === c ? 700 : 500 }}>{c}</span></button>)}
  </div>);
}
/* The three ways to get food, one tap each. Dine in and pickup are chosen at checkout. */
function Ways({ nav }) {
  const W = [['bike', 'Delivery', 'To your door', () => nav.reset('search')], ['bag', 'Pickup', 'Skip the courier', () => nav.reset('search')], ['utensils', 'Dine in', 'Reserve seats', () => nav.reset('search')]];
  return (<div className="row" style={{ gap: 8 }} role="group" aria-label="Ways to get your food">{W.map(([ic, t, sub, f]) => <button key={t} type="button" className="card col grow" style={{ padding: '10px 8px', alignItems: 'center', gap: 2, minHeight: 64 }} onClick={f}><Ic n={ic} s={20} c="var(--brand2)" /><b style={{ fontSize: 13 }}>{t}</b><span className="xs muted">{sub}</span></button>)}</div>);
}
function Home() {
  const nav = useNav(), s = useStore(), u = s.user, [cat, setCat] = useState('All');
  const act = activeOrder(s), al = u.allergens || [];
  const last = s.orders.filter(o => o.status === 'delivered').sort((a, b) => b.t0 - a.t0)[0];
  const lastDishes = last ? last.items.map(i => s.menu.find(d => d.id === i.id)).filter(Boolean) : [];
  const lastOk = last && lastDishes.length === last.items.length && lastDishes.every(d => d.on && !conflictsOf(d, u).length);
  const addr = u.addresses.find(a => a.def) || u.addresses[0], [note, setNote] = useState(false);
  const hasGoals = (u.goals || []).some(g => g !== 'No preference'), health = (s.ui.homeView || (hasGoals ? 'health' : 'rest')) === 'health';
  const list = s.menu.filter(d => d.on && (cat === 'All' || d.cat === cat)).map(d => ({ d, m: matchDish(d, u) }))
    .sort((a, b) => (a.m && a.m.conflicts.length ? 1 : 0) - (b.m && b.m.conflicts.length ? 1 : 0) || (b.m ? b.m.score : 0) - (a.m ? a.m.score : 0));
  const picks = list.filter(x => !(x.m && x.m.conflicts.length)).slice(0, 6);
  return (
    <Page title={null}>
      <div className="pad col" style={{ gap: 16 }}>
        <div className="row between">
          <button type="button" className="col" style={{ textAlign: 'left', minHeight: 44, justifyContent: 'center' }} onClick={() => nav.go('addresses')} aria-label="Change delivery address"><span className="xs muted">Deliver to</span><span className="row" style={{ gap: 4, fontWeight: 700 }}><Ic n="pin" s={16} c="var(--brand2)" />{addr ? addr.label : 'Add address'}<Ic n="down" s={15} /></span></button>
          <Bell role="customer" />
        </div>
        <div><h1 className="d" style={{ fontSize: 28, lineHeight: 1.1 }}>Hungry, {u.name.split(' ')[0]}?</h1><p className="muted" style={{ marginTop: 4 }}>Food that fits your goals{al.length ? ' and keeps you clear of allergens' : ''}.</p></div>
        <div className="col" style={{ gap: 6 }}><Seg options={[{ v: 'rest', label: 'Restaurants' }, { v: 'health', label: 'Health match' }]} value={health ? 'health' : 'rest'} onChange={v => A.ui({ homeView: v })} />
          <div className="xs muted">{health ? 'Showing meals that match your goals first. Mixing kitchens can add to delivery time.' : 'Showing restaurants first, usually the fastest delivery.'}{hasGoals ? '' : ' Set a health goal in Preferences to get matched meals.'}</div></div>
        <button type="button" className="input" style={{ justifyContent: 'flex-start', color: 'var(--ink3)' }} onClick={() => nav.reset('search')} aria-label="Search dishes"><Ic n="search" s={19} />Try "high protein lunch, no shellfish"</button>
        {(s.lastcall ? s.lastcall.bags : []).some(b => ['open', 'soon'].includes(LC.phase(b))) && <button type="button" className="card row between" data-testid="home-lastcall" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('lastcall')}><span className="row" style={{ gap: 12 }}><span className="ico-tile"><Ic n="leaf" s={20} /></span><span><b>Last Call</b><span className="xs muted" style={{ display: 'block' }}>Food made today, at a lower price</span></span></span><Ic n="right" s={17} c="var(--ink3)" /></button>}
        {act && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: 'inset 0 0 0 2px var(--brand2)' }} onClick={() => nav.go('tracking', { order: act.id })}><div className="ico-tile"><Ic n="bike" s={20} /></div><div className="grow"><b>{ORDER_STATUS[act.status][0]}</b><div className="xs muted">{restOf(act.rest).short} · about {etaOf(act)} min</div></div><Ic n="right" s={17} c="var(--ink3)" /></button>}
        <FoodHero picks={picks} nav={nav} />
        <CatTiles cat={cat} setCat={setCat} onPick={() => A.ui({ homeView: 'health' })} />
        <Ways nav={nav} />
        {al.length > 0 && <div className="col" style={{ gap: 8 }}><Banner kind="warn" icon="shield">Allergen guard on: <b>{al.join(', ').toLowerCase()}</b>. Dishes containing them are flagged in red. <button type="button" className="link" style={{ fontSize: 13 }} onClick={() => setNote(!note)} aria-expanded={note}>{note ? 'Hide' : 'Why flags can miss things'}</button></Banner>{note && <AllergyNote user={u} />}</div>}
        {lastOk && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => { A.reorder(last.id); toast('Added to your cart'); nav.reset('cart'); }} aria-label="Order again">
          <div className="ico-tile"><Ic n="refresh" s={20} /></div>
          <div className="grow"><b>Order again</b><div className="xs muted">{last.items.map(i => i.name).slice(0, 2).join(' and ')} · {naira(last.total)}</div></div><Ic n="right" s={17} c="var(--ink3)" />
        </button>}
        <button type="button" className="card row" style={{ padding: '10px 14px', gap: 12, textAlign: 'left' }} onClick={() => nav.reset('chefs')} aria-label="Hire a private chef or a caterer">
          <div className="ico-tile" style={{ width: 36, height: 36 }}><Ic n="chef" s={18} /></div>
          <div className="grow"><b>Hire a chef or caterer</b><div className="xs muted">Private chefs and event catering, built around your allergies</div></div><Ic n="right" s={17} c="var(--ink3)" />
        </button>
      </div>
      {health ? <><>
      <Section title={health ? 'Matched to your goals' : 'Picked for you'} style={{ margin: '24px 20px 12px' }}>{null}</Section>{health && <div className="pad"><Banner kind="info" icon="info">These meals match your health goals best and may come from different kitchens. Ordering across kitchens can make delivery take longer than ordering from one restaurant. Want it fast? Switch to Restaurants above.</Banner></div>}
      <div className="chips">{CATS.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)} icon={false}>{c}</Chip>)}</div>
      <div className="pad col" style={{ gap: 10, marginTop: 12 }}>
        {!(health ? list.filter(x => x.m && !x.m.conflicts.length && x.m.score >= 70) : list).length && <Empty icon="utensils" title="No strong matches here" text="Try another category, or switch to Restaurants." />}
        {(health ? list.filter(x => x.m && !x.m.conflicts.length && x.m.score >= 70) : list).map(({ d }) => <DishRow key={d.id} d={d} s={s} />)}
      </div>
      </><>
      <Section title="Restaurants" action="Browse all" onAction={() => nav.go('browse')} style={{ margin: '24px 20px 12px' }}>{null}</Section>
      <div className="chips" style={{ gap: 12 }}>
        {RESTAURANTS.filter(r => listed(s, r) && !isSuspended(s, 'rest:' + r.id)).map(r => <button key={r.id} type="button" className="card col" style={{ width: 200, flex: 'none', overflow: 'hidden', textAlign: 'left' }} onClick={() => nav.go('restaurant', { id: r.id })} aria-label={`Open ${r.name}`} aria-description={restSay(r, s)}>
          <div style={{ height: 96 }}><Art k={r.art} h={96} /></div>
          <div style={{ padding: '10px 12px' }}><b>{r.short}</b>{offersFor(s, 'food', r.id).some(o => o.target === r.id) && <Pill kind="ok" style={{ marginLeft: 6 }}>{offersFor(s, 'food', r.id).filter(o => o.target === r.id).reduce((x, o) => x + o.pct, 0)}% off</Pill>}{r.id === 'royal' && !s.rest.open && <Pill kind="danger" style={{ marginLeft: 6 }}>Closed</Pill>}<div className="xs muted" style={{ marginTop: 2 }}>★ {r.rating} · {r.time} min · {r.dist}</div></div></button>)}
      </div>
      </></> : <><>
      <Section title="Restaurants" action="Browse all" onAction={() => nav.go('browse')} style={{ margin: '24px 20px 12px' }}>{null}</Section>
      <div className="chips" style={{ gap: 12 }}>
        {RESTAURANTS.filter(r => listed(s, r) && !isSuspended(s, 'rest:' + r.id)).map(r => <button key={r.id} type="button" className="card col" style={{ width: 200, flex: 'none', overflow: 'hidden', textAlign: 'left' }} onClick={() => nav.go('restaurant', { id: r.id })} aria-label={`Open ${r.name}`} aria-description={restSay(r, s)}>
          <div style={{ height: 96 }}><Art k={r.art} h={96} /></div>
          <div style={{ padding: '10px 12px' }}><b>{r.short}</b>{offersFor(s, 'food', r.id).some(o => o.target === r.id) && <Pill kind="ok" style={{ marginLeft: 6 }}>{offersFor(s, 'food', r.id).filter(o => o.target === r.id).reduce((x, o) => x + o.pct, 0)}% off</Pill>}{r.id === 'royal' && !s.rest.open && <Pill kind="danger" style={{ marginLeft: 6 }}>Closed</Pill>}<div className="xs muted" style={{ marginTop: 2 }}>★ {r.rating} · {r.time} min · {r.dist}</div></div></button>)}
      </div>
      </><>
      <Section title={health ? 'Matched to your goals' : 'Picked for you'} style={{ margin: '24px 20px 12px' }}>{null}</Section>{health && <div className="pad"><Banner kind="info" icon="info">These meals match your health goals best and may come from different kitchens. Ordering across kitchens can make delivery take longer than ordering from one restaurant. Want it fast? Switch to Restaurants above.</Banner></div>}
      <div className="chips">{CATS.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)} icon={false}>{c}</Chip>)}</div>
      <div className="pad col" style={{ gap: 10, marginTop: 12 }}>
        {!(health ? list.filter(x => x.m && !x.m.conflicts.length && x.m.score >= 70) : list).length && <Empty icon="utensils" title="No strong matches here" text="Try another category, or switch to Restaurants." />}
        {(health ? list.filter(x => x.m && !x.m.conflicts.length && x.m.score >= 70) : list).map(({ d }) => <DishRow key={d.id} d={d} s={s} />)}
      </div>
      </></>}
      <AskFab />
    </Page>
  );
}

/* ---------------- search ---------------- */
const IDEAS = ['High protein lunch, no shellfish', 'Low carb dinner under 8000', 'Vegetarian snacks', 'Gluten free'];
function Search() {
  const nav = useNav(), s = useStore(), acc = useAccess(), [q, setQ] = useState(s.ui.query || '');
  const r = q.trim() ? searchDishes(s.menu, q, s.user) : null;
  const n = r ? r.results.length : -1;
  useEffect(() => { if (n < 0) return undefined; const t = setTimeout(() => announce(n ? `${n} ${n === 1 ? 'dish' : 'dishes'} found.` : 'No dishes match.'), 700); return () => clearTimeout(t); }, [n, q]);
  const voice = useVoice(text => {
    const v = voiceIntent(text);
    if (v.type === 'usual') { const last = myOrders(s)[0]; if (!last) return say('You have no past orders yet.'); A.reorder(last.id); say('Your last order was added to the cart. Review it before paying.'); nav.reset('cart'); }
    else if (v.type === 'cart') nav.reset('cart');
    else if (v.type === 'back') nav.canBack ? nav.back() : nav.reset('home');
    else if (v.type === 'search') { setQ(v.q); A.ui({ query: v.q }); }
  });
  return (
    <Page title="Search" sub="Describe what you want in plain words">
      <div className="pad col" style={{ gap: 12 }}>
        <TextInput icon="search" value={q} onChange={e => { setQ(e.target.value); A.ui({ query: e.target.value }); }} placeholder="High protein lunch, no shellfish"  aria-label="Search" right={<>{(voice.supported || acc.sr) && <button type="button" data-testid="voice-search" aria-pressed={voice.listening} aria-label={voice.listening ? 'Stop listening' : 'Search by voice'} onClick={voice.listening ? voice.stop : voice.start}><Ic n="mic" /></button>}{q && <button type="button" aria-label="Clear search" onClick={() => { setQ(''); A.ui({ query: '' }); }}><Ic n="x" s={17} /></button>}</>} />
        {!r && <><div className="xs muted" style={{ fontWeight: 600 }}>Try</div><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{IDEAS.map(i => <Chip key={i} on={false} onClick={() => setQ(i)}>{i}</Chip>)}</div></>}
        {r && <>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{r.chips.map(c => <Pill key={c} kind="leaf">{c}</Pill>)}</div>
          {r.relaxed && <Banner kind="info">No exact match, so these are the closest dishes that meet your filters.</Banner>}
          {!r.results.length && <Empty icon="search" title="No dishes match" text="Loosen a filter, like the price or an exclusion." />}
          {r.results.map(({ dish }) => <DishRow key={dish.id} d={dish} s={s} />)}
          {r.hiddenNoNutrition > 0 && <div className="xs muted" style={{ textAlign: 'center' }}>{r.hiddenNoNutrition} dishes without nutrition info are not shown in health searches.</div>}
        </>}
      </div>
      <AskFab />
    </Page>
  );
}

/* ---------------- restaurant ---------------- */
function Restaurant() {
  const nav = useNav(), s = useStore(), r = restOf(nav.params.id || s.ui.rest) || RESTAURANTS[0];
  const [cat, setCat] = useState('All'), [mq, setMq] = useState(''), open = restOpen(s, r.id);
  const dishes = s.menu.filter(d => d.rest === r.id), cats = ['All', ...new Set(dishes.map(d => d.cat))];
  const words = mq.toLowerCase().split(/[\s,]+/).filter(Boolean), hay = d => `${d.name} ${d.cat} ${d.desc || d.blurb || ''} ${(d.ingredients || d.ing || []).map(i => (i && i.name) || i).join(' ')} ${(d.tags || []).join(' ')}`.toLowerCase();
  const list = dishes.filter(d => (cat === 'All' || d.cat === cat) && words.every(w => hay(d).includes(w)));
  return (
    <Page title={r.name} sub={`${r.cuisine} · ${r.area}`} back>
      <div className="pad col" style={{ gap: 12 }}>
        <div className="card row" style={{ padding: 14, gap: 16, justifyContent: 'space-around', textAlign: 'center' }}>{[[`★ ${r.rating}`, `${r.reviews} ${pl(r.reviews, 'review')}`], [r.time + ' min', 'delivery'], [r.dist, 'away']].map(([a, b]) => <div key={b}><b className="num">{a}</b><div className="xs muted">{b}</div></div>)}</div>
        {A.dine.cfg(r.id).on && <div className="row" style={{ gap: 8 }}><button type="button" className="btn sm" onClick={() => nav.go('reserve', { id: r.id })} data-testid="reserve-btn">Reserve a table</button><button type="button" className="btn sm" onClick={() => nav.go('tables')}>My bookings</button></div>}
        {!open && <Banner kind="danger">{restPaused(s, r.id) ? `${r.short} has paused new orders for a short while. You can browse, but not order yet.` : `${r.short} is closed right now. You can browse, but not order.`}</Banner>}
        <TextInput icon="search" value={mq} onChange={e => setMq(e.target.value)} placeholder={`Search ${r.short}'s menu`} aria-label={`Search ${r.short} menu`} right={mq && <button type="button" aria-label="Clear menu search" onClick={() => setMq('')}><Ic n="x" s={17} /></button>} />
        <div className="chips" style={{ margin: '0 -20px' }}>{cats.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)} icon={false}>{c}</Chip>)}</div>
        {list.map(d => <DishRow key={d.id} d={d} s={s} />)}
        {!list.length && <Empty icon="search" title={mq ? `Nothing matches "${mq}"` : 'No dishes here'} text={mq ? 'Check the spelling, try one word, or pick All.' : 'Try another category.'} />}
      </div>
    </Page>
  );
}

/* ---------------- dish detail ---------------- */
const SPICE = ['Mild', 'Medium', 'Hot'];
function Detail() {
  const nav = useNav(), s = useStore(), acc = useAccess(), d = dishOf(s, nav.params.id || s.ui.dish);
  const [size, setSize] = useState(''), [extras, setExtras] = useState([]), [spice, setSpice] = useState('Medium'), [q, setQ] = useState(1), [note, setNote] = useState(''), [warn, setWarn] = useState(false), [swap, setSwap] = useState(false);
  if (!d) return <Page title="Dish" back><Empty icon="utensils" title="Dish not found" /></Page>;
  const m = matchDish(d, s.user), cf = conflictsOf(d, s.user), r = restOf(d.rest), open = restOpen(s, d.rest);
  const szs = OP.sizesOf(s, d.id), sz = szs.find(z => z.n === size) || szs[0], ex = extras.reduce((t, e) => t + (EXTRAS.find(x => x[0] === e) || [0, 0])[1], 0), total = (d.price + (sz ? sz.add : 0) + ex) * q;
  const fav = s.user.favourites.includes(d.id);
  const add = (force = false) => {
    const res = A.addToCart(d.id, { q, extras, spice, note, size: sz ? sz.n : '' }, force);
    if (res.error) return toast(res.error, 'error');
    if (res.conflict) return setSwap(true);
    toast(`${d.name} added`); nav.go('cart');
  };
  const tryAdd = () => (cf.length && !warn ? setWarn(true) : add());
  return (
    <Page title={null} flush back={null} footer={<button type="button" className="btn" disabled={!d.on || !open} onClick={tryAdd}>{!d.on ? 'Sold out' : !open ? 'Restaurant closed' : `Add to cart · ${naira(total)}`}</button>}>
      <div style={{ position: 'relative', height: 260 }}><BackDock onClick={nav.back} /><Art k={d.art} photo={d.photo} h={260} />
        <button type="button" className="iconbtn glass" style={{ position: 'absolute', top: 52, right: 20 }} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Save to favourites'} onClick={() => A.toggleFav(d.id)}><Ic n="heart" fill={fav ? 'var(--spice)' : 'none'} c={fav ? 'var(--spice)' : 'currentColor'} /></button>
      </div>
      {(acc.sr || acc.speak) && <div className="pad" style={{ paddingTop: 12 }}><button type="button" className="btn sec sm" data-testid="hear-dish" onClick={() => say(`${dishSay(d, s).replace(' Double tap to open.', '')} ${d.desc || d.blurb || ''} ${(d.al || []).length ? 'Allergens: ' + d.al.join(', ') + '.' : 'No listed allergens.'} Total for ${q}: ${naira(total).replace('₦', '')} naira.`)}>Hear this dish</button></div>}
      <div className="pad col" style={{ gap: 16, marginTop: 18 }}>
        <div><div className="row between" style={{ alignItems: 'flex-start' }}><h1 className="d" style={{ fontSize: 26, lineHeight: 1.1 }}>{d.name}</h1><b className="num" style={{ fontSize: 20 }}>{naira(d.price)}</b></div><div className="sm muted" style={{ marginTop: 4 }}>{r.name} · ★ {d.rating}</div></div>
        <p className="muted" style={{ lineHeight: 1.5 }}>{d.desc}</p>
        {cf.length > 0 && <Banner kind="danger" icon="alert">Contains <b>{cf.join(', ').toLowerCase()}</b>, which you listed as an allergy. For serious allergies, <button type="button" className="link" onClick={() => nav.reset('chefs')}>hire a chef under contract</button>.</Banner>}
        <AllergyNote user={s.user} compact />
        {m ? <div className="card" style={{ padding: 16 }}>
          <div className="row between" style={{ marginBottom: 10 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Fit with your goals</b><MatchPill d={d} user={s.user} /></div>
          {m.parts.map(p => <div key={p.k} className="row" style={{ gap: 10, padding: '6px 0', alignItems: 'flex-start' }}><Ic n={p.st === 1 ? 'check' : p.st === .5 ? 'info' : 'alert'} s={18} c={p.st === 1 ? 'var(--ok)' : p.st === .5 ? 'var(--gold)' : 'var(--danger)'} style={{ marginTop: 1 }} /><div className="grow sm"><div className="row between"><b>{p.label}</b><span className="num">{p.value}</span></div><div className="xs muted">{p.note}</div></div></div>)}
        </div> : <Banner kind="info">This restaurant has not added nutrition info yet, so we cannot score it.</Banner>}
        {d.ready && <div className="row" style={{ gap: 8 }}>{[['Calories', d.kcal], ['Protein', d.protein + 'g'], ['Carbs', d.carbs + 'g'], ['Fat', d.fat + 'g']].map(([l, v]) => <div key={l} className="card grow" style={{ padding: '10px 6px', textAlign: 'center' }}><div className="num" style={{ fontWeight: 800 }}>{v}</div><div className="xs muted">{l}</div></div>)}</div>}
        {d.ready && (() => { const src = OP.dishRec(s, d.id).x.nutsrc; return <div className="xs muted" style={{ marginTop: 4 }}>{src && src !== 'estimate' ? 'Figures from: ' + OP.NUTSRC[src] + '.' : 'Figures are the restaurant’s estimate and have not been checked.'}</div>; })()}
        <div><div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Allergens</div><div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{d.al.length ? d.al.map(a => <Pill key={a} kind={cf.includes(a) ? 'danger' : 'warn'} icon="alert">{a}</Pill>) : <Pill kind="ok" icon="check">None declared</Pill>}</div></div>
        {szs.length > 0 && <Field label="Size"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{szs.map(z => <Chip key={z.n} on={(sz || {}).n === z.n} onClick={() => setSize(z.n)} icon={false}>{z.n}{z.add ? ' +' + naira(z.add) : ''}</Chip>)}</div></Field>}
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
  const [join, setJoin] = useState(false), joinBtn = <button type="button" className="btn ghost" onClick={() => (s.session.guest ? toSignup() : setJoin(true))}><Ic n="users" s={18} />Join a group order</button>, joinSheet = join && <JoinGroup onClose={() => setJoin(false)} onJoined={() => { setJoin(false); nav.go('group'); }} />;
  const [undo, setUndo] = useState(null);
  const undoBtn = undo && <button type="button" className="btn sec" data-testid="cart-undo" onClick={() => { A.restoreLine(undo); say(`${undo.name} put back.`); setUndo(null); }}>Undo: put {undo.name} back</button>;
  if (!c.lines.length) return <Page title="Cart"><Empty icon="bag" title="Your cart is empty" text="Add dishes you love and they show up here." action="Browse food" onAction={() => nav.reset('home')} /><div className="pad col">{undoBtn}{s.group ? <button type="button" className="btn" onClick={() => nav.go('group')}><Ic n="users" s={18} />Open group order</button> : joinBtn}</div>{joinSheet}</Page>;
  return (
    <Page title="Cart" sub={r && r.name} footer={<button type="button" className="btn" disabled={!open} onClick={() => nav.go('checkout')}>{open ? `Checkout · ${naira(t.total)}` : 'Restaurant closed'}</button>}>
      <div className="pad col" style={{ gap: 12 }}>
        {!open && <Banner kind="danger">This restaurant is closed right now.</Banner>}
        {bad.length > 0 && <Banner kind="warn" icon="alert">{bad.length} item{bad.length > 1 ? 's' : ''} contain your allergens. You can remove or keep them at checkout.</Banner>}
        <AllergyNote user={s.user} compact />
        {c.lines.map(l => { const d = dishOf(s, l.id); if (!d) return null; const cf = conflictsOf(d, s.user); return (
          <div key={l.key} className="card row" style={{ padding: 10, gap: 12 }}>
            <div style={{ width: 66, height: 66, borderRadius: 14, overflow: 'hidden', flex: 'none' }}><Art k={d.art} photo={d.photo} h={66} /></div>
            <div className="grow" style={{ minWidth: 0 }}><b>{d.name}</b>{(l.extras.length > 0 || l.note) && <div className="xs muted">{[...l.extras, l.note].filter(Boolean).join(', ')}</div>}{cf.length > 0 && <Pill kind="danger" icon="alert" style={{ marginTop: 3 }}>{cf.join(', ')}</Pill>}<div className="num sm" style={{ marginTop: 3, fontWeight: 700 }}>{naira(linePrice(s, l))}</div></div>
            <Stepper value={l.q} min={0} onChange={v => { if (v <= 0) { setUndo({ ...l, name: d.name }); say(`${d.name} removed. Undo is at the top of the cart.`); } else announce(`${d.name}, quantity ${v}, ${naira(linePrice(s, l) * v / Math.max(1, l.q))}.`); A.setQty(l.key, v); }} label={`Quantity of ${d.name}`} />
          </div>); })}
        <div className="card" style={{ padding: 14 }}>
          {c.promo ? <div className="row between"><span className="row" style={{ gap: 8 }}><Ic n="tag" s={18} c="var(--ok)" /><b>{c.promo}</b><span className="xs muted">applied</span></span><button type="button" className="link" onClick={() => A.clearPromo()}>Remove</button></div>
            : <><div className="row" style={{ gap: 8 }}><div className="grow"><TextInput icon="tag" value={code} onChange={e => { setCode(e.target.value); setErr(''); }} placeholder="Promo code" aria-label="Promo code" onKeyDown={e => e.key === 'Enter' && apply()} /></div><button type="button" className="btn sm" onClick={apply} disabled={!code.trim()}>Apply</button></div>{err && <div className="xs" role="alert" style={{ color: 'var(--danger)', fontWeight: 600, marginTop: 6 }}>{err}</div>}<div className="xs faint" style={{ marginTop: 6 }}>Try WELCOME10 or FVHEALTH</div></>}
        </div>
        <div className="card col sm" style={{ padding: 16, gap: 8 }}>
          <div className="row between"><span className="muted">Subtotal</span><span className="num">{naira(t.sub)}</span></div>
          <div className="row between"><span className="muted">Delivery</span><span className="num">{naira(t.fee)}</span></div>{t.pack > 0 && <div className="row between"><span className="muted">Packaging</span><span className="num">{naira(t.pack)}</span></div>}{t.peak > 0 && <div className="row between"><span className="muted">Peak-hour delivery</span><span className="num">{naira(t.peak)}</span></div>}
          {(t.offers || []).map(o => <div key={o.id} className="row between"><span className="muted">{o.name}</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(o.amount)}</span></div>)}{t.promoDisc > 0 && <div className="row between"><span className="muted">Promo code</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(t.promoDisc)}</span></div>}
          <Divider /><div className="row between"><b>Total</b><b className="num" style={{ fontSize: 18 }}>{naira(t.total)}</b></div>
        </div>
        <button type="button" className="btn ghost" onClick={() => { if (!s.group) A.group.start(); nav.go('group'); }}><Ic n="users" s={18} />{s.group ? 'Open group order' : 'Start a group order'}</button>
        {!s.group && joinBtn}{joinSheet}
        {undoBtn}
        <button type="button" className="link" style={{ alignSelf: 'center' }} onClick={() => { A.clearCart(); toast('Cart cleared'); }}>Clear cart</button>
      </div>
    </Page>
  );
}

/* ---------------- checkout ---------------- */
const TIPS = [0, 200, 500, 1000];
function Checkout() {
  const nav = useNav(), s = useStore(), u = s.user, c = s.cart;
  const acc = useAccess();
  const [addrId, setAddr] = useState((u.addresses.find(a => a.def) || u.addresses[0] || {}).id), [mode, setMode] = useState('delivery'), dinein = mode === 'dinein', pickup = mode === 'pickup' || dinein, [party, setParty] = useState(2), [at, setAt] = useState(null), [offs, setOffs] = useState(15), [branch, setBranch] = useState(''), t = cartTotals(s, addrId, pickup), [payId, setPay] = useState((u.payments.find(p => p.def) || u.payments[0] || {}).id);
  const [tip, setTip] = useState(0), gp = s.ui && s.ui.groupPending, potPay = !!(gp && gp.pot), [when, setWhen] = useState('now'), [sched, setSched] = useState(null), [dayPick, setDayPick] = useState(''), [ack, setAck] = useState(false), [busy, setBusy] = useState(false);
  const bad = c.lines.filter(l => conflictsOf(dishOf(s, l.id) || { al: [] }, u).length);
  const open = c.rest ? restOpen(s, c.rest) || when === 'sched' : true, own = c.rest && c.rest === restId(s), slotList = SC.slots(Date.now(), own ? s.rest.hours : null, null, 3), days = [...new Set(slotList.map(x => x.day))], dayNow = dayPick || days[0];
  const brs = pickup && c.rest ? OP.branchesOf(s, c.rest).filter(b => (c.lines || []).every(l => OP.dishAt(s.menu.find(d => d.id === l.id), b.id)) && OP.bstat(b) === 'active' && String(b[dinein ? 'dinein' : 'pickup'] || '').toLowerCase() !== 'no') : [], brSel = brs.find(b => b.id === branch) ? branch : (brs[0] && brs[0].id) || '';
  const dineCfg = A.dine.cfg(c.rest), dineOn = !!c.rest && dineCfg.on, dineSlots = dinein ? A.dine.slots(c.rest, party).slots : [], dineDays = [...new Set(dineSlots.map(x => SC.dayLabel(x.at, Date.now())))], [dineDay, setDineDay] = useState(''), dayD = dineDay || dineDays[0];
  if (!c.lines.length) return <Page title="Checkout" back><Empty icon="bag" title="Nothing to check out" action="Browse food" onAction={() => nav.reset('home')} /></Page>;
  const place = () => {
    if (!pickup && !addrId) return toast('Add a delivery address first', 'error');
    if (dinein && !at) return toast('Choose your arrival time', 'error');
    if (!dinein && when === 'sched' && !sched) return toast('Choose a day and time', 'error');
    if (!payId && !potPay) return toast('Add a payment method first', 'error');
    if (bad.length && !ack) return toast('Please confirm the allergy warning', 'error');
    setBusy(true);
    setTimeout(() => { const r = A.placeOrder({ addressId: addrId, payId, tip: pickup ? 0 : tip, when: 'now', mode, ...(brs.length > 1 ? { branch: brSel } : {}), sched: dinein ? at + offs * 60000 : when === 'sched' ? sched : null, ...(dinein ? { party, at } : {}) }); setBusy(false); if (r.error) return toast(r.error, 'error'); nav.replace('confirmed', { order: r.id }); }, 700);
  };
  return (
    <Page title="Checkout" back footer={s.session.guest ? <button type="button" className="btn" onClick={toSignup}>Create account to order</button> : <button type="button" className="btn" disabled={busy || !open} onClick={place}>{busy ? 'Placing order…' : `Place order · ${naira(t.total + (pickup ? 0 : tip))}`}</button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Field label="How do you want it?"><Seg options={[{ v: 'delivery', label: 'Delivery' }, { v: 'pickup', label: 'Pickup' }, ...(dineOn ? [{ v: 'dinein', label: 'Dine in' }] : [])]} value={mode} onChange={setMode} /></Field>
        {brs.length > 1 && <Field label={dinein ? 'Which branch' : 'Collect from'}><div className="col" style={{ gap: 6 }} role="radiogroup" aria-label="Branch">{brs.map(b => <button key={b.id} type="button" role="radio" aria-checked={brSel === b.id} className="card row" style={{ padding: 10, gap: 10, textAlign: 'left', boxShadow: brSel === b.id ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => setBranch(b.id)} data-testid="branch-opt"><div className="grow"><b>{b.name}</b><div className="xs muted">{b.addr}{b.hours ? ' · ' + b.hours : ''}</div></div></button>)}</div></Field>}
        {dinein && <DineIn cfg={dineCfg} party={party} setParty={p => { setParty(p); setAt(null); }} slots={dineSlots} days={dineDays} day={dayD} setDay={d => { setDineDay(d); setAt(null); }} at={at} setAt={setAt} offs={offs} setOffs={setOffs} />}
        {mode === 'pickup' && <Banner kind="info">You collect it from {restOf(c.rest).name}. No delivery fee and no tip. You get a 4-digit code to show at the counter. When you collect it, {naira(A.wallet.pickupCredit())} goes into your wallet, the courier's share.</Banner>}
        {!pickup && <Section title="Deliver to" action="Manage" onAction={() => nav.go('addresses')} style={{ margin: 0 }}>{null}</Section>}
        {!pickup && !u.addresses.length && <Banner kind="warn">No saved addresses. <button type="button" className="link" onClick={() => nav.go('addresses')}>Add one</button></Banner>}
        {!pickup && u.addresses.map(a => <button key={a.id} type="button" role="radio" aria-checked={addrId === a.id} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: addrId === a.id ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => setAddr(a.id)}><Ic n="pin" s={20} c="var(--brand2)" /><div className="grow"><b>{a.label}</b><div className="xs muted">{a.line}</div>{a.notes && <div className="xs faint">{a.notes}</div>}</div>{addrId === a.id && <Ic n="check" s={19} c="var(--brand2)" />}</button>)}
        {!dinein && <Field label="When"><Seg options={[{ v: 'now', label: 'As soon as possible' }, { v: 'sched', label: 'Schedule' }]} value={when} onChange={v => { setWhen(v); if (v === 'now') setSched(null); }} /></Field>}
        {!dinein && when === 'sched' && <div className="card col" style={{ padding: 14, gap: 8 }}>{days.length === 0 ? <div className="sm muted">No times are open in the next 3 days.</div> : <><Seg options={days.map(d => ({ v: d, label: d }))} value={dayNow} onChange={v => { setDayPick(v); setSched(null); }} /><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{slotList.filter(x => x.day === dayNow).map(x => <Chip key={x.ts} on={sched === x.ts} onClick={() => setSched(x.ts)} icon={false}>{x.time}</Chip>)}</div><div className="xs muted">{sched ? (pickup ? 'Ready for you at ' : 'Arrives about ') + SC.whenText(sched, Date.now()) + '. You can cancel until the restaurant accepts.' : 'Pick a time. It must be at least 45 minutes away.'}</div></>}</div>}
        {potPay ? <div className="card col" data-testid="pay-group" style={{ padding: 14, gap: 6, boxShadow: 'inset 0 0 0 2px var(--brand)' }}><div className="row" style={{ gap: 10 }}><Ic n="users" s={22} /><b>Paid from the group wallet</b></div><div className="sm">{gp.pot === true ? 'Group wallet' : gp.pot}</div><div className="xs muted">Everyone has added their share, so the bill is paid from there, not from your own money. Anything extra goes back to whoever added it.{pickup ? '' : ' A tip, if you add one, is paid from your own wallet.'}</div><button type="button" className="link xs" style={{ alignSelf: 'flex-start' }} onClick={() => nav.go('group')}>Open the group order</button></div> : <>
        <Section title="Pay with" action="Manage" onAction={() => nav.go('payments')} style={{ margin: 0 }}>{null}</Section>
        <button type="button" role="radio" aria-checked={payId === 'wallet'} data-testid="pay-wallet" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: payId === 'wallet' ? 'inset 0 0 0 2px var(--brand)' : undefined }} onClick={() => setPay('wallet')}><Ic n="wallet" s={22} /><div className="col" style={{ flex: 1, gap: 2 }}><b>FoodVerse wallet</b><span className="xs muted">{naira(A.wallet.me().balance)} available{A.wallet.me().balance < t.total + (pickup ? 0 : tip) ? ' · not enough for this order' : ''}</span></div></button>
        {u.payments.map(p => <button key={p.id} type="button" role="radio" aria-checked={payId === p.id} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: payId === p.id ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => setPay(p.id)}><Ic n={p.kind === 'card' ? 'wallet' : p.kind === 'ussd' ? 'phone' : 'bank'} s={20} c="var(--brand2)" /><div className="grow"><b>{p.label}</b><div className="xs muted">{p.sub}</div></div>{payId === p.id && <Ic n="check" s={19} c="var(--brand2)" />}</button>)}</>}
        {!pickup && <Field label="Tip your courier"><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{TIPS.map(v => <Chip key={v} on={tip === v} onClick={() => setTip(v)} icon={false}>{v ? naira(v) : 'No tip'}</Chip>)}</div></Field>}
        {u.allergens.length > 0 && <Banner kind={bad.length ? 'danger' : 'ok'} icon={bad.length ? 'alert' : 'shield'}>{bad.length ? <>Your cart has {bad.length} item{bad.length > 1 ? 's' : ''} with your allergens.</> : <>No dishes in your cart contain {u.allergens.join(', ').toLowerCase()}. The restaurant also receives your allergy note.</>}</Banner>}
        <AllergyNote user={u} />
        {bad.length > 0 && <button type="button" role="checkbox" aria-checked={ack} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start' }} onClick={() => setAck(!ack)}><div style={{ width: 24, height: 24, borderRadius: 8, flex: 'none', display: 'grid', placeItems: 'center', background: ack ? 'var(--btn)' : 'var(--surface2)', color: 'var(--btn-ink)' }}>{ack && <Ic n="check" s={15} w={3} />}</div><span className="sm">I understand and want to order these items anyway.</span></button>}
        {(acc.readback || acc.sr) && <button type="button" className="btn sec" data-testid="readback" onClick={() => { const a = u.addresses.find(x => x.id === addrId), pm = payId === 'wallet' ? 'your wallet' : (u.payments.find(x => x.id === payId) || {}).label || 'the payment method you chose'; say(`Your order from ${restOf(c.rest).name}: ${c.lines.map(l => { const d = dishOf(s, l.id); return d ? `${l.q} ${d.name}` : ''; }).filter(Boolean).join(', ')}. ${pickup ? 'You collect it.' : `Delivery to ${a ? (a.line || a.street || a.label || 'your saved address') : 'no address chosen yet'}.`} Total ${naira(t.total + (pickup ? 0 : tip))}. Paying with ${pm}. Nothing is charged until you press the button at the bottom.`); }}>Read my order back</button>}
        <div className="card col sm" style={{ padding: 16, gap: 8 }}>
          <div className="row between"><span className="muted">Subtotal</span><span className="num">{naira(t.sub)}</span></div><div className="row between"><span className="muted">{dinein ? 'Dine in' : pickup ? 'Pickup' : 'Delivery'}</span><span className="num">{pickup ? 'Free' : naira(t.fee)}</span></div>{t.pack > 0 && <div className="row between"><span className="muted">Packaging</span><span className="num">{naira(t.pack)}</span></div>}{t.peak > 0 && <div className="row between"><span className="muted">Peak-hour delivery</span><span className="num">{naira(t.peak)}</span></div>}
          {(t.offers || []).map(o => <div key={o.id} className="row between"><span className="muted">{o.name}</span><span className="num">-{naira(o.amount)}</span></div>)}{t.promoDisc > 0 && <div className="row between"><span className="muted">Promo code</span><span className="num">-{naira(t.promoDisc)}</span></div>}<div className="row between"><span className="muted">Tip</span><span className="num">{naira(tip)}</span></div>
          <Divider /><div className="row between"><b>Total</b><b className="num" style={{ fontSize: 18 }}>{naira(t.total + (pickup ? 0 : tip))}</b></div>
        </div>
      </div>
    </Page>
  );
}

/* Pick party size, arrival time and when the food should be ready. Seats are held for the arrival time. */
function DineIn({ cfg, party, setParty, slots, days, day, setDay, at, setAt, offs, setOffs }) {
  const hit = slots.filter(x => SC.dayLabel(x.at, Date.now()) === day);
  return (<div className="card col" style={{ padding: 14, gap: 10 }} data-testid="dine-card">
    <div className="xs muted">You eat at the restaurant. No delivery fee and no tip. Your seats are held for {cfg.hold} minutes after your arrival time.</div>
    <div className="row" style={{ gap: 12, alignItems: 'center' }}><b>Guests</b><button type="button" className="iconbtn" aria-label="Fewer guests" onClick={() => setParty(Math.max(1, party - 1))}>−</button><b className="num" data-testid="party">{party}</b><button type="button" className="iconbtn" aria-label="More guests" onClick={() => setParty(Math.min(cfg.maxParty, party + 1))}>+</button><span className="xs muted">up to {cfg.maxParty}</span></div>
    {days.length === 0 ? <div className="sm muted" role="status">No seats for {party} in the next 3 days. Try fewer guests.</div> : <><Seg options={days.map(d => ({ v: d, label: d }))} value={day} onChange={setDay} /><div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="radiogroup" aria-label="Arrival time">{hit.map(x => <Chip key={x.at} on={at === x.at} onClick={() => setAt(x.at)} icon={false}>{SC.hhmm(x.at)}</Chip>)}</div></>}
    <Field label="Have the food ready"><Seg options={[{ v: 0, label: 'When I arrive' }, { v: 15, label: '15 min after' }, { v: 30, label: '30 min after' }]} value={offs} onChange={setOffs} /></Field>
    {at && <div className="xs" role="status">Arrive at <b>{SC.hhmm(at)}</b>. Your food will be ready at <b>{SC.hhmm(at + offs * 60000)}</b>.</div>}
  </div>);
}

function Confirmed() {
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === (nav.params.order || s.ui.order));
  return (
    <Page title={null} footer={<div className="col" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => nav.replace('tracking', { order: o && o.id })}>Track order</button><button type="button" className="btn ghost" onClick={() => nav.reset('home')}>Back to home</button></div>}>
      <div className="pad col" style={{ alignItems: 'center', textAlign: 'center', gap: 12, paddingTop: 80 }}>
        <SuccessMark /><h1 className="d" style={{ fontSize: 28 }}>{o && o.confirming ? 'Confirming your order…' : 'Order placed'}</h1>
        {o && <><div className="muted"><Spell v={'#' + o.id} /> · {restOf(o.rest).name}</div><div className="card col sm" style={{ padding: 16, width: '100%', gap: 8, textAlign: 'left' }}><div className="row between"><span className="muted">{o.mode === 'pickup' ? (o.sched ? 'Pickup' : 'Ready in about') : o.sched ? 'Delivery' : 'Arrives in about'}</span><b>{o.sched ? SC.whenText(o.sched, Date.now()) : etaOf(o) + ' min'}</b></div><div className="row between"><span className="muted">Paid</span><b className="num">{naira(o.total)}</b></div>{o.allergy && <div className="row between"><span className="muted">Allergy note sent</span><b>{o.allergy}</b></div>}</div></>}
      </div>
    </Page>
  );
}

/* ---------------- tracking ---------------- */
const STAGES = ['Order received', 'Preparing your food', 'Courier picked up', 'On the way', 'Delivered'];
function Tracking() {
  useNow();
  const nav = useNav(), s = useStore(), o = s.orders.find(x => x.id === (nav.params.order || s.ui.order)) || activeOrder(s) || myOrders(s)[0];
  const [chat, setChat] = useState(false), [cancel, setCancel] = useState(false);
  const lastStatus = useRef(o && o.status);
  useEffect(() => { if (!o) return; if (lastStatus.current !== o.status) { lastStatus.current = o.status; const e = !['declined', 'cancelled', 'rejected', 'delivered'].includes(o.status) ? etaOf(o) : 0; say(`${ORDER_STATUS[o.status] ? ORDER_STATUS[o.status][0] : o.status}${e ? '. About ' + e + ' minutes' : ''}.`, { buzz: o.status === 'delivered' ? 2 : 1 }); } }, [o && o.status]);
  if (!o) return <Page title="Tracking" back><Empty icon="bike" title="No orders to track" action="Browse food" onAction={() => nav.reset('home')} /></Page>;
  const st = stageOf(o), fin = ['declined', 'cancelled', 'rejected'].includes(o.status), eta = etaOf(o);
  const [x, y] = routePoint(o.status === 'pickedup' ? .7 : o.status === 'delivered' ? 1 : o.status === 'ready' ? .2 : .05);
  const cur = o.status === 'delivered' ? 4 : o.status === 'pickedup' ? 3 : o.courier && o.status === 'ready' ? 2 : st === 1 ? 1 : 0;
  return (
    <Page title={null} flush>
      <div style={{ height: 250, position: 'relative' }}>
        <BackDock onClick={() => nav.canBack ? nav.back() : nav.reset('home')} />
        <MapBg h={250}><div style={{ position: 'absolute', left: `${(x / 390) * 100}%`, top: `${(y / 400) * 100}%`, transform: 'translate(-50%,-50%)', width: 34, height: 34, borderRadius: 17, background: 'var(--btn)', color: 'var(--btn-ink)', display: 'grid', placeItems: 'center', boxShadow: 'var(--e2)', transition: 'all .8s' }}><Ic n={o.status === 'pickedup' ? 'bike' : 'store'} s={18} /></div></MapBg>
      </div>
      <div className="pad col" style={{ gap: 14, marginTop: -20, position: 'relative' }}>
        <div className="card" style={{ padding: 16, boxShadow: 'var(--e2)' }}>
          <div className="row between"><Pill kind={ORDER_STATUS[o.status][1]}>{ORDER_STATUS[o.status][0]}</Pill><span className="num xs muted"><Spell v={'#' + o.id} /></span></div>
          {o.confirming && <div className="av-note" role="status" data-testid="confirming" style={{ margin: '8px 0', padding: 10, borderRadius: 12, background: 'var(--surface2)' }}><b>Confirming with the server…</b> <span className="sm muted">Nothing is charged and the kitchen sees nothing until it confirms.</span></div>}
          {o.payPending && <div className="av-note" role="status" style={{ margin: '8px 0', padding: 10, borderRadius: 12, background: 'var(--surface2)' }}><b>Waiting for your payment to clear.</b> <span className="sm muted">The kitchen sees your order once it does.</span>{o.payUrl && <div style={{ marginTop: 6 }}><a className="btn sm" href={o.payUrl} target="_blank" rel="noopener noreferrer">Open the payment page</a></div>}</div>}
          {o.notSent && <div className="av-note warn" role="alert" style={{ margin: '8px 0', padding: 10, borderRadius: 12, background: 'var(--surface2)' }}><b>Not sent to the restaurant.</b> <span className="sm">This order is saved on this device only, so the kitchen cannot see it yet.</span><div style={{ marginTop: 8 }}><button className="btn sm" onClick={() => { const r = A.resendOrder(o.id); toast(r.error || 'Sending again…', r.error ? 'error' : undefined); }}>Try again</button></div></div>}
          <button type="button" className="btn sec sm" data-testid="hear-status" style={{ marginTop: 8 }} onClick={() => { const e = !fin && o.status !== 'delivered' ? etaOf(o) : 0; say(`Order ${spellOut(o.id)}. ${ORDER_STATUS[o.status] ? ORDER_STATUS[o.status][0] : o.status}${e ? '. About ' + e + ' minutes.' : '.'}`); }}>Hear current status</button>
          {payCode(s, o.id) && <div className="xs muted">Payment code <b className="num"><Spell v={payCode(s, o.id)} /></b> (quote this to support)</div>}
          {!fin && o.status !== 'delivered' && (o.sched && Date.now() < o.sched - 5 * 60000 ? <><div className="d" style={{ fontSize: 24, fontWeight: 800, margin: '8px 0 2px' }}>{o.mode === 'pickup' ? 'Pickup' : 'Delivery'} {SC.whenText(o.sched, Date.now()).toLowerCase()}</div><div className="sm muted">from {restOf(o.rest).name}</div></> : o.mode === 'pickup' ? <div className="sm muted" style={{ marginTop: 8 }}>Collect from {restOf(o.rest).name}</div> : <><div className="d" style={{ fontSize: 30, fontWeight: 800, margin: '8px 0 2px' }}>{eta} min</div><div className="sm muted">from {restOf(o.rest).name}</div></>)}
          {!fin && (o.mode === 'pickup' || o.mode === 'dinein') && o.status !== 'delivered' && <div className="card col" role="status" style={{ padding: 14, gap: 4, marginTop: 10, background: 'var(--info-bg)', boxShadow: 'none', alignItems: 'center' }}><div className="xs muted">{o.status === 'ready' ? 'Your order is ready. Show this code at the counter' : 'Your pickup code (show it when you collect)'}</div><b className="num" style={{ fontSize: 30, letterSpacing: 6 }} data-testid="pickup-code">{o.pin}</b></div>}
          {!fin && o.status === 'pickedup' && o.courierLoc && (() => { const age = Math.round((Date.now() - o.courierLoc.ts) / 1000), e = A.live.etaMin(o); return <div className="card col sm" style={{ padding: 12, gap: 4, marginTop: 10, background: 'var(--surface2)' }} role="status"><div className="row between"><b>{o.courier ? o.courier.name : 'Your courier'} is on the way</b><span className="xs muted">{age < 60 ? 'just now' : Math.round(age / 60) + ' min ago'}</span></div>{e && <div className="sm">About {e.km} km from you · roughly {e.min} min {e.road ? 'by road (from a routing service, not counting live traffic)' : '(an estimate from distance, allowing for roads, not a live route)'}</div>}{age > 180 && <div className="xs" style={{ color: 'var(--danger)' }}>Location is out of date. The courier may be in a poor signal area.</div>}<a className="link xs" href={GEO.mapLink(o.courierLoc)} target="_blank" rel="noreferrer">Open on a map</a></div>; })()}
          {o.status === 'delivered' && <div className="d" style={{ fontSize: 24, fontWeight: 800, margin: '8px 0' }}>Enjoy your meal</div>}
          {o.status === 'delivered' && o.pod && o.pod.img && <div className="col" style={{ gap: 4 }}><div className="xs muted">Delivery photo from your courier</div><img src={o.pod.img} alt="Photo of your order at the door" style={{ width: '100%', borderRadius: 12, maxHeight: 200, objectFit: 'cover' }} /></div>}
          {fin && <div className="sm muted" style={{ marginTop: 8 }}>{o.status === 'cancelled' ? 'You cancelled this order. Your refund is on its way.' : `${restOf(o.rest).short} could not take this order${o.declineReason ? ` (${o.declineReason.toLowerCase()})` : ''}. You were refunded in full.`}</div>}
          {!fin && (!o.mode || o.mode === 'delivery') && <div className="col" style={{ marginTop: 14, gap: 0 }}>{STAGES.map((l, i) => <div key={l} className="row" style={{ gap: 10, padding: '5px 0' }}><div style={{ width: 20, height: 20, borderRadius: 10, display: 'grid', placeItems: 'center', background: i <= cur ? 'var(--ok)' : 'var(--surface2)', color: '#fff' }}>{i <= cur && <Ic n="check" s={12} w={3} />}</div><span className="sm" style={{ fontWeight: i === cur ? 700 : 500, color: i <= cur ? 'var(--ink)' : 'var(--ink3)' }}>{l}</span></div>)}</div>}
        </div>
        {o.status === 'pickedup' && <div className="card row between" style={{ padding: 16, background: 'var(--info-bg)', boxShadow: 'none' }}><div><b>Delivery code</b><div className="xs muted">Tell the courier when they arrive.</div></div><b className="num" style={{ fontSize: 28, letterSpacing: 5 }}><Spell v={o.pin} /></b></div>}
        {!o.courier && !fin && o.status !== 'delivered' && o.status !== 'unpaid' && <div className="card row" style={{ padding: 14, gap: 12 }}><div className="ico-tile"><Ic n="phone" s={20} /></div><div className="grow"><b>Need to reach the restaurant?</b><div className="xs muted">Message or call about this order.</div></div><button type="button" className="btn sm" data-testid="contact-rest" onClick={() => setChat(true)}><Ic n="msg" s={16} />Contact</button></div>}
        {o.courier && !fin && o.status !== 'delivered' && <div className="card row" style={{ padding: 14, gap: 12 }}><div className="ico-tile"><Ic n="bike" s={20} /></div><div className="grow"><b>{o.courier.sub ? o.courier.sub.name : o.courier.name}</b><div className="xs muted" data-testid="courier-id">{o.courier.sub ? 'Delivering for ' + o.courier.name + (o.courier.riderId ? ' (' + o.courier.riderId + ')' : '') + (o.courier.fleet ? ' · ' + o.courier.fleet + ' fleet' : '') : 'Your courier' + (FLC.courierIdLine(o.courier) ? ' · ' + FLC.courierIdLine(o.courier) : '')}</div>{o.courier.sub && !o.courier.sub.registered && <div className="xs" style={{ color: 'var(--danger)' }}>This person is not on the fleet list. Check their name when they arrive.</div>}</div><button type="button" className="btn sm" onClick={() => setChat(true)}><Ic n="msg" s={16} />Message</button></div>}
        {o.allergy && <Banner kind="info" icon="shield">Allergy note shared with the kitchen: <b>{o.allergy}</b>.</Banner>}
        {(o.changes || []).length > 0 && <Banner kind="warn" icon="alert"><div>{o.changes.map((x, i) => <div key={i}>{x.text}</div>)}{o.refund ? <b>{naira(o.refund)} refunded.</b> : null}</div></Banner>}
        {o.prepChanged > 0 && o.status === 'prep' && <Banner kind="info" icon="clock">The kitchen updated the prep time. Ready in about {etaOf(o) - 14} min.</Banner>}
        {o.group && <div className="card col sm" style={{ padding: 14, gap: 6 }}><b>Group order · {({ equal: 'split equally', own: 'each pays own', host: 'host pays all', custom: 'custom amounts' })[o.group.split]}</b>{o.group.share.map(x => <div key={x.n} className="row between"><span className="muted">{x.n}</span><b className="num">{naira(x.a)}</b></div>)}<div className="xs muted">Code {o.group.code}. Settle up between yourselves: the app charges the host once.</div></div>}
        <div className="card" style={{ padding: 16 }}><b style={{ fontFamily: FD, fontSize: 17 }}>Order</b>{o.items.map((i, k) => <div key={k} className="row between sm" style={{ padding: '6px 0' }}><span>{i.q}× {i.name}</span><span className="num">{naira(i.q * i.price)}</span></div>)}<Divider style={{ margin: '8px 0' }} /><div className="row between"><b>Total</b><b className="num">{naira(o.total)}</b></div></div>
        {o.status === 'delivered' && !o.rating && <button type="button" className="btn" onClick={() => nav.go('rate', { order: o.id })}><Ic n="star" s={18} />Rate this order</button>}
        {o.status === 'new' && <button type="button" className="btn danger" onClick={() => setCancel(true)}>Cancel order</button>}
        {(fin || o.status === 'delivered') && <button type="button" className="btn sec" onClick={() => { A.reorder(o.id); toast('Added to your cart'); nav.reset('cart'); }}>Order again</button>}
      </div>
      {chat && <ChatSheet thread={`order:${o.id}`} me="customer" title={o.courier ? o.courier.name : 'Restaurant'} sub={`Order ${o.id}`} onClose={() => setChat(false)} calls={[{ order: o.id, to: 'courier', label: o.courier ? 'Call ' + o.courier.name.split(' ')[0] : 'Call courier', disabled: !o.courier || o.status === 'delivered', why: o.courier ? '' : 'No courier yet' }, { order: o.id, to: 'restaurant', label: 'Call restaurant' }]} quick={['I am at the gate', 'Please call me', 'Leave it with security']} />}
      {cancel && <Confirm title="Cancel this order?" text="The restaurant has not accepted yet, so you get a full refund." confirm="Cancel order" cancel="Keep order" danger onConfirm={() => { A.cancelOrder(o.id); setCancel(false); toast('Order cancelled'); }} onClose={() => setCancel(false)} />}
    </Page>
  );
}

export const CUSTOMER = {
  root: 'home',
  tabs: [
    { id: 'discover', label: 'Discover', ic: 'compass', to: 'home', roots: ['home', 'search'] },
    { id: 'chefs', label: 'Hire', ic: 'chef', to: 'chefs', roots: ['chefs', 'caterers'] },
    { id: 'cart', label: 'Cart', ic: 'bag', to: 'cart', roots: ['cart'] },
    { id: 'orders', label: 'Orders', ic: 'receipt', to: 'orders', roots: ['orders', 'bookings', 'caterings'] },
    { id: 'profile', label: 'Profile', ic: 'user', to: 'profile', roots: ['profile'] },
  ],
  badges: s => ({ cart: s.cart.lines.reduce((t, l) => t + l.q, 0) || null }),
  screens: { ...CUSTOMER2_SCREENS, ...LASTCALL_CUSTOMER, reserve: Reserve, tables: MyTables, home: Home, search: Search, restaurant: Restaurant, detail: Detail, cart: Cart, checkout: Checkout, confirmed: Confirmed, tracking: Tracking, notifications: () => <NotificationsScreen role="customer" />, help: () => <HelpScreen role="customer" />, ...ACCOUNT_SCREENS, ...HIRE_SCREENS, ...CATER_SCREENS },
  menu: [['home', 'Home'], ['ask', 'Ask AI chat'], ['browse', 'Browse'], ['group', 'Group order'], ['lastcall', 'Last Call'], ['search', 'AI search'], ['restaurant', 'Restaurant', { id: 'royal' }], ['detail', 'Dish detail', { id: 'egusi' }], ['cart', 'Cart'], ['checkout', 'Checkout'], ['tracking', 'Live tracking', s => ({ order: (activeOrder(s) || myOrders(s)[0] || {}).id })], ['notifications', 'Notifications'], ['help', 'Help'], ...ACCOUNT_MENU, ...HIRE_MENU, ...CATER_MENU],
};
export const CUSTOMER_NOTES = {
  home: ['Dishes are <b>ranked by your goals</b>. Anything with your allergens drops to the bottom and is flagged red.', 'An active order pins to the top. Hiring a chef or caterer is one slim row away.'],
  search: ['Plain-language search: goals, price caps and exclusions like "no shellfish" become visible filter chips.', 'Dishes without nutrition info stay out of health searches, with a note.'],
  restaurant: ['Closed restaurants can be browsed but not ordered from.'],
  detail: ['Match score is broken into protein, carbs and <b>your allergens</b>. Adding a flagged dish needs a deliberate confirmation.', 'Extras, spice and kitchen notes feed the cart line.'],
  cart: ['Allergen conflicts are flagged per line. Promo codes validate (WELCOME10, FVHEALTH).', 'Mixing restaurants asks before clearing the cart.'],
  checkout: ['Address, payment, schedule and tip. If the cart contains your allergens you must tick an acknowledgement.', 'Your allergy note is sent to the kitchen automatically.'],
  confirmed: ['Confirmation shows the ETA and the allergy note that was sent.'],
  tracking: ['Stage list, live ETA and a rider on the map. Delivery code appears once the courier picks up.', 'Cancel is only possible before the restaurant accepts.'],
  ...ACCOUNT_NOTES, ...HIRE_NOTES, ...CATER_NOTES,
};
