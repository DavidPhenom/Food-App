import React, { useMemo, useState } from 'react';
import { Badge, Card, Kpi, Seg, Switch, Table, useAdmin } from './ui';
import { naira, pl } from '../../core/format';
import { DISHES } from '../../data/seed';
import { booksOf, dishCost, hasRecipe } from '../../data/books';

/* Plain statistics on the daily order series. Nothing here is a prediction you can bank on; it says so on screen. */
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const erf = x => { const t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const welch = (b, a) => { const se = Math.sqrt(sd(b) ** 2 / b.length + sd(a) ** 2 / a.length); if (!se) return { t: 0, p: 1 }; const t = (mean(b) - mean(a)) / se; return { t, p: 2 * (1 - .5 * (1 + erf(Math.abs(t) / Math.SQRT2))) }; };
const lreg = y => { const n = y.length, mx = (n - 1) / 2, my = mean(y); let sxy = 0, sxx = 0, syy = 0; y.forEach((v, i) => { sxy += (i - mx) * (v - my); sxx += (i - mx) ** 2; syy += (v - my) ** 2; }); const b = sxx ? sxy / sxx : 0, a = my - b * mx, sse = y.reduce((s, v, i) => s + (v - a - b * i) ** 2, 0); return { a, b, r2: syy ? 1 - sse / syy : 0, se: Math.sqrt(sse / Math.max(1, n - 2)) }; };
const MET = { sales: ['Sales', v => naira(Math.round(v))], orders: ['Orders', v => String(Math.round(v * 10) / 10)], aov: ['Average order', v => naira(Math.round(v))] };
const DAY = 864e5;

function realDays(s, n) {
  const days = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(Date.now() - i * DAY); d.setHours(0, 0, 0, 0); days.push({ t0: d.getTime(), dow: d.getDay(), sales: 0, orders: 0 }); }
  (s.orders || []).filter(o => o.kind !== 'chef' && !['cancelled', 'declined', 'rejected', 'expired'].includes(o.status)).forEach(o => { const d = days.find(x => o.t0 >= x.t0 && o.t0 < x.t0 + DAY); if (d) { d.sales += o.total || 0; d.orders++; } });
  return days.map(d => ({ ...d, aov: d.orders ? d.sales / d.orders : 0 }));
}
function sampleDays(n) { let seed = 77; const r = () => (seed = seed * 16807 % 2147483647, (seed - 1) / 2147483646); return Array.from({ length: n }, (_, i) => { const d = new Date(Date.now() - (n - 1 - i) * DAY); d.setHours(0, 0, 0, 0); const dow = d.getDay(); let sales = 380000 * [1.05, .85, .9, .95, 1, 1.25, 1.3][dow] * (1 + .004 * i) * (.9 + .2 * r()); if (i === Math.floor(n * .45)) sales *= .45; const aov = 5600 + 300 * r(), orders = sales / aov; return { t0: d.getTime(), dow, sales, orders, aov }; }); }

function LineChart({ y, ma, fc, se, an, f, labels }) {
  const W = 420, H = 170, l = 52, b = 18, n = y.length, N = n + fc.length, hi = Math.max(...y, ...fc.map(v => v + 1.96 * se), 1) * 1.05, lo = Math.min(...y, ...fc.map(v => v - 1.96 * se), 0), X = i => l + i * (W - l - 8) / (N - 1), Y = v => 8 + (H - 8 - b) * (1 - (v - lo) / (hi - lo || 1)), P = (a, o = 0) => a.map((v, i) => (i ? 'L' : 'M') + X(i + o).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  return (<svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Trend with forecast" style={{ width: '100%', maxHeight: 280 }}>
    {[0, 1, 2, 3].map(k => { const v = lo + (hi - lo) * k / 3; return <g key={k}><line x1={l} x2={W - 8} y1={Y(v)} y2={Y(v)} stroke="var(--line, #ddd)" /><text x={l - 4} y={Y(v) + 3} fontSize="9" textAnchor="end" fill="currentColor" opacity=".6">{f(v)}</text></g>; })}
    <path d={fc.map((v, k) => (k ? 'L' : 'M') + X(n + k) + ' ' + Y(v + 1.96 * se)).join('') + fc.map((v, k) => 'L' + X(n + fc.length - 1 - k) + ' ' + Y(fc[fc.length - 1 - k] - 1.96 * se)).join('') + 'Z'} fill="#0B6B47" opacity=".15" />
    <path d={P(y)} fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".55" /><path d={P(ma)} fill="none" stroke="#0B6B47" strokeWidth="2.5" /><path d={P(fc, n)} fill="none" stroke="#0B6B47" strokeWidth="2" strokeDasharray="4 3" />
    {y.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r={an.includes(i) ? 5 : 4} fill={an.includes(i) ? '#C0392B' : 'transparent'}><title>{labels[i]}: {f(v)}{an.includes(i) ? ' (unusual day)' : ''}</title></circle>)}
  </svg>);
}

