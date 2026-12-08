import React, { createContext, useContext, useState } from 'react';
import { Ic } from '../../core/ui';

export const AdminCtx = createContext(null);
export const useAdmin = () => useContext(AdminCtx);

export function Badge({ kind = 'grey', dot, children }) { return <span className={'av-badge ' + kind}>{dot && <i className="d" />}{children}</span>; }
export function Btn({ kind = '', sm, icon, children, ...p }) { return <button type="button" className={'av-btn ' + kind + (sm ? ' sm' : '')} {...p}>{icon && <Ic n={icon} s={sm ? 14 : 16} />}{children}</button>; }
export function Card({ title, sub, right, children, pad = true, style, tone }) {
  return (<section className={'av-card ' + (tone || '')} style={style}>
    {(title || right) && <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><div className="row" style={{ gap: 8 }}>{right}</div></header>}
    <div className={pad ? 'av-pad' : ''}>{children}</div>
  </section>);
}
export function Kpi({ icon, label, value, sub, tone, onClick }) {
  const T = onClick ? 'button' : 'div';
  return (<T type={onClick ? 'button' : undefined} onClick={onClick} className={'av-kpi ' + (tone || '') + (onClick ? ' click' : '')}><div className="ico"><Ic n={icon} s={20} /></div><div><span>{label}</span><b>{value}</b>{sub && <em>{sub}</em>}</div></T>);
}
/* Long lists draw 50 rows at a time, so a thousand orders do not slow the page. Search and filters still work on the full list. */
const PAGE = 50;
export function Table({ cols, rows: all, empty = 'Nothing here.', onRow, sel, tone, page = PAGE }) {
  const [n, setN] = React.useState(page), rows = all.length > n ? all.slice(0, n) : all, left = all.length - rows.length;
  if (!all.length) return <div className="av-empty">{empty}</div>;
  return (<div className="av-tablewrap"><table className="av-table"><thead><tr>{cols.map(c => <th key={c.k} style={{ textAlign: c.right ? 'right' : 'left', width: c.w }}>{c.h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={r.id || i} onClick={onRow ? () => onRow(r) : undefined} className={(onRow ? 'click ' : '') + (sel && sel === r.id ? 'sel' : '')} data-tone={tone ? tone(r) || undefined : undefined}>{cols.map(c => <td key={c.k} style={{ textAlign: c.right ? 'right' : 'left' }}>{c.r ? c.r(r) : r[c.k]}</td>)}</tr>)}</tbody></table>{left > 0 && <div className="av-more"><span>Showing {rows.length} of {all.length}</span><button type="button" className="av-btn sm" onClick={() => setN(x => x + page)}>Show {Math.min(page, left)} more</button><button type="button" className="av-btn sm" onClick={() => setN(all.length)}>Show all</button></div>}</div>);
}
export function Drawer({ title, sub, onClose, children, foot, wide, tabs, tab, setTab, badge }) {
  return (<><div className="av-scrim" onClick={onClose} /><aside className={'av-drawer' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
    <header><div className="grow"><h2>{title}</h2>{sub && <p>{sub}</p>}{badge && <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>{badge}</div>}</div><button type="button" className="av-x" onClick={onClose} aria-label="Close"><Ic n="back" s={18} /></button></header>
    {tabs && <div className="av-dtabs" role="tablist">{tabs.map(([k, l, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}{n ? <em>{n}</em> : null}</button>)}</div>}
    <div className="body">{children}</div>{foot && <footer>{foot}</footer>}</aside></>);
}
export function Ask({ title, text, label = 'Confirm', danger, field, required, onYes, onNo, extra }) {
  const [v, setV] = useState('');
  return (<><div className="av-scrim hi" onClick={onNo} /><div className="av-modal" role="alertdialog" aria-label={title}><h3>{title}</h3><p>{text}</p>{extra}
    {field && <textarea className="av-input" rows={3} placeholder={field} value={v} onChange={e => setV(e.target.value)} aria-label={field} />}
    <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 14 }}><Btn onClick={onNo}>Cancel</Btn><Btn kind={danger ? 'danger' : 'pri'} disabled={required && !v.trim()} onClick={() => onYes(v.trim())}>{label}</Btn></div></div></>);
}
export const Seg = ({ value, onChange, items }) => <div className="av-tabs" role="tablist">{items.map(([k, l, n]) => <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}>{l}{n != null && n !== 0 ? <em>{n}</em> : null}</button>)}</div>;
export const Search = ({ value, onChange, placeholder }) => <label className="av-search"><Ic n="search" s={16} /><input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>;
export const Row = ({ k, v, mono }) => <li><span>{k}</span><b className={mono ? 'mono' : ''}>{v}</b></li>;
export const Field = ({ label, hint, children }) => <label className="av-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export const Switch = ({ on, onChange, label }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className={'av-switch' + (on ? ' on' : '')} onClick={() => onChange(!on)}><i /></button>;
export const Sev = ({ s }) => <span className={'av-sev ' + s} aria-label={'Priority ' + s} />;

