import React, { useEffect, useState } from 'react';
import { useNow } from '../core/now';
import { useStore, A, offersFor, isSuspended, discountsFor, promoCheck, chefOf, custBookings } from '../store';
import * as C from '../engine/contract';
import { chefFit, CHEF_ORDER } from '../engine/match';
import { ChangeRow, ChangeNote, InfoDrop, DateInput, Page, Pill, Chip, Seg, Stepper, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, Stars, StarInput, Ic, Avatar, useNav, toast, naira, saveFile, copyText } from '../core/ui';
import { fmtDate, fmtTime, ago, clock, serviceTs, countdown, isoDay, addDays, parseDay, DAYS, vatIn, VAT, pl } from '../core/format';
import { SuppliesCard } from './supplies';
import { RulebookEditor, RuleChips, Clauses, LedgerView, statusPill, fitKind, slots, slotsFor, when } from './hirekit';
import { Arrangement, PlanPanel, planCount } from './planui';
import * as PL from '../engine/plan';
import { CookCamCustomer } from './cookcam';
import * as GEO from '../data/geo';
import { dayDrop } from '../store/dayaddr';
import { DropPicker, ChargeLines, useServerQuote } from './droppicker';
import { QtyLines, priceTag, Availability } from './mealplan';
import { DishQuotes } from './dishquotes';
import { PassportCustomer } from './chefkit';
import { EvidenceCard, CHEF_STAGES, CATER_STAGES, CUSTOMER_STAGES } from './evidence';

const firstName = c => c.id === 'royalkit' ? 'Royal Taste' : c.short ? c.short : c.name.replace('Chef ', '').split(' ')[0];
const pillMode = m => <Pill icon={m === 'online' ? 'bike' : 'home'}>{m === 'online' ? 'Online' : 'On-site'}</Pill>;
const Spacer = ({ h = 14 }) => <div style={{ height: h }} />;
const WD = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

/* ============================ chefs (browse) ============================ */
function Chefs() {
  const nav = useNav(), s = useStore();
  const [mode, setMode] = useState('all'), [q, setQ] = useState('');
  const mine = custBookings(s).filter(b => C.ACTIVE.includes(b.status));
  const needle = q.trim().toLowerCase();
  const list = s.chefs
    .filter(c => !c.hidden && !isSuspended(s, 'chef:' + c.id) && !isSuspended(s, 'acct:' + c.id + '@foodverse.app') && (mode === 'all' || c.modes.includes(mode)) && (!needle || [c.name, c.tagline, ...c.cuisine, ...c.specialties].join(' ').toLowerCase().includes(needle)))
    .map(c => ({ c, fit: chefFit(c, s.user, mode === 'all' ? undefined : mode) }))
    .sort((a, b) => CHEF_ORDER[a.fit.level] - CHEF_ORDER[b.fit.level] || b.c.rating - a.c.rating);
  const al = s.user.allergens || [];
  return (
    <Page title="Hire a chef" sub="A signed contract protects every rule you set" right={<button type="button" className="iconbtn" aria-label="My rulebook" onClick={() => nav.go('rulebook')}><Ic n="contract" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <Seg options={[{ v: 'chefs', label: 'Private chefs', icon: 'chef' }, { v: 'caterers', label: 'Caterers', icon: 'users' }]} value="chefs" onChange={v => v === 'caterers' && nav.reset('caterers')} />
        {mine.length > 0 && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('bookings')}>
          <div className="ico-tile"><Ic n="chef" s={20} /></div>
          <div className="grow"><b>{mine.length} active booking{mine.length > 1 ? 's' : ''}</b><div className="xs muted">{C.statusLabel(mine[0])} · {chefOf(s, mine[0].chefId).name}</div></div><Ic n="right" s={17} c="var(--ink3)" />
        </button>}
        <Banner kind={al.length ? 'warn' : 'info'} icon="shield">
          {al.length ? <>Matching chefs to your allergies: <b>{al.join(', ').toLowerCase()}</b>. Chefs with a dedicated free-from kitchen come first.</> : <>Add allergies in your profile and we will rank chefs by how safely they can cook for you.</>}
        </Banner>
        <InfoDrop title="Allergies and when to hire a chef" icon="shield">
          <p>Restaurants cook many dishes in one kitchen, so traces can travel between them, and sauces, oils and stock cubes often hide allergens. A label or a "no nuts" note cannot promise a dish is safe.</p>
          <p style={{ marginTop: 8 }}><b>If your reaction is severe</b> (for example anaphylaxis) or you cook for someone who has one, a private chef is the safer route. You set the rules, the chef signs them, you see the full ingredient list before cooking, and our scanner checks it against your allergens. The contract and photos are kept as a record.</p>
          <p style={{ marginTop: 8 }} className="xs">This is general guidance, not medical advice. Follow your doctor's plan, and keep your emergency medicine to hand either way.</p>
        </InfoDrop>
        <InfoDrop title="Online chef or on-site chef?" icon="chef">
          <p><b>Online chef.</b> Cooks in their own kitchen, seals the meal with labels, and a courier brings it to you. You get the food only. Good for weekly meal prep, dinners and when you do not want anyone in your home. Check the chef's kitchen details on their profile.</p>
          <p style={{ marginTop: 8 }}><b>On-site chef.</b> Comes to your home or venue and cooks there, in your kitchen, with food bought for the job. You can watch the process and check labels yourself. Good for dinners at home, small events and when you want full control of the kitchen.</p>
          <p style={{ marginTop: 8 }}>Either way the price, rules and times are agreed in the contract first, and payment is held until the job is done.</p>
        </InfoDrop>
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search chefs, cuisines, dishes" aria-label="Search chefs" />
        <Seg options={[{ v: 'all', label: 'All' }, { v: 'online', label: 'Online', icon: 'bike' }, { v: 'onsite', label: 'On-site', icon: 'home' }]} value={mode} onChange={setMode} />
        {list.length === 0 && <Empty icon="search" title="No chefs match" text="Try a different search or filter." action="Clear filters" onAction={() => { setQ(''); setMode('all'); }} />}
        {list.map(({ c, fit }) => (
          <button key={c.id} type="button" className="card col" style={{ padding: 16, gap: 12, textAlign: 'left' }} onClick={() => nav.go('chef', { id: c.id })} aria-label={`Open ${c.name}`}>
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
              <Avatar init={c.init} hue={c.hue} s={52} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 6 }}><b style={{ fontSize: 16 }}>{c.name}</b><Ic n="shield" s={15} c="var(--ok)" /></div>
                <div className="sm muted" style={{ marginTop: 1 }}>{c.tagline}</div>{offersFor(s, 'chef', c.id).length > 0 && <Pill kind="ok" style={{ marginTop: 4 }}>{offersFor(s, 'chef', c.id).some(o => o.by !== 'admin') ? offersFor(s, 'chef', c.id).filter(o => o.by !== 'admin').reduce((x, o) => x + o.pct, 0) + '% off' : 'Fee offer'}</Pill>}
                <div className="row xs muted" style={{ gap: 8, marginTop: 5 }}>{c.rating ? <><Stars v={c.rating} s={12} /><b style={{ color: 'var(--ink)' }}>{c.rating}</b></> : <b style={{ color: 'var(--ink)' }}>New</b>}<span>· {c.jobs} jobs · replies {c.response}</span></div>
              </div>
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{c.modes.map(m => <span key={m}>{pillMode(m)}</span>)}<Pill kind={fitKind(fit.level)} icon={fit.level === 'careful' ? 'alert' : 'shield'}>{fit.label}</Pill></div>
            <div className="row between xs muted"><span>{c.area}</span><span><b className="num" style={{ color: 'var(--ink)' }}>{naira(c.rate.portion)}</b> / portion · <b className="num" style={{ color: 'var(--ink)' }}>{naira(c.rate.hour)}</b> / hour</span></div>
          </button>
        ))}
        <List>
          <ListRow icon="contract" title="How the contract works" sub="Rules, escrow and proof at every step" onClick={() => nav.go('howitworks')} />
        </List>
      </div>
    </Page>
  );
}

function HowItWorks() {
  const steps = [
    ['contract', 'You set the rules', 'Allergens, diet goals, likes, dislikes and privacy turn into numbered clauses. Safety clauses are marked MUST FOLLOW.'],
    ['shield', 'Your money goes into escrow', 'The chef is only paid after you confirm. Groceries are released when you approve the ingredient list.'],
    ['key', 'The chef signs every safety rule', 'Before accepting, the chef ticks each MUST FOLLOW clause one by one. No tick, no job.'],
    ['file', 'You approve the ingredients', 'Every ingredient is checked against your allergens, including hidden ones in seasoning cubes, oils and spice mixes.'],
    ['camera', 'Proof while cooking', 'The chef works through a safety checklist and uploads photos of packaged labels.'],
    ['hash', 'A log nobody can edit', 'Each step is chained to the one before with a cryptographic hash. Any later change breaks the chain and shows.'],
  ];
  return (
    <Page title="How hiring works" back>
      <div className="pad col" style={{ gap: 10 }}>
        {steps.map(([ic, t, d], i) => <div key={t} className="card row" style={{ padding: 14, gap: 12, alignItems: 'flex-start' }}><div className="ico-tile"><Ic n={ic} s={19} /></div><div><b>{i + 1}. {t}</b><div className="sm muted" style={{ marginTop: 2, lineHeight: 1.45 }}>{d}</div></div></div>)}
        <Banner kind="warn" icon="alert">This is an in-app agreement with escrow and a tamper-evident log. It is not legal advice, and FoodVerse cannot guarantee a food is free of an allergen. In an emergency call 112.</Banner>
      </div>
    </Page>
  );
}

