import React, { useMemo, useState } from 'react';
import { Card, Seg, Badge } from './ui';
import * as D from './data';
import { naira, pl } from '../../core/format';

const money = v => (Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2) + 'm' : Math.abs(v) >= 1e3 ? Math.round(v / 1e3) + 'k' : String(Math.round(v)));

/* Waterfall: the reconciliation bridge from money in to money still held, with any gap shown as "unexplained". */
export function Waterfall({ s }) {
  const tx = useMemo(() => D.transactions(s), [s]), rec = D.reconcile(s, tx);
  const sum = k => tx.filter(t => t.kind === k).reduce((a, t) => a + t.amount, 0);
  const steps = [{ l: 'Paid in', v: rec.inflow, t: 'total' }, { l: 'Refunds', v: -sum('refund'), t: 'neg' }, { l: 'Platform fees', v: -sum('fee'), t: 'neg' }, { l: 'Paid to providers', v: -tx.filter(t => t.kind === 'release').reduce((a, t) => a + t.amount, 0), t: 'neg' }, { l: 'Unexplained', v: -rec.diff, t: Math.abs(rec.diff) > 1 ? 'bad' : 'neg' }, { l: 'Held in escrow', v: rec.held, t: 'total' }];
  let run = 0; const bars = steps.map(x => { const from = x.t === 'total' ? 0 : run; const to = x.t === 'total' ? x.v : run + x.v; if (x.l === 'Paid in') run = x.v; else if (x.t !== 'total') run = to; return { ...x, from, to }; });
  const max = Math.max(...bars.map(b => Math.max(b.from, b.to)), 1), H = 150, y = v => H - v / max * H, W = 90;
  return (<div><svg viewBox={`0 -12 ${bars.length * W} ${H + 52}`} style={{ width: '100%', maxHeight: 250 }} role="img" aria-label="Waterfall: money in to money held">
    {bars.map((b, i) => { const top = Math.min(b.from, b.to), bot = Math.max(b.from, b.to), fill = b.t === 'total' ? 'var(--brand2)' : b.t === 'bad' ? 'var(--danger)' : 'var(--amber, #d9a400)'; return <g key={i}><rect x={i * W + 12} y={y(bot)} width={W - 24} height={Math.max(2, y(top) - y(bot))} rx="5" fill={fill} /><text x={i * W + W / 2} y={y(bot) - 5} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--ink2)">{b.t === 'total' ? money(b.v) : (b.v < 0 ? '−' : '+') + money(b.v)}</text><text x={i * W + W / 2} y={H + 16} textAnchor="middle" fontSize="10.5" fill="var(--ink3)">{b.l}</text>{i < bars.length - 1 && <line x1={i * W + W - 12} x2={(i + 1) * W + 12} y1={y(b.to)} y2={y(b.to)} stroke="var(--line)" strokeDasharray="3 3" />}</g>; })}</svg>
    <p className="av-hint">{Math.abs(rec.diff) <= 1 ? 'The bridge closes: every naira paid in is accounted for as refunded, earned, paid out or still held.' : `The bridge does not close: ${naira(Math.abs(rec.diff))} is unexplained. Open Transactions and the Exception centre to find it.`}</p></div>);
}

/* Control chart: daily values with the average and 3-sigma limits, so a normal busy day is not mistaken for a problem. */
export function Control({ s }) {
  const [m, setM] = useState('gmv'), r = useMemo(() => D.report(s, 14), [s]);
  const data = r.series.map(x => ({ l: x.l.split(' ')[0], v: m === 'gmv' ? x.gmv : x.fees })), n = data.length, mean = data.reduce((a, d) => a + d.v, 0) / n, sd = Math.sqrt(data.reduce((a, d) => a + (d.v - mean) ** 2, 0) / Math.max(1, n - 1)), ucl = mean + 3 * sd, lcl = Math.max(0, mean - 3 * sd);
  const max = Math.max(ucl, ...data.map(d => d.v), 1), H = 130, W = Math.max(n * 44, 260), x = i => 14 + i * (W - 28) / Math.max(1, n - 1), y = v => H - v / max * H, out = data.filter(d => d.v > ucl || d.v < lcl);
  return (<div><Seg value={m} onChange={setM} items={[['gmv', 'Daily volume'], ['fees', 'Daily platform fees']]} />
    <svg viewBox={`0 -12 ${W} ${H + 40}`} style={{ width: '100%', maxHeight: 220, marginTop: 6 }} role="img" aria-label="Control chart">
      {[[ucl, 'Upper limit', 'var(--danger)'], [mean, 'Average', 'var(--ink3)'], [lcl, 'Lower limit', 'var(--danger)']].map(([v, l, c]) => <g key={l}><line x1="0" x2={W} y1={y(v)} y2={y(v)} stroke={c} strokeDasharray={l === 'Average' ? '' : '5 4'} strokeWidth="1.2" /><text x={W - 2} y={y(v) - 3} textAnchor="end" fontSize="9.5" fill={c}>{l}</text></g>)}
      <polyline points={data.map((d, i) => `${x(i)},${y(d.v)}`).join(' ')} fill="none" stroke="var(--brand2)" strokeWidth="2" />
      {data.map((d, i) => <g key={i}><circle cx={x(i)} cy={y(d.v)} r={d.v > ucl || d.v < lcl ? 5 : 3} fill={d.v > ucl || d.v < lcl ? 'var(--danger)' : 'var(--brand2)'} />{i % Math.ceil(n / 7) === 0 && <text x={x(i)} y={H + 16} textAnchor="middle" fontSize="10" fill="var(--ink3)">{d.l}</text>}</g>)}</svg>
    <p className="av-hint">Average {naira(mean)}, limits {naira(lcl)} to {naira(ucl)}. {out.length ? <b style={{ color: 'var(--danger)' }}>{out.length} day{out.length > 1 ? 's are' : ' is'} outside the limits: {out.map(d => d.l).join(', ')}. That is unusual, so look at what happened.</b> : 'Every day is within normal variation, so no single day needs a special explanation.'}</p></div>);
}

/* Gantt: how long each live booking has been open and when its service happens. */
export function Gantt({ s }) {
  const now = Date.now(), list = D.contracts(s).filter(c => !['completed', 'cancelled', 'declined', 'expired'].includes(c.status)).map(c => { const end = c.date ? new Date(c.date + 'T' + (c.time || '12:00')).getTime() : now + 864e5; return { id: c.id, who: D.providerName(s, c), st: D.contractStatus(c), a: c.createdAt || now, b: Math.max(end, (c.createdAt || now) + 36e5), disp: c.status === 'disputed' }; }).sort((x, y) => x.b - y.b).slice(0, 10);
  if (!list.length) return <p className="av-hint">No live bookings to show.</p>;
  const t0 = Math.min(now - 864e5, ...list.map(x => x.a)), t1 = Math.max(now + 864e5, ...list.map(x => x.b)), W = 560, L = 150, px = t => L + (t - t0) / (t1 - t0) * (W - L - 10), H = list.length * 28 + 30;
  return (<div style={{ overflowX: 'auto' }}><svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', minWidth: 460 }} role="img" aria-label="Gantt chart of live bookings">
    <line x1={px(now)} x2={px(now)} y1="12" y2={H - 14} stroke="var(--danger)" strokeDasharray="4 3" /><text x={px(now)} y="9" textAnchor="middle" fontSize="9.5" fill="var(--danger)">Now</text>
    {list.map((x, i) => <g key={x.id}><text x="4" y={30 + i * 28} fontSize="10.5" fill="var(--ink2)">{(x.who || '').slice(0, 20)} · {x.id.slice(-5)}</text><rect x={px(x.a)} y={20 + i * 28} width={Math.max(4, px(x.b) - px(x.a))} height="14" rx="7" fill={x.disp ? 'var(--danger)' : 'var(--brand2)'} opacity=".85" /><text x={Math.min(px(x.b) + 4, W - 70)} y={31 + i * 28} fontSize="9.5" fill="var(--ink3)">{x.st}</text></g>)}
    <text x={L} y={H - 2} fontSize="9.5" fill="var(--ink3)">{D.dd(t0)}</text><text x={W - 10} y={H - 2} textAnchor="end" fontSize="9.5" fill="var(--ink3)">{D.dd(t1)}</text></svg>
    <p className="av-hint">Each bar runs from when the request was made to the service date. Red bars are disputed. A long bar that is already past "Now" is overdue.</p></div>);
}

/* Heatmap: when orders happen, by weekday and time of day. */
export function Heatmap({ s }) {
  const [m, setM] = useState('n'), days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], blocks = [['6-10', 6, 10], ['10-14', 10, 14], ['14-18', 14, 18], ['18-22', 18, 22], ['22-6', 22, 30]];
  const grid = days.map(() => blocks.map(() => ({ n: 0, v: 0 }))); s.orders.filter(o => o.t0 && !['cancelled', 'declined', 'rejected'].includes(o.status)).forEach(o => { const d = new Date(o.t0), wd = (d.getDay() + 6) % 7; let h = d.getHours(); if (h < 6) h += 24; const b = blocks.findIndex(x => h >= x[1] && h < x[2]); if (b >= 0) { grid[wd][b].n++; grid[wd][b].v += o.total || 0; } });
  const max = Math.max(1, ...grid.flat().map(c => c[m]));
  return (<div><Seg value={m} onChange={setM} items={[['n', 'Orders'], ['v', 'Sales']]} />
    <div style={{ overflowX: 'auto', marginTop: 8 }}><table className="av-heat" role="img" aria-label="Heatmap of orders by day and time"><thead><tr><th />{blocks.map(b => <th key={b[0]}>{b[0]}h</th>)}</tr></thead><tbody>{days.map((d, i) => <tr key={d}><th>{d}</th>{grid[i].map((c, j) => <td key={j} style={{ background: `color-mix(in srgb, var(--brand2) ${Math.round(c[m] / max * 85)}%, var(--surface2))`, color: c[m] / max > .55 ? '#fff' : 'var(--ink)' }} title={`${c.n} {pl(c.n, 'order')}, ${naira(c.v)}`}>{c[m] ? (m === 'n' ? c.n : money(c.v)) : ''}</td>)}</tr>)}</tbody></table></div>
    <p className="av-hint">Darker means busier. Use it to plan courier cover and to choose when to run promotions.</p></div>);
}

/* Gauge: a rate against its target, with green, amber and red zones. */
export const Gauge = ({ label, value, warn, bad, fmt = v => (v * 100).toFixed(1) + '%', max }) => {
  const mx = max || bad * 2, f = Math.min(1, value / mx), a = Math.PI * (1 - f), cx = 70, cy = 66, r = 52, arc = (a0, a1, c) => <path d={`M${cx + r * Math.cos(a0)} ${cy - r * Math.sin(a0)} A${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cy - r * Math.sin(a1)}`} fill="none" stroke={c} strokeWidth="11" />;
  const aw = Math.PI * (1 - warn / mx), ab = Math.PI * (1 - bad / mx), tone = value >= bad ? 'var(--danger)' : value >= warn ? 'var(--amber, #d9a400)' : 'var(--ok, #1f9d55)';
  return (<div style={{ textAlign: 'center' }}><svg viewBox="0 0 140 86" width="160" role="img" aria-label={`${label}: ${fmt(value)}`}>{arc(Math.PI, aw, 'var(--ok, #1f9d55)')}{arc(aw, ab, 'var(--amber, #d9a400)')}{arc(ab, 0, 'var(--danger)')}
    <line x1={cx} y1={cy} x2={cx + 44 * Math.cos(a)} y2={cy - 44 * Math.sin(a)} stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" /><circle cx={cx} cy={cy} r="5" fill="var(--ink)" /><text x={cx} y="84" textAnchor="middle" fontSize="13" fontWeight="800" fill={tone}>{fmt(value)}</text></svg><div className="sm" style={{ fontWeight: 600 }}>{label}</div><div className="av-hint">Watch at {fmt(warn)}, act at {fmt(bad)}</div></div>);
};
export function Gauges({ s }) {
  const r = useMemo(() => D.report(s, 30), [s]), ex = useMemo(() => D.exceptions(s).filter(x => !x.snoozed), [s]);
  return (<div className="row" style={{ gap: 18, flexWrap: 'wrap', justifyContent: 'space-around' }}><Gauge label="Dispute rate" value={r.disputeRate} warn={.03} bad={.08} /><Gauge label="Contract cancel rate" value={r.cancelRate} warn={.1} bad={.2} /><Gauge label="Order cancel rate" value={r.orderCancelRate} warn={.08} bad={.15} /><Gauge label="Problems past deadline" value={ex.length ? ex.filter(x => x.overdue).length / ex.length : 0} warn={.2} bad={.4} /></div>);
}

/* One card with a selector, so a viewer picks the picture that answers their question. */
export function AnalyticsLab({ s }) {
  const [t, setT] = useState('waterfall');
  const T = { waterfall: ['Waterfall', 'Reconciliation bridge: where the money went', <Waterfall s={s} />], control: ['Control chart', 'Is this day normal, or unusual?', <Control s={s} />], gantt: ['Gantt', 'Live bookings over time', <Gantt s={s} />], heatmap: ['Heatmap', 'Busy days and hours', <Heatmap s={s} />], gauge: ['Gauges', 'Health rates against targets', <Gauges s={s} />] };
  return (<Card title="Analytics lab" sub={T[t][1]} right={null}><div style={{ marginBottom: 10, overflowX: 'auto' }}><Seg value={t} onChange={setT} items={Object.entries(T).map(([k, v]) => [k, v[0]])} /></div>{T[t][2]}</Card>);
}