/* tiny SVG charts */
export function Bars({ data, h = 120, fmt = v => v, color = 'var(--brand2)', aria = 'Chart' }) {
  const max = Math.max(...data.map(d => d.v), 1), w = 100 / data.length;
  return (<svg viewBox={`0 -16 ${data.length * 46} ${h + 42}`} style={{ width: '100%', maxHeight: 200 }} role="img" aria-label={aria}>
    {data.map((d, i) => { const bh = Math.max(3, d.v / max * h); return <g key={i}><rect x={i * 46 + 7} y={h - bh} width={32} height={bh} rx={6} fill={i === data.length - 1 ? color : 'var(--av-bar)'} />{d.v > 0 && <text x={i * 46 + 23} y={h - bh - 5} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--ink2)">{fmt(d.v)}</text>}<text x={i * 46 + 23} y={h + 16} textAnchor="middle" fontSize="10.5" fill="var(--ink3)">{d.l}</text></g>; })}
  </svg>);
}
export function Flow({ steps }) {
  return (<div className="av-flow">{steps.map((s, i) => <React.Fragment key={i}>{i > 0 && <span className="arr"><Ic n="nav" s={14} /></span>}<div className={'node ' + (s.tone || '')}><span>{s.k}</span><b>{s.v}</b>{s.sub && <em>{s.sub}</em>}</div></React.Fragment>)}</div>);
}
export function Split({ parts, total }) {
  return (<div><div className="av-split" role="img" aria-label="Money split">{parts.filter(p => p.v > 0).map(p => <i key={p.k} className={p.tone} style={{ width: (p.v / Math.max(1, total) * 100) + '%' }} title={p.k} />)}</div>
    <ul className="av-legend">{parts.map(p => <li key={p.k}><i className={p.tone} />{p.k}<b>{p.f(p.v)}</b></li>)}</ul></div>);
}

/* One broken section must never blank the whole console. It shows what failed and how to get out. */
export class Guard extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { try { console.error(err); } catch (e) { /* */ } }
  render() {
    if (!this.state.err) return this.props.children;
    const m = String((this.state.err && this.state.err.message) || this.state.err);
    return (<div className="adm" style={{ display: 'block', minHeight: 0, height: 'auto' }}><div className="av-card" style={{ margin: 16 }}><div className="av-pad"><h3>This section hit a problem</h3><p className="av-hint">The rest of the console still works. Saved data from an older version can cause this; resetting the demo data fixes it.</p>
      <pre className="mono" style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: 'var(--surface2)', padding: 10, borderRadius: 10 }}>{m.slice(0, 400)}</pre>
      <div className="row" style={{ gap: 8, marginTop: 10 }}><Btn onClick={() => { this.setState({ err: null }); this.props.onBack && this.props.onBack(); }}>{this.props.onBack ? 'Back to Overview' : 'Try again'}</Btn><Btn kind="danger" onClick={() => { try { this.props.onReset ? this.props.onReset() : null; } catch (e) { /* */ } this.setState({ err: null }); }}>Reset demo data</Btn></div></div></div></div>);
  }
}