/* ============================ chef profile ============================ */
function ChefProfile() {
  const nav = useNav(), s = useStore();
  const chef = chefOf(s, nav.params.id || s.ui.chef) || s.chefs[0];
  const [mode, setMode] = useState(chef.modes[0]);
  const fit = chefFit(chef, s.user, mode);
  const hire = () => { A.startHire(chef.id); nav.go('hire'); };
  return (
    <Page back title={null} footer={<button type="button" className="btn" onClick={hire}><Ic n="chef" s={19} />Hire {firstName(chef)}</button>}>
      <div className="pad col" style={{ gap: 16, paddingTop: 54 }}>
        <div className="row" style={{ gap: 14 }}>
          <Avatar init={chef.init} hue={chef.hue} s={72} />
          <div><h2 className="d">{chef.name}</h2><div className="sm muted">{chef.tagline}</div><div className="row xs muted" style={{ gap: 6, marginTop: 4 }}>{chef.rating ? <><Stars v={chef.rating} s={13} /><b style={{ color: 'var(--ink)' }}>{chef.rating}</b></> : <b style={{ color: 'var(--ink)' }}>New</b>} · {chef.area.split(',')[0]}</div></div>
        </div>
        <div className="row" style={{ gap: 8 }}>{[[chef.jobs, 'jobs'], [chef.years, 'years'], [chef.response, 'replies']].map(([v, l]) => <div key={l} className="card grow" style={{ padding: '12px 8px', textAlign: 'center' }}><div className="num" style={{ fontWeight: 800, fontSize: 18 }}>{v}</div><div className="xs muted">{l}</div></div>)}</div>
        <p className="muted" style={{ lineHeight: 1.5 }}>{chef.bio}</p>

        <div className="card" style={{ padding: 16 }}>
          <div className="row between" style={{ marginBottom: 10 }}><b style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontSize: 17 }}>Fit with your allergies</b><Pill kind={fitKind(fit.level)}>{fit.level === 'great' ? 'Safe fit' : fit.level === 'ok' ? 'With controls' : 'Careful'}</Pill></div>
          {chef.modes.length > 1 && <Seg style={{ marginBottom: 12 }} options={[{ v: 'online', label: 'Online' }, { v: 'onsite', label: 'On-site' }]} value={mode} onChange={setMode} />}
          {!fit.items.length && <div className="sm muted">Your profile lists no allergies. You can still set rules when you hire.</div>}
          {fit.items.map(i => (
            <div key={i.a} className="row" style={{ gap: 10, padding: '7px 0', alignItems: 'flex-start' }}>
              <Ic n={i.st === 1 ? 'check' : i.st === 0 ? 'alert' : 'info'} s={18} c={i.st === 1 ? 'var(--ok)' : i.st === 0 ? 'var(--spice)' : 'var(--gold)'} style={{ marginTop: 1 }} />
              <div className="sm"><b>{i.a}</b><div className="muted">{i.text}</div></div>
            </div>
          ))}
          <div className="xs faint" style={{ marginTop: 8 }}>Kitchen declarations are checked by FoodVerse, and your contract enforces the rest.</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <b style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontSize: 17 }}>Kitchen</b>
          <div className="sm muted" style={{ margin: '4px 0 10px' }}>{chef.kitchen.where}</div>
          <div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Free from</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>{chef.kitchen.freeFrom.length ? chef.kitchen.freeFrom.map(a => <Pill key={a} kind="ok" icon="check">{a}</Pill>) : <span className="xs muted">No allergen-free claims</span>}</div>
          <div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Also cooks with</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{chef.kitchen.handles.map(a => <Pill key={a}>{a}</Pill>)}</div>
        </div>

        <Section title="Verified" style={{ margin: '4px 0 0' }}>{null}</Section>
        <List>{chef.badges.map(([t, sub]) => <ListRow key={t} icon="shield" title={t} sub={sub} chevron={false} tint={{ bg: 'var(--ok-bg)', fg: 'var(--ok)' }} />)}</List>

        <div className="card" style={{ padding: 16 }}>
          <b style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontSize: 17 }}>Specialties</b>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '10px 0 14px' }}>{chef.specialties.map(x => <Pill key={x}>{x}</Pill>)}</div>
          <b style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontSize: 17 }}>Availability</b>
          <div className="row" style={{ gap: 6, margin: '10px 0 4px' }}>{[1, 2, 3, 4, 5, 6, 0].map(d => <div key={d} style={{ flex: 1, textAlign: 'center', padding: '8px 0', borderRadius: 10, fontSize: 12, fontWeight: 700, background: chef.days.includes(d) ? 'var(--ok-bg)' : 'var(--surface2)', color: chef.days.includes(d) ? 'var(--ok)' : 'var(--ink3)' }} aria-label={`${WD[d]} ${chef.days.includes(d) ? 'available' : 'not available'}`}>{WD[d].slice(0, 3)}</div>)}</div>
          <Availability chef={chef} compact />
          <div className="xs muted">Serves {chef.area}. From <b className="num">{naira(chef.rate.portion)}</b> per portion online, <b className="num">{naira(chef.rate.hour)}</b> per hour on-site.</div>
        </div>

        <Section title={`Reviews (${chef.reviews.length})`} style={{ margin: '4px 0 0' }}>{null}</Section>
        {chef.reviews.map((r, i) => <div key={i} className="card" style={{ padding: 14 }}><div className="row between"><b>{r.n}</b><Stars v={r.s} s={13} /></div><p className="sm muted" style={{ marginTop: 6, lineHeight: 1.45 }}>{r.t}</p></div>)}
      </div>
    </Page>
  );
}


/* Keeps the booking's delivery charge in step with the rate card and the address. Online jobs only; the charge follows the distance from the chef's kitchen to the address. */
function ChargeSync({ h, hc, on, addr }) {
  useEffect(() => {
    if (on && hc) { const km = hc.estimated ? null : hc.km; if (h.logisticsFixed !== hc.amt || h.dropKm !== km || h.rateV !== hc.v || JSON.stringify(h.dropGeo || null) !== JSON.stringify(hc.dropGeo || null)) A.hire({ logisticsFixed: hc.amt, dropKm: km, dropGeo: hc.dropGeo, rateV: hc.v }); }
    else if (!on && h.logisticsFixed != null) A.hire({ logisticsFixed: null, dropKm: null, dropGeo: null });
    const rec = on && addr && addr.forName ? { name: addr.forName, phone: addr.forPhone || '' } : null; if (JSON.stringify(rec) !== JSON.stringify(h.recipient || null)) A.hire({ recipient: rec });
  }, [on, addr && addr.forName, addr && addr.forPhone, hc && hc.amt, hc && hc.estimated, hc && hc.km, hc && hc.v, hc && hc.dropGeo && hc.dropGeo.lat, hc && hc.dropGeo && hc.dropGeo.lng]);
  return null;
}

/* ============================ hire builder ============================ */
/* One numbered group of the hire form: a heading, an optional hint, and its controls. Keeps each decision in its own small card. */
function Block({ n, title, hint, plain, children }) {
  return (
    <section className={plain ? 'col' : 'card col'} style={{ padding: plain ? 0 : 14, gap: 12 }} aria-label={title}>
      <div className="row" style={{ gap: 10 }}><span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'var(--surface2)', fontWeight: 700, fontSize: 12, flex: 'none' }}>{n}</span><b>{title}</b></div>
      {hint && <div className="xs muted" style={{ marginTop: -6 }}>{hint}</div>}
      {children}
    </section>
  );
}

