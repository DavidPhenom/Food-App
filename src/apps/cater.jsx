import React, { useEffect, useState } from 'react';
import { useNow } from '../core/now';
import { useStore, A, isSuspended, discountsFor, custCaterings, cateringOf, svcOf, promoCheck } from '../store';
import * as C from '../engine/contract';
import { ALLERGENS } from '../data/seed';
import { CATERERS, EVENT_TYPES, SIZES, STYLES, ADDONS, catererOf } from '../data/catering';
import { DateInput, Page, Pill, Chip, Toggle, Seg, Stepper, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, Stars, StarInput, Ic, Avatar, useNav, toast, naira, saveFile, copyText, AllergenChips } from '../core/ui';
import { fmtDate, fmtTime, ago, countdown, isoDay, addDays, pl } from '../core/format';
import { LedgerView, slots, CustomRules } from './hirekit';
import { K, cStatus, catWhen, styleOf, pkgOf, CClauses, fitFor, NeedChips, PriceCard, MenuList } from './caterkit';
import { EvidenceCard, CHEF_STAGES, CATER_STAGES, CUSTOMER_STAGES } from './evidence';

const H = { fontFamily: "'Fredoka','Nunito',system-ui,sans-serif", fontWeight: 700, fontSize: 17 };
const Spacer = ({ h = 14 }) => <div style={{ height: h }} />;
const TextArea = ({ value, onChange, rows = 3, placeholder, label }) => <div className="input" style={{ height: 'auto', padding: '12px 16px' }}><textarea rows={rows} style={{ flex: 1, background: 'none', border: 0, outline: 0, resize: 'none' }} value={value} onChange={onChange} placeholder={placeholder} aria-label={label} /></div>;
const Row = ({ title, sub, on, set }) => <div className="row" style={{ gap: 12, padding: '10px 0' }}><div className="grow"><div style={{ fontWeight: 600, fontSize: 14.5 }}>{title}</div>{sub && <div className="xs muted" style={{ marginTop: 1 }}>{sub}</div>}</div><Toggle on={on} set={set} label={title} /></div>;
const alias = u => u.name.split(' ')[0] + ' ' + (u.name.split(' ')[1]?.[0] || '') + '.';

/* ============================ browse ============================ */
function Caterers() {
  const nav = useNav(), s = useStore();
  const [size, setSize] = useState('any'), [q, setQ] = useState('');
  const mine = custCaterings(s).filter(b => K.CACTIVE.includes(b.status));
  const al = s.user.allergens || [], needle = q.trim().toLowerCase(), sz = SIZES.find(x => x.id === size);
  const list = CATERERS.filter(c => !isSuspended(s, 'cat:' + c.id) && (!c.rid || !!svcOf(s, c.rid).catering) && (!sz || (c.maxGuests >= sz.min && c.minGuests <= sz.max)) && (!needle || [c.name, c.tagline, ...c.cuisines, ...c.packages.map(p => p.name)].join(' ').toLowerCase().includes(needle)))
    .map(c => ({ c, fit: fitFor(c, al) })).sort((a, b) => (a.fit.level === 'great' ? 0 : 1) - (b.fit.level === 'great' ? 0 : 1) || b.c.rating - a.c.rating);
  return (
    <Page title="Hire a caterer" sub="Events from 10 to 400+ guests">
      <div className="pad col" style={{ gap: 14 }}>
        <Seg options={[{ v: 'chefs', label: 'Private chefs', icon: 'chef' }, { v: 'caterers', label: 'Caterers', icon: 'users' }]} value="caterers" onChange={v => v === 'chefs' && nav.reset('chefs')} />
        {mine.length > 0 && <button type="button" className="card row" style={{ padding: 14, gap: 12, textAlign: 'left' }} onClick={() => nav.go('caterings')}>
          <div className="ico-tile"><Ic n="users" s={20} /></div>
          <div className="grow"><b>{mine.length} active event{mine.length > 1 ? 's' : ''}</b><div className="xs muted">{K.CSTATUS[mine[0].status][0]} · {catererOf(mine[0].catererId).name}</div></div><Ic n="right" s={17} c="var(--ink3)" />
        </button>}
        <Banner kind={al.length ? 'warn' : 'info'} icon="shield">{al.length ? <>Caterers ranked for your allergies: <b>{al.join(', ').toLowerCase()}</b>. You can set rules for individual guests when you book.</> : <>Set allergies and dietary needs for your guests when you book. Each becomes a binding clause.</>}</Banner>
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search caterers, cuisines, packages" aria-label="Search caterers" />
        <div>
          <div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>How many guests?</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <Chip on={size === 'any'} onClick={() => setSize('any')}>Any size</Chip>
            {SIZES.map(z => <Chip key={z.id} on={size === z.id} onClick={() => setSize(z.id)}>{z.label} · {z.range}</Chip>)}
          </div>
        </div>
        {list.length === 0 && <Empty icon="search" title="No caterers match" text="Try a different guest size or search." action="Clear filters" onAction={() => { setQ(''); setSize('any'); }} />}
        {list.map(({ c, fit }) => (
          <button key={c.id} type="button" className="card col" style={{ padding: 16, gap: 12, textAlign: 'left' }} onClick={() => nav.go('caterer', { id: c.id })} aria-label={`Open ${c.name}`}>
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
              <Avatar init={c.init} hue={c.hue} s={52} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 6 }}><b style={{ fontSize: 16 }}>{c.name}</b><Ic n="shield" s={15} c="var(--ok)" /></div>
                <div className="sm muted" style={{ marginTop: 1 }}>{c.tagline}</div>
                <div className="row xs muted" style={{ gap: 8, marginTop: 5 }}>{c.rating ? <><Stars v={c.rating} s={12} /><b style={{ color: 'var(--ink)' }}>{c.rating}</b></> : <b style={{ color: 'var(--ink)' }}>New</b>}<span>· {c.events} events · replies {c.response}</span></div>
              </div>
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}><Pill icon="users">{c.minGuests} to {c.maxGuests} guests</Pill><Pill kind={fit.level === 'great' ? 'ok' : 'gold'} icon="shield">{fit.label}</Pill>{c.rest && <Pill icon="store">Restaurant kitchen</Pill>}</div>
            <div className="row between xs muted"><span>{c.area}</span><span>from <b className="num" style={{ color: 'var(--ink)' }}>{naira(Math.min(...c.packages.map(p => p.perHead)))}</b> per guest</span></div>
          </button>
        ))}
        <List><ListRow icon="contract" title="How catering contracts work" sub="Guest rules, deposit and escrow, proof" onClick={() => nav.go('chowitworks')} /></List>
      </div>
    </Page>
  );
}

