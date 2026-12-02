import React, { useMemo, useState } from 'react';
import { useStore, A } from '../store';
import * as PL from '../engine/plan';
import { Banner, Ic, toast, naira } from '../core/ui';
import { isoDay, fmtDate } from '../core/format';
import { MealPlanner } from './mealplan';
import { SpecEditor } from './planspec';
import { chefOf } from '../store/selectors';
import { DayAddress } from './dayaddr';
import { dayDrop } from '../store/dayaddr';

const same = (x, y) => (Array.isArray(x) || Array.isArray(y) ? JSON.stringify([...(x || [])].sort()) === JSON.stringify([...(y || [])].sort()) : x === y);

/* Customer: change a plan that is already booked. Days at least PL.CHANGE_NOTICE_H hours away can change meal, time or size
   (or be skipped) and take the new price; later phases that are not booked yet can change freely, and the customer can add phases.
   Nothing happens until "Apply changes"; the price difference is shown first. */
export function PlanEditor({ p, onClose }) {
  const s = useStore(), chef = chefOf(s, p.chefId), base = p.base, on = base.mode === 'online';
  const live = useMemo(() => PL.sessionsOf(s, p).filter(b => !['declined', 'cancelled', 'expired'].includes(b.status)), [s, p]);
  const [pend, setPend] = useState({}), [skips, setSkips] = useState({}), [phases, setPhases] = useState(p.phases || null), [schedPer, setSchedPer] = useState({}), [week, setWeek] = useState(p.week || {}), [open, setOpen] = useState(null), [busy, setBusy] = useState(false);
  const bookedDates = new Set(live.map(b => b.date)), byDate = Object.fromEntries(live.map(b => [b.date, b]));
  const sched = (phases || []).filter(x => x.state !== 'booked'), schedDates = sched.flatMap(x => PL.specDates(x)).filter(d => !bookedDates.has(d));
  const dates = [...new Set([...live.map(b => b.date), ...schedDates])].sort();
  const fresh = { ...p, phases, per: { ...p.per, ...schedPer }, week, addrFix: d => { const x = dayDrop(s, chef, base, d); return Number.isFinite(x.logisticsFixed) ? x.logisticsFixed : null; } };
  const eff = d => { const b = byDate[d]; return b ? PL.applyPatch(chef, b, pend[d] || {}) : null; };
  const clean = (cur, orig, patch) => { const o = { ...cur }; Object.entries(patch).forEach(([k, v]) => { const ok = k === 'dishes' ? orig.menu.dishes : k === 'qty' ? (orig.menu.qty || null) : orig[k]; if (v == null || (k === 'qty' ? JSON.stringify(v) === JSON.stringify(ok) : same(v, ok))) delete o[k]; else o[k] = v; }); return o; };
  const setDay = (d, patch) => {
    const b = byDate[d];
    if (b) setPend(m => { const { addressId, ...rest } = patch, o = clean(m[d] || {}, b, rest), n = { ...m };
      if ('addressId' in patch) { if (addressId && addressId !== b.addressId) { const q = dayDrop(s, chef, { mode: 'online', addressId: '__none' }, { time: o.time || b.time, portions: o.portions || b.portions, addressId }); o.addressId = addressId; o.fixed = q.logisticsFixed; } else { delete o.addressId; delete o.fixed; } }
      if (Object.keys(o).length) n[d] = o; else delete n[d]; return n; });
    else setSchedPer(m => { const inh = PL.dayDraft(base, { ...fresh, per: { ...fresh.per, [d]: undefined } }, d), o = clean(m[d] || p.per[d] || {}, inh, patch), n = { ...m }; n[d] = o; return n; });
  };
  const adapter = {
    dates,
    draft: d => { const e = eff(d); return e ? e.y : PL.dayDraft(base, fresh, d); },
    set: setDay,
    many: (ds, v) => { ds.forEach(d => setDay(d, v)); if (p.kind === 'ongoing') { const w = { ...week }; ds.forEach(d => { const dow = new Date(d + 'T12:00:00').getDay(), o = {}; ['time', 'portions', 'guests', 'hours', 'dishes', 'qty'].forEach(k => { if (v[k] != null && JSON.stringify(v[k]) !== JSON.stringify(k === 'dishes' ? base.menu.dishes : k === 'qty' ? (base.menu.qty || null) : base[k])) o[k] = v[k]; }); if (Object.keys(o).length) w[dow] = o; }); setWeek(w); } },
    reset: d => { setPend(m => { const n = { ...m }; delete n[d]; return n; }); setSkips(m => { const n = { ...m }; delete n[d]; return n; }); setSchedPer(m => ({ ...m, [d]: {} })); },
    lock: d => (byDate[d] ? PL.changeLock(byDate[d]) : null),
    price: d => (skips[d] ? { total: 0, dishExtra: 0 } : eff(d) ? eff(d).y.price : PL.dayPrice(chef, base, fresh, d)),
    phase: d => (phases ? phases.findIndex(x => PL.specDates(x).includes(d)) : -1),
    skip: d => byDate[d] && setSkips(m => { const n = { ...m }; if (n[d]) delete n[d]; else n[d] = 1; return n; }),
    skipped: d => !!skips[d],
    addressField: on && s.user.addresses.length > 1 ? (d, locked) => <DayAddress chef={chef} h={{ ...base, mode: 'online' }} d={adapter.draft(d)} value={adapter.draft(d).addressId} base={byDate[d] ? byDate[d].addressId || (s.user.addresses[0] || {}).id : base.addressId} disabled={locked || !!skips[d]} onChange={v => adapter.set(d, { addressId: v || (byDate[d] ? byDate[d].addressId : null) })} /> : null,
    toggle: null,
  };
  const strip = ({ addressId, fixed, ...rest }) => rest, hasKeys = o => Object.keys(o).length > 0;
  const edits = [...Object.entries(pend).filter(([d]) => !skips[d] && hasKeys(strip(pend[d]))).map(([d, patch]) => ({ id: byDate[d].id, patch: strip(patch) })), ...Object.keys(skips).map(d => ({ id: byDate[d].id, patch: { skip: true } }))];
  const moves = Object.entries(pend).filter(([d, pt]) => !skips[d] && pt.addressId).map(([d, pt]) => { const b = byDate[d], addr = s.user.addresses.find(a => a.id === pt.addressId), q = addr ? A.rateCard.dropQuote(b.id, addr) : null; return { b, addr, q }; }).filter(m => m.addr && m.q && !m.q.error);
  const addrDelta = moves.reduce((t, m) => t + m.q.delta, 0);
  const dishDelta = edits.reduce((t, e) => { const b = live.find(x => x.id === e.id); return t + (e.patch.skip ? -b.escrow.held : PL.applyPatch(chef, b, e.patch).delta); }, 0), delta = dishDelta + addrDelta;
  const schedChanged = JSON.stringify(phases) !== JSON.stringify(p.phases || null) || Object.keys(schedPer).length > 0 || JSON.stringify(week) !== JSON.stringify(p.week || {});
  const dirty = edits.length > 0 || moves.length > 0 || schedChanged, locked = live.filter(b => PL.changeLock(b)).length;
  const apply = async () => {
    setBusy(true);
    { const wb = (s.wallet && s.wallet.balance) || 0; if (delta > 0 && wb < delta) { setBusy(false); const sh = Math.round((delta - wb) * 100) / 100; return toast(`These changes cost ${naira(delta)} more and your wallet has ${naira(wb)}. Add at least ${naira(sh)} to your wallet, then try again.`, 'error'); } }
    if (edits.length) { const r = await A.planChange(p.id, edits); if (r.error) { setBusy(false); return toast(r.error, 'error'); } if (r.pending) { setBusy(false); return toast(r.pending, 'error'); } }
    for (const m of moves) { const r = await A.changeDrop(m.b.id, m.addr); if (r && r.error) { setBusy(false); return toast(m.b.date + ': ' + r.error, 'error'); } }
    if (schedChanged) { const per = { ...schedPer }; const r = A.planScheduled(p.id, { phases: phases || undefined, per, week }); if (r.error) { setBusy(false); return toast(r.error, 'error'); } }
    setBusy(false); toast(edits.length || moves.length ? (delta > 0 ? `Plan changed. ${naira(delta)} more was taken from your wallet and is held by FoodVerse.` : delta < 0 ? `Plan changed. ${naira(-delta)} went back to your wallet.` : 'Plan changed. The price stays the same.') : 'Plan saved'); onClose();
  };
  const upd = (id, v) => setPhases(l => l.map(x => (x.id === id ? v : x))), min = isoDay();
  return (
    <div className="col" style={{ gap: 12 }} data-testid="plan-editor">
      <div className="row between"><b>Change this plan</b><button type="button" className="link" onClick={onClose}>Close</button></div>
      <div className="xs muted" style={{ lineHeight: 1.45 }}>You can change a booked day until {PL.CHANGE_NOTICE_H} hours before it. A changed day takes its new price; the difference is held or refunded by FoodVerse. {locked ? `${locked} day${locked === 1 ? ' is' : 's are'} locked (inside the ${PL.CHANGE_NOTICE_H} hour notice or already under way).` : ''}</div>
      {phases && <div className="col" style={{ gap: 8 }}>
        <b className="sm">Phases</b>
        {phases.map((ph, i) => { const n = PL.specDates(ph).length, est = PL.sumOf(PL.ledger(chef, base, fresh, PL.specDates(ph), {})), isBooked = ph.state === 'booked';
          return <div key={ph.id} className="card col" style={{ padding: 12, gap: 8, minWidth: 0 }} data-testid={'phase-card-' + i}>
            <div className="row between" style={{ gap: 8 }}><b className="sm">{ph.label || 'Phase ' + (i + 1)}</b><span className="xs" style={{ color: isBooked ? 'var(--ok)' : 'var(--spice)' }}>{isBooked ? 'Booked' : 'Not booked yet'}</span></div>
            <div className="xs muted">{n} session{n === 1 ? '' : 's'}{n ? ` · ${fmtDate(PL.specDates(ph)[0])}${n > 1 ? ' to ' + fmtDate(PL.specDates(ph)[n - 1]) : ''}` : ''} · about {naira(est)}</div>
            {!isBooked && <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn sec" style={{ width: 'auto' }} onClick={() => setOpen(open === ph.id ? null : ph.id)}>{open === ph.id ? 'Hide dates' : 'Change dates'}</button>
              <button type="button" className="btn" style={{ width: 'auto' }} disabled={schedChanged || busy} onClick={() => { const r = A.planPhaseBook(p.id, ph.id); if (r.error) toast(r.error, 'error'); else toast(`Phase booked: ${r.n} sessions, ${naira(r.total)} held by FoodVerse`); }} data-testid={'book-phase-' + i}>Book and pay this phase</button>
              {phases.length > 1 && <button type="button" className="link" onClick={() => setPhases(l => l.filter(x => x.id !== ph.id))}>Remove</button>}
            </div>}
            {!isBooked && open === ph.id && <SpecEditor spec={ph} chef={chef} min={min} tag={ph.label} kinds={[['range', 'Duration'], ['custom', 'Custom dates']]} onChange={v => upd(ph.id, v)} />}
          </div>; })}
        {phases.length < PL.MAX_PHASES && <button type="button" className="btn sec" style={{ width: '100%' }} onClick={() => setPhases(l => [...l, PL.newPhase({ phases: l })])} data-testid="edit-add-phase"><Ic n="plus" s={17} />Add a phase</button>}
        {schedChanged && <div className="xs muted">Save your changes before booking a phase.</div>}
      </div>}
      <MealPlanner chef={chef} h={base} a={adapter} pool={[...new Set([...chef.specialties, ...base.menu.dishes])]} canAdd={false}
        intro="Tap a day to change what is cooked, the time or the size, or to skip it."
        summary={<>
          <div className="row between"><span className="muted">{delta > 0 ? 'You pay now' : delta < 0 ? 'Refunded to you' : 'Price change'}</span><b className="num" style={{ color: delta > 0 ? 'var(--spice)' : delta < 0 ? 'var(--ok)' : undefined }}>{delta === 0 ? 'None' : naira(Math.abs(delta))}</b></div>
          {(edits.length > 0 || moves.length > 0) && <div className="xs muted">{new Set([...edits.map(e => e.id), ...moves.map(m => m.b.id)]).size} booked day{new Set([...edits.map(e => e.id), ...moves.map(m => m.b.id)]).size === 1 ? '' : 's'} changed{moves.length ? `, ${moves.length} with a new delivery address` : ''}.</div>}
        </>} />
      {dirty && <div className="row" style={{ gap: 8 }}><button type="button" className="btn" disabled={busy} onClick={apply} data-testid="apply-changes"><Ic n="check" s={18} />Apply changes</button><button type="button" className="btn sec" onClick={onClose}>Discard</button></div>}
    </div>
  );
}