/* dishes agreed in the chat: add or remove them here so the price and the payment follow (a dish typed only as a message is not priced) */
function OrderDishes({ b, chef }) {
  const s = useStore(), [open, setOpen] = useState(false), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const lock = PL.changeLock(b), dishes = b.menu.dishes || [], lines = (b.price.dishLines || []);
  const next = nm => { const n = nm.trim(); return n && !dishes.some(x => x.toLowerCase() === n.toLowerCase()) ? [...dishes, n] : null; };
  const preview = (list) => { try { return PL.applyPatch(chef, b, { dishes: list }); } catch (e) { return null; } };
  const wb = (s.wallet && s.wallet.balance) || 0, add = next(name), pv = add ? preview(add) : null;
  const go = async (list, why) => { setBusy(true); const r = await A.bookingChange(b.id, { dishes: list }); setBusy(false); if (r.error) return toast(r.error, 'error'); if (r.pending) return toast(r.pending, 'error'); setName(''); toast(r.delta > 0 ? `${why}. ${naira(r.delta)} paid from your wallet.` : r.delta < 0 ? `${why}. ${naira(-r.delta)} back to your wallet.` : why + '.'); };
  const sug = (chef.specialties || []).filter(x => !dishes.some(d => d.toLowerCase() === x.toLowerCase())).slice(0, 4);
  return <div className="card col" style={{ padding: 12, gap: 8, marginBottom: 8, boxShadow: 'none', background: 'var(--surface2)' }} data-testid="order-dishes">
    <button type="button" className="row between" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', textAlign: 'left' }} aria-expanded={open} onClick={() => setOpen(!open)}><b className="sm">Dishes in this order · {dishes.length || 'agreed in chat'}</b><span className="xs muted">{open ? 'Hide' : 'Add or change'} · total {naira(b.price.total)}</span></button>
    {open && <>
      {lock && <div className="xs muted">{lock} Ask the chef in the chat instead.</div>}
      {lines.map(l => <div key={l.dish} className="row between sm" style={{ gap: 8 }}><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{l.dish}{l.est ? ' (guide price)' : ''}<span className="muted"> · {l.qty} × {naira(l.each)}</span></span>{!lock && <button type="button" className="chip-btn" aria-label={'Remove ' + l.dish} disabled={busy} onClick={() => go(dishes.filter(x => x !== l.dish), 'Removed ' + l.dish)}>Remove</button>}</div>)}
      {!lock && <>
        <div className="row" style={{ gap: 8 }}><input className="input grow" style={{ minWidth: 0 }} aria-label="Dish to add" placeholder="Type a dish you agreed with the chef" value={name} maxLength={60} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && add) { e.preventDefault(); go(add, 'Added ' + name.trim()); } }} /></div>
        {sug.length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{sug.map(x => <button key={x} type="button" className="chip-btn" onClick={() => setName(x)}>{x}</button>)}</div>}
        {pv && <div className="xs" data-testid="add-preview" style={{ overflowWrap: 'anywhere' }}>Adds <b>{naira(pv.delta)}</b>{C.isEstimate(chef, name.trim()) ? ' (a guide price; the chef can counter it)' : ''}. New total <b>{naira(pv.y.price.total)}</b>.{pv.delta > wb ? ` Your wallet has ${naira(wb)}. Add ${naira(pv.delta - wb)} first.` : ''}</div>}
        <button type="button" className="btn" data-testid="add-dish" disabled={!add || busy || (pv && pv.delta > wb)} onClick={() => go(add, 'Added ' + name.trim())}>{pv ? `Add and pay ${naira(Math.max(0, pv.delta))}` : 'Add dish'}</button>
      </>}
      <div className="xs muted">Only dishes added here change the price. A dish typed as a message is not charged.</div>
    </>}
  </div>;
}

