import { DayAddress } from './dayaddr';
import { dayDrop } from '../store/dayaddr';
import React, { useState } from 'react';
import { useStore, A, chefOf } from '../store';
import * as PL from '../engine/plan';
import * as C from '../engine/contract';
import { Field, Chip, Banner, Pill, Ic, Confirm, toast, naira, Stepper } from '../core/ui';
import { isoDay, fmtDate, fmtTime, addDays, parseDay } from '../core/format';
import { MealPlanner } from './mealplan';
import { SpecEditor, PhasesEditor } from './planspec';
import { PlanEditor } from './planedit';
import { DishQuotes } from './dishquotes';
import { slots } from './hirekit';
import { DateInput } from '../core/ui';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* Customer: choose how long the hire lasts. Every kind is paid to FoodVerse and released one session at a time. */
const same = (x, y) => (Array.isArray(x) || Array.isArray(y) ? JSON.stringify([...(x || [])].sort()) === JSON.stringify([...(y || [])].sort()) : x === y);

export function Arrangement({ h, chef, extra = {}, firstExtra = {}, total }) {
  const sAll = useStore(), p0 = h.plan || { kind: 'one' }, p = { ...p0, addrFix: d => { const x = dayDrop(sAll, chef, h, d); return Number.isFinite(x.logisticsFixed) ? x.logisticsFixed : null; } }, base = { days: [1, 2, 3, 4, 5], dates: [], start: h.date, end: h.date, ...p }, set = patch => { const { addrFix, ...rest } = { ...base, ...patch }; A.hire({ plan: rest }); };
  const kindSet = k => set(k === 'phased' && !PL.phasesOf(p).length ? { kind: k, phases: [{ ...PL.newPhase({ phases: [] }, 'Phase 1'), start: h.date > isoDay() ? h.date : isoDay(addDays(1)), end: isoDay(addDays(27, parseDay(h.date > isoDay() ? h.date : isoDay(addDays(1))))) }] } : { kind: k });
  const ds = PL.datesFor(p), now = new Set(PL.bookNow(p)), bad = PL.check({ ...p, time: h.time }, chef);
  const pool = [...new Set([...chef.specialties, ...h.menu.dishes])], per = p.per || {}, week = p.week || {};
  /* a day opened for editing for the first time starts at 1 portion; days left alone keep the usual number */
  const startAt1 = d => { if (h.mode !== 'online' || h.menu.qty || (p.seen || []).includes(d)) return {}; const c = cleanPer(d, { portions: 1 }), n = { ...per }; if (Object.keys(c).length) n[d] = c; else delete n[d]; return { seen: [...(p.seen || []), d], per: n }; };
  const priceOf = d => PL.dayPrice(chef, h, p, d, d === ds[0] ? { ...extra, ...firstExtra } : extra);
  const cleanPer = (d, patch) => {
    const cur = { ...(per[d] || {}) }, inh = PL.dayDraft(h, { ...p, per: { ...per, [d]: undefined } }, d);
    Object.entries(patch).forEach(([k, v]) => { const ik = k === 'dishes' ? inh.menu.dishes : k === 'qty' ? inh.menu.qty : inh[k]; if (v == null || (k === 'qty' ? JSON.stringify(v) === JSON.stringify(ik || null) : same(v, ik))) delete cur[k]; else cur[k] = v; });
    return cur;
  };
  const adapter = {
    dates: ds,
    draft: d => PL.dayDraft(h, p, d),
    set: (d, patch) => { const cur = cleanPer(d, patch), n = { ...per }; if (Object.keys(cur).length) n[d] = cur; else delete n[d]; set({ per: n }); },
    many: (dates, v) => { const keys = h.mode === 'online' ? ['time', 'portions', 'dishes', 'qty', 'addressId'] : ['time', 'guests', 'hours', 'dishes', 'qty'], w = { ...week }, n = { ...per };
      dates.forEach(d => { const dow = parseDay(d).getDay(), o = {}; keys.forEach(k => { const x = v[k], m = k === 'dishes' ? h.menu.dishes : k === 'qty' ? (h.menu.qty || null) : h[k]; if (x != null && JSON.stringify(x) !== JSON.stringify(m)) o[k] = x; }); if (Object.keys(o).length) w[dow] = o; else delete w[dow]; delete n[d]; });
      set({ week: w, per: n }); },
    reset: d => { const n = { ...per }; delete n[d]; set({ per: n }); },
    lock: () => null, price: priceOf, phase: d => PL.phaseIndexOf(p, d),
    addressField: h.mode === 'online' && sAll.user.addresses.length > 1 ? (d, locked) => <DayAddress chef={chef} h={h} d={PL.dayDraft(h, p, d)} value={PL.dayDraft(h, p, d).addressId} disabled={locked} onChange={v => adapter.set(d, { addressId: v })} /> : null,
    off: d => PL.unavail(chef, d),
    /* a day opened for editing for the first time starts at 1 portion; the days left alone keep the usual number */
    firstOpen: d => { const x = startAt1(d); if (x.seen) set(x); },
    addAll: (v, time) => { const dish = v.trim(), n = { ...per }; let touched = 0; if (!dish) return 0;
      ds.forEach(d => { const cur = PL.dayDraft(h, p, d).menu.dishes || []; if (cur.some(x => x.toLowerCase() === dish.toLowerCase())) return; const c = cleanPer(d, { dishes: [...cur, dish], ...(time ? { time } : {}) }); if (Object.keys(c).length) n[d] = c; touched++; });
      if (touched) set({ per: n }); return touched; },
    toggle: p.kind === 'custom' ? d => { const has = (p.dates || []).includes(d); set({ dates: has ? p.dates.filter(x => x !== d) : [...(p.dates || []), d].sort(), ...(has ? {} : startAt1(d)) }); } : null,
  };
  const rows = ds.map(d => ({ d, t: priceOf(d).total })), all = rows.reduce((t, r) => t + r.t, 0), payNow = rows.filter(r => now.has(r.d)).reduce((t, r) => t + r.t, 0);
  const patternDays = Object.keys(week).length;
  return (
    <Field label="How long should it last?" hint={PL.KIND_HELP[p.kind]}>
      <div className="col" style={{ gap: 10 }} data-testid="arrangement">
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{Object.entries(PL.KINDS).map(([k, l]) => <Chip key={k} on={p.kind === k} onClick={() => kindSet(k)}>{l}</Chip>)}</div>
        {(p.kind === 'range' || p.kind === 'ongoing' || p.kind === 'custom') && <SpecEditor spec={{ ...base, kind: p.kind }} chef={chef} min={isoDay()} onChange={v => set(v)} />}
        {p.kind === 'phased' && <PhasesEditor chef={chef} p={p} set={set} />}
        {p.kind !== 'one' && <MealPlanner chef={chef} h={h} a={adapter} hideAvail pool={pool} canAdd={p.kind === 'custom'}
          intro={p.kind === 'ongoing' ? 'Set the meals for each weekday once. They repeat every week and carry into every renewal.' : 'Tap a day to choose its time, size and dishes. You can type any dish you want.'}
          summary={<>
            {p.kind === 'phased' && <div className="row between"><span className="muted">Booked and paid when you sign</span><b className="num">{naira(payNow)}</b></div>}
            {p.kind === 'phased' && all > payNow && <div className="row between"><span className="muted">Later phases (booked when you choose)</span><b className="num">{naira(all - payNow)}</b></div>}
            {patternDays > 0 && <div className="xs muted">A weekday pattern is set for {patternDays} weekday{patternDays === 1 ? '' : 's'}; it follows any day you add later.</div>}
            <div className="xs muted" style={{ lineHeight: 1.45 }}>{p.kind === 'ongoing' ? 'Four weeks are booked and paid now. Renew each month. Either side ends it with ' + PL.NOTICE_DAYS + ' days notice.' : p.kind === 'phased' ? 'Each booked session is its own protected payment, released after you confirm it.' : 'The full amount is held by FoodVerse now and released one session at a time, after you confirm each.'} You can change any booked day until {PL.CHANGE_NOTICE_H} hours before it; the new price applies from then.</div>
          </>} />}
        {p.kind !== 'one' && bad.length > 0 && <Banner kind="warn">{bad[0]}</Banner>}
      </div>
    </Field>
  );
}
export const planCount = h => { const p = h.plan; return !p || p.kind === 'one' ? 1 : Math.max(1, PL.datesFor(p).length); };

