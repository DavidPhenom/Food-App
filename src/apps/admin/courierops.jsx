import React, { useState } from 'react';
import { useAdmin, Badge, Card, Kpi, Table, Seg } from './ui';
import * as K from '../../data/courierkpi';
import * as SH from '../../data/shifts';
import * as FL from '../../data/fleets';
import { sumEarn, PART_LABEL } from '../../data/courierpay';
import { naira as fmt, toast } from '../../core/ui';
import { A } from '../../store';
import { Btn } from './ui';
import * as AD from '../../data/courieradapter';
import * as Zn from '../../data/dispatchzones';
import { restOf } from '../../store';

const m = v => (v == null ? 'Not enough deliveries' : v);
const live = ['delivered', 'cancelled', 'failed', 'declined', 'rejected'];
export default function CourierOps() {
  const { s } = useAdmin(), Z = Zn.zonesOf(s), [lvl, setLvl] = useState('auto'), [days, setDays] = useState('7'), [tgt, setTgt] = useState(K.DEF_TARGET.pickupToDoor);
  const now = Date.now(), d = Number(days), target = { ...K.DEF_TARGET, pickupToDoor: tgt };
  const all = s.orders || [], k = K.kpis(all, { now, days: d, target }), ut = K.utilisation(all, s.courier.shifts, { now, days: d }), ret = K.retention(all, now);
  const sa = SH.adherence((s.shifts || {}).book || []);
  const names = [...new Set(all.filter(o => o.courier && o.courier.name).map(o => o.courier.name))];
  const fleetRiders = FL.fleets(s).flatMap(f => (f.riders || []).map(r => ({ ...r, fleetName: f.name })));
  const rows = names.map(n => {
    const mine = all.filter(o => o.courier && o.courier.name === n), c = mine.find(o => o.courier.fleet), fr = fleetRiders.find(r => r.name === n);
    const kp = K.kpis(all, { now, days: d, target, courier: n }), av = K.availability(all, n, fr && fr.status), e = sumEarn(mine.filter(o => o.status === 'delivered' && o.earn).map(o => o.earn));
    return { name: n, fleet: c ? c.courier.fleet : (fr && fr.fleetName) || 'Independent', rid: (c && c.courier.riderId) || (fr && fr.id) || '', kp, av, e, busy: mine.filter(o => !live.includes(o.status)).length, suspended: !!fr && fr.status !== 'active' };
  });
  const waiting = all.filter(o => ['prep', 'ready'].includes(o.status) && !o.courier && o.kind !== 'chef' && o.mode !== 'pickup' && o.mode !== 'dinein');
  const pool = rows.filter(r => !r.suspended).map(r => ({ name: r.name, km: null, busy: r.busy, kpi: r.kp, vehicle: '', suspended: false }));
  return (<>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}><Seg value={days} onChange={setDays} items={[['7', 'Last 7 days'], ['30', 'Last 30 days']]} /><div className="grow" /><label className="av-field" style={{ margin: 0 }}><span>On-time means pickup to door within (minutes)</span><input className="av-input" type="number" min="5" max="120" value={tgt} onChange={e => setTgt(Math.max(5, Number(e.target.value) || K.DEF_TARGET.pickupToDoor))} aria-label="On-time minutes" /></label></div>
    <div className="av-kpis">
      <Kpi icon="clock" label="Slowest 1 in 10 deliveries (P90)" value={k.p90 == null ? '—' : k.p90 + ' min'} sub={k.p90 == null ? 'Needs ' + K.MIN_JOBS + ' deliveries' : 'Average ' + k.avgDoor + ' min'} />
      <Kpi icon="check" label="On time" value={k.onTimePct == null ? '—' : k.onTimePct + '%'} sub={'within ' + tgt + ' min'} />
      <Kpi icon="alert" label="Failed or handed back" value={k.failPct == null ? '—' : k.failPct + '%'} tone={k.failPct > 10 ? 'red' : ''} sub={k.failed + ' failed, ' + k.released + ' released'} />
      <Kpi icon="bike" label="Jobs kept once taken" value={k.acceptPct == null ? '—' : k.acceptPct + '%'} />
      <Kpi icon="clock" label="Keeps reserved shifts" value={sa.pct == null ? '—' : sa.pct + '%'} tone={sa.pct != null && sa.pct < 70 ? 'red' : ''} sub={sa.due ? sa.kept + ' on time, ' + sa.missed + ' missed of ' + sa.due : 'No shifts due yet'} />
      <Kpi icon="bolt" label="Time to assign a rider" value={k.avgAssign == null ? '—' : k.avgAssign + ' min'} sub={'goal under ' + K.DEF_TARGET.assignWithin} />
      <Kpi icon="utensils" label="Rider waits at the kitchen" value={k.avgWait == null ? '—' : k.avgWait + ' min'} sub="after the food is ready" />
      <Kpi icon="wallet" label="Cost per delivery" value={k.costPer == null ? '—' : fmt(k.costPer)} sub="rider pay, tip and bonus" />
      <Kpi icon="users" label="Riders back from last week" value={ret.pct == null ? '—' : ret.pct + '%'} sub={ret.prev + ' last week'} />
    </div>
    <div className="av-note">Averages hide late deliveries, so the main figure is the P90: nine in ten deliveries finish within it. A figure with fewer than {K.MIN_JOBS} deliveries shows a dash rather than a guess. Deliveries per hour on shift: {ut.perHour == null ? 'not recorded yet' : ut.perHour} ({ut.drops} deliveries).</div>
    <Card title="Ready orders waiting for a rider" sub="Riders are grouped by place, smallest first. Ranked by who is likely to finish the whole order best. A person decides." right={<select className="av-select" value={lvl} onChange={e => setLvl(e.target.value)} aria-label="Offer within"><option value="auto">Automatic: smallest place that has a rider</option>{Zn.choices(Z).map(c => <option key={c.k} value={c.k}>{c.label}</option>)}</select>} pad={false}>
      <Table rows={waiting} empty="No order is waiting for a rider." cols={[{ k: 'o', h: 'Order', r: o => <b className="mono">{String(o.id).startsWith('#') ? o.id : '#' + o.id}</b> }, { k: 's', h: 'Kitchen', r: o => <><Badge kind={o.status === 'ready' ? 'green' : 'amber'}>{o.status === 'ready' ? 'Ready' : 'Cooking'}</Badge><div className="sub">{AD.LABEL[AD.statusOf(o)]}</div></> }, { k: 'r', h: 'Suggested riders', r: o => { const pick = Zn.restPlace(Z, restOf(s, o.rest)), k = lvl === 'auto' ? Zn.autoLevel(Z, pick, pool) : Number(lvl), el = Zn.eligible(Z, pick, pool, k), rk = K.rank(o, el).slice(0, 3), ch = Zn.choices(Z).find(c => c.k === k); return <><div className="sub" style={{ marginBottom: 4 }}>Pickup: <b>{pick ? Zn.labelOf(Z, pick) : 'no place set'}</b> · looking at: <b>{ch ? ch.label : 'Anywhere'}</b>{lvl === 'auto' && k < Z.levels.length ? ' (widened because nobody is free closer)' : ''}</div>{rk.length ? rk.map(x => <div key={x.name} className="row" style={{ gap: 8, alignItems: 'center' }}><span className="sub"><b>{x.name}</b> · score {x.score} · {x.where}</span><Btn sm onClick={() => A.adm.assignRider(o.id, x.name).then(r => (r && r.error ? toast(r.error, 'error') : toast('Assigned to ' + x.name + '. They are told.')))}>Assign</Btn></div>) : <span className="sub">Nobody at this level. Choose a wider one above.</span>}</>; } }]} />
    </Card>
    <Card title="If nobody takes a job" sub="The order every job follows"><ol className="sub" style={{ paddingLeft: 18, margin: 0 }}>{K.LADDER.map(x => <li key={x}>{x}</li>)}</ol></Card>
    <Card title="Riders" sub="Fleet riders show the company and the rider ID; earnings are split so nothing is hidden" pad={false}>
      <Table rows={rows} empty="No delivery has been made yet." cols={[{ k: 'n', h: 'Rider', r: r => <><b>{r.name}</b><div className="sub">{r.fleet}{r.rid ? ' · ' + r.rid : ''}</div></> }, { k: 'a', h: 'Now', r: r => <Badge kind={r.av[1] === 'ok' ? 'green' : r.av[1] === 'bad' ? 'red' : r.av[1] === 'warn' ? 'amber' : 'grey'}>{r.av[0]}</Badge> }, { k: 'd', h: 'Deliveries', r: r => r.kp.delivered }, { k: 'p', h: 'P90', r: r => (r.kp.p90 == null ? '—' : r.kp.p90 + ' min') }, { k: 'f', h: 'Failed', r: r => (r.kp.failPct == null ? '—' : r.kp.failPct + '%') }, { k: 'e', h: 'Earned', r: r => <><b>{fmt(r.e.total)}</b><div className="sub">Pay {fmt(r.e.pay)} · Tips {fmt(r.e.tip)} · Bonus {fmt(r.e.bonus)}</div></> }]} />
    </Card>
    <Card title="Food handling standard for riders" sub="Checked at onboarding and shown to riders"><ul className="sub" style={{ paddingLeft: 18, margin: 0 }}><li>Insulated, clean bag; hot and cold food kept apart</li><li>Bag cleaned regularly and checked on a schedule</li><li>Orders sealed at the restaurant; do not open them</li><li>Hands washed or sanitised before pickup; no food or drink from the order</li></ul><div className="sub" style={{ marginTop: 6 }}>Part names in pay: {Object.values(PART_LABEL).join(', ')}.</div></Card>
  </>);
}