function Trends() {
  const { s } = useAdmin(), [m, setM] = useState('sales'), [w, setW] = useState('30'), [sample, setSample] = useState(false);
  const all = useMemo(() => (sample ? sampleDays(90) : realDays(s, 90)), [s, sample]);
  const W = all.slice(-(+w)), active = W.filter(d => d.orders > 0).length, [name, f] = MET[m];
  const y = W.map(d => d[m]), n = y.length, enough = active >= 14;
  const st = useMemo(() => {
    if (!enough) return null;
    const mu = mean(y), sg = sd(y), lr = lreg(y), ma = y.map((_, i) => mean(y.slice(Math.max(0, i - 6), i + 1))), h = n >> 1, A = y.slice(0, h), B = y.slice(h), t = welch(B, A);
    const an = y.map((v, i) => (sg && Math.abs((v - mu) / sg) > 2 ? i : -1)).filter(i => i >= 0), fc = [...Array(7)].map((_, k) => Math.max(0, lr.a + lr.b * (n + k)));
    const dn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], wi = dn.map((_, d) => { const v = W.filter(x => x.dow === d).map(x => x[m]); return v.length ? mean(v) / (mu || 1) * 100 : 0; });
    return { mu, sg, lr, ma, an, fc, t, ch: mean(A) ? (mean(B) / mean(A) - 1) * 100 : 0, dn, wi, best: wi.indexOf(Math.max(...wi)), worst: wi.indexOf(Math.min(...wi.filter(x => x > 0))) };
  }, [m, w, sample, s]); // eslint-disable-line
  const labels = W.map(d => new Date(d.t0).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
  return (<div className="av-stack">
    <div className="av-toolbar"><Seg value={m} onChange={setM} items={[['sales', 'Sales'], ['orders', 'Orders'], ['aov', 'Average order']]} /><Seg value={w} onChange={setW} items={[['30', '30 days'], ['60', '60 days'], ['90', '90 days']]} />
      <span className="sub" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>Sample data <Switch on={sample} onChange={setSample} label="Use sample data" /></span></div>
    {sample ? <div className="av-note amber"><b>Sample data.</b> These 90 days are generated to show how the tools work. They are not your business.</div> : <div className="av-note">Built from your orders in this app: {active} of the last {w} days had orders.</div>}
    {!enough ? <Card title="Not enough history yet"><p>These tools need at least 14 days with orders in the chosen window to say anything fair. Right now there {active === 1 ? 'is 1 day' : 'are ' + active + ' days'}. Turn on sample data above to see how it will look.</p></Card> : (<>
      <div className="av-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}><Kpi label={'Average ' + name.toLowerCase()} value={f(st.mu)} sub={'Typical swing ±' + f(st.sg)} /><Kpi label="Direction" value={(st.lr.b >= 0 ? '+' : '') + f(st.lr.b) + ' / day'} sub={`Trend explains ${(st.lr.r2 * 100).toFixed(0)}% of the movement`} tone={st.lr.r2 < .1 ? '' : st.lr.b >= 0 ? 'blue' : 'gold'} />
        <Kpi label="Second half vs first" value={(st.ch >= 0 ? '+' : '') + st.ch.toFixed(1) + '%'} sub={st.t.p < .05 ? 'Unlikely to be chance (p=' + st.t.p.toFixed(3) + ')' : 'Could be normal ups and downs (p=' + st.t.p.toFixed(2) + ')'} tone={st.t.p < .05 ? 'gold' : ''} /><Kpi label="Unusual days" value={st.an.length} sub="More than 2 standard deviations away" tone={st.an.length ? 'gold' : ''} /></div>
      <Card title={name + ' over time'} sub="Grey: each day · green: 7-day average · dashed with band: next 7 days if the trend simply continues (an estimate, not a promise) · red: unusual days"><LineChart y={y} ma={st.ma} fc={st.fc} se={st.lr.se} an={st.an} f={f} labels={labels} /></Card>
      <Card title="Which days are strongest" sub="Each weekday as a percentage of the overall average (100 = typical)"><div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 8 }}>{st.dn.map((d, i) => <div key={d} style={{ textAlign: 'center', padding: 10, borderRadius: 10, background: i === st.best ? 'rgba(11,107,71,.14)' : 'rgba(128,128,128,.08)' }}><b>{d}</b><div>{st.wi[i] ? Math.round(st.wi[i]) : '—'}</div></div>)}</div><p className="sub" style={{ marginTop: 8 }}>Strongest: <b>{st.dn[st.best]}</b>. Weakest: <b>{st.dn[st.worst]}</b>.</p></Card>
      <div className="av-note"><b>How to read this.</b> The forecast is a straight line fitted to recent days. It cannot see holidays, promotions or weather. The comparison test (Welch t-test) asks whether the second half is different enough from the first not to be luck. Always check an unusual day against what really happened before acting on it.</div></>)}
  </div>);
}