function HowCatering() {
  const steps = [
    ['users', 'Tell us about the event', 'Guests, date, venue, service style and package. Prices update live with a group discount from 50 guests.'],
    ['alert', 'Set rules per guest group', 'Say how many guests are allergic to what, how many are vegetarian or halal, and whether kids need smaller portions. Each becomes a numbered clause.'],
    ['key', 'The caterer signs every safety rule', 'MUST FOLLOW clauses cover separate serving lines, allergen cards on every dish and staff briefing. No signature, no event.'],
    ['shield', 'Your money is held in escrow', 'All of it is held at request. 30% goes to the caterer when they confirm so they can buy food and book staff. The rest is released after you confirm the service.'],
    ['file', 'You approve the final menu', 'At least 72 hours before, the caterer lists every dish with its allergens. We scan it for hidden ones. Nothing is cooked until you approve.'],
    ['hash', 'A log nobody can edit', 'Each step is chained to the one before with a hash. Reporting an issue freezes the escrow.'],
  ];
  return (
    <Page title="How catering works" back>
      <div className="pad col" style={{ gap: 10 }}>
        {steps.map(([ic, t, d], i) => <div key={t} className="card row" style={{ padding: 14, gap: 12, alignItems: 'flex-start' }}><div className="ico-tile"><Ic n={ic} s={19} /></div><div><b>{i + 1}. {t}</b><div className="sm muted" style={{ marginTop: 2, lineHeight: 1.45 }}>{d}</div></div></div>)}
        <Banner kind="warn" icon="alert">This is an in-app agreement with escrow and a tamper-evident log. It is not legal advice, and FoodVerse cannot guarantee any food is free of an allergen. In an emergency call 112.</Banner>
      </div>
    </Page>
  );
}

/* ============================ caterer profile ============================ */
function Caterer() {
  const nav = useNav(), s = useStore(), c = catererOf(nav.params.id || s.ui.caterer);
  const al = s.user.allergens || [], fit = fitFor(c, al);
  const plan = () => { A.startCater(c.id); nav.go('cater'); };
  return (
    <Page back title={null} footer={<button type="button" className="btn" onClick={plan}><Ic n="users" s={19} />Plan an event with {c.name.split(' ')[0]}</button>}>
      <div className="pad col" style={{ gap: 16, paddingTop: 54 }}>
        <div className="row" style={{ gap: 14 }}>
          <Avatar init={c.init} hue={c.hue} s={72} />
          <div><h2 className="d">{c.name}</h2><div className="sm muted">{c.tagline}</div><div className="row xs muted" style={{ gap: 6, marginTop: 4 }}>{c.rating ? <><Stars v={c.rating} s={13} /><b style={{ color: 'var(--ink)' }}>{c.rating}</b></> : <b style={{ color: 'var(--ink)' }}>New</b>} · {c.area}</div></div>
        </div>
        <div className="row" style={{ gap: 8 }}>{[[c.events, 'events'], [`${c.minGuests}-${c.maxGuests}`, 'guests'], [c.response, 'replies']].map(([v, l]) => <div key={l} className="card grow" style={{ padding: '12px 8px', textAlign: 'center' }}><div className="num" style={{ fontWeight: 800, fontSize: 17 }}>{v}</div><div className="xs muted">{l}</div></div>)}</div>
        <p className="muted" style={{ lineHeight: 1.5 }}>{c.bio}</p>

        <div className="card" style={{ padding: 16 }}>
          <div className="row between" style={{ marginBottom: 10 }}><b style={H}>Fit with your allergies</b><Pill kind={fit.level === 'great' ? 'ok' : 'gold'}>{fit.level === 'great' ? 'Safe fit' : 'With controls'}</Pill></div>
          {!fit.items.length && <div className="sm muted">Your profile lists no allergies. You can still set rules for your guests when you book.</div>}
          {fit.items.map(i => <div key={i.a} className="row" style={{ gap: 10, padding: '7px 0', alignItems: 'flex-start' }}><Ic n={i.st === 1 ? 'check' : 'info'} s={18} c={i.st === 1 ? 'var(--ok)' : 'var(--gold)'} style={{ marginTop: 1 }} /><div className="sm"><b>{i.a}</b><div className="muted">{i.text}</div></div></div>)}
          <div className="xs faint" style={{ marginTop: 8 }}>Kitchen declarations are checked by FoodVerse. Your contract enforces the rest.</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <b style={H}>Kitchen</b>
          <div className="sm muted" style={{ margin: '4px 0 4px' }}>{c.kitchen.where}</div>
          <div className="xs muted" style={{ marginBottom: 10 }}>{c.kitchen.note}</div>
          <div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Free from</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>{c.kitchen.freeFrom.length ? c.kitchen.freeFrom.map(a => <Pill key={a} kind="ok" icon="check">{a}</Pill>) : <span className="xs muted">No allergen-free claims</span>}</div>
          <div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Also cooks with</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{c.kitchen.handles.map(a => <Pill key={a}>{a}</Pill>)}</div>
        </div>

        <Section title="Packages" style={{ margin: '4px 0 0' }}>{null}</Section>
        {c.packages.map(p => {
          const hit = p.dishes.filter(d => d.al.some(a => al.includes(a)));
          return (
            <div key={p.id} className="card" style={{ padding: 16 }}>
              <div className="row between"><b style={{ fontSize: 16 }}>{p.name}</b><span><b className="num">{naira(p.perHead)}</b><span className="xs muted"> / guest</span></span></div>
              <div className="sm muted" style={{ margin: '4px 0 10px' }}>{p.desc}</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{p.dishes.map(d => <Pill key={d.name} kind={d.al.some(a => al.includes(a)) ? 'warn' : undefined}>{d.name}{d.al.length ? ` · ${d.al.join(', ').toLowerCase()}` : ''}</Pill>)}</div>
              {hit.length > 0 && <div className="xs" style={{ color: 'var(--spice)', marginTop: 8 }}>{hit.map(d => d.name).join(', ')} contain{hit.length === 1 ? 's' : ''} something on your list. We serve them on a separate line, or you can exclude them.</div>}
            </div>
          );
        })}

        <div className="card" style={{ padding: 16 }}>
          <b style={H}>Service and extras</b>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '10px 0' }}>{c.styles.map(id => <Pill key={id} icon="utensils">{styleOf(id).label}</Pill>)}</div>
          <div className="sm muted">Add-ons: {c.addons.map(id => ADDONS.find(a => a.id === id).label.toLowerCase()).join(', ')}.</div>
          <div className="xs muted" style={{ marginTop: 8 }}>Book at least {c.leadDays} days ahead. Setup and delivery from <b className="num">{naira(c.delivery)}</b>. Group discounts: 5% from 50 guests, 8% from 100, 12% from 200.</div>
        </div>

        <Section title="Verified" style={{ margin: '4px 0 0' }}>{null}</Section>
        <List>{c.badges.map(([t, sub]) => <ListRow key={t} icon="shield" title={t} sub={sub} chevron={false} tint={{ bg: 'var(--ok-bg)', fg: 'var(--ok)' }} />)}</List>

        <Section title={`Reviews (${c.reviews.length})`} style={{ margin: '4px 0 0' }}>{null}</Section>
        {c.reviews.map((r, i) => <div key={i} className="card" style={{ padding: 14 }}><div className="row between"><b>{r.n}</b><Stars v={r.s} s={13} /></div><p className="sm muted" style={{ marginTop: 6, lineHeight: 1.45 }}>{r.t}</p></div>)}
      </div>
    </Page>
  );
}

