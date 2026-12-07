import React, { useEffect, useState } from 'react';
import { useStore, A, chefOf, custBookings } from '../store';
import * as C from '../engine/contract';
import { chefFit, CHEF_ORDER } from '../engine/match';
import { Page, Pill, Chip, Seg, Stepper, Field, TextInput, Section, Empty, ListRow, List, Banner, Divider, Progress, Sheet, Confirm, ChatSheet, Stars, StarInput, Ic, Avatar, useNav, toast, naira, saveFile, copyText } from '../core/ui';
import { fmtDate, fmtTime, ago, clock, serviceTs, countdown, isoDay, addDays, parseDay, DAYS } from '../core/format';
import { RulebookEditor, RuleChips, Clauses, LedgerView, statusPill, fitKind, slots, when } from './hirekit';

const firstName = c => c.name.replace('Chef ', '').split(' ')[0];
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
    .filter(c => (mode === 'all' || c.modes.includes(mode)) && (!needle || [c.name, c.tagline, ...c.cuisine, ...c.specialties].join(' ').toLowerCase().includes(needle)))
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
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search chefs, cuisines, dishes" aria-label="Search chefs" />
        <Seg options={[{ v: 'all', label: 'All' }, { v: 'online', label: 'Online', icon: 'bike' }, { v: 'onsite', label: 'On-site', icon: 'home' }]} value={mode} onChange={setMode} />
        {list.length === 0 && <Empty icon="search" title="No chefs match" text="Try a different search or filter." action="Clear filters" onAction={() => { setQ(''); setMode('all'); }} />}
        {list.map(({ c, fit }) => (
          <button key={c.id} type="button" className="card col" style={{ padding: 16, gap: 12, textAlign: 'left' }} onClick={() => nav.go('chef', { id: c.id })} aria-label={`Open ${c.name}`}>
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
              <Avatar init={c.init} hue={c.hue} s={52} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 6 }}><b style={{ fontSize: 16 }}>{c.name}</b><Ic n="shield" s={15} c="var(--ok)" /></div>
                <div className="sm muted" style={{ marginTop: 1 }}>{c.tagline}</div>
                <div className="row xs muted" style={{ gap: 8, marginTop: 5 }}><Stars v={c.rating} s={12} /><b style={{ color: 'var(--ink)' }}>{c.rating}</b><span>· {c.jobs} jobs · replies {c.response}</span></div>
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
          <div><h2 className="d">{chef.name}</h2><div className="sm muted">{chef.tagline}</div><div className="row xs muted" style={{ gap: 6, marginTop: 4 }}><Stars v={chef.rating} s={13} /><b style={{ color: 'var(--ink)' }}>{chef.rating}</b> · {chef.area.split(',')[0]}</div></div>
        </div>
        <div className="row" style={{ gap: 8 }}>{[[chef.jobs, 'jobs'], [chef.years, 'years'], [chef.response, 'replies']].map(([v, l]) => <div key={l} className="card grow" style={{ padding: '12px 8px', textAlign: 'center' }}><div className="num" style={{ fontWeight: 800, fontSize: 18 }}>{v}</div><div className="xs muted">{l}</div></div>)}</div>
        <p className="muted" style={{ lineHeight: 1.5 }}>{chef.bio}</p>

        <div className="card" style={{ padding: 16 }}>
          <div className="row between" style={{ marginBottom: 10 }}><b style={{ fontFamily: "'Bricolage Grotesque',system-ui,sans-serif", fontSize: 17 }}>Fit with your allergies</b><Pill kind={fitKind(fit.level)}>{fit.level === 'great' ? 'Safe fit' : fit.level === 'ok' ? 'With controls' : 'Careful'}</Pill></div>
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
          <b style={{ fontFamily: "'Bricolage Grotesque',system-ui,sans-serif", fontSize: 17 }}>Kitchen</b>
          <div className="sm muted" style={{ margin: '4px 0 10px' }}>{chef.kitchen.where}</div>
          <div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Free from</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>{chef.kitchen.freeFrom.length ? chef.kitchen.freeFrom.map(a => <Pill key={a} kind="ok" icon="check">{a}</Pill>) : <span className="xs muted">No allergen-free claims</span>}</div>
          <div className="xs muted" style={{ fontWeight: 600, marginBottom: 6 }}>Also cooks with</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{chef.kitchen.handles.map(a => <Pill key={a}>{a}</Pill>)}</div>
        </div>

        <Section title="Verified" style={{ margin: '4px 0 0' }}>{null}</Section>
        <List>{chef.badges.map(([t, sub]) => <ListRow key={t} icon="shield" title={t} sub={sub} chevron={false} tint={{ bg: 'var(--ok-bg)', fg: 'var(--ok)' }} />)}</List>

        <div className="card" style={{ padding: 16 }}>
          <b style={{ fontFamily: "'Bricolage Grotesque',system-ui,sans-serif", fontSize: 17 }}>Specialties</b>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '10px 0 14px' }}>{chef.specialties.map(x => <Pill key={x}>{x}</Pill>)}</div>
          <b style={{ fontFamily: "'Bricolage Grotesque',system-ui,sans-serif", fontSize: 17 }}>Availability</b>
          <div className="row" style={{ gap: 6, margin: '10px 0 4px' }}>{[1, 2, 3, 4, 5, 6, 0].map(d => <div key={d} style={{ flex: 1, textAlign: 'center', padding: '8px 0', borderRadius: 10, fontSize: 12, fontWeight: 700, background: chef.days.includes(d) ? 'var(--ok-bg)' : 'var(--surface2)', color: chef.days.includes(d) ? 'var(--ok)' : 'var(--ink3)' }} aria-label={`${WD[d]} ${chef.days.includes(d) ? 'available' : 'not available'}`}>{WD[d].slice(0, 3)}</div>)}</div>
          <div className="xs muted">Serves {chef.area}. From <b className="num">{naira(chef.rate.portion)}</b> per portion online, <b className="num">{naira(chef.rate.hour)}</b> per hour on-site.</div>
        </div>

        <Section title={`Reviews (${chef.reviews.length})`} style={{ margin: '4px 0 0' }}>{null}</Section>
        {chef.reviews.map((r, i) => <div key={i} className="card" style={{ padding: 14 }}><div className="row between"><b>{r.n}</b><Stars v={r.s} s={13} /></div><p className="sm muted" style={{ marginTop: 6, lineHeight: 1.45 }}>{r.t}</p></div>)}
      </div>
    </Page>
  );
}

