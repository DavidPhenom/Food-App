import React, { useMemo, useState } from 'react';
import * as PL from '../engine/plan';
import { Chip, Ic, Stepper, Banner, naira } from '../core/ui';
import { isoDay, fmtDate, fmtTime, parseDay } from '../core/format';
import { slots, slotsFor } from './hirekit';
import * as C from '../engine/contract';

/* The meal planner: one calendar for the whole hire, however long it is. It works the same way when the customer first books
   (the adapter reads and writes the plan being drawn up) and when they change a booked plan (the adapter reads the booked
   sessions and keeps the changes until they are applied).

   adapter = {
     dates       every date in the plan, in order
     draft(d)    the effective settings of that date: { time, portions | guests + hours, menu: { dishes } }
     set(d, patch)  change a date; patch keys: time, portions, guests, hours, dishes (null puts it back to what it inherits)
     lock(d)     null, or why the date cannot change ("Changes need 48 hours notice.")
     price(d)    { total, dishExtra }  what the date costs now
     phase(d)    index of the phase it belongs to, or -1
     many(dates, values)   give every one of those dates these settings
     toggle      optional (d) => adds or removes a date (custom dates only)
   }
*/
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], WDF = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const TINT = ['var(--brand-soft, rgba(16,120,80,.14))', 'rgba(214,150,40,.20)', 'rgba(70,110,200,.16)', 'rgba(170,80,150,.16)'];
export const short = n => (n >= 1e6 ? '₦' + +(n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? '₦' + Math.round(n / 1e3) + 'k' : n >= 1e3 ? '₦' + +(n / 1e3).toFixed(1) + 'k' : '₦' + n);
const mk = d => String(d).slice(0, 7), shiftMonth = (k, n) => { const [y, m] = k.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const label = k => { const [y, m] = k.split('-').map(Number); return `${MON[m - 1]} ${y}`; };
const dishLine = d => ((d.menu && d.menu.dishes) || []);

/* what a day is made of, in one line */
export const dayLine = (d, on, noTime) => [...(noTime ? [] : [fmtTime(d.time)]), on ? `${d.portions} portion${d.portions === 1 ? '' : 's'}` : `${d.guests} guest${d.guests === 1 ? '' : 's'}, ${d.hours} h`, dishLine(d).length ? dishLine(d).join(', ') : 'menu agreed in chat'].join(' · ');

/* "+₦700" for a dish the chef prices, "est. +₦300" for a dish typed in (a guide the chef confirms), nothing for a standard dish */
export const priceTag = (chef, dish) => { const e = C.dishExtraOf(chef, dish), est = C.isEstimate(chef, dish); if (!e && !est) return ''; return (est ? 'est. ' : '') + (e < 0 ? '−' : '+') + naira(Math.abs(e)); };
/* dishes: pick from the chef's list, or type any dish. The chef confirms dishes outside their list when they accept. */
export function DishPicker({ chef, pool, value, onChange, disabled }) {
  const [txt, setTxt] = useState(''), has = x => value.some(y => y.toLowerCase() === x.toLowerCase());
  const add = x => { x = String(x).trim().slice(0, 60); if (!x || has(x) || value.length >= 12) return; onChange([...value, x]); setTxt(''); };
  const custom = value.filter(x => !pool.some(y => y.toLowerCase() === x.toLowerCase()));
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {[...pool, ...custom].map(x => <Chip key={x} on={has(x)} disabled={disabled} onClick={() => onChange(has(x) ? value.filter(y => y.toLowerCase() !== x.toLowerCase()) : [...value, x])}>{x}{priceTag(chef, x) ? ' · ' + priceTag(chef, x) : ''}{custom.includes(x) ? ' ✕' : ''}</Chip>)}
      </div>
      {!disabled && <div className="row" style={{ gap: 8 }}>
        <div className="input grow" style={{ minWidth: 0 }}><input value={txt} maxLength={60} placeholder="Another dish you want" aria-label="Add a dish" onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(txt); } }} /></div>
        <button type="button" className="btn sec" style={{ width: 'auto' }} disabled={!txt.trim()} onClick={() => add(txt)}>Add</button>
      </div>}
      {custom.length > 0 && <div className="xs muted" style={{ lineHeight: 1.45 }}>The price of a dish outside {chef.name.replace('Chef ', '')}'s list is a guide, shown as "est.". The chef confirms it when they accept and can counter it.</div>}
    </div>
  );
}