function Hire() {
  const nav = useNav(), s = useStore(), h = s.ui.hire;
  const [custom, setCustom] = useState('');
  useEffect(() => { if (!h && nav.params.chef) A.startHire(nav.params.chef); }, []);
  useEffect(() => () => PL.setAvoid([]), []);
  useEffect(() => { if (!h) return; const c = chefOf(s, h.chefId); if (c && !h.plan && h.date && PL.unavail(c, h.date)) A.hire({ date: PL.nextOpen(c, h.date) }); }, [h && h.chefId, h && h.date, h && !!h.plan, s.chefAcct.days, s.chefAcct.blocked]);
  if (!h) return <Page title="Hire a chef" back><Empty icon="chef" title="Pick a chef first" text="Choose a chef to start a booking." action="Browse chefs" onAction={() => nav.reset('chefs')} /></Page>;
  const chef = chefOf(s, h.chefId), step = h.step, on = h.mode === 'online';
  PL.setAvoid([...(chef.blocked || []), ...(chef.full || [])]);
  const addr = s.user.addresses.find(a => a.id === h.addressId) || s.user.addresses[0], hc = on ? A.rateCard.charge(chef, addr, { time: h.time, area: addr && addr.line, portions: h.portions }) : null;
  const price = C.priceFor(chef, { ...h, ...(hc ? { logisticsFixed: hc.amt } : {}), discounts: discountsFor(s, 'chef', chef.id, h.promo) });
  const alias = s.user.name.split(' ')[0] + ' ' + (s.user.name.split(' ')[1]?.[0] || '') + '.';
  const draft = { ...h, alias, price };
  const problems = [], plan = h.plan && h.plan.kind !== 'one' ? { ...h.plan, addrFix: d => { const x = dayDrop(s, chef, h, d); return Number.isFinite(x.logisticsFixed) ? x.logisticsFixed : null; } } : null, nSess = plan ? PL.bookNow(plan).length || 1 : 1;
  const planExtra = hc ? { logisticsFixed: hc.amt } : {}, planFirst = { discounts: discountsFor(s, 'chef', chef.id, h.promo) };
  const planRows = plan ? PL.ledger(chef, h, plan, PL.datesFor(plan), planExtra, planFirst) : null, nowSet = plan ? new Set(PL.bookNow(plan)) : null;
  const planAll = planRows ? PL.sumOf(planRows) : null, planTotal = planRows ? PL.sumOf(planRows.filter(r => nowSet.has(r.date))) : null, planLater = planRows ? planAll - planTotal : 0;
  const dow = parseDay(h.date).getDay();
  const planDays = plan ? PL.datesFor(plan).map(d => ({ d, dr: PL.dayDraft(h, plan, d) })) : [], planPicked = !!plan && ([...Object.values(plan.per || {}), ...Object.values(plan.week || {})]).some(x => x && x.dishes && x.dishes.length);
  if (plan) PL.check({ ...plan, time: h.time }, chef).forEach(x => problems.push(x));
  else if (!h.date) problems.push('Choose a date.');
  else if (!plan && !chef.days.includes(dow)) problems.push(`${firstName(chef)} does not work on ${WD[dow]}.`);
  else if (!plan && serviceTs(h.date, h.time) - Date.now() < C.MIN_HOURS * 36e5) problems.push(`Book at least ${C.MIN_HOURS} hours ahead.`);
  /* how long the contract holds the chef: the booked window, so two bookings can never overlap */
  const toMin = t => { const [a, b] = String(t || '0:0').split(':'); return (+a) * 60 + (+b || 0); }, fm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const startM = toMin(h.time), spanM = (on ? 120 : (h.hours || 2) * 60), endM = startM + spanM, holdFrom = startM - (on ? 0 : 30);
  const clash = h.date && !plan && (chef.full || []).includes(h.date);
  if (clash) problems.push(`${firstName(chef)} has no room left on ${fmtDate(h.date)}. Pick another day.`);
  if (!addr) problems.push('Add an address in your profile.');
  else if (on && !GEO.pointOf(addr)) problems.push('We could not place your delivery address. Paste a map link or share your location so the price is right.');
  const setStep = n => { A.hire({ step: n }); };
  const next = () => {
    if (step === 1 && problems.length) { toast(problems[0], 'error'); return; }
    setStep(step + 1);
  };
  const back = () => (step > 1 ? setStep(step - 1) : nav.back());
  const sign = () => {
    const r = A.submitPlan();
    if (r.error) { toast(r.error, 'error'); return; }
    toast(plan ? `Plan signed and sent: ${nSess} sessions` : 'Request signed and sent');
    nav.replace('booking', { booking: r.id });
  };
  const toggleDish = d => A.hire(x => { const has = x.menu.dishes.includes(d), dishes = has ? x.menu.dishes.filter(y => y !== d) : [...x.menu.dishes, d]; let qty = x.menu.qty ? { ...x.menu.qty } : undefined; if (qty) { if (has) delete qty[d]; else qty[d] = 1; if (!Object.keys(qty).length) qty = undefined; } const tot = qty ? Object.values(qty).reduce((t, n) => t + n, 0) : 0; return { menu: { ...x.menu, dishes, qty }, ...(tot ? { [x.mode === 'online' ? 'portions' : 'guests']: tot } : {}) }; });
  const addCustom = () => { const v = custom.trim(); if (!v) return; if (!h.menu.dishes.includes(v)) toggleDish(v); setCustom(''); };
  const pay = s.user.payments.find(p => p.id === h.pay) || s.user.payments[0];
  const hardCount = h.rules.allergens.length + 1;

  const footer = (
    <div className="col" style={{ gap: 8 }}>
      <div className="row between sm"><span className="muted">{nSess > 1 || planLater ? `${planLater ? 'Pay now' : 'Estimated total'}, ${nSess} session${nSess === 1 ? '' : 's'}` : 'Estimated total'}</span><b className="num" style={{ fontSize: 17 }}>{naira(planTotal != null ? planTotal : price.total * nSess)}</b></div>
      {step < 4 ? <button type="button" className="btn" onClick={next}>Continue<Ic n="next" s={19} /></button>
        : <button type="button" className="btn" disabled={!h.confirmed} onClick={sign}><Ic n="key" s={19} />Sign and send request</button>}
    </div>
  );
  return (
    <Page title="Hire a chef" sub={`Step ${step} of 4 · ${['Service', 'Menu', 'Your rules', 'Review and sign'][step - 1]}`} back={back} footer={footer}>
      <div className="pad col" style={{ gap: 14 }}>
        <ChargeSync h={h} hc={hc} on={on} addr={addr} />
        <Progress v={step / 4} />
        <div className="card row" style={{ padding: 12, gap: 12 }}><Avatar init={chef.init} hue={chef.hue} s={42} /><div className="grow"><b>{chef.name}</b><div className="xs muted">{chef.kitchen.where}</div></div><button type="button" className="link" onClick={() => nav.go('chef', { id: chef.id })}>Profile</button></div>

        {step === 1 && <>
          <Availability chef={chef} compact />
          <Block n={1} title="How should it work?">
            <div className="row" role="group" aria-label="How should it work?" style={{ gap: 8 }}>
              {[['online', 'bike', 'Online'], ['onsite', 'home', 'On-site']].map(([m, ic, tt]) => { const ok = chef.modes.includes(m), sel = h.mode === m;
                return <button key={m} type="button" disabled={!ok} aria-pressed={sel} onClick={() => A.hireMode(m)} className="card row" style={{ flex: 1, padding: '12px 10px', gap: 8, justifyContent: 'center', opacity: ok ? 1 : .5, boxShadow: sel ? 'inset 0 0 0 2px var(--brand2)' : undefined }}><Ic n={ic} s={18} c={sel ? 'var(--brand2)' : undefined} /><b className="sm">{tt}</b>{!ok && <span className="xs muted">not offered</span>}</button>; })}
            </div>
            <div className="sm muted" style={{ lineHeight: 1.45 }}>{on ? `${firstName(chef)} cooks in their own kitchen and the food is delivered to you at the agreed time.` : `${firstName(chef)} comes to your place and cooks there. You can check their ID and arrival code first.`}</div>
          </Block>

          <Block n={2} title="When" plain>
            <Arrangement h={h} chef={chef} extra={hc ? { logisticsFixed: hc.amt } : {}} firstExtra={{ discounts: discountsFor(s, 'chef', chef.id, h.promo) }} />
            <div className="col" style={{ gap: 0 }}>
              {!plan && <Field label={on ? 'Delivery date' : 'Service date'}><DateInput min={isoDay()} value={h.date} off={d => PL.unavail(chef, d)} snap={d => PL.nextOpen(chef, d)} onChange={v => A.hire({ date: v })} label="Date" /></Field>}
              <div><Field label={plan ? 'Usual time' : 'Time'}><div className="input"><select value={h.time} onChange={e => A.hire({ time: e.target.value })} aria-label="Time">{slotsFor(chef).map(tm => <option key={tm} value={tm}>{fmtTime(tm)}</option>)}</select></div></Field></div>
            </div>
          </Block>

          <Block n={3} title={plan ? (on ? 'Usual meals per day' : 'Usual guests per day') : on ? 'How many meals' : 'Who is eating'} hint={plan ? 'Every day in the planner starts with this. To change one day, tap it in the planner above.' : undefined}>
            {h.menu.qty ? <div className="col" style={{ gap: 8 }} data-testid="split-summary"><div className="row between"><b>{on ? h.portions + ' portion' + (h.portions === 1 ? '' : 's') : h.guests + ' guest' + (h.guests === 1 ? '' : 's')}</b><span className="xs muted">split by dish</span></div><div className="sm muted" style={{ overflowWrap: 'anywhere' }}>{C.menuText(h.menu)}</div><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{!planPicked && <button type="button" className="chip-btn" onClick={() => setStep(2)}>Change the split</button>}<button type="button" className="chip-btn" onClick={() => A.hire(x => ({ menu: { ...x.menu, qty: undefined } }))}>Same for every dish</button></div></div> : null}
            {h.menu.qty ? null : on ? <div className="row between"><span>Portions <span className="xs muted">· {naira(chef.rate.portion)} each</span></span><span className="row" style={{ gap: 8 }}>{h.portions !== 1 && <button type="button" className="chip-btn" data-testid="reset-portions" onClick={() => A.hire({ portions: 1 })}>Reset to 1</button>}<Stepper value={h.portions} onChange={v => A.hire({ portions: v })} max={30} label="Portions" /></span></div>
              : <div className="row between"><span>Guests</span><Stepper value={h.guests} onChange={v => A.hire({ guests: v })} max={30} label="Guests" /></div>}


            {!on && <><Divider style={{ margin: 0 }} /><div className="row between"><span>Hours <span className="xs muted">· {naira(chef.rate.hour)}/h + travel {naira(chef.travel)}</span></span><Stepper value={h.hours} onChange={v => A.hire({ hours: v })} min={2} max={10} label="Hours" /></div></>}
          </Block>

          <Block n={4} title={on ? 'Deliver to' : 'Chef comes to'} hint={on ? 'The chef never sees this address. Only the courier does.' : 'Shared with the chef only after they accept.'}>
            {on ? <DropPicker addrId={h.addressId} onPick={id => A.hire({ addressId: id })} q={hc} requirePoint /> : <div className="input"><select value={h.addressId} onChange={e => A.hire({ addressId: e.target.value })} aria-label="Address">{s.user.addresses.map(a => <option key={a.id} value={a.id}>{a.label} · {a.line.split(',').slice(0, 2).join(',')}</option>)}</select></div>}
          </Block>

          {problems.length > 0 && <Banner kind="warn">{problems[0]}</Banner>}
          {h.date && h.time && <details className="card sm" style={{ padding: '10px 14px' }} data-testid="window-details"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>{on ? 'Delivery window' : 'Chef in your kitchen'}: {fmtTime(h.time)} to {fmtTime(fm(endM))}</summary>
            <div className="col" style={{ gap: 6, marginTop: 8 }}>
              {!on && <div className="row between"><span className="muted">Chef held from</span><b>{fmtTime(fm(holdFrom))} (arrival and setup)</b></div>}
              <div className="xs muted" style={{ lineHeight: 1.45 }}>{chef.name.replace('Chef ', '')} is blocked for this whole window, so no other booking can overlap it and they cannot double-book. The contract ends when you confirm the job, or automatically {C.AUTO_RELEASE_HOURS} hours after the chef marks it done.{plan ? ' Each day of a plan is its own contract with the same terms.' : ` This is a single ${on ? 'delivery' : 'visit'}. For more days, pick a duration or custom dates above.`}</div></div></details>}
        </>}

        {step === 2 && <>
          <Banner kind="info" icon="info">Pick dishes now or agree them in chat. Every ingredient is still checked against your allergens before cooking.</Banner>
          {planPicked && (() => { const lists = planDays.map(r => r.dr.menu.dishes || []), key = x => x.toLowerCase(), common = (lists[0] || []).filter(x => lists.every(l => l.some(y => key(y) === key(x)))), edited = planDays.filter(r => (r.dr.menu.dishes || []).some(x => !common.some(y => key(y) === key(x)))), shown = edited.slice(0, 3);
            const line = r => <div key={r.d} className="row between sm" style={{ gap: 8, alignItems: 'flex-start' }}><span style={{ flex: 'none' }}><b>{fmtDate(r.d)}</b> · {fmtTime(r.dr.time)}</span><span className="muted" style={{ textAlign: 'right', overflowWrap: 'anywhere', minWidth: 0 }}>{C.menuText(r.dr.menu, 'Agreed in chat')}</span></div>;
            return <div className="card col" style={{ padding: 14, gap: 8 }} data-testid="planner-dishes"><b className="sm">Dishes you already chose in the planner</b>
              {common.length > 0 && <div className="sm" data-testid="planner-constant"><span className="muted">Every day: </span>{common.join(', ')}</div>}
              {shown.map(line)}
              {edited.length > shown.length && <div className="xs muted">and {edited.length - shown.length} more edited days</div>}
              {common.length === 0 && edited.length === 0 && <div className="xs muted">Nothing extra on any day.</div>}
              <details data-testid="planner-all"><summary className="sm" style={{ cursor: 'pointer', color: 'var(--brand)' }}>Show all {planDays.length} {pl(planDays.length, 'day')}</summary><div className="col" style={{ gap: 6, marginTop: 8, maxHeight: 260, overflowY: 'auto' }}>{planDays.map(line)}</div></details>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button type="button" className="chip-btn" onClick={() => setStep(1)}>Change in the planner</button></div>
              <div className="xs muted">You do not need to pick again. To put one dish on every day, use "Same dish on every day?" in the planner on step 1.</div></div>; })()}
          {!planPicked && (<details open>
          <div className="col" style={{ gap: 14 }}>
          <Field label={`${firstName(chef)}'s specialties`}>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{chef.specialties.map(d => {
              const hit = /without|free/i.test(d) ? [] : C.detectAllergens(d).filter(a => h.rules.allergens.some(x => x.name === a));
              return <Chip key={d} on={h.menu.dishes.includes(d)} warn={hit.length > 0} onClick={() => toggleDish(d)}>{d}</Chip>;
            })}</div>
          </Field>
          {chef.specialties.some(d => !/without|free/i.test(d) && C.detectAllergens(d).some(a => h.rules.allergens.some(x => x.name === a))) && <Banner kind="warn">Orange dishes usually contain something on your list. Ask {firstName(chef)} for an allergy-safe version.</Banner>}
          <Field label="Add your own dish"><div className="row" style={{ gap: 8 }}><div className="grow"><TextInput value={custom} onChange={e => setCustom(e.target.value)} placeholder="Ofada rice and ayamase" onKeyDown={e => e.key === 'Enter' && addCustom()} aria-label="Custom dish" /></div><button type="button" className="btn sm" onClick={addCustom} disabled={!custom.trim()}>Add</button></div></Field>
          {h.menu.dishes.filter(d => !chef.specialties.includes(d)).map(d => <div key={d} className="card row between" style={{ padding: '10px 14px' }}><span style={{ minWidth: 0 }}>{d}<span className="xs muted" style={{ display: 'block' }}>{priceTag(chef, d) ? priceTag(chef, d) + ' per portion. The chef confirms this price.' : ''}</span></span><button type="button" className="iconbtn" aria-label={`Remove ${d}`} onClick={() => toggleDish(d)}><Ic n="x" s={16} /></button></div>)}
          {h.menu.dishes.length > 0 && <Field label={on ? 'How many portions of each?' : 'How many guests eat each?'} hint={(plan ? 'The usual split for each day. ' : '') + 'For example four people at home: two want the same meal and two want something different. Total: ' + (on ? h.portions + ' portions' : h.guests + ' guests') + '.'}><QtyLines chef={chef} menu={h.menu} units={on ? h.portions : h.guests} on={on} onChange={({ qty, total }) => A.hire(x => ({ menu: { ...x.menu, ...(qty ? { qty } : { qty: undefined }) }, ...(qty ? { [on ? 'portions' : 'guests']: total } : {}) }))} /></Field>}
          </div></details>)}
          <Field label="Notes for the chef" hint="Occasion, who is eating, anything not covered by your rules.">
            <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={3} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={h.menu.notes} onChange={e => A.hire(x => ({ menu: { ...x.menu, notes: e.target.value } }))} placeholder="Lunch for my daughter's birthday" aria-label="Notes" /></div>
          </Field>
        </>}

        {step === 3 && <>
          <Banner kind="danger" icon="shield">Every allergen you list becomes a <b>MUST FOLLOW</b> clause. The chef must sign each one before accepting.</Banner>
          <RulebookEditor rules={h.rules} set={r => A.hire({ rules: r })} mode={h.mode} />
          <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => A.hire({ saveRules: !h.saveRules })} aria-pressed={h.saveRules}>
            <Ic n={h.saveRules ? 'check' : 'plus'} s={20} c={h.saveRules ? 'var(--ok)' : 'var(--ink3)'} /><span className="grow"><b>Save as my rulebook</b><div className="xs muted">Reuse these rules for every future booking.</div></span>
          </button>
        </>}

        {step === 4 && <>
          {plan && <div className="card col sm" style={{ padding: 16, gap: 8 }} data-testid="review-days"><b style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontSize: 17 }}>Each day</b>
            {planRows.map(r => { const o = r.draft, ph = plan.kind === 'phased' ? PL.phaseIndexOf(plan, r.date) : -1, later = !nowSet.has(r.date);
              return <div key={r.date} className="col" style={{ gap: 2, paddingBottom: 8, borderBottom: '1px solid var(--line, rgba(0,0,0,.08))', opacity: later ? .75 : 1 }}><div className="row between"><b>{fmtDate(r.date)} · {fmtTime(o.time)}</b><b className="num">{naira(r.total)}</b></div><div className="xs muted">{ph >= 0 ? (PL.phasesOf(plan)[ph].label || 'Phase ' + (ph + 1)) + (later ? ' (booked later) · ' : ' · ') : ''}{on ? `${o.portions} portion${o.portions === 1 ? '' : 's'}` : `${o.guests} guest${o.guests === 1 ? '' : 's'}, ${o.hours} h`} · {C.menuText(o.menu)}</div></div>; })}
            <div className="row between"><span className="muted">Whole plan</span><b className="num">{naira(planAll)}</b></div>
            {planLater > 0 && <><div className="row between"><span className="muted">Paid now</span><b className="num">{naira(planTotal)}</b></div><div className="row between"><span className="muted">Later phases</span><b className="num">{naira(planLater)}</b></div></>}
          </div>}
          <div className="card" style={{ padding: 16 }}>
            <div className="row between"><b style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontSize: 17 }}>Your booking</b>{pillMode(h.mode)}</div>
            <div className="col sm" style={{ gap: 6, marginTop: 10 }}>
              <div className="row between"><span className="muted">When</span><b>{when(h)}</b></div>
              <div className="row between"><span className="muted">{on ? 'Portions' : 'Guests · hours'}</span><b>{on ? h.portions : `${h.guests} · ${h.hours}h`}</b></div>
              <div className="row between"><span className="muted">{on ? 'Deliver to' : 'At'}</span><b>{addr.label}</b></div>
              <div className="row between" style={{ alignItems: 'flex-start' }}><span className="muted">Menu</span><b style={{ textAlign: 'right', maxWidth: 220 }}>{h.menu.dishes.length ? h.menu.dishes.join(', ') : 'Agreed in chat'}</b></div>
            </div>
            <Divider style={{ margin: '12px 0' }} />
            <RuleChips rules={h.rules} />
          </div>
          <Section title="Contract" style={{ margin: '4px 0 0' }}>{null}</Section>
          <div className="xs muted" style={{ marginTop: -8 }}>{hardCount}+ safety clauses. Read them before you sign.</div>
          <Clauses b={draft} chef={chef} />
          <div className="card" style={{ padding: 16 }}>
            <b style={{ fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontSize: 17 }}>Price held in escrow</b>
            <div className="col sm" style={{ gap: 6, marginTop: 10 }}>
              <div className="row between"><span className="muted">Chef fee</span><span className="num">{naira(price.listFee)}</span></div>
              {price.offerDisc > 0 && <div className="row between"><span className="muted">Chef's discount</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(price.offerDisc)}</span></div>}
              {price.groceries > 0 && <div className="row between"><span className="muted">Groceries (estimate)</span><span className="num">{naira(price.groceries)}</span></div>}
              <div className="row between"><span className="muted">{on ? 'Delivery' : 'Travel'}</span><span className="num">{naira(price.logistics)}</span></div>
              {on && hc && <div className="xs muted" style={{ marginTop: -2 }}>{hc.estimated ? `About ${hc.km} km (estimated: ${chef.kitchen && Number.isFinite(Number(chef.kitchen.lat)) ? 'save a location on your address' : 'the kitchen or your address has no saved location'}).` : `${hc.km} km by road estimate, from the chef's kitchen to your address.`}</div>}
              <div className="row between"><span className="muted">FoodVerse fee</span><span className="num">{naira(price.fullFee ?? price.platform)}</span></div>
              {price.feeDisc > 0 && <div className="row between"><span className="muted">FoodVerse offer</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(price.feeDisc)}</span></div>}
              {price.codeDisc > 0 && <div className="row between"><span className="muted">Promo code</span><span className="num" style={{ color: 'var(--ok)' }}>-{naira(price.codeDisc)}</span></div>}
              {price.platform > 0 && <div className="xs muted" style={{ textAlign: 'right' }}>FoodVerse fee includes {naira(vatIn(price.platform))} VAT ({VAT.pct}%)</div>}
              <Divider />
              <div className="row between"><b>Total</b><b className="num" style={{ fontSize: 17 }}>{naira(price.total)}</b></div>
            </div>
            <Field label="Promo code (optional)"><div className="input" style={{ marginTop: 8 }}><input value={h.promo || ''} onChange={e => A.hire({ promo: e.target.value.toUpperCase().trim() })} placeholder="Enter a code" aria-label="Promo code" autoCapitalize="characters" /></div>{h.promo && (price.codeDisc > 0 ? <div className="xs" style={{ color: 'var(--ok)', marginTop: 4 }}>Code applied: {naira(price.codeDisc)} off the FoodVerse fee</div> : <div className="xs muted" style={{ marginTop: 4 }}>{promoCheck(s, 'chef', h.promo) || 'This code is not valid for this booking.'}</div>)}</Field>
            <Field label="Pay with"><div className="input" style={{ marginTop: 8 }}><select value={pay.id} onChange={e => A.hire({ pay: e.target.value })} aria-label="Payment method">{s.user.payments.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div></Field>
            <div className="xs muted" style={{ marginTop: 8 }}>You are only charged once the chef accepts. If they decline or miss the {C.RESPOND_HOURS}-hour window, it is released in full.</div>
          </div>
          <button type="button" className="card row" role="checkbox" aria-checked={!!h.confirmed} style={{ padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start', boxShadow: h.confirmed ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => A.hire({ confirmed: !h.confirmed })}>
            <div style={{ width: 24, height: 24, borderRadius: 8, flex: 'none', display: 'grid', placeItems: 'center', background: h.confirmed ? 'var(--btn)' : 'var(--surface2)', color: 'var(--btn-ink)' }}>{h.confirmed && <Ic n="check" s={15} w={3} />}</div>
            <span className="sm" style={{ lineHeight: 1.45 }}>I confirm the allergy information is accurate and complete. I understand FoodVerse enforces these rules but cannot guarantee any food is allergen-free.</span>
          </button>
        </>}
      </div>
    </Page>
  );
}