/* ============================ hire builder ============================ */
function Hire() {
  const nav = useNav(), s = useStore(), h = s.ui.hire;
  const [custom, setCustom] = useState('');
  useEffect(() => { if (!h && nav.params.chef) A.startHire(nav.params.chef); }, []);
  if (!h) return <Page title="Hire a chef" back><Empty icon="chef" title="Pick a chef first" text="Choose a chef to start a booking." action="Browse chefs" onAction={() => nav.reset('chefs')} /></Page>;
  const chef = chefOf(s, h.chefId), step = h.step, on = h.mode === 'online';
  const price = C.priceFor(chef, h);
  const addr = s.user.addresses.find(a => a.id === h.addressId) || s.user.addresses[0];
  const alias = s.user.name.split(' ')[0] + ' ' + (s.user.name.split(' ')[1]?.[0] || '') + '.';
  const draft = { ...h, alias, price };
  const problems = [];
  const dow = parseDay(h.date).getDay();
  if (!h.date) problems.push('Choose a date.');
  else if (!chef.days.includes(dow)) problems.push(`${firstName(chef)} does not work on ${WD[dow]}.`);
  else if (serviceTs(h.date, h.time) - Date.now() < C.MIN_HOURS * 36e5) problems.push(`Book at least ${C.MIN_HOURS} hours ahead.`);
  if (!addr) problems.push('Add an address in your profile.');
  const setStep = n => { A.hire({ step: n }); };
  const next = () => {
    if (step === 1 && problems.length) { toast(problems[0], 'error'); return; }
    setStep(step + 1);
  };
  const back = () => (step > 1 ? setStep(step - 1) : nav.back());
  const sign = () => {
    const r = A.submitHire();
    if (r.error) { toast(r.error, 'error'); return; }
    toast('Request signed and sent');
    nav.replace('booking', { booking: r.id });
  };
  const toggleDish = d => A.hire(x => ({ menu: { ...x.menu, dishes: x.menu.dishes.includes(d) ? x.menu.dishes.filter(y => y !== d) : [...x.menu.dishes, d] } }));
  const addCustom = () => { const v = custom.trim(); if (!v) return; if (!h.menu.dishes.includes(v)) toggleDish(v); setCustom(''); };
  const pay = s.user.payments.find(p => p.id === h.pay) || s.user.payments[0];
  const hardCount = h.rules.allergens.length + 1;

  const footer = (
    <div className="col" style={{ gap: 8 }}>
      <div className="row between sm"><span className="muted">Estimated total</span><b className="num" style={{ fontSize: 17 }}>{naira(price.total)}</b></div>
      {step < 4 ? <button type="button" className="btn" onClick={next}>Continue<Ic n="next" s={19} /></button>
        : <button type="button" className="btn" disabled={!h.confirmed} onClick={sign}><Ic n="key" s={19} />Sign and send request</button>}
    </div>
  );
  return (
    <Page title="Hire a chef" sub={`Step ${step} of 4 · ${['Service', 'Menu', 'Your rules', 'Review and sign'][step - 1]}`} back={back} footer={footer}>
      <div className="pad col" style={{ gap: 14 }}>
        <Progress v={step / 4} />
        <div className="card row" style={{ padding: 12, gap: 12 }}><Avatar init={chef.init} hue={chef.hue} s={42} /><div className="grow"><b>{chef.name}</b><div className="xs muted">{chef.kitchen.where}</div></div><button type="button" className="link" onClick={() => nav.go('chef', { id: chef.id })}>Profile</button></div>

        {step === 1 && <>
          <Field label="How should it work?">
            <div className="col" style={{ gap: 8 }}>
              {[['online', 'bike', 'Online', `${firstName(chef)} cooks in their own kitchen and the food is delivered to you at the agreed time.`], ['onsite', 'home', 'On-site', `${firstName(chef)} comes to your place and cooks there. You can check their ID and arrival code first.`]].map(([m, ic, t, d]) => {
                const ok = chef.modes.includes(m), sel = h.mode === m;
                return <button key={m} type="button" disabled={!ok} aria-pressed={sel} onClick={() => A.hireMode(m)} className="card row" style={{ padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start', opacity: ok ? 1 : .5, boxShadow: sel ? 'inset 0 0 0 2px var(--brand2)' : undefined }}>
                  <div className="ico-tile"><Ic n={ic} s={20} /></div><div className="grow"><b>{t}</b>{!ok && <span className="xs muted"> · not offered</span>}<div className="sm muted" style={{ marginTop: 2, lineHeight: 1.4 }}>{d}</div></div>{sel && <Ic n="check" s={20} c="var(--brand2)" />}
                </button>;
              })}
            </div>
          </Field>
          <div className="row" style={{ gap: 10 }}>
            <div className="grow"><Field label={on ? 'Delivery date' : 'Service date'}><TextInput type="date" min={isoDay()} value={h.date} onChange={e => A.hire({ date: e.target.value })} aria-label="Date" /></Field></div>
            <div style={{ width: 128 }}><Field label="Time"><div className="input"><select value={h.time} onChange={e => A.hire({ time: e.target.value })} aria-label="Time">{slots.map(t => <option key={t} value={t}>{fmtTime(t)}</option>)}</select></div></Field></div>
          </div>
          {on ? <Field label="Portions" hint={`${naira(chef.rate.portion)} per portion`}><div className="row between card" style={{ padding: '10px 14px' }}><span>How many meals</span><Stepper value={h.portions} onChange={v => A.hire({ portions: v })} max={30} label="Portions" /></div></Field>
            : <>
              <Field label="Guests"><div className="row between card" style={{ padding: '10px 14px' }}><span>People eating</span><Stepper value={h.guests} onChange={v => A.hire({ guests: v })} max={30} label="Guests" /></div></Field>
              <Field label="Hours" hint={`${naira(chef.rate.hour)} per hour, plus travel ${naira(chef.travel)}`}><div className="row between card" style={{ padding: '10px 14px' }}><span>Chef in your kitchen</span><Stepper value={h.hours} onChange={v => A.hire({ hours: v })} min={2} max={10} label="Hours" /></div></Field>
            </>}
          <Field label={on ? 'Deliver to' : 'Chef comes to'} hint={on ? 'The chef never sees this address. Only the courier does.' : 'Shared with the chef only after they accept.'}>
            <div className="input"><select value={h.addressId} onChange={e => A.hire({ addressId: e.target.value })} aria-label="Address">{s.user.addresses.map(a => <option key={a.id} value={a.id}>{a.label} · {a.line.split(',').slice(0, 2).join(',')}</option>)}</select></div>
          </Field>
          {problems.length > 0 && <Banner kind="warn">{problems[0]}</Banner>}
        </>}

        {step === 2 && <>
          <Banner kind="info" icon="info">Pick dishes now or agree them in chat. Every ingredient is still checked against your allergens before cooking.</Banner>
          <Field label={`${firstName(chef)}'s specialties`}>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{chef.specialties.map(d => {
              const hit = /without|free/i.test(d) ? [] : C.detectAllergens(d).filter(a => h.rules.allergens.some(x => x.name === a));
              return <Chip key={d} on={h.menu.dishes.includes(d)} warn={hit.length > 0} onClick={() => toggleDish(d)}>{d}</Chip>;
            })}</div>
          </Field>
          {chef.specialties.some(d => !/without|free/i.test(d) && C.detectAllergens(d).some(a => h.rules.allergens.some(x => x.name === a))) && <Banner kind="warn">Orange dishes usually contain something on your list. Ask {firstName(chef)} for an allergy-safe version.</Banner>}
          <Field label="Add your own dish"><div className="row" style={{ gap: 8 }}><div className="grow"><TextInput value={custom} onChange={e => setCustom(e.target.value)} placeholder="Ofada rice and ayamase" onKeyDown={e => e.key === 'Enter' && addCustom()} aria-label="Custom dish" /></div><button type="button" className="btn sm" onClick={addCustom} disabled={!custom.trim()}>Add</button></div></Field>
          {h.menu.dishes.filter(d => !chef.specialties.includes(d)).map(d => <div key={d} className="card row between" style={{ padding: '10px 14px' }}><span>{d}</span><button type="button" className="iconbtn" aria-label={`Remove ${d}`} onClick={() => toggleDish(d)}><Ic n="x" s={16} /></button></div>)}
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
          <div className="card" style={{ padding: 16 }}>
            <div className="row between"><b style={{ fontFamily: "'Bricolage Grotesque',system-ui,sans-serif", fontSize: 17 }}>Your booking</b>{pillMode(h.mode)}</div>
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
            <b style={{ fontFamily: "'Bricolage Grotesque',system-ui,sans-serif", fontSize: 17 }}>Price held in escrow</b>
            <div className="col sm" style={{ gap: 6, marginTop: 10 }}>
              <div className="row between"><span className="muted">Chef fee</span><span className="num">{naira(price.chefFee)}</span></div>
              {price.groceries > 0 && <div className="row between"><span className="muted">Groceries (estimate)</span><span className="num">{naira(price.groceries)}</span></div>}
              <div className="row between"><span className="muted">{on ? 'Delivery' : 'Travel'}</span><span className="num">{naira(price.logistics)}</span></div>
              <div className="row between"><span className="muted">FoodVerse fee</span><span className="num">{naira(price.platform)}</span></div>
              <Divider />
              <div className="row between"><b>Total</b><b className="num" style={{ fontSize: 17 }}>{naira(price.total)}</b></div>
            </div>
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

function Booking() {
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
        <div className="card" style={{ padding: 16 }}>
          <div className="row between">{statusPill(b)}<span className="xs muted">{when(b)}</span></div>
          <div className="sm muted" style={{ margin: '10px 0' }}>{b.menu.dishes.length ? b.menu.dishes.join(', ') : 'Menu agreed in chat'}</div>
          <RuleChips rules={b.rules} />
        </div>

        {st === 'requested' && <Banner kind="gold" icon="clock">Waiting for {firstName(chef)} to read and sign every rule. They have <b>{countdown(deadline - Date.now())}</b> left to respond. Your money is held, not charged.</Banner>}
        {st === 'countered' && <div className="card" style={{ padding: 16 }}>
          <b>{firstName(chef)} proposes a different fee</b>
          <div className="row between" style={{ margin: '10px 0' }}><span className="muted">Chef fee</span><span><s className="muted num">{naira(b.price.chefFee)}</s> <b className="num">{naira(b.proposedFee)}</b></span></div>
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

        <List>
          <ListRow icon="contract" title="Contract and ledger" sub={`Fingerprint ${b.hash.slice(0, 10)}…`} onClick={() => nav.go('contract', { booking: b.id })} />
          <ListRow icon="msg" title={`Chat with ${firstName(chef)}`} onClick={() => setChat(true)} />
          {canCancel && <ListRow icon="x" title="Cancel booking" sub={t.text} danger onClick={() => setCancel(true)} />}
        </List>
      </div>
      {chat && <ChatSheet thread={`booking:${b.id}`} me="customer" title={chef.name} sub={`Contract ${b.id}`} onClose={() => setChat(false)} quick={['Please re-check the labels', 'Can you confirm no peanuts?', 'Running a little late']} />}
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
            <div className="row" style={{ gap: 12 }}><Avatar init={c.init} hue={c.hue} s={44} /><div className="grow"><b>{c.name}</b><div className="xs muted">{b.id} · {when(b)}</div></div>{statusPill(b)}</div>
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
          <div className="card grow" style={{ padding: 12 }}><div className="xs muted">Chef</div><b>{firstName(chef)}</b><div className="xs" style={{ color: b.ack.length ? 'var(--ok)' : 'var(--gold)' }}>{b.ack.length ? `Signed ${b.ack.length} rules` : 'Awaiting'}</div></div>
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
