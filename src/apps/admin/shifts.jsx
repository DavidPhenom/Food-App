import React, { useState } from 'react';
import { A } from '../../store';
import { toast } from '../../core/ui';
import * as SH from '../../data/shifts';
import * as DZ from '../../data/dispatchzones';
import * as ZN from '../../data/zones';
import * as FL from '../../data/fleets';
import { useAdmin, Badge, Btn, Card, Kpi, Table, Field, Switch } from './ui';
import { askText } from '../../core/asktext';
import ShiftBoard from './shiftwatch';

const pad2 = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const defSlot = () => { const a = new Date(Date.now() + 2 * 36e5); a.setMinutes(0, 0, 0); if (a.getDate() !== new Date().getDate() || a.getHours() > 19) { const t = new Date(Date.now() + 864e5); return { day: ymd(t), from: '17:00', to: '21:00' }; } const e = Math.min(a.getHours() + 4, 23); return { day: ymd(a), from: pad2(a.getHours()) + ':00', to: pad2(e) + ':00' }; };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const money = v => '₦' + (r => r.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }))(+Number(v || 0).toFixed(2));
const ST = { booked: ['blue', 'Booked'], travel: ['amber', 'Travelling'], active: ['green', 'On shift'], done: ['ok', 'Done'], missed: ['red', 'Missed'], cancelled: ['grey', 'Cancelled'], 'late-cancel': ['red', 'Cancelled late'], released: ['grey', 'Released'] };
const ZNp = s => DZ.zonesOf(s);
/* Everyone, or picked couriers, fleets and places (a place covers everything inside it). */
function AudiencePicker({ value, onChange, disabled, label, extra }) {
  const { s } = useAdmin(), a = SH.audOf(value), Z = DZ.zonesOf(s), people = A.shifts.roster(), fleets = (FL.fleets(s) || []).map(f => f.name);
  const tog = (k, v) => onChange({ ...a, mode: 'selected', [k]: a[k].includes(v) ? a[k].filter(x => x !== v) : [...a[k], v] });
  const grp = (k, title, items, nm) => <div className="col" style={{ gap: 4 }}><b className="xs">{title}</b><div className="row" style={{ gap: 6, flexWrap: 'wrap', maxHeight: 130, overflow: 'auto' }}>{items.length ? items.map(x => { const id = nm ? x.id : x, on = a[k].includes(id); return <label key={id} className="chip" style={{ cursor: disabled ? 'default' : 'pointer', padding: '4px 10px', borderRadius: 14, border: '1px solid var(--line, #d6d3d1)', background: on ? 'var(--info-bg, #dcfce7)' : 'transparent' }}><input type="checkbox" checked={on} disabled={disabled} onChange={() => tog(k, id)} style={{ marginRight: 6 }} aria-label={label + ': ' + (nm ? x.name : x)} />{nm ? x.name : x}</label>; }) : <span className="xs muted">None yet.</span>}</div></div>;
  return (<div className="col" style={{ gap: 8, marginTop: 8 }} data-testid="aud-picker"><div className="row" style={{ gap: 8, alignItems: 'center' }}><b>{label}</b><select className="av-select" style={{ maxWidth: 220 }} value={a.mode} disabled={disabled} onChange={e => onChange({ ...a, mode: e.target.value })} aria-label={label + ' mode'}><option value="all">All couriers</option><option value="selected">Only the ones I pick</option></select></div>
    {extra && <div className="xs muted">{extra}</div>}
    {a.mode === 'selected' && <>{grp('people', 'Specific couriers', people)}{grp('fleets', 'Fleets and groups', fleets)}{grp('places', 'Places (state, district or area)', (Z.places || []).map(p => ({ id: p.id, name: DZ.labelOf(Z, p.id) })), true)}<div className="xs muted">A courier gets it if they match any pick. A place covers everything inside it.</div></>}</div>);
}
export default function Shifts() {
  const { s, can } = useAdmin(), h = s.shifts || { cfg: SH.defCfg(), slots: [], book: [], log: [] }, edit = can('*') || can('orders'), c = SH.cfgOf(h.cfg), now = Date.now();
  const zones = (ZN.zonesOf(s).list || []).filter(z => z.status !== 'paused');
  const [d, setD] = useState({ ...defSlot(), area: '', type: 'any', pay: '', cap: 3, note: '', aud: SH.defAud() }), [cf, setCf] = useState(null), cv = cf || { ...c, remind: Array.isArray(c.remind) ? c.remind.join(', ') : c.remind };
  const [bad, setBad] = useState(null);
  const add = () => {
    const miss = [['Slot day', !d.day, 'Pick the day.'], ['Slot area', !String(d.area).trim(), 'Choose the area the courier works in.'], ['Slot from', !d.from, 'Set the start time.'], ['Slot to', !d.to, 'Set the end time.'], ['Slot guaranteed pay', d.pay === '' || d.pay == null, 'Enter the guaranteed pay for the shift (0 if none).'], ['Slot couriers needed', !(+d.cap >= 1), 'Enter how many couriers you need.']].find(x => x[1]);
    if (miss) { setBad(miss[2]); const el = document.querySelector('[aria-label="' + miss[0] + '"]'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); el.classList.add('fv-missing'); setTimeout(() => el.classList.remove('fv-missing'), 3500); } return; }
    const z = zones.find(x => x.name === d.area); const r = A.shifts.addSlot({ ...d, match: z ? z.areas : undefined }); if (r && r.error) { setBad(r.error); return toast(r.error, 'error'); } setBad(null); toast('Slot added'); setD({ ...d, pay: '', note: '' }); };
  const rows = [...h.slots].sort((a, b) => SH.win(a).start - SH.win(b).start);
  const names = [...new Set(h.book.map(b => b.rider))];
  return (<div className="av-stack">
    <div className={'av-note ' + (c.on ? 'blue' : 'amber')}><b>{c.on ? 'Reserved shifts are on.' : 'Reserved shifts are off.'}</b> A courier who books a slot is locked to it: they cannot go offline, they take only the area and kind of delivery you set, new jobs pause {c.pauseMin} minutes before it starts so they can get there, and they are paid at least the guaranteed amount if they show up.</div>
    <div className="av-kpis"><Kpi icon="clock" label="Open slots" value={h.slots.filter(x => x.open && SH.win(x).start > now).length} /><Kpi icon="bike" label="Couriers on shift now" value={h.book.filter(b => b.status === 'active').length} /><Kpi icon="alert" label="Missed" value={h.book.filter(b => b.status === 'missed').length} /><Kpi icon="wallet" label="Top-ups paid" value={money(h.book.reduce((t, b) => t + (b.topUp || 0), 0))} /></div>
    <ShiftBoard edit={edit} />
    {edit && <Card title="Open a slot" sub="Busy hours you want covered. You decide when it is open to couriers.">
      <div className="av-grid2" data-testid="slot-form">
        <Field label="Day"><input type="date" className="av-input" min={today()} value={d.day} onChange={e => setD({ ...d, day: e.target.value })} aria-label="Slot day" /></Field>
        <Field label="Area"><input className="av-input" list="slot-areas" placeholder="Pick a zone or type an area" value={d.area} onChange={e => setD({ ...d, area: e.target.value })} aria-label="Slot area" /><datalist id="slot-areas">{zones.map(z => <option key={z.id} value={z.name} />)}</datalist></Field>
        <Field label="From"><input type="time" className="av-input" value={d.from} onChange={e => setD({ ...d, from: e.target.value })} aria-label="Slot from" /></Field>
        <Field label="To"><input type="time" className="av-input" value={d.to} onChange={e => setD({ ...d, to: e.target.value })} aria-label="Slot to" /></Field>
        <Field label="Kind of delivery"><select className="av-select" value={d.type} onChange={e => setD({ ...d, type: e.target.value })} aria-label="Slot type">{Object.entries(SH.TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Guaranteed pay for the whole shift (₦)" hint="Topped up if deliveries pay less"><input className="av-input" type="number" min="0" value={d.pay} onChange={e => setD({ ...d, pay: e.target.value })} aria-label="Slot guaranteed pay" /></Field>
        <Field label="Couriers needed"><input className="av-input" type="number" min="1" value={d.cap} onChange={e => setD({ ...d, cap: e.target.value })} aria-label="Slot couriers needed" /></Field>
        <Field label="Note for couriers (optional)"><input className="av-input" value={d.note} onChange={e => setD({ ...d, note: e.target.value })} aria-label="Slot note" /></Field>
      </div>{d.to <= d.from && <div className="xs muted" style={{ marginTop: 6 }}>The end is not after the start. Shifts cannot run past midnight; make two slots.</div>}<AudiencePicker value={d.aud} onChange={a => setD({ ...d, aud: a })} label="Who can book this slot" extra="Slots follow the main audience below. Narrow it further for this slot only." />{bad && <div role="alert" data-testid="slot-problem" className="xs" style={{ color: 'var(--danger)', marginTop: 8 }}>{bad}</div>}<div style={{ marginTop: 10 }}><Btn kind="pri" onClick={add}>Add slot</Btn></div></Card>}
    <Card title="Slots" sub="Who holds each one" pad={false}><Table rows={rows} empty="No slots yet." cols={[
      { k: 'w', h: 'When', r: x => <><b>{x.day}</b><div className="xs muted">{x.from} to {x.to}</div></> }, { k: 'a', h: 'Area and kind', r: x => <>{x.area}<div className="xs muted">{SH.TYPES[x.type]}</div></> },
      { k: 'p', h: 'Guaranteed', right: true, r: x => money(x.pay) }, { k: 'c', h: 'Filled', r: x => (x.cap - SH.seatsLeft(x, h.book)) + ' of ' + x.cap },
      { k: 'b', h: 'Couriers', r: x => h.book.filter(b => b.slot === x.id && ['booked', 'travel', 'active', 'done', 'missed'].includes(b.status)).map(b => <div key={b.id}><Badge kind={ST[b.status][0]}>{ST[b.status][1]}</Badge> {b.name} {edit && ['booked', 'travel', 'active'].includes(b.status) && <button type="button" className="link" onClick={async () => { const w = await askText('Why are you releasing ' + b.name + '?'); if (w) { const r = A.shifts.release(b.id, w); if (r && r.error) toast(r.error, 'error'); else toast('Released'); } }}>Release</button>}</div>) },
      { k: 'o', h: 'Open to couriers', r: x => (edit ? <Switch on={x.open} onChange={v => A.shifts.setOpen(x.id, v)} label={'Open ' + x.id} /> : x.open ? 'Open' : 'Closed') },
      { k: 'x', h: '', r: x => edit && <Btn sm onClick={() => { const r = A.shifts.removeSlot(x.id); if (r && r.error) toast(r.error, 'error'); }}>Remove</Btn> }]} /></Card>
    <Card title="Keeping to the schedule" sub="Of the shifts a courier held that came due. It is also a courier KPI." pad={false}><Table rows={names.map(n => ({ n, ...SH.adherence(h.book, n), name: (h.book.find(b => b.rider === n) || {}).name }))} empty="No shifts have come due yet." cols={[{ k: 'n', h: 'Courier', r: x => <b>{x.name}</b> }, { k: 'k', h: 'On time', right: true, r: x => x.kept }, { k: 'l', h: 'Late', right: true, r: x => x.late }, { k: 'm', h: 'Missed', right: true, r: x => x.missed }, { k: 'c', h: 'Cancelled late', right: true, r: x => x.lateCancel }, { k: 'p', h: 'Kept the schedule', right: true, r: x => (x.pct == null ? 'Not enough yet' : x.pct + '%') }, { k: 't', h: 'Top-ups', right: true, r: x => money(x.topUps) }]} /></Card>
    <Card title="Who gets reserved shifts" sub="The button appears in a courier's app only when this is on and they are in the group you choose." right={edit && cf && <Btn kind="pri" onClick={() => { const r = A.shifts.setCfg(cf); if (r && r.error) return toast(r.error, 'error'); setCf(null); toast('Saved'); }}>Save</Btn>}>
      <AudiencePicker value={cv.aud} disabled={!edit} onChange={a => setCf({ ...cv, aud: a })} label="Audience" />
      <div className="xs muted" style={{ marginTop: 8 }} data-testid="aud-summary">Now: {c.on ? SH.audText(c.aud, ZNp(s)) : 'switched off for everyone'}.</div></Card>
    <Card title="The rules" sub="Starting values are yours to set. None is a legal figure." right={edit && cf && <Btn kind="pri" onClick={() => { const r = A.shifts.setCfg(cf); if (r && r.error) return toast(r.error, 'error'); setCf(null); toast('Saved'); }}>Save</Btn>}>
      <div className="row between" style={{ marginBottom: 10 }}><b>Reserved shifts</b><Switch on={cv.on} onChange={v => { if (!edit) return; const r = A.shifts.setCfg({ ...c, on: v }); if (r && r.error) toast(r.error, 'error'); else { setCf(null); toast(v ? 'Reserved shifts are on for the couriers below.' : 'Reserved shifts are off. Couriers no longer see them.'); } }} label="Reserved shifts" /></div>
      <div className="av-grid2">
        <Field label="Pause new jobs this many minutes before a shift" hint="So the courier can travel to the area"><input className="av-input" type="number" value={cv.pauseMin} disabled={!edit} onChange={e => setCf({ ...cv, pauseMin: e.target.value })} aria-label="Pause minutes" /></Field>
        <Field label="Minutes of grace to check in after the start"><input className="av-input" type="number" value={cv.graceMin} disabled={!edit} onChange={e => setCf({ ...cv, graceMin: e.target.value })} aria-label="Grace minutes" /></Field>
        <Field label="A courier may cancel free up to this many hours before"><input className="av-input" type="number" value={cv.cancelHrs} disabled={!edit} onChange={e => setCf({ ...cv, cancelHrs: e.target.value })} aria-label="Free cancel hours" /></Field>
        <Field label="Most shifts a courier may hold in a day"><input className="av-input" type="number" value={cv.maxPerDay} disabled={!edit} onChange={e => setCf({ ...cv, maxPerDay: e.target.value })} aria-label="Shifts per day" /></Field>
        <Field label="Reminders, minutes before (comma separated)"><input className="av-input" value={cv.remind} disabled={!edit} onChange={e => setCf({ ...cv, remind: e.target.value })} aria-label="Reminder minutes" /></Field></div>
      <div className="av-note" style={{ marginTop: 10 }}>"I am in the area" is the courier's word. The app does not prove where they are. Top-ups are paid into the courier's balance when the shift ends.</div></Card>
    {h.log.length > 0 && <Card title="Activity" pad={false}><Table rows={h.log.slice(0, 15).map((l, i) => ({ ...l, id: i }))} cols={[{ k: 't', h: 'When', r: l => new Date(l.ts).toLocaleString() }, { k: 'x', h: 'What', r: l => l.text }]} /></Card>}
  </div>);
}