function soldItems(s, days) {
  const since = Date.now() - days * DAY, b = booksOf(s), m = {};
  (s.orders || []).filter(o => o.kind !== 'chef' && o.status === 'delivered' && o.t0 >= since).forEach(o => (o.items || []).forEach(i => { const d = DISHES.find(x => x.id === i.id); if (!d) return; m[i.id] = m[i.id] || { id: i.id, n: d.name, units: 0, rev: 0, price: d.price }; m[i.id].units += i.q; m[i.id].rev += i.q * i.price; }));
  return { b, list: Object.values(m) };
}
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

function MenuLab() {
  const { s } = useAdmin(), [days, setDays] = useState('90'), { b, list } = soldItems(s, +days), rows = b ? list.filter(i => hasRecipe(b, i.id)).map(i => { const c = dishCost(b, i.id); return { ...i, cost: c, mp: (i.price - c) / i.price * 100, gp: i.units * (i.price - c) }; }) : [];
  const total = list.reduce((t, i) => t + i.rev, 0);
  const mx = rows.length >= 4 ? median(rows.map(r => r.units)) : 0, my = rows.length >= 4 ? median(rows.map(r => r.mp)) : 0;
  rows.forEach(r => { const hp = r.units >= mx, hm = r.mp >= my; r.cls = hp && hm ? 'Star' : hp ? 'Plowhorse' : hm ? 'Puzzle' : 'Dog'; });
  const tip = { Star: 'Popular and profitable: protect it.', Plowhorse: 'Popular but thin margin: try a small price rise or cheaper ingredients.', Puzzle: 'Profitable but rarely ordered: feature it.', Dog: 'Neither popular nor profitable: rethink or drop.' };
  let cum = 0; const abc = [...list].sort((a, b2) => b2.rev - a.rev).map(i => { const before = total ? cum / total * 100 : 0; cum += i.rev; return { ...i, share: total ? i.rev / total * 100 : 0, cum: total ? cum / total * 100 : 0, cls: before < 80 ? 'A' : before < 95 ? 'B' : 'C' }; });
  return (<div className="av-stack"><div className="av-toolbar"><Seg value={days} onChange={setDays} items={[['30', '30 days'], ['90', '90 days'], ['365', 'This year']]} /></div>
    <div className="av-note">Built from delivered orders and the recipes you entered. Dishes without a recipe cannot be placed on the grid.</div>
    {rows.length < 4 ? <Card title="Not enough to classify yet"><p>Menu engineering needs at least 4 dishes that have both sales and a recipe. Right now: {rows.length}. Add recipes under Stock and recipes, and deliver more orders.</p></Card> :
      <Card title="Popularity against profitability" sub={'Split at the middle dish: ' + Math.round(mx) + ' sold and ' + my.toFixed(0) + '% margin'} pad={false}><table className="av-table"><thead><tr><th>Dish</th><th>Sold</th><th>Margin</th><th>Profit made</th><th>Class</th><th>What to do</th></tr></thead><tbody>{rows.sort((a, c) => c.gp - a.gp).map(r => <tr key={r.id}><td><b>{r.n}</b></td><td>{r.units}</td><td>{r.mp.toFixed(0)}%</td><td>{naira(Math.round(r.gp))}</td><td><Badge kind={r.cls === 'Star' ? 'ok' : r.cls === 'Dog' ? 'red' : 'amber'}>{r.cls}</Badge></td><td className="sub" style={{ whiteSpace: 'normal' }}>{tip[r.cls]}</td></tr>)}</tbody></table></Card>}
    <Card title="Where the revenue comes from (A, B, C)" sub="A dishes make the first 80% of revenue, B the next 15%, C the rest" pad={false}>{abc.length ? <table className="av-table"><thead><tr><th>Dish</th><th>Revenue</th><th>Share</th><th>Cumulative</th><th>Class</th></tr></thead><tbody>{abc.map(r => <tr key={r.id}><td><b>{r.n}</b></td><td>{naira(Math.round(r.rev))}</td><td>{r.share.toFixed(1)}%</td><td>{r.cum.toFixed(1)}%</td><td><Badge kind={r.cls === 'A' ? 'ok' : r.cls === 'B' ? 'amber' : 'grey'}>{r.cls}</Badge></td></tr>)}</tbody></table> : <div className="av-empty">No delivered orders in this period.</div>}</Card></div>);
}