/* ============================ booking detail ============================ */
const bookingOf = (s, nav) => s.bookings.find(b => b.id === (nav.params.booking || s.ui.booking)) || custBookings(s)[0];
const arrivalCode = b => String(parseInt(b.hash.slice(0, 5), 16) % 9000 + 1000);
const REASONS = ['An ingredient was not on the approved list', 'I reacted or suspect an allergen', 'The food arrived late or unsealed', 'The chef broke a privacy rule', 'Something else'];

/* The customer moves the drop. A farther address asks for the difference first; a nearer one gives it back. */
function ChangeDrop({ b, order }) {
  const s = useStore(), nav = useNav(), [open, setOpen] = useState(false), [id, setId] = useState(b.addressId), [busy, setBusy] = useState(false);
  const locked = ['completed', 'cancelled', 'declined', 'expired', 'disputed'].includes(b.status) || (order && ['pickedup', 'delivered'].includes(order.status));
  const addr = s.user.addresses.find(a => a.id === id) || s.user.addresses[0], q0 = open && addr ? A.rateCard.dropQuote(b.id, addr) : null, q = useServerQuote(q0, open && addr && Number.isFinite(Number(addr.lat)) ? { contractId: b.id, providerId: b.chefId, dropGeo: { lat: Number(addr.lat), lng: Number(addr.lng) }, dropLine: addr.line, dropKm: q0 && q0.km } : null), hasPt = !!(addr && GEO.pointOf(addr)), bal = (s.wallet && s.wallet.balance) || 0, short = q && q.delta > 0 && bal < q.delta ? Math.round((q.delta - bal) * 100) / 100 : 0;
  const line = b.drop || (s.user.addresses.find(a => a.id === b.addressId) || {}).line || 'Your saved address';
  const go = async () => { setBusy(true); const r = await A.changeDrop(b.id, { ...addr, km: q && q.km }); setBusy(false); if (r && r.error) { toast(r.error, 'error'); return; } setOpen(false); toast(q.delta > 0 ? 'Address changed. ' + naira(q.delta) + ' added.' : q.delta < 0 ? 'Address changed. ' + naira(-q.delta) + ' refunded.' : 'Address changed'); };
  return <div className="card col" style={{ padding: 14, gap: 8 }} data-testid="drop-card">
    <div className="row between"><b>Delivery address</b>{!locked && !open && <button type="button" className="link xs" onClick={() => setOpen(true)}>Change</button>}</div>
    <div className="sm muted">{line}{Number.isFinite(b.dropKm) ? ' · ' + b.dropKm + ' km' : ''}</div>
    {locked && <div className="xs muted">{order && ['pickedup', 'delivered'].includes(order.status) ? 'The courier has the meal, so the address is fixed.' : 'This booking is closed.'}</div>}
    {(b.dropChanges || []).length > 0 && <div className="xs muted">Changed {(b.dropChanges || []).length} time{(b.dropChanges || []).length > 1 ? 's' : ''}. Every change is on your contract trail.</div>}
    {open && <>
      <DropPicker addrId={id} onPick={setId} q={q} />
      {q && Math.abs(q.delta) > 0 && <Banner kind={q.delta > 0 ? 'warn' : 'ok'}>{q.delta > 0 ? 'This is farther than your first address. ' + naira(q.delta) + ' more is taken from your wallet (balance ' + naira(bal) + ') for the extra distance.' : 'This is nearer. ' + naira(-q.delta) + ' goes back to your wallet.'}</Banner>}
      {q && q.delta === 0 && id !== b.addressId && <div className="xs muted">The charge stays the same.</div>}
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn" disabled={busy || !hasPt || !!short || id === b.addressId && !(q && q.delta)} onClick={go} data-testid="change-drop-go">{q && q.delta > 0 ? 'Pay ' + naira(q.delta) + ' from wallet and change' : 'Change address'}</button><button type="button" className="btn sec" onClick={() => setOpen(false)}>Keep it</button></div>
      {!hasPt && <div className="xs muted">We could not place this address. Paste a map link or share your location first.</div>}
      {short > 0 && <div className="col" style={{ gap: 6 }} data-testid="drop-short"><Banner kind="warn">Your wallet is short by {naira(short)}. Add that much to change the address.</Banner><button type="button" className="btn sec sm" onClick={() => nav.go('wallet')}>Add money to wallet</button></div>}
    </>}
  </div>;
}