/* ============================ builder ============================ */
function GuestInput({ value, onChange, min, max }) {
  const set = v => onChange(Math.max(1, Math.min(2000, Math.round(v) || 1)));
  const b = (d, l) => <button type="button" className="btn sec sm" style={{ minWidth: 48, padding: '0 10px' }} aria-label={`${d > 0 ? 'Add' : 'Remove'} ${Math.abs(d)} guests`} onClick={() => set(value + d)}>{l}</button>;
  return (
    <div className="row" style={{ gap: 6 }}>
      {b(-10, '−10')}{b(-1, '−1')}
      <div className="grow"><TextInput type="number" inputMode="numeric" min={1} value={value} onChange={e => set(+e.target.value)} aria-label="Number of guests" style={{ textAlign: 'center' }} /></div>
      {b(1, '+1')}{b(10, '+10')}
    </div>
  );
}

function Cater() {
  const nav = useNav(), s = useStore(), e = s.ui.cater;
  useEffect(() => { if (!e && nav.params.caterer) A.startCater(nav.params.caterer); }, []);
  if (!e) return <Page title="Hire a caterer" back><Empty icon="users" title="Pick a caterer first" text="Choose a caterer to plan your event." action="Browse caterers" onAction={() => nav.reset('caterers')} /></Page>;
  const c = catererOf(e.catererId), step = e.step, price = K.priceFor(c, { ...e, discounts: discountsFor(s, 'catering', c.id, e.promo) }), pkg = c.packages.find(p => p.id === e.packageId) || c.packages[0], style = styleOf(e.style);
  const addr = s.user.addresses.find(a => a.id === e.addressId), venueLabel = addr ? addr.line : e.venue;
  const problems = K.problems(c, e), size = K.sizeOf(e.guests);
  const draft = { ...e, alias: alias(s.user), price, venueLabel };
  const al = e.needs.allergens, up = patch => A.cater(patch);
  const needs = p => up(x => ({ needs: { ...x.needs, ...p } }));
  const has = n => al.some(a => a.name === n);
  const toggleA = n => needs({ allergens: has(n) ? al.filter(a => a.name !== n) : [...al, { name: n, severity: 'severe', guests: 1 }] });
  const editA = (n, p) => needs({ allergens: al.map(a => a.name === n ? { ...a, ...p } : a) });
  const setGuests = g => { up(x => ({ guests: g, needs: { ...x.needs, allergens: x.needs.allergens.map(a => ({ ...a, guests: Math.min(a.guests, g) })), veg: Math.min(x.needs.veg, g), halal: Math.min(x.needs.halal, g), kids: Math.min(x.needs.kids, g) } })); };
  const setStep = n => up({ step: n });
  const next = () => { if (step === 1 && problems.length) { toast(problems[0], 'error'); return; } setStep(step + 1); };
  const back = () => (step > 1 ? setStep(step - 1) : nav.back());
  const sign = () => { const r = A.submitCater(); if (r.error) { toast(r.error, 'error'); return; } toast('Request signed and sent'); nav.replace('cbooking', { catering: r.id }); };
  const pay = s.user.payments.find(p => p.id === e.pay) || s.user.payments[0];
  const hardCount = al.filter(a => a.guests > 0).length + 4;
  const footer = (
    <div className="col" style={{ gap: 8 }}>
      <div className="row between sm"><span className="muted">{e.guests} guests · estimated total</span><b className="num" style={{ fontSize: 17 }}>{naira(price.total)}</b></div>
      {step < 4 ? <button type="button" className="btn" onClick={next}>Continue<Ic n="next" s={19} /></button>
        : <button type="button" className="btn" disabled={!e.confirmed} onClick={sign}><Ic n="key" s={19} />Sign and send request</button>}
    </div>
  );
  return (
    <Page title="Plan your event" sub={`Step ${step} of 4 · ${['Event', 'Menu and service', 'Guest needs', 'Review and sign'][step - 1]}`} back={back} footer={footer}>
      <div className="pad col" style={{ gap: 14 }}>
        <Progress v={step / 4} />
        <div className="card row" style={{ padding: 12, gap: 12 }}><Avatar init={c.init} hue={c.hue} s={42} /><div className="grow"><b>{c.name}</b><div className="xs muted">{c.kitchen.where}</div></div><button type="button" className="link" onClick={() => nav.go('caterer', { id: c.id })}>Profile</button></div>

        {step === 1 && <>
          <Field label="What are you celebrating?"><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{EVENT_TYPES.map(t => <Chip key={t} on={e.type === t} onClick={() => up({ type: t })}>{t}</Chip>)}</div></Field>
          {e.type === 'Other' && <Field label="Tell the caterer what it is" hint="For example: a naming ceremony, a retirement party, a product launch. This helps with menu, style and set-up."><TextInput value={e.typeNote || ''} maxLength={140} onChange={ev => up({ typeNote: ev.target.value })} placeholder="e.g. Retirement party with a Yoruba theme" aria-label="What you are celebrating" /></Field>}
          <div className="col" style={{ gap: 0 }}>
            <div><Field label="Date"><DateInput min={isoDay()} value={e.date} onChange={v => up({ date: v })} label="Event date" /></Field></div>
            <div style={{ width: 128 }}><Field label="Serving time"><div className="input"><select value={e.time} onChange={ev => up({ time: ev.target.value })} aria-label="Serving time">{slots.map(t => <option key={t} value={t}>{fmtTime(t)}</option>)}</select></div></Field></div>
          </div>
          <Field label="How many guests?" hint={`${c.name.split(' ')[0]} caters for ${c.minGuests} to ${c.maxGuests} guests.`}>
            <div className="col" style={{ gap: 10 }}>
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{SIZES.map(z => <Chip key={z.id} on={size.id === z.id} onClick={() => setGuests(Math.max(c.minGuests, Math.min(c.maxGuests, z.def)))}>{z.label} · {z.range}</Chip>)}</div>
              <GuestInput value={e.guests} onChange={setGuests} min={c.minGuests} max={c.maxGuests} />
              <div className="row xs muted" style={{ gap: 6 }}><Ic n="users" s={15} />{size.label} event{price.discount > 0 ? <> · <b style={{ color: 'var(--ok)' }}>{Math.round(price.discount * 100)}% group discount</b></> : ' · group discounts start at 50 guests'}</div>
            </div>
          </Field>
          <Field label="Where is the event?" hint="The caterer sees only the area until they accept. The full address is shared on the day.">
            <div className="input"><select value={e.addressId || 'other'} onChange={ev => up({ addressId: ev.target.value === 'other' ? null : ev.target.value })} aria-label="Venue">{s.user.addresses.map(a => <option key={a.id} value={a.id}>{a.label} · {a.line.split(',').slice(0, 2).join(',')}</option>)}<option value="other">Another venue</option></select></div>
          </Field>
          {!e.addressId && <TextInput value={e.venue} onChange={ev => up({ venue: ev.target.value })} placeholder="Hall name and area, e.g. Landmark Event Centre, Oniru" aria-label="Venue name" />}
          {problems.length > 0 && <Banner kind="warn">{problems[0]}</Banner>}
        </>}

        {step === 2 && <>
          <Field label="Service style">
            <div className="col" style={{ gap: 8 }}>{c.styles.map(id => { const st = styleOf(id), sel = e.style === id; return (
              <button key={id} type="button" aria-pressed={sel} onClick={() => up({ style: id })} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', boxShadow: sel ? 'inset 0 0 0 2px var(--brand2)' : undefined }}>
                <div className="grow"><b>{st.label}</b><div className="sm muted" style={{ marginTop: 2 }}>{st.note}</div></div>{sel && <Ic n="check" s={20} c="var(--brand2)" />}
              </button>); })}</div>
          </Field>
          <Field label="Package">
            <div className="col" style={{ gap: 8 }}>{c.packages.map(p => { const sel = e.packageId === p.id; return (
              <button key={p.id} type="button" aria-pressed={sel} onClick={() => up({ packageId: p.id })} className="card col" style={{ padding: 14, gap: 6, textAlign: 'left', boxShadow: sel ? 'inset 0 0 0 2px var(--brand2)' : undefined }}>
                <div className="row between"><b>{p.name}</b><span className="num sm"><b>{naira(Math.round(p.perHead * style.mult))}</b> / guest</span></div>
                <div className="sm muted">{p.desc}</div>
                <div className="xs muted">{p.dishes.map(d => d.name).join(' · ')}</div>
              </button>); })}</div>
          </Field>
          <Field label="Add-ons">
            <div className="card" style={{ padding: '4px 16px' }}>{ADDONS.filter(a => c.addons.includes(a.id)).map((a, i) => {
              const line = price.lines.find(l => l.id === a.id), fixed = a.id === 'staff';
              return <div key={a.id} style={{ borderTop: i ? '1px solid var(--line)' : 0 }}><Row title={a.label} sub={`${a.note} ${a.unit === 'flat' ? naira(a.price) : a.unit === 'guest' ? naira(a.price) + ' per guest' : naira(a.price) + ' each'}${line ? ' · ' + naira(line.amount) + (a.unit === 'staff' ? ` for ${line.qty} staff` : '') : ''}`} on={!!e.addons[a.id]} set={v => up({ addons: { ...e.addons, [a.id]: v } })} /></div>;
            })}</div>
          </Field>
          <Field label="Notes for the caterer" hint="Colour theme, cultural dishes, anything not covered by guest rules."><TextArea value={e.menuNotes} onChange={ev => up({ menuNotes: ev.target.value })} placeholder="Elderly guests, please keep the pepper low" label="Notes" /></Field>
          <Banner kind="info" icon="info">Every dish is checked against your guest rules. The caterer sends the final menu with allergens at least 72 hours before.</Banner>
        </>}

        {step === 3 && <>
          <Banner kind="danger" icon="shield">Every allergy you list becomes a <b>MUST FOLLOW</b> clause. The caterer must sign each one before accepting.</Banner>
          <div className="card" style={{ padding: 16 }}>
            <b style={H}>Guests with allergies</b>
            <div className="xs muted" style={{ margin: '2px 0 10px' }}>Pick an allergen, then say how many guests are affected.</div>
            <div style={{ marginBottom: 6 }}><AllergenChips list={ALLERGENS} value={al.map(a => a.name)} onToggle={toggleA} onAdd={n => needs({ allergens: [...al, { name: n, severity: 'severe', guests: 1, custom: true }] })} /></div>
            {al.map(a => (
              <div key={a.name} style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 12 }}>
                <div className="row between"><b>{a.name}</b><span className="xs muted">of {e.guests} guests</span></div>
                <div className="row between" style={{ marginTop: 8, gap: 10 }}>
                  <Seg style={{ flex: 1 }} options={[{ v: 'severe', label: 'Severe' }, { v: 'sensitive', label: 'Sensitive' }]} value={a.severity} onChange={v => editA(a.name, { severity: v })} />
                  <Stepper value={a.guests} onChange={v => editA(a.name, { guests: v })} min={1} max={e.guests} label={`Guests allergic to ${a.name}`} />
                </div>
              </div>
            ))}
            {!al.length && <div className="xs muted" style={{ marginTop: 6 }}>None listed. Nothing extra is enforced.</div>}
          </div>
          <div className="card" style={{ padding: 16 }}>
            <b style={H}>Dietary portions</b>
            <div className="col" style={{ marginTop: 6 }}>
              {[['veg', 'Vegetarian', 'Prepared apart from meat and fish'], ['halal', 'Halal', 'Certified halal meat, served separately'], ['kids', 'Children', 'Smaller portions']].map(([k, l, d], i) => <div key={k} className="row between" style={{ padding: '10px 0', borderTop: i ? '1px solid var(--line)' : 0, gap: 10 }}><div><b className="sm">{l}</b><div className="xs muted">{d}</div></div><Stepper value={e.needs[k]} min={0} max={e.guests} onChange={v => needs({ [k]: v })} label={`${l} guests`} /></div>)}
            </div>
          </div>
          <Field label="Flavours your guests enjoy"><TextInput value={e.likes} onChange={ev => up({ likes: ev.target.value })} placeholder="Smoky jollof, plantain" aria-label="Likes" /></Field>
          <Field label="Avoid where possible"><TextInput value={e.dislikes} onChange={ev => up({ dislikes: ev.target.value })} placeholder="Very oily food" aria-label="Dislikes" /></Field>
          <div className="card" style={{ padding: '14px 16px 6px' }}>
            <b style={H}>Any other rules</b>
            <div className="xs muted" style={{ margin: '2px 0 10px' }}>Religious, cultural, medical or venue rules not covered above. Must-follow rules go into the contract and the caterer signs them.</div>
            <CustomRules items={e.needs.custom || []} set={l => needs({ custom: l })} />
          </div>
          <div className="card" style={{ padding: '14px 16px 6px' }}>
            <b style={H}>Privacy</b>
            <Row title="Use my alias" sub="The caterer sees your first name and initial only until the event day." on={e.privacy.alias} set={v => up({ privacy: { ...e.privacy, alias: v } })} />
            <Row title="No photos or videos" sub="Staff may not photograph guests, the venue or the family." on={e.privacy.noPhotos} set={v => up({ privacy: { ...e.privacy, noPhotos: v } })} />
            <Row title="Confidentiality (NDA)" sub="Staff keep everything seen or heard at the event private." on={e.privacy.nda} set={v => up({ privacy: { ...e.privacy, nda: v } })} />
          </div>
        </>}

        {step === 4 && <>
          <div className="card" style={{ padding: 16 }}>
            <div className="row between"><b style={H}>Your event</b><Pill icon="users">{e.guests} guests</Pill></div>
            <div className="col sm" style={{ gap: 6, marginTop: 10 }}>
              <div className="row between"><span className="muted">Event</span><b style={{ textAlign: 'right', maxWidth: '70%' }}>{K.eventLabel(e)}</b></div>
              <div className="row between"><span className="muted">When</span><b>{catWhen(e)}</b></div>
              <div className="row between" style={{ gap: 12 }}><span className="muted">Venue</span><b style={{ textAlign: 'right' }}>{addr ? addr.label : e.venue || 'Not set'}</b></div>
              <div className="row between"><span className="muted">Service</span><b>{style.label}</b></div>
              <div className="row between"><span className="muted">Package</span><b>{pkg.name}</b></div>
              <div className="row between"><span className="muted">Serving staff</span><b>{K.staffFor(e.guests, style)}</b></div>
            </div>
            <Divider style={{ margin: '12px 0' }} />
            <NeedChips needs={e.needs} privacy={e.privacy} />
          </div>
          <Section title="Contract" style={{ margin: '4px 0 0' }}>{null}</Section>
          <div className="xs muted" style={{ marginTop: -8 }}>{hardCount}+ safety clauses. Read them before you sign.</div>
          <CClauses b={draft} />
          <div className="card" style={{ padding: 16 }}>
            <b style={H}>Price held in escrow</b>
            <div style={{ marginTop: 10 }}><PriceCard price={price} guests={e.guests} pkgName={pkg.name} /></div>
            <div style={{ marginTop: 10 }}><Field label="Promo code (optional)"><div className="input" style={{ marginTop: 8 }}><input value={e.promo || ''} onChange={ev => A.cater({ promo: ev.target.value.toUpperCase().trim() })} placeholder="Enter a code" aria-label="Promo code" autoCapitalize="characters" /></div>{e.promo && (price.codeDisc > 0 ? <div className="xs" style={{ color: 'var(--ok)', marginTop: 4 }}>Code applied: {naira(price.codeDisc)} off the FoodVerse fee</div> : <div className="xs muted" style={{ marginTop: 4 }}>{promoCheck(s, 'catering', e.promo) || 'This code is not valid for this booking.'}</div>)}</Field></div>
            <Field label="Pay with"><div className="input" style={{ marginTop: 8 }}><select value={pay.id} onChange={ev => up({ pay: ev.target.value })} aria-label="Payment method">{s.user.payments.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div></Field>
            <div className="xs muted" style={{ marginTop: 8 }}>The full amount is held, not paid out. If the caterer declines or does not answer within {K.RESPOND_HOURS} hours, it is released in full.</div>
          </div>
          <button type="button" className="card row" role="checkbox" aria-checked={!!e.confirmed} style={{ padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start', boxShadow: e.confirmed ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => up({ confirmed: !e.confirmed })}>
            <div style={{ width: 24, height: 24, borderRadius: 8, flex: 'none', display: 'grid', placeItems: 'center', background: e.confirmed ? 'var(--btn)' : 'var(--surface2)', color: 'var(--btn-ink)' }}>{e.confirmed && <Ic n="check" s={15} w={3} />}</div>
            <span className="sm" style={{ lineHeight: 1.45 }}>I confirm the allergy and dietary information is accurate and complete. I understand FoodVerse enforces these rules but cannot guarantee any food is allergen-free.</span>
          </button>
        </>}
      </div>
    </Page>
  );
}

/* ============================ booking detail ============================ */
const REASONS = ['A dish was not on the approved menu', 'A guest reacted or I suspect an allergen', 'Service was late or incomplete', 'Staff broke a privacy rule', 'Something else'];
const bookingOf = (s, nav) => cateringOf(s, nav.params.catering || s.ui.catering) || custCaterings(s)[0];

function Cbooking() {
  useNow();
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [chat, setChat] = useState(false), [cancel, setCancel] = useState(false), [rej, setRej] = useState(false), [rep, setRep] = useState(false);
  const [note, setNote] = useState(''), [seen, setSeen] = useState(false), [reason, setReason] = useState(REASONS[0]), [text, setText] = useState('');
  if (!b) return <Page title="Catering" back><Empty icon="users" title="No events yet" text="Hire a caterer and your event appears here." action="Browse caterers" onAction={() => nav.reset('caterers')} /></Page>;
  const c = catererOf(b.catererId), st = b.status, style = styleOf(b.style), pkg = pkgOf(b), first = c.name.split(' ')[0];
  const t = K.cancelTerms(b), canCancel = ['requested', 'quoted', 'confirmed', 'menu_sub', 'ready'].includes(st);
  const deadline = b.createdAt + K.RESPOND_HOURS * 36e5, auto = (b.tServed || 0) + K.AUTO_HOURS * 36e5;
  const menuDue = K.eventTs(b) - 72 * 36e5;
  const tl = b.ledger.filter(e => !['CAT_ACK', 'MESSAGE'].includes(e.type)).slice(-6).reverse();
  const res = b.menu.list.length ? K.checkMenu(b.menu.list, b.needs) : null;
  const doCancel = () => { const r = A.catCancel(b.id); setCancel(false); toast(`Cancelled. ${naira(r.refund)} refunded.`); };
  return (
    <Page title={c.name} back={() => nav.reset('caterings')} sub={`${b.id} · ${K.eventLabel(b)}`} right={<button type="button" className="iconbtn" aria-label="Chat with caterer" onClick={() => setChat(true)}><Ic n="msg" /></button>}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}>
          <div className="row between">{cStatus(b)}<span className="xs muted">{catWhen(b)}</span></div>
          <div className="sm muted" style={{ margin: '10px 0' }}>{b.guests} guests · {style.label} · {pkg.name}</div>
          <NeedChips needs={b.needs} privacy={b.privacy} />
        </div>

        {st === 'requested' && <Banner kind="gold" icon="clock">Waiting for {first} to read and sign every rule. They have <b>{countdown(deadline - Date.now())}</b> left to respond. Your money is held, not paid out.</Banner>}
        {st === 'quoted' && <div className="card" style={{ padding: 16 }}>
          <b>{first} proposes a different price</b>
          <ChangeRow label="Total price" from={b.price.total} to={b.proposedTotal} />
          <div className="xs muted" style={{ marginBottom: 12 }}>They already signed all your safety rules. Accepting updates the contract and its fingerprint.</div>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => { A.catAcceptQuote(b.id); toast('New price accepted'); }}>Accept {naira(b.proposedTotal)}</button><button type="button" className="btn sec" onClick={() => setCancel(true)}>Decline</button></div>
        </div>}
        {st === 'confirmed' && <Banner kind="ok" icon="check">{first} signed {b.hardIds.length} safety rules. Your {naira(b.price.deposit)} deposit is held safely until you confirm the service. {b.menu.note ? 'You asked for changes. Waiting for a revised menu.' : <>Next they send the final menu with every allergen declared, due by <b>{fmtDate(new Date(menuDue).toISOString().slice(0, 10))}</b>.</>}</Banner>}
        {st === 'menu_sub' && <div className="card" style={{ padding: 16, boxShadow: 'inset 0 0 0 2px var(--spice)' }}>
          <div className="row" style={{ gap: 8 }}><Ic n="alert" c="var(--spice)" s={20} /><b style={{ fontSize: 16 }}>Approve the final menu</b></div>
          <div className="sm muted" style={{ margin: '4px 0 12px' }}>Nothing is cooked until you approve. Check each dish against your guest rules.</div>
          <MenuList list={b.menu.list} needs={b.needs} />
          <button type="button" className="card row" role="checkbox" aria-checked={seen} style={{ padding: 12, gap: 10, margin: '12px 0', textAlign: 'left', boxShadow: 'inset 0 0 0 1.5px var(--line)' }} onClick={() => setSeen(!seen)}>
            <div style={{ width: 22, height: 22, borderRadius: 7, flex: 'none', display: 'grid', placeItems: 'center', background: seen ? 'var(--btn)' : 'var(--surface2)', color: 'var(--btn-ink)' }}>{seen && <Ic n="check" s={14} w={3} />}</div><span className="sm">I have read every dish and its allergens above.</span>
          </button>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn" disabled={!seen || (res && res.conflicts.length > 0)} onClick={() => { A.catApproveMenu(b.id); toast('Menu approved'); }}>Approve menu</button><button type="button" className="btn sec" onClick={() => setRej(true)}>Ask for changes</button></div>
        </div>}
        {st === 'ready' && <div className="col" style={{ gap: 10 }}>
          <Banner kind="ok" icon="check">You approved {b.menu.list.length} {pl(b.menu.list.length, 'dish', 'dishes')}. {first} will start service at {fmtTime(b.time)} on {fmtDate(b.date)}.</Banner>
          {s.demo && !b.fast && <button type="button" className="card row" style={{ padding: 12, gap: 10, textAlign: 'left' }} onClick={() => { A.catFast(b.id); toast('Jumped to event day'); }}><Ic n="timer" s={19} c="var(--ink3)" /><span className="grow"><b className="sm">Demo: jump to event day</b><div className="xs muted">Lets the caterer start service now so you can see the rest of the flow.</div></span></button>}
        </div>}
        {st === 'serving' && <div className="card" style={{ padding: 16 }}>
          <div className="row" style={{ gap: 10 }}><div className="ico-tile"><Ic n="utensils" s={20} /></div><div className="grow"><b>Service in progress</b><div className="xs muted">{first} started at {b.tServe ? new Date(b.tServe).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' }) : 'the agreed time'}</div></div></div>
          {b.needs.allergens.filter(a => a.guests > 0).length > 0 && <div className="sm muted" style={{ marginTop: 12, lineHeight: 1.45 }}>Remind your {b.needs.allergens.filter(a => a.guests > 0).map(a => a.name.toLowerCase()).join(' and ')}-allergic guests to eat only from the labelled, separate line.</div>}
        </div>}
        {st === 'served' && <div className="card" style={{ padding: 16, boxShadow: 'inset 0 0 0 2px var(--brand2)' }}>
          <b style={{ fontSize: 16 }}>The caterer has finished</b>
          <div className="sm muted" style={{ margin: '4px 0 12px' }}>Everything should have matched your rules. Payment is released when you confirm, or automatically in {countdown(auto - Date.now())}.</div>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => { A.catConfirm(b.id); toast('Confirmed. Payment released.'); nav.go('creview', { catering: b.id }); }}>Everything matched</button><button type="button" className="btn danger" onClick={() => setRep(true)}>Report issue</button></div>
        </div>}
        {st === 'disputed' && <Banner kind="danger" icon="shield">Reported: "{b.dispute?.reason}". Funds are frozen and the caterer is paused while FoodVerse reviews the evidence. Expect a reply within 24 hours.{s.demo && <div style={{ marginTop: 10 }}><button type="button" className="btn sec sm" onClick={() => { A.resolveCatDispute(b.id, 'refund'); toast('Demo: dispute upheld, refunded'); }}>Demo: resolve in my favour</button></div>}</Banner>}
        {st === 'completed' && <div className="card" style={{ padding: 16 }}>
          {b.review ? <><div className="row between"><b>Your review</b><Stars v={b.review.stars} /></div><p className="sm muted" style={{ marginTop: 6 }}>{b.review.text || 'No comment left.'}</p></> : <div className="row between"><div><b>How did it go?</b><div className="xs muted">Help other hosts choose.</div></div><button type="button" className="btn sm" onClick={() => nav.go('creview', { catering: b.id })}>Review</button></div>}
        </div>}
        {['declined', 'cancelled'].includes(st) && <Banner kind="danger" icon="alert">{st === 'declined' ? `${first} declined${b.declineReason ? ': ' + b.declineReason.toLowerCase() : ''}.` : 'This event was cancelled.'} {naira(b.escrow.refunded)} was refunded{b.escrow.paid ? `, ${naira(b.escrow.paid)} paid to the caterer under the contract` : ''}.</Banner>}

        <div className="card" style={{ padding: 16 }}>
          <div className="row between"><b>Escrow</b>{b.escrow.frozen && <Pill kind="danger" icon="lock">Frozen</Pill>}</div>
          <div className="row" style={{ gap: 8, margin: '12px 0 8px' }}>
            {[['Held', b.escrow.held, 'var(--brand2)'], ['Paid out', b.escrow.paid + b.escrow.platform, 'var(--ok)'], ['Refunded', b.escrow.refunded, 'var(--gold)']].map(([l, v, col]) => <div key={l} className="grow"><div className="xs muted">{l}</div><div className="num" style={{ fontWeight: 800, color: col }}>{naira(v)}</div></div>)}
          </div>
          <Progress v={b.price.total ? (b.escrow.paid + b.escrow.platform + b.escrow.refunded) / b.price.total : 0} />
        </div>

        <div className="card" style={{ padding: 16 }}>
          <b>Price</b>
          <div style={{ marginTop: 10 }}><PriceCard price={b.price} guests={b.guests} pkgName={pkg.name} /></div>
        </div>

        <Section title="Activity" style={{ margin: '4px 0 0' }}>{null}</Section>
        <div className="card" style={{ padding: '14px 16px' }}>{tl.map((e, i) => <div key={e.i} className="row" style={{ gap: 10, padding: '6px 0', alignItems: 'flex-start' }}><Ic n="check" s={15} c="var(--ok)" style={{ marginTop: 2 }} /><div className="grow"><div className="sm" style={{ fontWeight: i ? 500 : 700 }}>{C.EVENT_LABEL[e.type] || e.type}</div><div className="xs faint">{ago(e.ts)}</div></div></div>)}</div>

        {(b.evidence || []).length > 0 || ['served', 'disputed'].includes(st) ? <EvidenceCard kind="catering" b={b} me="customer" stages={CUSTOMER_STAGES} canAdd={['served', 'disputed'].includes(st)} hint="Photos from your caterer and from you. Add yours if something is wrong." /> : null}
        <List>
          <ListRow icon="contract" title="Contract and ledger" sub={`Fingerprint ${b.hash.slice(0, 10)}…`} onClick={() => nav.go('ccontract', { catering: b.id })} />
          <ListRow icon="msg" title={`Chat with ${first}`} onClick={() => setChat(true)} />
          {canCancel && <ListRow icon="x" title="Cancel event" sub={t.text} danger onClick={() => setCancel(true)} />}
        </List>
      </div>
      {chat && <ChatSheet thread={`catering:${b.id}`} me="customer" title={c.name} sub={`Contract ${b.id}`} onClose={() => setChat(false)} quick={['Please re-check the allergen cards', 'Can you confirm no peanuts?', 'Can we add 10 more guests?']} />}
      {cancel && <Confirm title="Cancel this event?" text={t.text} confirm={st === 'quoted' ? 'Decline and cancel' : 'Cancel event'} cancel="Keep event" danger onConfirm={doCancel} onClose={() => setCancel(false)}><div className="card row between" style={{ padding: 12, background: 'var(--surface2)', boxShadow: 'none' }}><span className="sm muted">You get back</span><b className="num">{naira(t.refund)}</b></div></Confirm>}
      {rej && <Sheet close={() => setRej(false)} label="Ask for changes"><h2 className="d" style={{ marginBottom: 6 }}>Ask for changes</h2><p className="muted sm" style={{ marginBottom: 10 }}>Tell {first} what to swap. They must send a new menu.</p><TextArea value={note} onChange={e => setNote(e.target.value)} placeholder="Please replace the egusi with a nut-free soup" label="Requested changes" /><button type="button" className="btn" style={{ marginTop: 14 }} disabled={!note.trim()} onClick={() => { A.catRejectMenu(b.id, note.trim()); setRej(false); setNote(''); setSeen(false); toast('Sent to the caterer'); }}>Send request</button></Sheet>}
      {rep && <Sheet close={() => setRep(false)} tall label="Report an issue"><h2 className="d" style={{ marginBottom: 6 }}>Report an issue</h2><p className="muted sm" style={{ marginBottom: 10 }}>This freezes the escrow and pauses the caterer. If anyone feels unwell, stop eating and call 112 first.</p><div className="col" style={{ gap: 8 }}>{REASONS.map(r => <Chip key={r} on={reason === r} onClick={() => setReason(r)} style={{ height: 'auto', minHeight: 40, padding: '10px 16px', whiteSpace: 'normal', textAlign: 'left' }}>{r}</Chip>)}</div><Spacer /><TextArea value={text} onChange={e => setText(e.target.value)} placeholder="What happened?" label="Details" /><button type="button" className="btn danger" style={{ marginTop: 14 }} onClick={() => { A.catDispute(b.id, { reason, text: text.trim() }); setRep(false); toast('Reported. Funds are frozen.'); }}>Freeze funds and report</button></Sheet>}
    </Page>
  );
}