/* Both sides: the sessions of one plan, what is paid, held and released, and the plan-level buttons. */
export function PlanPanel({ b, me, acks, allTicked, onDone }) {
  const s = useStore(), p = PL.planOf(s, b.planId), [note, setNote] = useState(false), [dec, setDec] = useState(false), [edit, setEdit] = useState(false);
  if (!p) return null;
  if (edit && me === 'customer' && p.base) return <div className="card" style={{ padding: 14 }}><PlanEditor p={p} onClose={() => setEdit(false)} /></div>;
  const l = PL.sessionsOf(s, p), m = PL.summary(s, p), pending = l.some(x => ['requested', 'countered'].includes(x.status));
  const renew = () => { const r = A.planRenew(p.id); if (r.error) toast(r.error, 'error'); else toast(`Renewed: ${r.n} sessions, ${naira(r.total)} held by FoodVerse`); };
  const accept = () => { const r = A.planAccept(p.id, acks || []); if (r.error) toast(r.error, 'error'); else { toast(`Plan signed: ${r.n} sessions confirmed`); onDone && onDone(); } };
  const notice = () => { const r = A.planNotice(p.id, me); setNote(false); if (r.error) toast(r.error, 'error'); else toast(`Notice given. Last working day ${r.ends}. ${r.refunded} later sessions refunded.`); };
  const tone = st => (st === 'completed' ? 'ok' : ['declined', 'cancelled', 'expired'].includes(st) ? 'red' : 'gold');
  return (
    <div className="card col" style={{ padding: 14, gap: 10 }} data-testid="plan-panel">
      {me === 'chef' && pending && (() => { const seen = new Set(), pick = []; l.filter(x => ['requested', 'countered'].includes(x.status) && !x.server).forEach(x => { const open = C.openQuotes(chefOf(s, x.chefId), x).filter(d => !seen.has(d.toLowerCase())); if (open.length) { open.forEach(d => seen.add(d.toLowerCase())); pick.push(x); } }); return pick.map(x => <DishQuotes key={x.id} b={x} role="chef" />); })()}
      <div className="row between"><b>{PL.KINDS[p.kind]} plan {p.id}</b><Pill kind={p.notice ? 'amber' : 'gold'}>{p.notice ? 'Ending ' + p.notice.ends : p.status === 'declined' ? 'Declined' : 'Active'}</Pill></div>
      <div className="row" style={{ gap: 8 }}>
        <div className="grow"><div className="xs muted">Total</div><b className="num">{naira(m.total)}</b></div>
        <div className="grow"><div className="xs muted">Held by FoodVerse</div><b className="num">{naira(m.held)}</b></div>
        <div className="grow"><div className="xs muted">Released to chef</div><b className="num">{naira(m.paid)}</b></div>
      </div>
      <div className="col" style={{ gap: 4 }}>{l.map(x => <div key={x.id} className="row between sm"><span>{x.planNo} of {x.planOf} · {fmtDate(x.date)} {x.time}</span><Pill kind={tone(x.status)}>{(C.STATUS[x.status] || [x.status.replace('_', ' ')])[0]}</Pill></div>)}</div>
      {me === 'customer' && p.base && p.status !== 'declined' && !p.notice && <button type="button" className="btn sec" onClick={() => setEdit(true)} data-testid="change-plan"><Ic n="pencil" s={17} />Change meals, times or phases</button>}
      {p.phases && p.phases.some(x => x.state !== 'booked') && <div className="xs muted">{p.phases.filter(x => x.state !== 'booked').length} later phase{p.phases.filter(x => x.state !== 'booked').length === 1 ? '' : 's'} not booked yet. Book each one when you are ready.</div>}
      <div className="xs muted">Each session is its own protected payment: money moves only when that session is confirmed, or is refunded if it is declined or cancelled.</div>
      {me === 'chef' && pending && p.status !== 'declined' && <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn" disabled={!allTicked} onClick={accept}><Ic n="key" s={18} />{allTicked ? `Sign and accept all ${l.filter(x => ['requested', 'countered'].includes(x.status)).length}` : 'Tick every rule first'}</button>
        <button type="button" className="btn sec" onClick={() => setDec(true)}>Decline plan</button></div>}
      {p.kind === 'ongoing' && !pending && !p.notice && <div className="row" style={{ gap: 8 }}>
        {me === 'customer' && <button type="button" className="btn" onClick={renew}>Pay and renew next 4 weeks</button>}
        <button type="button" className="btn sec" onClick={() => setNote(true)}>Give {PL.NOTICE_DAYS} days notice</button></div>}
      {note && <Confirm title="End this permanent role?" text={`Sessions up to ${PL.NOTICE_DAYS} days from today still happen. Later paid sessions are cancelled and refunded in full.`} confirm="Give notice" danger onConfirm={notice} onClose={() => setNote(false)} />}
      {dec && <Confirm title="Decline the whole plan?" text="The customer is refunded for every session." confirm="Decline" danger onConfirm={() => { A.planDecline(p.id); setDec(false); toast('Plan declined. Customer refunded.'); onDone && onDone(); }} onClose={() => setDec(false)} />}
    </div>
  );
}