function Booking() {
  useNow();
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [chat, setChat] = useState(false), [cancel, setCancel] = useState(false), [rej, setRej] = useState(false), [rep, setRep] = useState(false);
  const [note, setNote] = useState(''), [seen, setSeen] = useState(false), [reason, setReason] = useState(REASONS[0]), [text, setText] = useState('');
  if (!b) return <Page title="Booking" back><Empty icon="chef" title="No booking yet" text="Hire a chef and your booking appears here." action="Browse chefs" onAction={() => nav.reset('chefs')} /></Page>;
  const chef = chefOf(s, b.chefId), st = b.status, on = b.mode === 'online', ing = b.ingredients.list;
  const res = C.checkIngredients(ing, b.rules);
  const order = b.orderId && s.orders.find(o => o.id === b.orderId);
  const checks = C.checklistFor(b), done = checks.filter(c => b.checks[c.id]).length;
  const deadline = b.createdAt + C.RESPOND_HOURS * 36e5, auto = (b.tDelivered || 0) + C.AUTO_RELEASE_HOURS * 36e5;
  const t = C.cancelTerms(b, 'customer');
  const canCancel = ['requested', 'countered', 'accepted', 'ing_sub', 'ing_ok'].includes(st);
  const doCancel = () => { const r = A.customerCancel(b.id); setCancel(false); toast(`Cancelled. ${naira(r.refund)} refunded.`); };
  const doDispute = () => { A.openDispute(b.id, { reason, text: text.trim() }); setRep(false); toast('Reported. Funds are frozen.'); };
  const tl = b.ledger.filter(e => !['CHECK', 'CHEF_ACK', 'MESSAGE'].includes(e.type)).slice(-6).reverse();
  return (
    <Page title={chef.name} back={() => nav.reset('bookings')} sub={`${b.id} · ${on ? 'Online' : 'On-site'}`} right={<button type="button" className="iconbtn" aria-label="Chat with chef" onClick={() => setChat(true)}><Ic n="msg" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        {b.planId && <PlanPanel b={b} me="customer" />}
        {on && <ChangeDrop b={b} order={order} />}
        <div className="card" style={{ padding: 16 }}>
          <div className="row between">{statusPill(b)}<span className="xs muted">{when(b)}</span></div>
          <div className="sm muted" style={{ margin: '10px 0' }}>{b.menu.dishes.length ? b.menu.dishes.join(', ') : 'Menu agreed in chat'}</div>
          <RuleChips rules={b.rules} />
        </div>
        <DishQuotes b={b} chef={chef} role="customer" />
        <SuppliesCard b={b} role="customer" />

        {st === 'requested' && <Banner kind="gold" icon="clock">Waiting for {firstName(chef)} to read and sign every rule. They have <b>{countdown(deadline - Date.now())}</b> left to respond. Your money is held, not charged.</Banner>}
        {st === 'countered' && <div className="card" style={{ padding: 16 }}>
          <b>{firstName(chef)} proposes a different fee</b>
          <ChangeRow label="Chef fee" from={b.price.chefFee} to={b.proposedFee} />
          <div className="xs muted" style={{ marginBottom: 12 }}>They already signed all your safety rules. Accepting updates the contract and its fingerprint.</div>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => { A.acceptCounter(b.id); toast('New fee accepted'); }}>Accept {naira(b.proposedFee)}</button><button type="button" className="btn sec" onClick={() => setCancel(true)}>Decline</button></div>
        </div>}
        {st === 'accepted' && <Banner kind="ok" icon="check">{firstName(chef)} signed {b.hardIds.length} safety rules. {ing.length && b.ingredients.note ? 'You asked for changes. Waiting for a revised list.' : `Next they send the ingredient list, at least ${b.rules.ingredients.approval} hours before cooking.`}</Banner>}

        {st === 'ing_sub' && <div className="card" style={{ padding: 16, boxShadow: 'inset 0 0 0 2px var(--spice)' }}>
          <div className="row" style={{ gap: 8 }}><Ic n="alert" c="var(--spice)" s={20} /><b style={{ fontSize: 16 }}>Approve the ingredient list</b></div>
          <div className="sm muted" style={{ margin: '4px 0 12px' }}>Nothing is cooked until you approve. Check each item against your allergens.</div>
          {res.conflicts.length > 0 ? <Banner kind="danger">{res.conflicts[0].text}</Banner> : <Banner kind="ok" icon="shield">Automatic check passed: no ingredient matches {b.rules.allergens.length ? b.rules.allergens.map(a => a.name.toLowerCase()).join(', ') : 'your rules'}.</Banner>}
          {res.warnings.map((w, i) => <Banner key={i} kind="warn" style={{ marginTop: 8 }}>{w.text}</Banner>)}
          <div className="col" style={{ marginTop: 12 }}>{ing.map((i, k) => <div key={k} className="row between" style={{ padding: '9px 0', borderTop: k ? '1px solid var(--line)' : 0 }}><span className="sm"><b>{i.name}</b>{i.packaged && <Pill style={{ marginLeft: 6 }} icon="tag">Packaged</Pill>}</span><span className="xs" style={{ color: i.allergens.length ? 'var(--spice)' : 'var(--ok)', fontWeight: 600 }}>{i.allergens.length ? 'Contains ' + i.allergens.join(', ').toLowerCase() : 'No allergens'}</span></div>)}</div>
          <button type="button" className="card row" role="checkbox" aria-checked={seen} style={{ padding: 12, gap: 10, margin: '12px 0', textAlign: 'left', boxShadow: 'inset 0 0 0 1.5px var(--line)' }} onClick={() => setSeen(!seen)}>
            <div style={{ width: 22, height: 22, borderRadius: 7, flex: 'none', display: 'grid', placeItems: 'center', background: seen ? 'var(--btn)' : 'var(--surface2)', color: 'var(--btn-ink)' }}>{seen && <Ic n="check" s={14} w={3} />}</div><span className="sm">I have read every ingredient and brand above.</span>
          </button>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn" disabled={!seen || res.conflicts.length > 0} onClick={() => { A.approveIngredients(b.id); toast('Ingredients approved'); }}>Approve</button><button type="button" className="btn sec" onClick={() => setRej(true)}>Ask for changes</button></div>
        </div>}
        {st === 'ing_ok' && <Banner kind="ok" icon="check">You approved {ing.length} ingredients. {b.price.groceries ? `${naira(b.price.groceries)} was released to ${firstName(chef)} for groceries. ` : ''}Cooking starts on the day.</Banner>}

        {st === 'cooking' && <div className="card" style={{ padding: 16 }}>
          <div className="row between"><b>Safety checklist, live</b><span className="num sm">{done}/{checks.length}</span></div>
          <Progress v={done / checks.length} style={{ margin: '10px 0' }} />
          {checks.map(c => <div key={c.id} className="row" style={{ gap: 10, padding: '5px 0' }}><Ic n={b.checks[c.id] ? 'check' : 'clock'} s={17} c={b.checks[c.id] ? 'var(--ok)' : 'var(--ink3)'} /><span className="sm" style={{ color: b.checks[c.id] ? 'var(--ink)' : 'var(--ink2)' }}>{c.label}</span></div>)}
          {b.rules.ingredients.labels && <div className="xs muted" style={{ marginTop: 8 }}>Label photos uploaded: <b>{b.labels}</b></div>}
          {!on && b.rules.privacy.idCheck && <ArrivalCard b={b} chef={chef} />}
        </div>}
        {st === 'delivering' && <div className="card" style={{ padding: 16 }}>
          <div className="row" style={{ gap: 10 }}><div className="ico-tile"><Ic n="bike" s={20} /></div><div className="grow"><b>Sealed and on the way</b><div className="xs muted">Courier {order && order.courier ? 'has collected it' : 'is being assigned'}</div></div></div>
          {order && <div className="row between card" style={{ marginTop: 12, padding: '10px 14px', background: 'var(--surface2)', boxShadow: 'none' }}><span className="sm muted">Give the courier this code</span><b className="num" style={{ fontSize: 22, letterSpacing: 4 }}>{order.pin}</b></div>}
        </div>}
        {st === 'delivered' && <div className="card" style={{ padding: 16, boxShadow: 'inset 0 0 0 2px var(--brand2)' }}>
          <b style={{ fontSize: 16 }}>{on ? 'Your food has arrived' : 'The chef has finished'}</b>
          <div className="sm muted" style={{ margin: '4px 0 12px' }}>Check the seals and labels against your rules. Payment is released when you confirm, or automatically in {countdown(auto - Date.now())}.</div>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => { A.confirmBooking(b.id); toast('Confirmed. Payment released.'); nav.go('review', { booking: b.id }); }}>Everything matched</button><button type="button" className="btn danger" onClick={() => setRep(true)}>Report issue</button></div>
        </div>}
        {st === 'disputed' && <Banner kind="danger" icon="shield">Reported: "{b.dispute?.reason}". Funds are frozen and the chef is paused while FoodVerse reviews the evidence. Expect a reply within 24 hours.</Banner>}
        {st === 'completed' && <div className="card" style={{ padding: 16 }}>
          {b.review ? <><div className="row between"><b>Your review</b><Stars v={b.review.stars} /></div><p className="sm muted" style={{ marginTop: 6 }}>{b.review.text || 'No comment left.'}</p></> : <div className="row between"><div><b>How did it go?</b><div className="xs muted">Help other allergy households choose.</div></div><button type="button" className="btn sm" onClick={() => nav.go('review', { booking: b.id })}>Review</button></div>}
        </div>}
        {['declined', 'cancelled', 'expired'].includes(st) && <Banner kind="danger" icon="alert">{st === 'declined' ? `${firstName(chef)} declined${b.declineReason ? ': ' + b.declineReason.toLowerCase() : ''}.` : st === 'cancelled' ? 'This booking was cancelled.' : 'The chef did not respond in time.'} {naira(b.escrow.refunded)} was refunded{b.escrow.chefPaid ? `, ${naira(b.escrow.chefPaid)} paid to the chef under the contract` : ''}.</Banner>}

        {!on && b.rules.privacy.idCheck && ['accepted', 'ing_sub', 'ing_ok'].includes(st) && <ArrivalCard b={b} chef={chef} />}

        <div className="card" style={{ padding: 16 }}>
          <div className="row between"><b>Escrow</b>{b.escrow.frozen && <Pill kind="danger" icon="lock">Frozen</Pill>}</div>
          <div className="row" style={{ gap: 8, margin: '12px 0 8px' }}>
            {[['Held', b.escrow.held, 'var(--brand2)'], ['Paid out', b.escrow.chefPaid, 'var(--ok)'], ['Refunded', b.escrow.refunded, 'var(--gold)']].map(([l, v, c]) => <div key={l} className="grow"><div className="xs muted">{l}</div><div className="num" style={{ fontWeight: 800, color: c }}>{naira(v)}</div></div>)}
          </div>
          <Progress v={b.price.total ? (b.escrow.chefPaid + b.escrow.refunded) / b.price.total : 0} />
        </div>

        <Section title="Activity" style={{ margin: '4px 0 0' }}>{null}</Section>
        <div className="card" style={{ padding: '14px 16px' }}>{tl.map((e, i) => <div key={e.i} className="row" style={{ gap: 10, padding: '6px 0', alignItems: 'flex-start' }}><Ic n="check" s={15} c="var(--ok)" style={{ marginTop: 2 }} /><div className="grow"><div className="sm" style={{ fontWeight: i ? 500 : 700 }}>{C.EVENT_LABEL[e.type] || e.type}</div><div className="xs faint">{ago(e.ts)}</div></div></div>)}</div>

        {['accepted', 'ing_sub', 'ing_ok', 'cooking'].includes(st) && <CookCamCustomer b={b} />}
        <PassportCustomer b={b} />
        {(b.evidence || []).length > 0 || ['delivering', 'delivered', 'disputed'].includes(st) ? <EvidenceCard kind="booking" b={b} me="customer" stages={CUSTOMER_STAGES} canAdd={['delivered', 'disputed'].includes(st)} hint="Photos from your chef and from you. Add yours if something is wrong." /> : null}
        <List>
          <ListRow icon="contract" title="Contract and ledger" sub={`Fingerprint ${b.hash.slice(0, 10)}…`} onClick={() => nav.go('contract', { booking: b.id })} />
          <ListRow icon="msg" title={`Chat with ${firstName(chef)}`} onClick={() => setChat(true)} />
          {canCancel && <ListRow icon="x" title="Cancel booking" sub={t.text} danger onClick={() => setCancel(true)} />}
        </List>
      </div>
      {chat && <ChatSheet thread={`booking:${b.id}`} me="customer" title={chef.name} sub={`Contract ${b.id}`} top={<OrderDishes b={b} chef={chef} />} onClose={() => setChat(false)} quick={['Please re-check the labels', 'Can you confirm no peanuts?', 'Running a little late']} />}
      {cancel && <Confirm title="Cancel this booking?" text={t.text} confirm={st === 'countered' ? 'Decline and cancel' : 'Cancel booking'} cancel="Keep booking" danger onConfirm={doCancel} onClose={() => setCancel(false)}><div className="card row between" style={{ padding: 12, background: 'var(--surface2)', boxShadow: 'none' }}><span className="sm muted">You get back</span><b className="num">{naira(t.refund)}</b></div></Confirm>}
      {rej && <Sheet close={() => setRej(false)} label="Ask for changes"><h2 className="d" style={{ marginBottom: 6 }}>Ask for changes</h2><p className="muted sm" style={{ marginBottom: 10 }}>Tell {firstName(chef)} what to swap. They must send a new list.</p><div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={3} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={note} onChange={e => setNote(e.target.value)} placeholder="Use a different cooking oil, please" aria-label="Requested changes" /></div><button type="button" className="btn" style={{ marginTop: 14 }} disabled={!note.trim()} onClick={() => { A.rejectIngredients(b.id, note.trim()); setRej(false); setNote(''); toast('Sent to the chef'); }}>Send request</button></Sheet>}
      {rep && <Sheet close={() => setRep(false)} tall label="Report an issue"><h2 className="d" style={{ marginBottom: 6 }}>Report an issue</h2><p className="muted sm" style={{ marginBottom: 10 }}>This freezes the escrow and pauses the chef. If anyone feels unwell, stop eating and call 112 first.</p><div className="col" style={{ gap: 8 }}>{REASONS.map(r => <Chip key={r} on={reason === r} onClick={() => setReason(r)} style={{ height: 'auto', minHeight: 40, padding: '10px 16px', whiteSpace: 'normal', textAlign: 'left' }}>{r}</Chip>)}</div><Spacer /><div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={3} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={text} onChange={e => setText(e.target.value)} placeholder="What happened?" aria-label="Details" /></div><button type="button" className="btn danger" style={{ marginTop: 14 }} onClick={doDispute}>Freeze funds and report</button></Sheet>}
    </Page>
  );
}