/* ============================ list ============================ */
function Caterings() {
  const nav = useNav(), s = useStore();
  const [tab, setTab] = useState('active');
  const all = custCaterings(s), act = all.filter(b => K.CACTIVE.includes(b.status)), past = all.filter(b => !K.CACTIVE.includes(b.status));
  const list = tab === 'active' ? act : past;
  return (
    <Page title="My events" right={<button type="button" className="iconbtn" aria-label="Hire a caterer" onClick={() => nav.reset('caterers')}><Ic n="plus" /></button>}>
      <div className="pad col" style={{ gap: 12 }}>
        <Seg options={[{ v: 'orders', label: 'Food' }, { v: 'bookings', label: 'Chefs' }, { v: 'caterings', label: 'Catering', count: act.length || undefined }]} value="caterings" onChange={v => v === 'orders' ? nav.reset('orders') : v === 'bookings' && nav.reset('bookings')} />
        <Seg options={[{ v: 'active', label: `Active (${act.length})` }, { v: 'past', label: `Past (${past.length})` }]} value={tab} onChange={setTab} />
        {list.length === 0 && <Empty icon="users" title={tab === 'active' ? 'No active events' : 'No past events'} text="Hire a caterer for a wedding, birthday or office lunch under a contract that protects your guests." action="Browse caterers" onAction={() => nav.reset('caterers')} />}
        {list.map(b => { const c = catererOf(b.catererId); return (
          <button key={b.id} type="button" className="card col" style={{ padding: 14, gap: 10, textAlign: 'left' }} onClick={() => nav.go('cbooking', { catering: b.id })}>
            <div className="row" style={{ gap: 12 }}><Avatar init={c.init} hue={c.hue} s={44} /><div className="grow"><b>{c.name}</b><div className="xs muted">{b.id} · {catWhen(b)}</div></div>{cStatus(b)}</div>
            <div className="sm muted">{K.eventLabel(b)} · {b.guests} guests · {pkgOf(b).name}</div>
            <div className="row between"><NeedChips needs={{ ...b.needs, veg: 0, halal: 0, kids: 0 }} /><b className="num">{naira(b.price.total)}</b></div>
          </button>); })}
      </div>
    </Page>
  );
}