function WhatIf() {
  const { s } = useAdmin(), [pz, setPz] = useState('5'), [el, setEl] = useState('-1.2'), { b, list } = soldItems(s, 90);
  const rev = list.reduce((t, i) => t + i.rev, 0), costed = b ? list.filter(i => hasRecipe(b, i.id)) : [], cogs = costed.reduce((t, i) => t + i.units * dishCost(b, i.id), 0), crev = costed.reduce((t, i) => t + i.rev, 0);
  const dp = (+pz || 0) / 100, q = 1 + (+el || 0) * dp, ratio = crev ? cogs / crev : null;
  const p0 = ratio == null ? null : rev * (1 - ratio), p1 = ratio == null ? null : rev * (1 + dp) * q - rev * ratio * q;
  const R = ([a, v]) => <tr key={a}><td>{a}</td><td style={{ textAlign: 'right' }}><b>{v}</b></td></tr>;
  return (<div className="av-stack"><Card title="What if prices changed?" sub="A scenario on the last 90 days of delivered orders, not a forecast">
    <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}><label className="av-field" style={{ minWidth: 160 }}><span>Price change %</span><input className="av-input" inputMode="decimal" value={pz} onChange={e => setPz(e.target.value)} aria-label="Price change percent" /></label><label className="av-field" style={{ minWidth: 160 }}><span>Price elasticity</span><input className="av-input" inputMode="decimal" value={el} onChange={e => setEl(e.target.value)} aria-label="Price elasticity" /></label></div>
    {!rev ? <div className="av-empty">No delivered orders in the last 90 days.</div> : <table className="av-table"><tbody>{[['Baseline revenue', naira(Math.round(rev))], ['Projected revenue', naira(Math.round(rev * (1 + dp) * q))], ['Baseline gross profit', p0 == null ? '—' : naira(Math.round(p0))], ['Projected gross profit', p1 == null ? '—' : naira(Math.round(p1))], ['Profit change', p0 == null ? '—' : (p1 >= p0 ? '+' : '') + naira(Math.round(p1 - p0))]].map(R)}</tbody></table>}
    <div className="av-note" style={{ marginTop: 10 }}>Elasticity says how much sales fall when price rises: -1.2 means a 10% price rise loses about 12% of sales. You have to supply it. The ingredient cost ratio comes from your recipes ({ratio == null ? 'none yet' : (ratio * 100).toFixed(0) + '% on dishes that have one'}). Test a price change on a few dishes before acting on this.</div></Card></div>);
}