/* Who is eating what. "Same for everyone" is one number of portions for the whole menu. "Different amounts" gives every dish its own number, so a
   household of four where two want one meal and two want others is written down as 2 × one, 1 × another, 1 × a third, and priced that way. */
export function QtyLines({ chef, menu, units, on, onChange, disabled }) {
  const d = menu.dishes || [], q = menu.qty, diff = !!q, tot = diff ? Object.values(q).reduce((t, n) => t + n, 0) : units, noun = on ? 'portion' : 'guest';
  if (d.length < 1) return null;
  const set = qty => onChange({ qty, total: qty ? Object.values(qty).reduce((t, n) => t + n, 0) : units });
  const toDiff = v => { if (!v) return set(null); const n = {}; d.forEach(x => { n[x] = 1; }); n[d[0]] = Math.max(1, units - (d.length - 1)); set(n); };
  return (
    <div className="col" style={{ gap: 8 }} data-testid="qty-lines">
      {d.length > 1 && <div><div className="xs muted" style={{ marginBottom: 6 }}>Who is eating what</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}><Chip on={!diff} disabled={disabled} onClick={() => toDiff(false)}>Same for everyone</Chip><Chip on={diff} disabled={disabled} onClick={() => !diff && toDiff(true)}>Different amounts per dish</Chip></div></div>}
      {diff && <div className="col" style={{ gap: 6 }}>
        {d.map(x => { const n = q[x] || 1, each = C.dishExtraOf(chef, x), base = on ? chef.rate.portion : 0;
          return <div key={x} className="row between" style={{ gap: 8, minWidth: 0 }}>
            <span style={{ minWidth: 0 }}><span className="sm" style={{ overflowWrap: 'anywhere' }}>{x}</span><span className="xs muted" style={{ display: 'block' }}>{priceTag(chef, x) ? priceTag(chef, x) + ' each' : 'standard price'}{each ? ` · ${each < 0 ? '−' : '+'}${naira(Math.abs(each) * n)}` : ''}</span></span>
            <Stepper value={n} max={30} label={`${noun}s of ${x}`} onChange={v => !disabled && set({ ...q, [x]: v })} />
          </div>; })}
        <div className="row between sm" style={{ paddingTop: 6, borderTop: '1px solid rgba(0,0,0,.08)' }}><span className="muted">In total</span><b>{tot} {noun}{tot === 1 ? '' : 's'}</b></div>
        <div className="xs muted" style={{ lineHeight: 1.4 }}>The chef sees exactly how many of each to cook.</div>
      </div>}
    </div>
  );
}