function ArrivalCard({ b, chef }) {
  return (
    <div className="card" style={{ padding: 14, marginTop: 12, background: 'var(--info-bg)', boxShadow: 'none' }}>
      <div className="row" style={{ gap: 10 }}><Ic n="key" s={20} c="var(--brand2)" /><b>Arrival check</b></div>
      <div className="sm muted" style={{ margin: '4px 0 8px' }}>Do not open the door until {firstName(chef)} shows their FoodVerse ID and says this code.</div>
      <div className="num" style={{ fontWeight: 800, fontSize: 30, letterSpacing: 6 }}>{arrivalCode(b)}</div>
    </div>
  );
}

/* ============================ bookings list ============================ */
function Bookings() {
  const nav = useNav(), s = useStore();
  const [tab, setTab] = useState('active');
  const all = custBookings(s), act = all.filter(b => C.ACTIVE.includes(b.status)), past = all.filter(b => !C.ACTIVE.includes(b.status));
  const list = tab === 'active' ? act : past;
  return (
    <Page title="My bookings" right={<button type="button" className="iconbtn" aria-label="Hire a chef" onClick={() => nav.reset('chefs')}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        <Seg options={[{ v: 'orders', label: 'Food' }, { v: 'bookings', label: 'Chefs', count: act.length || undefined }, { v: 'caterings', label: 'Catering' }]} value="bookings" onChange={v => v === 'orders' ? nav.reset('orders') : v === 'caterings' && nav.reset('caterings')} />
        <Seg options={[{ v: 'active', label: `Active (${act.length})` }, { v: 'past', label: `Past (${past.length})` }]} value={tab} onChange={setTab} />
        {list.length === 0 && <Empty icon="chef" title={tab === 'active' ? 'No active bookings' : 'No past bookings'} text="Hire a chef under a contract that enforces your allergy rules." action="Browse chefs" onAction={() => nav.reset('chefs')} />}
        {list.map(b => { const c = chefOf(s, b.chefId); return (
          <button key={b.id} type="button" className="card col" style={{ padding: 14, gap: 10, textAlign: 'left' }} onClick={() => nav.go('booking', { booking: b.id })}>
            <div className="row" style={{ gap: 12 }}><Avatar init={c.init} hue={c.hue} s={44} /><div className="grow"><b>{c.name}</b><div className="xs muted">{b.id} · {when(b)}{b.planId ? ' · plan ' + b.planNo + ' of ' + b.planOf : ''}</div></div>{statusPill(b)}</div>
            <div className="sm muted">{b.menu.dishes.length ? b.menu.dishes.join(', ') : 'Menu agreed in chat'}</div>
            <div className="row between"><RuleChips rules={{ ...b.rules, privacy: {}, goals: [] }} /><b className="num">{naira(b.price.total)}</b></div>
          </button>); })}
      </div>
    </Page>
  );
}

/* ============================ contract + ledger ============================ */
function Contract() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [tab, setTab] = useState('terms');
  if (!b) return <Page title="Contract" back><Empty icon="contract" title="No contract" text="Book a chef to see one." /></Page>;
  const chef = chefOf(s, b.chefId), match = C.fingerprint(b) === b.hash;
  const copy = () => copyText(b.hash, 'Fingerprint copied');
  const download = () => saveFile(`contract-${b.id}.txt`, C.contractText(b, chef), 'Contract saved');
  return (
    <Page title="Contract" sub={`${b.id} · ${chef.name}`} back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}>
          <div className="row between"><b>Fingerprint</b>{match ? <Pill kind="ok" icon="check">Matches terms</Pill> : <Pill kind="danger" icon="alert">Terms changed</Pill>}</div>
          <div className="num sm" style={{ wordBreak: 'break-all', margin: '8px 0 12px', color: 'var(--ink2)' }}>{b.hash}</div>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec sm" onClick={copy}><Ic n="copy" s={16} />Copy</button><button type="button" className="btn sec sm" onClick={download}><Ic n="download" s={16} />Download</button></div>
          <div className="xs muted" style={{ marginTop: 10 }}>A SHA-256 hash of every agreed term. Change one word and the fingerprint changes.</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="card grow" style={{ padding: 12 }}><div className="xs muted">Customer</div><b>{b.alias}</b><div className="xs" style={{ color: 'var(--ok)' }}>Signed</div></div>
          <div className="card grow" style={{ padding: 12 }}><div className="xs muted">Chef</div><b>{firstName(chef)}</b><div className="xs" style={{ color: b.ack.length ? 'var(--ok)' : 'var(--gold)' }}>{b.ack.length ? `Signed ${b.ack.length} {pl(b.ack.length, 'rule')}` : 'Awaiting'}</div></div>
        </div>
        <Seg options={[{ v: 'terms', label: 'Terms' }, { v: 'ledger', label: 'Ledger' }]} value={tab} onChange={setTab} />
        {tab === 'terms' ? <Clauses b={b} chef={chef} /> : <LedgerView b={b} />}
      </div>
    </Page>
  );
}