/* New vs returning customers, from real delivered food orders. Orders carry only a display name, so two people with the same name count as one. */
function Customers() {
  const { s } = useAdmin(), [days, setDays] = useState('90'), from = Date.now() - +days * DAY;
  const ord = (s.orders || []).filter(o => o.kind !== 'chef' && o.status === 'delivered' && o.cust && o.t0 >= from);
  const by = {}; ord.forEach(o => { const key = o.cid || o.cust, g = by[key] = by[key] || { n: o.cust, c: 0, v: 0, last: 0, byName: !o.cid }; g.c++; g.v += o.sub || o.total || 0; g.last = Math.max(g.last, o.t0); });
  const L = Object.values(by), ret = L.filter(g => g.c >= 2), rate = L.length ? ret.length / L.length : 0, rv = ret.reduce((t, g) => t + g.v, 0), tv = L.reduce((t, g) => t + g.v, 0);
  return (<div className="av-stack"><div className="av-toolbar"><Seg value={days} onChange={setDays} items={[['30', '30 days'], ['90', '90 days'], ['365', 'This year']]} /></div>
    <div className="av-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}><Kpi label="Customers" value={L.length} sub={ord.length + ' delivered orders' + (L.some(g => g.byName) ? ' · ' + L.filter(g => g.byName).length + ' counted by name only' : '')} /><Kpi label="Returning" value={ret.length} sub="Ordered 2 or more times" /><Kpi label="Repeat rate" value={L.length ? (rate * 100).toFixed(0) + '%' : '—'} sub="Returning ÷ customers" /><Kpi label="Sales from returning" value={tv ? (rv / tv * 100).toFixed(0) + '%' : '—'} sub="Share of sales value" /></div>
    <Card title="Most frequent customers" sub={'Last ' + days + ' days'} pad={false}><Table rows={[...L].sort((a, b) => b.c - a.c || b.v - a.v).slice(0, 8).map(g => ({ ...g, id: g.n }))} empty="No delivered orders in this period." cols={[{ k: 'n', h: 'Customer', r: g => <><b>{g.n}</b>{g.byName ? <span className="sub"> · name only, may be more than one person</span> : null}</> }, { k: 'c', h: 'Orders', r: g => g.c }, { k: 'v', h: 'Spent', r: g => naira(Math.round(g.v)) }, { k: 'l', h: 'Last order', r: g => new Date(g.last).toLocaleDateString() }]} /></Card>
    <div className="av-note amber"><b>Read with care.</b> Orders placed from now on carry the customer's account email, so those are counted per person. Older orders carry only a display name, so two people with the same name count as one there. {L.length < 30 ? `Only ${L.length} {pl(L.length, 'customer')} here, so the rates move a lot with a single order. ` : ''}"New" cannot be told apart from "first seen in this period", because earlier history is not kept.</div></div>);
}

export function Lab() {
  const [tab, setTab] = useState('trends');
  return (<div className="av-stack"><Seg value={tab} onChange={setTab} items={[['trends', 'Trends'], ['menu', 'Menu engineering'], ['customers', 'Customers'], ['whatif', 'What if']]} />{tab === 'trends' ? <Trends /> : tab === 'menu' ? <MenuLab /> : tab === 'customers' ? <Customers /> : <WhatIf />}</div>);
}
