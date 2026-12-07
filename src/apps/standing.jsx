import React, { useMemo } from 'react';
import { useStore, catIdOf } from '../store';
import * as G from '../data/grades';
import * as FL from '../data/fleets';
import { parties } from './admin/data';
import * as B from '../data/bizkpi';
import { kpis as ck } from '../data/courierkpi';
import { naira } from '../core/ui';

const pc = v => (v == null ? 'Not enough data yet' : v + '%'), mn = v => (v == null ? 'Not enough data yet' : v + ' min'), T = B.TARGETS;
/* the provider's own key figures, with the target beside each: the same numbers an admin sees */
export function ownKpis(s, p, now = Date.now()) {
  if (!p) return [];
  const id = String(p.key).split(':').slice(1).join(':');
  if (p.type === 'restaurant') { const k = B.restaurant(s, id, { now, days: 30 }); return [['Orders in 30 days', k.n, ''], ['Orders you accept', pc(k.accept), 'goal ' + T.accept + '%+'], ['Prep time over your promise', mn(k.prepOverrun), 'goal under ' + T.prepOverrun + ' min'], ['Orders you cancel', pc(k.cancel), 'goal under ' + T.cancel + '%'], ['Sales', naira(k.gmv), ''], ['Customers who came back', pc(k.repeat), '']]; }
  if (p.type === 'chef' || p.type === 'caterer') { const k = B.booker(s, p.type, id, { now, days: 90 }); return [['Bookings in 90 days', k.n, ''], ['Completed', pc(k.completed), 'goal ' + T.completed + '%+'], ['Cancelled', pc(k.cancelled), 'goal under ' + T.cancel + '%'], ['Earned', naira(k.revenue), ''], ['Repeat clients', pc(k.repeat), '']]; }
  if (p.type === 'fleet') { const f = FL.fleets(s).find(x => 'fleet:' + x.id === p.key); if (!f) return []; const k = B.fleet(s, f, { now, days: 30 }); return [['Riders working', k.active + ' of ' + k.riders, ''], ['Deliveries in 30 days', k.delivered, ''], ['On time', pc(k.onTime), 'goal ' + T.onTime + '%+'], ['Failed', pc(k.failed), 'goal under ' + T.failed + '%'], ['Stand-ins not on your list', k.standinPct == null ? k.standins + ' used' : k.standinPct + '%', 'goal under ' + T.standin + '%'], ['Paid to riders', naira(k.paid), '']]; }
  if (p.type === 'courier') { const k = ck(s.orders || [], { now, days: 30, courier: p.name }); return [['Deliveries in 30 days', k.delivered, ''], ['Slowest 1 in 10', mn(k.p90), ''], ['On time', pc(k.onTimePct), 'goal ' + T.onTime + '%+'], ['Jobs kept once taken', pc(k.acceptPct), '']]; }
  return [];
}

/* What the provider sees about their own grade and probation: the same numbers an admin sees, with the reasons, so nothing is a surprise. */
export const myProvider = (s, role) => {
  const all = G.providers(s, parties(s), FL.fleets(s));
  if (role === 'courier') return all.find(p => p.type === 'courier' && p.name === s.courier.name);
  if (role === 'restaurant') return all.find(p => p.key === 'rest:' + ((s.rest && s.rest.id) || 'royal'));
  if (role === 'chef') return all.find(p => p.key === 'chef:' + ((s.chefAcct || {}).id || 'amaka'));
  if (role === 'caterer') return all.find(p => p.key === 'cat:' + catIdOf(s));
  if (role === 'fleet') { const f = FL.fleets(s)[0]; return f && all.find(p => p.key === 'fleet:' + f.id); }
  return null;
};
export default function StandingCard({ role, pick }) {
  const s = useStore(), me = useMemo(() => { try { return pick ? pick(s) : myProvider(s, role); } catch (e) { return null; } }, [s, role]), st = useMemo(() => { try { return me ? G.standing(s, me) : null; } catch (e) { return null; } }, [s, me]), kp = useMemo(() => { try { return ownKpis(s, me); } catch (e) { return []; } }, [s, me]);
  if (!st) return null;
  const tone = st.prob ? 'var(--danger, #c62828)' : 'var(--line, #e5e7eb)';
  return (<div className="card col" data-testid="standing-card" style={{ padding: 14, gap: 8, boxShadow: st.prob ? 'inset 0 0 0 2px ' + tone : undefined }}>
    <div className="row between" style={{ alignItems: 'center' }}><b>Your standing</b>{st.points == null ? <span className="pill">Not graded yet</span> : <span className="pill" style={{ fontWeight: 800 }}>{st.points} points · {st.tier[0]}</span>}</div>
    {st.prob && <div role="status" style={{ fontSize: 13 }}><b>You are on probation</b> until {new Date(st.prob.review).toLocaleDateString('en-NG')}. You can keep working. {st.prob.reason}{st.prob.conditions.length > 0 && <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{st.prob.conditions.map((c, i) => <li key={i}>{c}</li>)}</ul>}</div>}
    {st.points == null ? <div className="sub" style={{ fontSize: 12 }}>{st.why}</div> : <div className="col" style={{ gap: 4 }}>{st.parts.filter(p => p.v != null).map(p => <div key={p.k} className="row between" style={{ fontSize: 12 }}><span>{p.label}</span><b>{p.v}/100</b></div>)}</div>}
    {st.cuts.length > 0 && <div className="sub" style={{ fontSize: 12 }}>Points taken off: {st.cuts.map(c => c.label + ' (−' + c.pts + ')').join('; ')}.</div>}
    {st.strikes.length > 0 && <div className="sub" style={{ fontSize: 12 }}>{st.strikes.map(x => x.reason).join(' · ')}</div>}
    {kp.length > 0 && <div className="col" style={{ gap: 3, borderTop: '1px solid var(--line, #e5e7eb)', paddingTop: 8 }} data-testid="own-kpis"><b style={{ fontSize: 12 }}>Your key figures</b>{kp.map(([l, v, g]) => <div key={l} className="row between" style={{ fontSize: 12, gap: 8 }}><span>{l}{g ? <span className="sub"> · {g}</span> : null}</span><b>{v}</b></div>)}</div>}
    <div className="sub" style={{ fontSize: 11 }}>Worked out from your orders, ratings, disputes and documents. Under {3} jobs a measure is left out.</div>
  </div>);
}