/* the settings of one day */
export function DayEditor({ chef, h, a, date, pool, onClose }) {
  const d = a.draft(date), on = h.mode === 'online', lock = a.lock(date), pr = a.price(date), dow = parseDay(date).getDay(), menu = d.menu || { dishes: [] }, diff = !!menu.qty;
  const ch = patch => a.set(date, patch), units = on ? d.portions : d.guests, key = on ? 'portions' : 'guests';
  const [note, setNote] = useState('');
  const applyMany = (list, label) => { a.many(list, everyone); setNote(`Done. ${list.length} day${list.length === 1 ? '' : 's'} (${label}) now ${list.length === 1 ? 'has' : 'have'} this meal, time and portions.`); };
  const everyone = { time: d.time, portions: d.portions, guests: d.guests, hours: d.hours, dishes: dishLine(d), qty: menu.qty || null, addressId: d.addressId };
  /* picking or removing a dish keeps the per-dish numbers in step */
  const dishes = v => { if (!diff) return ch({ dishes: v }); const q = {}; v.forEach(x => { q[x] = menu.qty[x] || 1; }); ch({ dishes: v, qty: v.length ? q : null, ...(v.length ? { [key]: Object.values(q).reduce((t, n) => t + n, 0) } : {}) }); };
  return (
    <div className="card col" style={{ padding: 14, gap: 12, minWidth: 0 }} data-testid={'day-' + date} id={'day-' + date}>
      <div className="row between" style={{ gap: 8, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}><b>{fmtDate(date)} · {fmtTime(d.time)}</b><div className="xs muted" data-testid="day-tally">{on ? `${d.portions} portion${d.portions === 1 ? '' : 's'}` : `${d.guests} guest${d.guests === 1 ? '' : 's'} for ${d.hours} h`}{dishLine(d).length ? ` · ${dishLine(d).length} dish${dishLine(d).length === 1 ? '' : 'es'}` : ''}</div><div className="xs muted" data-testid="day-price">{naira(pr.total)}{pr.dishExtra ? ` · dishes ${pr.dishExtra > 0 ? 'add' : 'save'} ${naira(Math.abs(pr.dishExtra))}` : ''}{(pr.dishLines || []).some(l => l.est) ? ' (estimate)' : ''}</div></div>
        {onClose && <button type="button" className="link" onClick={onClose}>Done</button>}
      </div>
      {lock && <div className="xs" style={{ color: 'var(--spice)', lineHeight: 1.4 }}><Ic n="lock" s={13} /> {lock}</div>}
      <div><div className="xs muted" style={{ marginBottom: 4 }}>Time</div><div className="input"><select disabled={!!lock} value={d.time} aria-label={'Time on ' + date} onChange={e => ch({ time: e.target.value })}>{slotsFor(chef).map(t => <option key={t} value={t}>{fmtTime(t)}</option>)}</select></div></div>
      <div><div className="xs muted" style={{ marginBottom: 6 }}>What to cook</div><DishPicker chef={chef} pool={pool} value={dishLine(d)} disabled={!!lock} onChange={dishes} /></div>
      {!diff && (on ? <div className="row between" style={{ gap: 8 }}><span className="sm">Portions on this day</span><span className="row" style={{ gap: 8 }}>{!lock && h.portions !== d.portions && <button type="button" className="chip-btn" onClick={() => ch({ portions: h.portions })}>Use the usual {h.portions}</button>}{!lock && d.portions !== 1 && <button type="button" className="chip-btn" onClick={() => ch({ portions: 1 })}>Reset to 1</button>}<Stepper value={d.portions} max={30} label={'Portions on ' + date} onChange={v => !lock && ch({ portions: v })} /></span></div>
        : <div className="row between" style={{ gap: 8 }}><span className="sm">Guests on this day</span><Stepper value={d.guests} max={30} label={'Guests on ' + date} onChange={v => !lock && ch({ guests: v })} /></div>)}
      <QtyLines chef={chef} menu={menu} units={units} on={on} disabled={!!lock} onChange={({ qty, total }) => ch({ qty, [key]: total })} />
      {!on && <div className="row between" style={{ gap: 8 }}><span className="sm">Hours</span><Stepper value={d.hours} min={2} max={10} label={'Hours on ' + date} onChange={v => !lock && ch({ hours: v })} /></div>}
      {a.addressField && a.addressField(date, !!lock)}
      {!lock && <div className="col" style={{ gap: 6 }}>
        {note && <div className="xs" role="status" data-testid="same-note" style={{ color: 'var(--ok)' }}>{note}</div>}
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="chip-btn" data-testid="same-weekday" onClick={() => applyMany(a.dates.filter(x => parseDay(x).getDay() === dow && !a.lock(x)), `every ${WDF[dow]}`)}>Same for every {WDF[dow]}</button>
          <button type="button" className="chip-btn" data-testid="same-all" onClick={() => applyMany(a.dates.filter(x => !a.lock(x)), 'every day')}>Same for every day</button>
        </div>
        {a.skip && <button type="button" className="chip-btn" style={{ alignSelf: 'flex-start' }} onClick={() => a.skip(date)}>{a.skipped(date) ? 'Keep this day' : 'Skip this day'}</button>}
        {a.toggle && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { a.toggle(date); onClose && onClose(); }}>Remove this day from the plan</button>}
        {a.reset && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => a.reset(date)}>Back to the main booking</button>}
      </div>}
    </div>
  );
}

