import React, { useEffect } from 'react';
import { useStore, A } from '../store';
import { Page, Empty, Banner, toast, useNav } from '../core/ui';
import { useNow } from '../core/now';
import * as SH from '../data/shifts';
import * as DZ from '../data/dispatchzones';
import * as TK from '../data/shifttrack';

const money = v => '₦' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(v || 0).toFixed(2));
const LBL = { booked: 'Booked', travel: 'Head to the area', active: 'On shift', done: 'Finished', missed: 'Missed', cancelled: 'Cancelled', 'late-cancel': 'Cancelled late', released: 'Released by FoodVerse' };
const when = sl => { const w = SH.win(sl); return new Date(w.start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + sl.from + ' to ' + sl.to; };

/* Shown on the courier's home: what is locked now, or the next shift. */
export function ShiftBanner() {
  useNow(); const s = useStore(), nav = useNav(), l = A.shifts.lock(), next = A.shifts.mine().find(b => b.status === 'booked' && SH.win(b.slot).start > Date.now());
  const on = A.shifts.enabled(), open = (s.shifts && s.shifts.slots || []).some(x => x.open && SH.win(x).start > Date.now() && SH.eligible(x.aud, A.shifts.who(), DZ.zonesOf(s)));
  if (!on) return null;
  const c = SH.cfgOf(s.shifts && s.shifts.cfg);
  return (<button type="button" className="card col" data-testid="shift-banner" style={{ padding: 14, gap: 4, textAlign: 'left', boxShadow: l ? 'inset 0 0 0 2px var(--brand2)' : undefined }} onClick={() => nav.go('kshifts')}>
    {l ? <><b>{l.phase === 'travel' ? 'New jobs paused: go to ' + l.sl.area : 'On a reserved shift in ' + l.sl.area}</b><div className="xs muted">{l.phase === 'travel' ? 'Your shift starts at ' + l.sl.from + '. Tap to check in when you arrive.' : 'Until ' + l.sl.to + '. You cannot go offline, and you take ' + SH.TYPES[l.sl.type].toLowerCase() + ' in this area.'}</div></>
      : next ? <><b>Next shift: {next.slot.area}</b><div className="xs muted">{when(next.slot)}. New jobs pause {c.pauseMin} minutes before.</div></>
        : <><b>Busy-hour shifts</b><div className="xs muted">{open ? 'Slots are open. Book one and be paid a guaranteed amount.' : 'No slots are open right now. Tap to see when FoodVerse opens more.'}</div></>}
  </button>);
}

export function ShiftsScreen() {
  useNow(); const s = useStore(), Z = DZ.zonesOf(s), h = s.shifts || { slots: [], book: [], cfg: SH.defCfg() }, c = SH.cfgOf(h.cfg), mine = A.shifts.mine(), ad = A.shifts.adherence(), now = Date.now(), l = A.shifts.lock();
  const go = r => { if (r && r.error) toast(r.error, 'error'); return !(r && r.error); };
  if (!A.shifts.enabled()) return (<Page title="Busy-hour shifts" back><div className="pad"><Empty icon="clock" title="Not available to you" text="FoodVerse has not turned reserved shifts on for your account. If you want them, ask FoodVerse support." /></div></Page>);
  const openSlots = h.slots.filter(x => x.open && SH.win(x).start > now && SH.eligible(x.aud, A.shifts.who(), Z)).sort((a, b) => SH.win(a).start - SH.win(b).start);
  return (<Page title="Busy-hour shifts" back><div className="pad col" style={{ gap: 14 }} data-testid="shifts-screen">
    <Banner kind="info" icon="clock">Book a slot and the time is yours: you are paid at least the guaranteed amount, but you must stay online and take only that area and kind of delivery. New jobs pause {c.pauseMin} minutes before so you can get there.</Banner>
    {ad.pct != null && <div className="card" style={{ padding: 14 }}><b>Keeping to your shifts: {ad.pct}%</b><div className="xs muted">{ad.kept} on time, {ad.late} late, {ad.missed} missed, {ad.lateCancel} cancelled late. FoodVerse counts this in your reliability.</div></div>}
    <div className="card col" style={{ padding: 14, gap: 8 }}><b>My shifts</b>
      {!mine.length && <div className="xs muted">You have no shifts yet.</div>}
      {mine.slice(-8).reverse().map(b => { const live = ['booked', 'travel', 'active'].includes(b.status), ph = SH.phase(b.slot, now, c);
        return (<div key={b.id} className="col" data-testid="my-shift" style={{ gap: 4, borderTop: '1px solid var(--line, #e5e7eb)', paddingTop: 8 }}><div className="row" style={{ gap: 8 }}><div className="grow"><b>{b.slot.area}</b><div className="xs muted">{when(b.slot)} · {SH.TYPES[b.slot.type]}</div></div><span className="xs">{LBL[b.status]}</span></div>
          <div className="xs muted">Guaranteed {money(b.slot.pay)}{b.status === 'done' ? '. You earned ' + money(b.earned) + (b.topUp ? ' and FoodVerse added ' + money(b.topUp) : '') : ''}{b.slot.note ? ' · ' + b.slot.note : ''}</div>
          {live && <div className="row" style={{ gap: 8 }}>
            {['booked', 'travel'].includes(b.status) && ph !== 'upcoming' && !b.arrivedAt && <button type="button" className="btn pri" onClick={() => go(A.shifts.arrive(b.id)) && toast('Checked in')}>I am in the area</button>}
            {b.arrivedAt && b.status !== 'active' && <span className="xs">Checked in. Waiting for the start.</span>}
            {b.status === 'booked' && ph === 'upcoming' && <button type="button" className="btn" onClick={() => { const r = A.shifts.cancel(b.id); if (go(r)) toast(r.late ? 'Cancelled. It was late, so it counts against you.' : 'Cancelled'); }}>Cancel{Date.now() > SH.win(b.slot).start - c.cancelHrs * 36e5 ? ' (counts against you)' : ''}</button>}
          </div>}</div>); })}</div>
    <div className="card col" style={{ padding: 14, gap: 8 }}><b>Open slots</b>
      {!openSlots.length && <Empty icon="clock" title="No open slots" text="FoodVerse opens slots when it expects a rush. They appear here." />}
      {openSlots.map(x => { const bad = SH.canBook(x, h.slots, h.book, 'me', now, h.cfg), held = h.book.some(b => b.slot === x.id && b.rider === 'me' && ['booked', 'travel', 'active'].includes(b.status));
        return (<div key={x.id} className="col" data-testid="open-slot" style={{ gap: 4, borderTop: '1px solid var(--line, #e5e7eb)', paddingTop: 8 }}><div className="row" style={{ gap: 8 }}><div className="grow"><b>{x.area}</b><div className="xs muted">{when(x)} · {SH.TYPES[x.type]}</div></div><b>{money(x.pay)}</b></div>
          <div className="xs muted">{SH.seatsLeft(x, h.book)} of {x.cap} places left{x.note ? ' · ' + x.note : ''}</div>
          <button type="button" className="btn pri" disabled={!!bad || held} title={bad || ''} onClick={() => go(A.shifts.book(x.id)) && toast('Shift booked')}>{held ? 'You hold this' : bad ? bad : 'Book this shift'}</button></div>); })}</div>
    <TrackCard />
    {l && <div className="xs muted">You are on a locked shift now. Going offline is blocked until {l.sl.to}.</div>}
  </div></Page>);
}

/* While a reserved shift runs (and during the travel time before it), the phone sends its position every few seconds. Nothing is sent outside a shift. */
export function ShiftWatch() {
  useNow(); const lk = A.shifts.lock(), bid = lk && lk.b.id, every = Math.max(10, A.track.cfg().pingSec) * 1000, on = A.track.cfg().on;
  useEffect(() => {
    if (!bid || !on) return undefined;
    if (typeof navigator === 'undefined' || !navigator.geolocation) { A.track.denied('unsupported'); return undefined; }
    const ask = () => navigator.geolocation.getCurrentPosition(p => A.track.point({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), e => { if (e && e.code === 1) A.track.denied('blocked'); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    ask(); const t = setInterval(ask, every); return () => clearInterval(t);
  }, [bid, every, on]);
  return null;
}
const AGO = ts => { const m = TK.mins(Date.now() - ts); return m < 1 ? 'just now' : m + ' min ago'; };
/* What FoodVerse sees during the shift, shown to the courier so nothing is hidden. */
export function TrackCard() {
  useNow(); useStore(); const lk = A.shifts.lock(); if (!lk || !A.track.cfg().on) return null;
  const t = A.track.of(lk.b.id), code = A.track.status(lk.b.id) || 'ok', r = TK.REASONS[code], m = TK.MESSAGES[code];
  return (<div className="card col" data-testid="track-card" style={{ padding: 14, gap: 6 }}>
    <div className="row" style={{ gap: 8 }}><b className="grow">Your shift is being watched</b><span className="xs" data-testid="track-status" style={{ fontWeight: 700 }}>{r.label}</span></div>
    <div className="xs muted">During this shift (and the travel time before it) FoodVerse sees your position, how far you have moved and your speed, so it can help if something goes wrong and see that the shift is being worked. Nothing is watched outside a shift.</div>
    <div className="xs">Last seen: <b>{t.last ? AGO(t.last.ts) : 'not yet'}</b> · Distance: <b>{(t.dist / 1000).toFixed(1)} km</b> · Top speed: <b>{Math.round(t.maxKmh || 0)} km/h</b></div>
    {code !== 'ok' && <div className="xs" role="status"><b>{m.title}.</b> {m.body}</div>}
  </div>);
}