/* ============================ contract ============================ */
function Ccontract() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [tab, setTab] = useState('terms');
  if (!b) return <Page title="Contract" back><Empty icon="contract" title="No contract" text="Book a caterer to see one." /></Page>;
  const c = catererOf(b.catererId), match = K.fingerprint(b) === b.hash;
  const copy = () => copyText(b.hash, 'Fingerprint copied');
  return (
    <Page title="Contract" sub={`${b.id} · ${c.name}`} back>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card" style={{ padding: 16 }}>
          <div className="row between"><b>Fingerprint</b>{match ? <Pill kind="ok" icon="check">Matches terms</Pill> : <Pill kind="danger" icon="alert">Terms changed</Pill>}</div>
          <div className="num sm" style={{ wordBreak: 'break-all', margin: '8px 0 12px', color: 'var(--ink2)' }}>{b.hash}</div>
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn sec sm" onClick={copy}><Ic n="copy" s={16} />Copy</button><button type="button" className="btn sec sm" onClick={() => saveFile(`contract-${b.id}.txt`, K.contractText(b), 'Contract saved')}><Ic n="download" s={16} />Download</button></div>
          <div className="xs muted" style={{ marginTop: 10 }}>A SHA-256 hash of every agreed term. Change one word and the fingerprint changes.</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="card grow" style={{ padding: 12 }}><div className="xs muted">Customer</div><b>{b.alias}</b><div className="xs" style={{ color: 'var(--ok)' }}>Signed</div></div>
          <div className="card grow" style={{ padding: 12 }}><div className="xs muted">Caterer</div><b>{c.name.split(' ')[0]}</b><div className="xs" style={{ color: b.ack.length ? 'var(--ok)' : 'var(--gold)' }}>{b.ack.length ? `Signed ${b.ack.length} {pl(b.ack.length, 'rule')}` : 'Awaiting'}</div></div>
        </div>
        <Seg options={[{ v: 'terms', label: 'Terms' }, { v: 'ledger', label: 'Ledger' }]} value={tab} onChange={setTab} />
        {tab === 'terms' ? <CClauses b={b} /> : <LedgerView b={b} />}
      </div>
    </Page>
  );
}