/* ============================ rulebook ============================ */
function Rulebook() {
  const nav = useNav(), s = useStore();
  const [mode, setMode] = useState('online');
  const [rules, setRules] = useState(() => s.user.rulebook ? JSON.parse(JSON.stringify(s.user.rulebook)) : C.defaultRules(s.user, 'online'));
  const [dirty, setDirty] = useState(false);
  const edit = r => { setRules(r); setDirty(true); };
  return (
    <Page title="My rulebook" sub="Applied to every chef booking" back footer={<button type="button" className="btn" disabled={!dirty} onClick={() => { A.updateUser({ rulebook: rules }); setDirty(false); toast('Rulebook saved'); }}>Save rulebook</button>}>
      <div className="pad col" style={{ gap: 12 }}>
        <Banner kind="info" icon="shield">These are your defaults. You can still change them for any single booking before you sign.</Banner>
        <Seg options={[{ v: 'online', label: 'Online' }, { v: 'onsite', label: 'On-site' }]} value={mode} onChange={setMode} />
        <RulebookEditor rules={rules} set={edit} mode={mode} />
      </div>
    </Page>
  );
}

/* ============================ review ============================ */
function Review() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [stars, setStars] = useState(b?.review?.stars || 0), [text, setText] = useState(b?.review?.text || ''), [tags, setTags] = useState([]);
  if (!b) return <Page title="Review" back><Empty icon="star" title="Nothing to review" /></Page>;
  const chef = chefOf(s, b.chefId);
  const T = ['Followed every rule', 'Labels were clear', 'Respected my privacy', 'Delicious', 'On time'];
  const submit = () => { A.reviewBooking(b.id, { stars, text: [tags.join(', '), text.trim()].filter(Boolean).join('. ') }); toast('Thanks for your review'); nav.replace('booking', { booking: b.id }); };
  return (
    <Page title="Rate your chef" back footer={<button type="button" className="btn" disabled={!stars} onClick={submit}>Submit review</button>}>
      <div className="pad col" style={{ gap: 16, alignItems: 'center', textAlign: 'center' }}>
        <Avatar init={chef.init} hue={chef.hue} s={72} />
        <div><h2 className="d">{chef.name}</h2><div className="sm muted">{b.id} · {when(b)}</div></div>
        <StarInput value={stars} onChange={setStars} />
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>{T.map(x => <Chip key={x} on={tags.includes(x)} onClick={() => setTags(tags.includes(x) ? tags.filter(y => y !== x) : [...tags, x])}>{x}</Chip>)}</div>
        <div className="input" style={{ height: 'auto', padding: '12px 16px', width: '100%' }}><textarea rows={4} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={text} onChange={e => setText(e.target.value)} placeholder="Anything other households should know?" aria-label="Review" /></div>
      </div>
    </Page>
  );
}

export const HIRE_SCREENS = { chefs: Chefs, chef: ChefProfile, hire: Hire, booking: Booking, bookings: Bookings, contract: Contract, rulebook: Rulebook, review: Review, howitworks: HowItWorks };
export const HIRE_MENU = [
  ['chefs', 'Hire a chef'], ['chef', 'Chef profile', { id: 'amaka' }], ['hire', 'Hire builder', { chef: 'amaka' }],
  ['bookings', 'My bookings'], ['booking', 'Booking and escrow', s => ({ booking: (custBookings(s)[0] || {}).id })],
  ['contract', 'Contract and ledger', s => ({ booking: (custBookings(s)[0] || {}).id })], ['rulebook', 'My rulebook'], ['review', 'Rate a chef', s => ({ booking: (custBookings(s)[0] || {}).id })],
];
const ENF = '<b>Enforced, not just displayed.</b> ';
export const HIRE_NOTES = {
  chefs: [ENF + 'Chefs are ranked by how safely they can cook for <b>your</b> allergies, not by popularity.', 'Online chefs cook at their own place and the food is delivered at the agreed time. On-site chefs cook in your home.', 'Fit labels come from the chef\'s declared free-from kitchen versus what they also handle.'],
  chef: ['The fit card changes with online vs on-site, because an on-site chef cooks from <b>your</b> pantry.', 'Credentials and kitchen inspections are shown as verified badges.'],
  hire: ['Four steps: service, menu, <b>rules</b>, then review and sign.', 'Your allergens, diet goals, likes, dislikes and privacy choices become numbered clauses in the contract.', 'Step 4 shows the full contract text and the escrow price before anything is sent.', 'Nothing is charged until the chef accepts.'],
  booking: ['The screen changes with the contract state. The big action is always the next thing <b>you</b> must do.', 'Ingredient approval is the key safety gate: automatic allergen scan plus a human read-through. Hidden allergens in seasoning cubes and oils raise warnings.', 'Escrow shows held, paid out and refunded at a glance. Reporting an issue freezes it.', 'On-site jobs show an arrival code you check at the door.'],
  bookings: ['Active and past contracts in one list.'],
  contract: ['The fingerprint is a SHA-256 hash of the terms. The ledger chains each step to the one before it, so any later edit is detected.', 'Honest limit: this is an in-app signed agreement with escrow, not a blockchain contract.'],
  rulebook: ['Your defaults for every booking.'],
  review: ['Reviews are only open after a completed booking.'],
  howitworks: ['Plain-language walkthrough of the contract.'],
};