/* a month: tap a day to open it; in a custom plan, tap an empty day to add it */
function MonthGrid({ month, a, sel, onPick, onAdd, canAdd, today }) {
  const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate(), set = new Set(a.dates);
  const cells = []; for (let i = 0; i < lead; i++) cells.push(null); for (let i = 1; i <= days; i++) cells.push(`${month}-${String(i).padStart(2, '0')}`);
  return (
    <div role="grid" aria-label={label(month)} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
      {WD.map(w => <div key={w} className="xs muted" style={{ textAlign: 'center', padding: '2px 0' }}>{w}</div>)}
      {cells.map((d, i) => { if (!d) return <div key={'e' + i} />; const on = set.has(d), past = d < today, off = !on && !!a.off && a.off(d), lock = on && a.lock(d), ph = on ? Math.max(0, a.phase(d)) : 0, pr = on ? a.price(d) : null;
        return <button key={d} type="button" role="gridcell" aria-label={fmtDate(d) + (off ? ', chef not available' : '') + (on ? ', ' + fmtTime(a.draft(d).time) + ', planned, ' + naira(pr.total) : '')} title={on ? fmtTime(a.draft(d).time) : undefined} aria-selected={sel === d} disabled={!on && (off || !(canAdd && !past))} onClick={() => (on ? onPick(d) : onAdd(d))}
          style={{ minWidth: 0, minHeight: 56, borderRadius: 10, padding: '4px 2px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, background: on ? TINT[ph % TINT.length] : 'transparent', border: sel === d ? '2px solid var(--brand2)' : on ? '1px solid transparent' : '1px dashed rgba(0,0,0,.10)', opacity: !on && (off || !(canAdd && !past)) ? .35 : 1 }}>
          <span style={{ fontWeight: on ? 800 : 500, fontSize: 14, textDecoration: off ? 'line-through' : 'none' }}>{+d.slice(8)}{lock ? <span style={{ fontSize: 9 }}> 🔒</span> : null}</span>
          {on && <span style={{ fontSize: 9, lineHeight: 1.1, whiteSpace: 'nowrap' }} className="muted">{fmtTime(a.draft(d).time).replace(' ', '').toLowerCase()}</span>}{on && <span style={{ fontSize: 9.5, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{short(pr.total)}</span>}
        </button>; })}
    </div>
  );
}

/* the whole planner */
const DAYN = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
/* what the chef cannot take, said before the customer starts picking days */
export function Availability({ chef, compact }) {
  const today = isoDay(), offDays = [1, 2, 3, 4, 5, 6, 0].filter(d => !chef.days.includes(d)), blocked = (chef.blocked || []).filter(d => d >= today).sort();
  const full = (chef.full || []).filter(d => d >= today).sort();
  if (!offDays.length && !blocked.length && !full.length) return compact ? null : <div className="xs muted" data-testid="availability">{chef.name.replace('Chef ', '')} takes bookings on any day.</div>;
  const parts = [...offDays.map(d => DAYN[d]), ...blocked.slice(0, 6).map(d => fmtDate(d)), ...full.slice(0, 6).map(d => fmtDate(d) + ' (fully booked)')];
  return <Banner kind="info" icon="info"><span data-testid="availability"><b>{chef.name.replace('Chef ', '')} is not available:</b> {parts.join(', ')}{blocked.length > 6 || full.length > 6 ? ' and more dates' : ''}. Those days are greyed out and cannot be picked.</span></Banner>;
}
/* one dish for every planned day: shown in the planner itself so nobody picks the same days one by one */
function AddToAll({ chef, a, h }) {
  const [name, setName] = useState(''), [done, setDone] = useState(''), [time, setTime] = useState(h.time), n = a.dates.length;
  const apply = nm => { const v = nm.trim(); if (!v) return; const t = a.addAll(v, time); setName(''); setDone(t ? `${v} added to ${t} day${t === 1 ? '' : 's'}. Prices are updated.` : `${v} is already on every day.`); };
  return <div className="card col" style={{ padding: 12, gap: 8 }} data-testid="add-all-days">
    <b className="sm">Same dish on every day?</b>
    <div className="xs muted">Add it once and it goes on all {n} planned days, on top of what each day already has. To change one day only, tap that day.</div>
    <div><div className="xs muted" style={{ marginBottom: 4 }}>Delivery time on these days</div><div className="input"><select aria-label="Delivery time for every day" value={time} onChange={e => setTime(e.target.value)}>{slotsFor(chef).map(t => <option key={t} value={t}>{fmtTime(t)}</option>)}</select></div></div>
    <div className="row" style={{ gap: 8 }}><input className="input grow" style={{ minWidth: 0 }} aria-label="Dish for every day" placeholder="Dish name" value={name} maxLength={60} onChange={e => { setName(e.target.value); setDone(''); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply(name); } }} /><button type="button" className="btn sec" style={{ width: 'auto' }} disabled={!name.trim()} onClick={() => apply(name)}>Add to all</button></div>
    {(chef.specialties || []).length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{chef.specialties.slice(0, 5).map(x => <button key={x} type="button" className="chip-btn" onClick={() => apply(x)}>{x}</button>)}</div>}
    {done && <div className="xs" role="status" style={{ color: 'var(--ok)' }}>{done}</div>}
  </div>;
}
export function MealPlanner({ chef, h, a, summary, header, canAdd, pool, intro, hideAvail }) {
  const today = isoDay(), dates = a.dates, [view, setView] = useState('month'), [sel, setSel] = useState(null);
  const firstMonth = dates.length ? mk(dates[0]) : mk(today), [month, setMonth] = useState(firstMonth);
  const on = h.mode === 'online', rows = useMemo(() => dates.map(d => ({ date: d, total: a.price(d).total })), [dates, a]), planTotal = rows.reduce((t, r) => t + r.total, 0);
  const months = useMemo(() => { const m = {}; rows.forEach(r => { const k = mk(r.date), x = m[k] || (m[k] = { key: k, n: 0, total: 0 }); x.n++; x.total += r.total; }); return m; }, [rows]);
  const run = useMemo(() => { let t = 0; const o = {}; rows.forEach(r => { t += r.total; o[r.date] = t; }); return o; }, [rows]);
  const year = month.slice(0, 4), cur = months[month] || { n: 0, total: 0 };
  const pick = d => { setSel(sel === d ? null : d); if (d) { setMonth(mk(d)); if (sel !== d && a.firstOpen) a.firstOpen(d); } };
  /* one tap on an empty day adds it and opens its meals, so there is nothing to find or tap a second time */
  const addOpen = d => { if (!a.toggle) return; a.toggle(d); setSel(d); setMonth(mk(d)); };
  const edRef = React.useRef(null); React.useEffect(() => { if (sel && edRef.current && edRef.current.scrollIntoView) { try { edRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* old browsers */ } } }, [sel]);
  const editor = sel && dates.includes(sel) ? <div ref={edRef}><DayEditor chef={chef} h={h} a={a} date={sel} pool={pool} onClose={() => setSel(null)} /></div> : null;
  const weekOf = sel || dates[0] || today, wd = parseDay(weekOf), mon = new Date(wd); mon.setDate(wd.getDate() - ((wd.getDay() + 6) % 7));
  const week = [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return isoDay(d); });
  if (!dates.length && !canAdd) return null;
  return (
    <div className="col" style={{ gap: 10 }} data-testid="meal-planner">
      <div className="row between" style={{ gap: 8, alignItems: 'baseline' }}><b className="sm">Meal planner</b>{header}</div>
      {!hideAvail && <Availability chef={chef} compact />}
      {intro && <div className="xs muted" style={{ lineHeight: 1.45 }}>{intro}</div>}
      {a.addAll && dates.length >= 1 && <AddToAll chef={chef} a={a} h={h} />}
      <div className="row" role="tablist" style={{ gap: 6, flexWrap: 'wrap' }}>{[['month', 'Month'], ['week', 'Week'], ['year', 'Year'], ['list', 'List']].map(([k, l]) => <Chip key={k} on={view === k} onClick={() => setView(k)}>{l}</Chip>)}</div>

      {view === 'month' && <div className="card col" style={{ padding: 12, gap: 10 }}>
        <div className="row between"><button type="button" className="btn sec" style={{ width: 40, padding: 0 }} aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><Ic n="back" s={16} /></button>
          <div style={{ textAlign: 'center' }}><b>{label(month)}</b><div className="xs muted">{cur.n ? `${cur.n} day${cur.n === 1 ? '' : 's'} · ${naira(cur.total)}` : 'Nothing planned'}</div></div>
          <button type="button" className="btn sec" style={{ width: 40, padding: 0 }} aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><Ic n="right" s={16} /></button></div>
        <MonthGrid month={month} a={a} sel={sel} onPick={pick} onAdd={addOpen} canAdd={canAdd} today={today} />
        {canAdd && <div className="xs muted">Tap a day to add it to the plan. Tap a planned day to set its meals.</div>}
      </div>}

      {view === 'week' && <div className="card col" style={{ padding: 12, gap: 8 }}>
        <div className="row between"><button type="button" className="btn sec" style={{ width: 40, padding: 0 }} aria-label="Previous week" onClick={() => { const d = new Date(mon); d.setDate(d.getDate() - 7); setSel(null); setMonth(mk(isoDay(d))); setSel(isoDay(d)); }}><Ic n="back" s={16} /></button>
          <b>{fmtDate(week[0])} to {fmtDate(week[6])}</b>
          <button type="button" className="btn sec" style={{ width: 40, padding: 0 }} aria-label="Next week" onClick={() => { const d = new Date(mon); d.setDate(d.getDate() + 7); setSel(isoDay(d)); setMonth(mk(isoDay(d))); }}><Ic n="right" s={16} /></button></div>
        {week.map(d => { const inPlan = dates.includes(d), dr = inPlan ? a.draft(d) : null;
          return <button key={d} type="button" className="card row between" disabled={!inPlan && (!!(a.off && a.off(d)) || !(canAdd && d >= today))} onClick={() => (inPlan ? pick(d) : addOpen(d))} style={{ padding: 10, gap: 8, textAlign: 'left', alignItems: 'flex-start', minWidth: 0, opacity: inPlan ? 1 : .55, boxShadow: sel === d ? 'inset 0 0 0 2px var(--brand2)' : undefined }}>
            <span className="grow" style={{ minWidth: 0 }}><b className="sm">{fmtDate(d)}{inPlan ? ' · ' + fmtTime(dr.time) : ''}{inPlan && a.lock(d) ? ' 🔒' : ''}</b><span className="xs muted" style={{ display: 'block', marginTop: 2, overflowWrap: 'anywhere' }}>{inPlan ? dayLine(dr, on, true) : canAdd ? 'Tap to add' : 'Not in the plan'}</span></span>
            {inPlan && <span style={{ textAlign: 'right', flex: 'none' }}><b className="num sm">{naira(a.price(d).total)}</b><span className="xs muted" style={{ display: 'block' }}>so far {naira(run[d])}</span></span>}
          </button>; })}
      </div>}

      {view === 'year' && <div className="card col" style={{ padding: 12, gap: 10 }}>
        <div className="row between"><button type="button" className="btn sec" style={{ width: 40, padding: 0 }} aria-label="Previous year" onClick={() => setMonth(shiftMonth(month, -12))}><Ic n="back" s={16} /></button><b>{year}</b>
          <button type="button" className="btn sec" style={{ width: 40, padding: 0 }} aria-label="Next year" onClick={() => setMonth(shiftMonth(month, 12))}><Ic n="right" s={16} /></button></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {MON.map((n, i) => { const k = `${year}-${String(i + 1).padStart(2, '0')}`, x = months[k];
            return <button key={k} type="button" className="card col" style={{ padding: 10, gap: 2, textAlign: 'left', minWidth: 0, background: x ? TINT[0] : undefined, opacity: x ? 1 : .6 }} onClick={() => { setMonth(k); setView('month'); }}><b className="sm">{n.slice(0, 3)}</b><span className="xs muted">{x ? `${x.n} day${x.n === 1 ? '' : 's'}` : '–'}</span><span className="xs num" style={{ fontWeight: 700 }}>{x ? short(x.total) : ''}</span></button>; })}
        </div>
      </div>}

      {view === 'list' && <div className="card col" style={{ padding: 12, gap: 8 }}>
        {dates.map(d => <button key={d} type="button" className="row between" onClick={() => pick(d)} style={{ gap: 8, textAlign: 'left', alignItems: 'flex-start', paddingBottom: 8, borderBottom: '1px solid rgba(0,0,0,.07)', minWidth: 0 }}>
          <span className="grow" style={{ minWidth: 0 }}><b className="sm">{fmtDate(d)} · {fmtTime(a.draft(d).time)}{a.lock(d) ? ' 🔒' : ''}</b><span className="xs muted" style={{ display: 'block', overflowWrap: 'anywhere' }}>{dayLine(a.draft(d), on, true)}</span></span>
          <span style={{ textAlign: 'right', flex: 'none' }}><b className="num sm">{naira(a.price(d).total)}</b><span className="xs muted" style={{ display: 'block' }}>so far {naira(run[d])}</span></span>
        </button>)}
        {!dates.length && <span className="xs muted">No days yet.</span>}
      </div>}

      {editor}
      <div className="card col sm" style={{ padding: 12, gap: 4 }} data-testid="plan-totals">
        <div className="row between"><span className="muted">Days planned</span><b>{dates.length}</b></div>
        <div className="row between"><span className="muted">Whole plan</span><b className="num">{naira(planTotal)}</b></div>
        {summary}
      </div>
    </div>
  );
}