/* ============================ review ============================ */
function Creview() {
  const nav = useNav(), s = useStore(), b = bookingOf(s, nav);
  const [stars, setStars] = useState(b?.review?.stars || 0), [text, setText] = useState(b?.review?.text || ''), [tags, setTags] = useState([]);
  if (!b) return <Page title="Review" back><Empty icon="star" title="Nothing to review" /></Page>;
  const c = catererOf(b.catererId), T = ['Followed every rule', 'Allergen cards were clear', 'Staff were professional', 'Delicious', 'On time'];
  const submit = () => { A.catReview(b.id, { stars, text: [tags.join(', '), text.trim()].filter(Boolean).join('. ') }); toast('Thanks for your review'); nav.replace('cbooking', { catering: b.id }); };
  return (
    <Page title="Rate your caterer" back footer={<button type="button" className="btn" disabled={!stars} onClick={submit}>Submit review</button>}>
      <div className="pad col" style={{ gap: 16, alignItems: 'center', textAlign: 'center' }}>
        <Avatar init={c.init} hue={c.hue} s={72} />
        <div><h2 className="d">{c.name}</h2><div className="sm muted">{b.id} · {catWhen(b)}</div></div>
        <StarInput value={stars} onChange={setStars} />
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>{T.map(x => <Chip key={x} on={tags.includes(x)} onClick={() => setTags(tags.includes(x) ? tags.filter(y => y !== x) : [...tags, x])}>{x}</Chip>)}</div>
        <div style={{ width: '100%' }}><TextArea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder="Anything other hosts should know?" label="Review" /></div>
      </div>
    </Page>
  );
}

export const CATER_SCREENS = { caterers: Caterers, caterer: Caterer, cater: Cater, cbooking: Cbooking, caterings: Caterings, ccontract: Ccontract, creview: Creview, chowitworks: HowCatering };
export const CATER_MENU = [
  ['caterers', 'Hire a caterer'], ['caterer', 'Caterer profile', { id: 'royal' }], ['cater', 'Event builder', { caterer: 'bellfield' }],
  ['caterings', 'My events'], ['cbooking', 'Event and escrow', s => ({ catering: (custCaterings(s)[0] || {}).id })],
  ['ccontract', 'Catering contract', s => ({ catering: (custCaterings(s)[0] || {}).id })], ['creview', 'Rate a caterer', s => ({ catering: (custCaterings(s)[0] || {}).id })],
];
const ENF = '<b>Enforced, not just displayed.</b> ';
export const CATER_NOTES = {
  caterers: [ENF + 'Caterers are ranked by how safely their kitchen can serve <b>your</b> allergies. Filter by guest count to see who can handle your event.', 'Sizes run from small gatherings of 10 to grand events of 200+, and each caterer has its own minimum and maximum.'],
  caterer: ['Packages show every dish with its allergens. Dishes that clash with your profile are flagged orange.', 'Kitchen declarations (free-from, also cooks with) drive the fit card.'],
  cater: ['Four steps: event, <b>menu and service</b>, <b>guest needs</b>, then review and sign.', 'Guest size drives everything: staff count, group discounts (5% from 50, 8% from 100, 12% from 200) and the minimum and maximum each caterer accepts.', 'Allergies are per guest group: "3 of 120 guests, severe, shellfish" becomes a binding clause with a separate serving line.', 'The full price is held in escrow. 30% is released to the caterer on confirmation.'],
  cbooking: ['The screen follows the contract state. The big action is always the next thing <b>you</b> must do.', 'The final menu is scanned for hidden allergens before you can approve it.', 'Cancellation costs depend on how close the event is. The screen always shows what you get back.'],
  caterings: ['Active and past events in one place, next to food orders and chef bookings.'],
  ccontract: ['Same tamper-evident ledger as chef bookings. Honest limit: an in-app signed agreement with escrow, not a blockchain.'],
  creview: ['Reviews open after the event is confirmed.'],
  chowitworks: ['Plain-language walkthrough of the catering contract.'],
};
