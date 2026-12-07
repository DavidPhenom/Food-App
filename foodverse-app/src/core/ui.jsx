import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Ic } from './icons';
import { Art, Avatar } from './art';
import { useNav } from './nav';
import { toast, ToastHost } from './toast';
import { A, useStore } from '../store';
import { naira, ago, fmtDate } from './format';
import { FAQS } from '../data/seed';

export { Ic, Art, Avatar, toast, useNav, naira };

/* ---------- small atoms ---------- */
export const Pill = ({ kind = '', icon, children, style }) => <span className={'pill ' + kind} style={style}>{icon && <Ic n={icon} s={13} w={2.4} />}{children}</span>;
export const Chip = ({ on, onClick, warn, icon, children, style, label }) => (
  <button type="button" className={'chip' + (warn ? ' warn' : '')} aria-pressed={!!on} aria-label={label} onClick={onClick} style={style}>{on && icon !== false && <Ic n={warn ? 'alert' : 'check'} s={15} w={3} />}{children}</button>
);
export const Toggle = ({ on, set, label }) => <button type="button" className="toggle" role="switch" aria-checked={!!on} aria-label={label} onClick={() => set(!on)} />;
export const Ring = ({ v, size = 44, sw = 5, label = true, tone }) => {
  const r = (size - sw) / 2, C = 2 * Math.PI * r, col = tone || (v >= 85 ? 'var(--ok)' : v >= 60 ? 'var(--gold)' : 'var(--danger)');
  return (<div className="ring" style={{ width: size, height: size }}><svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={sw} /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth={sw} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(100, v)) / 100)} style={{ transition: 'stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)' }} /></svg>{label && <b style={{ fontSize: size * .31, color: col }}>{v}</b>}</div>);
};
export const Stars = ({ v, s = 14 }) => <span className="row" style={{ gap: 2 }} aria-label={`${v} out of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Ic key={i} n="star" s={s} w={1.6} fill={i <= Math.round(v) ? 'var(--gold)' : 'none'} c={i <= Math.round(v) ? 'var(--gold)' : 'var(--ink3)'} />)}</span>;
export const StarInput = ({ value, onChange, s = 34 }) => (
  <div className="row" style={{ gap: 6, justifyContent: 'center' }} role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map(i => (
    <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} onClick={() => onChange(i)} style={{ padding: 2 }}><Ic n="star" s={s} w={1.5} fill={i <= value ? 'var(--gold)' : 'none'} c={i <= value ? 'var(--gold)' : 'var(--ink3)'} /></button>))}</div>
);
export const Seg = ({ options, value, onChange, style }) => (
  <div className="segc" role="group" style={style}>{options.map(o => { const v = o.v ?? o, l = o.label ?? o; return <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{o.icon && <Ic n={o.icon} s={16} />}{l}{o.count ? <span className="cnt">{o.count}</span> : null}</button>; })}</div>
);

/* Offer a text file to the viewer. Uses the artifact "downloads" capability when present, else a normal browser download. */
export async function saveFile(filename, text, okMsg = 'File saved') {
  try {
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (dl) { await dl.save({ filename, data: new Blob([text], { type: 'text/plain' }) }); toast(okMsg); return true; }
  } catch (e) { if (e && e.code === 'declined') return false; }
  try { const u = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); const a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); toast(okMsg); return true; }
  catch (e) { toast('Saving is not available here', 'error'); return false; }
}
export function copyText(text, okMsg = 'Copied') {
  const fail = () => toast('Copy is not available here', 'error');
  try { navigator.clipboard.writeText(text).then(() => toast(okMsg), fail); } catch (e) { fail(); }
}

export const Stepper = ({ value, onChange, min = 1, max = 99, label = 'Quantity' }) => (
  <div className="stepper" role="group" aria-label={label}><button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Fewer" disabled={value <= min}><Ic n="minus" s={18} /></button><span className="num">{value}</span><button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label="More" disabled={value >= max}><Ic n="plus" s={18} /></button></div>
);
export const Field = ({ label, hint, error, children, right, htmlFor }) => (
  <div className="field">{(label || right) && <div className="row between">{label && <label htmlFor={htmlFor}>{label}</label>}{right}</div>}{children}{error ? <div className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }} role="alert">{error}</div> : hint ? <div className="xs faint">{hint}</div> : null}</div>
);
export const TextInput = ({ icon, right, error, inputRef, style, ...p }) => (
  <div className="input" style={{ ...(error ? { boxShadow: 'inset 0 0 0 2px var(--danger)' } : null), ...style }}>{icon && <Ic n={icon} s={19} c="var(--ink3)" />}<input ref={inputRef} {...p} />{right}</div>
);
export const PasswordInput = ({ error, ...p }) => {
  const [show, setShow] = useState(false);
  return <TextInput type={show ? 'text' : 'password'} error={error} {...p} right={<button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><Ic n={show ? 'eyeoff' : 'eye'} s={20} c="var(--ink3)" /></button>} />;
};
export const Section = ({ title, action, onAction, style, children }) => (
  <div className="sect" style={style}><h2 className="d">{title}</h2>{action && <button type="button" className="link" onClick={onAction}>{action}</button>}{children}</div>
);
export const Empty = ({ icon = 'box', title, text, action, onAction }) => (
  <div className="col" style={{ alignItems: 'center', textAlign: 'center', padding: '48px 36px' }}>
    <div style={{ width: 104, height: 104, borderRadius: '50%', background: 'var(--info-bg)', display: 'grid', placeItems: 'center' }}><Ic n={icon} s={44} c="var(--brand2)" w={1.5} /></div>
    <h2 className="d" style={{ margin: '18px 0 6px' }}>{title}</h2>{text && <p className="muted sm" style={{ marginBottom: 18 }}>{text}</p>}
    {action && <button type="button" className="btn sm" onClick={onAction}>{action}</button>}
  </div>
);
export const Skeleton = ({ h = 16, w = '100%', r = 12, style }) => <div className="skeleton" style={{ height: h, width: w, borderRadius: r, ...style }} />;
export const ListRow = ({ icon, title, sub, right, onClick, danger, chevron = true, tint, tile = true, style }) => {
  const Tag = onClick ? 'button' : 'div';
  return (<Tag type={onClick ? 'button' : undefined} className="listrow" onClick={onClick} style={style}>
    {icon && (tile ? <div className="ico-tile" style={tint ? { background: tint.bg, color: tint.fg } : danger ? { background: 'var(--danger-bg)', color: 'var(--danger)' } : undefined}><Ic n={icon} s={19} /></div> : <Ic n={icon} s={20} />)}
    <div className="grow"><div style={{ fontWeight: 600, color: danger ? 'var(--danger)' : undefined }}>{title}</div>{sub && <div className="xs muted" style={{ marginTop: 1 }}>{sub}</div>}</div>
    {right}{onClick && chevron && <Ic n="right" s={17} c="var(--ink3)" />}
  </Tag>);
};
export const List = ({ children, style }) => <div className="card list" style={style}>{children}</div>;
export const Banner = ({ kind = 'info', icon, children, style, role }) => {
  const m = { info: ['var(--info-bg)', 'var(--brand2)'], warn: ['var(--spice-bg)', 'var(--spice)'], danger: ['var(--danger-bg)', 'var(--danger)'], ok: ['var(--ok-bg)', 'var(--ok)'], gold: ['var(--gold-bg)', 'var(--gold)'] }[kind];
  return <div className="row" role={role} style={{ padding: '12px 14px', borderRadius: 16, background: m[0], color: m[1], gap: 10, alignItems: 'flex-start', fontWeight: 600, fontSize: 13.5, lineHeight: 1.4, ...style }}><Ic n={icon || (kind === 'danger' || kind === 'warn' ? 'alert' : kind === 'ok' ? 'check' : 'info')} s={19} style={{ marginTop: 1 }} /><div className="grow">{children}</div></div>;
};
export const Divider = ({ style }) => <div className="divider" style={style} />;
export const Dot = ({ c = 'var(--ok)', s = 8 }) => <i style={{ width: s, height: s, borderRadius: s / 2, background: c, display: 'inline-block', flex: 'none' }} />;
export const Progress = ({ v, h = 8, grad = true, style }) => <div style={{ height: h, borderRadius: h / 2, background: 'var(--surface2)', overflow: 'hidden', ...style }}><i style={{ display: 'block', height: '100%', width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: grad ? 'linear-gradient(90deg,var(--brand2),#9BE04A)' : 'var(--brand2)', borderRadius: h / 2, transition: 'width .6s' }} /></div>;
export const SuccessMark = ({ s = 104 }) => (
  <div className="pop" style={{ width: s, height: s, borderRadius: '50%', background: 'var(--btn)', display: 'grid', placeItems: 'center', boxShadow: '0 0 0 14px var(--info-bg)' }}><svg className="checkdraw" width={s / 2} height={s / 2} viewBox="0 0 24 24" fill="none" stroke="var(--btn-ink)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
);
export const Money = ({ v, style }) => <span className="num" style={style}>{naira(v)}</span>;

/* ---------- layout ---------- */
export const Top = ({ title, back, right, sub }) => (
  <div className="row between" style={{ padding: '4px 20px 14px' }}>
    <div className="row" style={{ gap: 12, minWidth: 0 }}>{back && <button type="button" className="iconbtn" onClick={back} aria-label="Go back"><Ic n="back" /></button>}<div style={{ minWidth: 0 }}><h2 className="d" style={{ color: 'var(--ink)' }}>{title}</h2>{sub && <div className="xs muted">{sub}</div>}</div></div>{right}
  </div>
);
/* Page: scroll area, optional header and a footer bar that stays put while the content scrolls. */
export function Page({ title, back, right, sub, footer, flush, light, children, className = '' }) {
  const nav = useNav();
  const setLight = nav.setLight;
  useEffect(() => { setLight(!!light); return () => setLight(false); }, [light, setLight]);
  const onBack = back === true ? nav.back : back;
  return (
    <div className="page">
      <div className={'screen' + (nav.tabbed ? '' : ' no-nav') + (flush ? ' flush' : '') + (footer ? ' hasfooter' + (nav.tabbed ? ' tabbed' : '') : '') + (className ? ' ' + className : '')}>
        {title != null && <Top title={title} back={onBack} right={right} sub={sub} />}
        {children}
      </div>
      {footer && <div className={'footer' + (nav.tabbed ? ' above-nav' : '')}>{footer}</div>}
    </div>
  );
}
export const BackBtn = ({ glass = true, style }) => { const nav = useNav(); return <button type="button" className={'iconbtn' + (glass ? ' glass' : '')} style={{ position: 'absolute', top: 52, left: 20, zIndex: 5, ...style }} onClick={nav.back} aria-label="Go back"><Ic n="back" /></button>; };

export const Tabbar = ({ tabs, cur, go, badges = {} }) => (
  <nav className="tabbar" aria-label="Primary">{tabs.map(t => {
    const on = cur && cur.id === t.id, b = badges[t.id];
    return <button key={t.id} type="button" aria-current={on ? 'page' : undefined} onClick={() => go(t.to)}><Ic n={t.ic} s={23} w={on ? 2.3 : 1.8} />{t.label}{b ? <span className="badge">{b}</span> : null}</button>;
  })}</nav>
);
export const Sheet = ({ close, children, tall, label }) => {
  useEffect(() => { const k = e => e.key === 'Escape' && close(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [close]);
  return (<><div className="scrim" onClick={close} /><div className={'sheet' + (tall ? ' tall' : '')} role="dialog" aria-modal="true" aria-label={label}><div className="grab" />{children}</div></>);
};
export const Confirm = ({ title, text, confirm = 'Confirm', cancel = 'Not now', danger, onConfirm, onClose, children }) => (
  <Sheet close={onClose} label={title}>
    <h2 className="d" style={{ marginBottom: 6 }}>{title}</h2>{text && <p className="muted" style={{ marginBottom: 14, lineHeight: 1.45 }}>{text}</p>}{children}
    <div className="col" style={{ gap: 8, marginTop: 14 }}><button type="button" className={'btn' + (danger ? ' danger' : '')} onClick={() => { onConfirm(); }}>{confirm}</button><button type="button" className="btn ghost" onClick={onClose}>{cancel}</button></div>
  </Sheet>
);
export const Phone = ({ dark, children, light }) => (
  <div className="phone" data-dark={dark ? 1 : 0}>
    <div className={'status' + (light ? ' on-img' : '')}><span>9:41</span><span style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
      <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx=".8" /><rect x="4.5" y="4.5" width="3" height="6.5" rx=".8" /><rect x="9" y="2" width="3" height="9" rx=".8" /><rect x="13.5" y="0" width="3" height="11" rx=".8" /></svg>
      <svg width="24" height="12" viewBox="0 0 24 12" fill="none" stroke="currentColor"><rect x=".5" y=".5" width="20" height="11" rx="3.3" opacity=".5" /><rect x="2" y="2" width="14" height="8" rx="2" fill="currentColor" stroke="none" /><rect x="22" y="4" width="1.6" height="4" rx=".8" fill="currentColor" stroke="none" opacity=".5" /></svg></span></div>
    {children}
    <ToastHost />
  </div>
);
export const MapBg = ({ children, h = '100%', route = true }) => (
  <div style={{ position: 'relative', height: h, background: 'var(--info-bg)', overflow: 'hidden' }}>
    <svg viewBox="0 0 390 400" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
      <rect width="390" height="400" fill="var(--info-bg)" />
      <path d="M0 300 Q120 260 200 330 T390 290 V400 H0Z" fill="#B9DCEB" opacity=".55" />
      {[40, 110, 190, 270].map(y => <path key={y} d={`M-10 ${y} Q150 ${y - 30} 400 ${y + 20}`} stroke="var(--surface)" strokeWidth={y === 110 ? 14 : 8} fill="none" opacity=".9" />)}
      {[60, 150, 240, 330].map(x => <path key={x} d={`M${x} -10 Q${x + 30} 200 ${x - 20} 410`} stroke="var(--surface)" strokeWidth="7" fill="none" opacity=".85" />)}
      {[[90, 60], [250, 80], [120, 200], [300, 170], [200, 230], [60, 330]].map(([x, y], i) => <rect key={i} x={x} y={y} width="36" height="28" rx="6" fill="var(--surface2)" opacity=".8" />)}
      {route && <path d="M70 330 C110 250 150 210 190 190 S300 130 330 70" stroke="var(--brand2)" strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray="1 12" opacity=".9" />}
    </svg>{children}</div>
);
/* point along the map route for 0..1 (same curve as MapBg) so a rider can move on it */
export const routePoint = t => { const P = [[70, 330], [110, 250], [150, 210], [190, 190], [230, 170], [300, 130], [330, 70]]; const c = (a, b, c2, d, u) => { const m = 1 - u; return m * m * m * a + 3 * m * m * u * b + 3 * m * u * u * c2 + u * u * u * d; };
  if (t < .5) { const u = t / .5; return [c(70, 110, 150, 190, u), c(330, 250, 210, 190, u)]; }
  const u = (t - .5) / .5; return [c(190, 230, 300, 330, u), c(190, 170, 130, 70, u)]; };

/* ---------- chat (booking threads, order threads) ---------- */
export function ChatSheet({ thread, me, title, sub, onClose, quick = [] }) {
  const s = useStore(), msgs = s.msgs[thread] || [], [t, setT] = useState(''), ref = useRef();
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [msgs.length]);
  const send = (text) => { const v = (text ?? t).trim(); if (!v) return; A.send(thread, me, v); setT(''); };
  return (
    <Sheet close={onClose} tall label={`Chat with ${title}`}>
      <div className="row between" style={{ marginBottom: 10 }}><div><h2 className="d" style={{ fontSize: 19 }}>{title}</h2>{sub && <div className="xs muted">{sub}</div>}</div><button type="button" className="iconbtn" onClick={onClose} aria-label="Close chat"><Ic n="x" s={18} /></button></div>
      <div ref={ref} className="col" style={{ flex: 1, overflow: 'auto', gap: 8, padding: '4px 0 8px' }}>
        {!msgs.length && <div className="muted sm" style={{ textAlign: 'center', padding: '30px 20px' }}>No messages yet. Say hello.</div>}
        {msgs.map((m, i) => (<div key={i} style={{ alignSelf: m.from === me ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
          <div style={{ padding: '10px 13px', borderRadius: 18, borderBottomRightRadius: m.from === me ? 5 : 18, borderBottomLeftRadius: m.from === me ? 18 : 5, background: m.from === me ? 'var(--btn)' : 'var(--surface)', color: m.from === me ? 'var(--btn-ink)' : 'var(--ink)', boxShadow: 'var(--e1)', fontSize: 14.5, lineHeight: 1.4 }}>{m.text}</div>
          <div className="xs faint" style={{ marginTop: 2, textAlign: m.from === me ? 'right' : 'left' }}>{ago(m.ts)}</div></div>))}
      </div>
      {quick.length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>{quick.map(q => <button key={q} type="button" className="pill" style={{ height: 30 }} onClick={() => send(q)}>{q}</button>)}</div>}
      <form className="row" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); send(); }}>
        <div className="input grow" style={{ height: 48 }}><input value={t} onChange={e => setT(e.target.value)} placeholder="Write a message" aria-label="Message" /></div>
        <button type="submit" className="iconbtn" style={{ background: 'var(--btn)', color: 'var(--btn-ink)', width: 48, height: 48 }} aria-label="Send" disabled={!t.trim()}><Ic n="send" s={19} /></button>
      </form>
    </Sheet>
  );
}

/* ---------- shared screens used by every role ---------- */
export function NotificationsScreen({ role }) {
  const s = useStore(), nav = useNav(), list = [...(s.notifs[role] || [])].sort((a, b) => b.ts - a.ts);
  const open = n => { A.markRead(role, n.id); if (n.screen) nav.go(n.screen, n.params || {}); };
  const unread = list.filter(n => !n.read).length;
  return (
    <Page title="Notifications" back right={unread ? <button type="button" className="link" onClick={() => { A.markAllRead(role); toast('All caught up'); }}>Mark all read</button> : null}>
      {!list.length ? <Empty icon="bell" title="Nothing yet" text="Order updates, safety alerts and offers will show up here." /> :
        <div className="pad col" style={{ gap: 10 }}>{list.map(n => (
          <button key={n.id} type="button" className="card row" onClick={() => open(n)} style={{ padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start', boxShadow: n.read ? 'var(--e1)' : 'inset 0 0 0 1.5px var(--brand2),var(--e1)' }}>
            <div className="ico-tile" style={n.read ? undefined : { background: 'var(--btn)', color: 'var(--btn-ink)' }}><Ic n={n.icon || 'bell'} s={19} /></div>
            <div className="grow"><div className="row between" style={{ alignItems: 'flex-start' }}><b style={{ fontSize: 15 }}>{n.title}</b>{!n.read && <Dot c="var(--spice)" />}</div><div className="sm muted" style={{ margin: '2px 0 4px', lineHeight: 1.4 }}>{n.body}</div><div className="xs faint">{ago(n.ts)}</div></div>
          </button>))}</div>}
    </Page>
  );
}

export function HelpScreen({ role }) {
  const faqs = FAQS[role] || [], [open, setOpen] = useState(0), [topic, setTopic] = useState(null), [text, setText] = useState(''), [done, setDone] = useState(null);
  const topics = { customer: ['Order problem', 'Payment', 'Allergy or safety', 'Chef booking', 'Something else'], restaurant: ['Orders', 'Menu and AI search', 'Payouts', 'Something else'], courier: ['A delivery', 'Payouts', 'Documents', 'Safety', 'Something else'], chef: ['A booking', 'Contract rules', 'Payouts', 'Safety', 'Something else'] }[role] || ['Something else'];
  const send = () => { if (!topic) return toast('Pick a topic first', 'error'); if (text.trim().length < 10) return toast('Add a few more details so we can help', 'error'); setDone(A.ticket(role, topic, text.trim())); };
  return (
    <Page title="Help and support" back>
      <div className="pad col" style={{ gap: 14 }}>
        <Banner kind="danger" icon="phone"><b>Allergic reaction or emergency?</b> Call <a href="tel:112" onClick={() => toast("Dial 112 on your phone if nothing opens")} style={{ textDecoration: 'underline' }}>112</a> or go to the nearest hospital first. Report to us afterwards.</Banner>
        <List>{faqs.map(([q, a], i) => (
          <div key={q}><button type="button" className="listrow" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}><div className="grow" style={{ fontWeight: 600 }}>{q}</div><Ic n={open === i ? 'up' : 'down'} s={18} c="var(--ink3)" /></button>{open === i && <div className="sm muted" style={{ padding: '0 16px 16px', lineHeight: 1.5 }}>{a}</div>}</div>))}</List>
        {done ? <div className="card raise col" style={{ padding: 20, alignItems: 'center', textAlign: 'center', gap: 8 }}><SuccessMark s={64} /><h2 className="d" style={{ marginTop: 14 }}>Request sent</h2><div className="muted sm">Reference <b className="num">{done}</b>. We'll reply within 24 hours.</div><button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={() => { setDone(null); setText(''); setTopic(null); }}>Send another</button></div>
          : <div className="card" style={{ padding: 16 }}>
            <h2 className="d" style={{ fontSize: 17, marginBottom: 10 }}>Contact support</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{topics.map(t => <Chip key={t} on={topic === t} onClick={() => setTopic(t)}>{t}</Chip>)}</div>
            <textarea className="ta" value={text} onChange={e => setText(e.target.value)} placeholder="Tell us what happened" aria-label="Describe the problem" />
            <button type="button" className="btn" style={{ marginTop: 12 }} onClick={send}><Ic n="send" s={18} />Send to support</button>
            <div className="row xs muted" style={{ justifyContent: 'center', gap: 6, marginTop: 12 }}><Ic n="phone" s={14} />24/7 helpline <a href="tel:+2349000000000" onClick={() => toast("Dial +234 900 000 0000 on your phone if nothing opens")} className="link xs">+234 900 000 0000</a></div></div>}
      </div>
    </Page>
  );
}

const BANKS = ['Access Bank', 'GTBank', 'Zenith Bank', 'First Bank', 'UBA', 'Opay', 'Kuda', 'Moniepoint', 'Wema Bank', 'Sterling Bank', 'Fidelity Bank', 'Union Bank'];
const PAY_CFG = {
  restaurant: { get: s => ({ bal: s.rest.balance, bank: s.rest.payout, hist: s.rest.payouts, note: 'Paid automatically every Monday for the previous week.' }), withdraw: a => A.withdrawRest(a), setBank: b => A.setRestPayout(b) },
  courier: { get: s => ({ bal: s.courier.balance, bank: s.courier.payout, hist: s.courier.payouts, note: 'Paid automatically every Monday. Withdraw early any time.' }), withdraw: a => A.withdrawCourier(a), setBank: b => A.setCourierPayout(b) },
  chef: { get: s => ({ bal: s.chefAcct.balance, bank: s.chefAcct.bank, hist: s.chefAcct.payouts, note: 'Released from escrow as each job completes. Withdraw any time.' }), withdraw: a => A.withdrawChef(a), setBank: b => A.setChefBank(b) },
};
export const maskAcct = a => '•••• ' + String(a || '').slice(-4);
export function BankSheet({ role, bank, onClose }) {
  const cfg = PAY_CFG[role], [b, setB] = useState(bank?.bank || BANKS[0]), [acct, setAcct] = useState(''), [name, setName] = useState(bank?.name || ''), [chk, setChk] = useState(false), [err, setErr] = useState('');
  useEffect(() => { if (acct.length === 10) { setChk(true); const t = setTimeout(() => { setChk(false); if (!name) setName((bank?.name || 'ACCOUNT HOLDER')); }, 700); return () => clearTimeout(t); } setChk(false); }, [acct]);
  const save = () => { if (!/^\d{10}$/.test(acct)) return setErr('Account numbers have 10 digits.'); if (name.trim().length < 3) return setErr('Enter the account name exactly as the bank shows it.'); cfg.setBank({ bank: b, acct, name: name.trim().toUpperCase() }); toast('Payout account updated'); onClose(); };
  return (
    <Sheet close={onClose} label="Change payout account">
      <h2 className="d" style={{ marginBottom: 12 }}>Payout account</h2>
      <Field label="Bank"><div className="input"><select value={b} onChange={e => setB(e.target.value)} aria-label="Bank">{BANKS.map(x => <option key={x}>{x}</option>)}</select></div></Field>
      <Field label="Account number" error={err && !/^\d{10}$/.test(acct) ? err : ''} hint={chk ? 'Verifying with your bank…' : acct.length === 10 ? 'Verified' : '10-digit NUBAN'}><TextInput inputMode="numeric" maxLength={10} value={acct} onChange={e => { setErr(''); setAcct(e.target.value.replace(/\D/g, '')); }} placeholder="0123456789" aria-label="Account number" /></Field>
      <Field label="Account name" error={err && /^\d{10}$/.test(acct) ? err : ''}><TextInput value={name} onChange={e => { setErr(''); setName(e.target.value); }} placeholder="As shown on your bank account" aria-label="Account name" /></Field>
      <button type="button" className="btn" onClick={save}>Save account</button>
    </Sheet>
  );
}
export function WithdrawSheet({ role, bal, bank, onClose }) {
  const cfg = PAY_CFG[role], [v, setV] = useState(''), [err, setErr] = useState(''), amt = Number(v) || 0;
  const go = () => { const r = cfg.withdraw(amt); if (r.error) return setErr(r.error); toast(`${naira(amt)} on its way to ${bank.bank}`); onClose(); };
  return (
    <Sheet close={onClose} label="Withdraw">
      <h2 className="d">Withdraw</h2><div className="muted sm" style={{ margin: '2px 0 14px' }}>Available <b className="num" style={{ color: 'var(--ink)' }}>{naira(bal)}</b></div>
      <Field label="Amount" error={err}><TextInput inputMode="numeric" value={v} onChange={e => { setErr(''); setV(e.target.value.replace(/\D/g, '')); }} placeholder="0" icon="wallet" aria-label="Amount" autoFocus /></Field>
      <div className="row" style={{ gap: 8, marginBottom: 14 }}>{[5000, 10000].filter(x => x <= bal).map(x => <button type="button" key={x} className="pill" style={{ height: 32 }} onClick={() => setV(String(x))}>{naira(x)}</button>)}<button type="button" className="pill" style={{ height: 32 }} onClick={() => setV(String(bal))}>All</button></div>
      <div className="tonal col" style={{ padding: 14, gap: 6, marginBottom: 14 }}><div className="row between sm"><span className="muted">To</span><b>{bank.bank} {maskAcct(bank.acct)}</b></div><div className="row between sm"><span className="muted">Fee</span><b className="num">{naira(50)}</b></div><div className="row between sm"><span className="muted">You receive</span><b className="num">{naira(Math.max(0, amt - 50))}</b></div></div>
      <button type="button" className="btn" onClick={go} disabled={!amt}>Withdraw {amt ? naira(amt) : ''}</button>
    </Sheet>
  );
}
export function PayoutsScreen({ role, back = true }) {
  const s = useStore(), { bal, bank, hist, note } = PAY_CFG[role].get(s), [wd, setWd] = useState(false), [bk, setBk] = useState(false);
  return (
    <Page title="Payouts" back={back}>
      <div className="pad col" style={{ gap: 14 }}>
        <div className="card raise" style={{ padding: 18 }}>
          <div className="muted sm">Available balance</div><div className="d num" style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.1 }}>{naira(bal)}</div>
          <div className="xs muted" style={{ margin: '4px 0 14px' }}>{note}</div>
          <button type="button" className="btn" onClick={() => setWd(true)} disabled={bal < 1000}><Ic n="bank" s={19} />Withdraw</button>
          {bal < 1000 && <div className="xs muted" style={{ marginTop: 8, textAlign: 'center' }}>Minimum withdrawal is {naira(1000)}.</div>}
        </div>
        <div className="card row" style={{ padding: 14, gap: 12 }}><div className="ico-tile"><Ic n="bank" s={19} /></div><div className="grow"><b>{bank.bank} {maskAcct(bank.acct)}</b><div className="xs muted">{bank.name}</div></div><button type="button" className="link" onClick={() => setBk(true)}>Change</button></div>
        <Section title="History" style={{ margin: '8px 0 0' }} />
        {!hist.length ? <div className="muted sm" style={{ textAlign: 'center', padding: 16 }}>No payouts yet.</div> : <List>{hist.map(p => <div key={p.id} className="listrow"><div className="ico-tile" style={p.status === 'Paid' ? { background: 'var(--ok-bg)', color: 'var(--ok)' } : { background: 'var(--gold-bg)', color: 'var(--gold)' }}><Ic n={p.status === 'Paid' ? 'check' : 'clock'} s={18} w={2.4} /></div><div className="grow"><b className="num sm">{naira(p.amount)}</b><div className="xs muted">{p.id} · {ago(p.ts)}</div></div><Pill kind={p.status === 'Paid' ? 'ok' : 'gold'}>{p.status}</Pill></div>)}</List>}
      </div>
      {wd && <WithdrawSheet role={role} bal={bal} bank={bank} onClose={() => setWd(false)} />}
      {bk && <BankSheet role={role} bank={bank} onClose={() => setBk(false)} />}
    </Page>
  );
}

const DOC_STATUS = { verified: ['ok', 'Verified', 'check'], expiring: ['gold', 'Expiring soon', 'clock'], review: ['gold', 'In review', 'clock'], expired: ['danger', 'Expired', 'alert'], missing: ['danger', 'Missing', 'alert'] };
export function DocumentsScreen({ role }) {
  const s = useStore(), docs = role === 'courier' ? s.courier.docs : s.chefAcct.docs, kind = role === 'courier' ? 'courier' : 'chef', [up, setUp] = useState(null), [file, setFile] = useState(''), [exp, setExp] = useState('');
  const today = new Date().toISOString().slice(0, 10);
  const needExp = d => d.exp !== null && d.id !== 'nin' && d.id !== 'id';
  const submit = () => { if (!file) return toast('Choose a file first', 'error'); if (needExp(up) && (!exp || exp <= today)) return toast('Enter an expiry date in the future', 'error'); A.uploadDoc(kind, up.id, exp || undefined); toast('Uploaded. Review takes up to 2 business days.'); setUp(null); setFile(''); setExp(''); };
  return (
    <Page title="Documents" back sub="Keep these valid to keep working">
      <div className="pad col" style={{ gap: 12 }}>
        {docs.some(d => d.status === 'expiring' || d.status === 'expired') && <Banner kind="gold">A document needs renewing. Requests pause if it expires.</Banner>}
        <List>{docs.map(d => { const [k, l, ic] = DOC_STATUS[d.status] || DOC_STATUS.missing; return (
          <div key={d.id} className="listrow"><div className="ico-tile"><Ic n="file" s={19} /></div><div className="grow"><b className="sm">{d.name}</b><div className="xs muted">{d.exp ? 'Valid to ' + fmtDate(d.exp) : 'No expiry'}</div></div><Pill kind={k} icon={ic}>{l}</Pill>
            {(d.status === 'expiring' || d.status === 'expired' || d.status === 'missing') && <button type="button" className="link xs" onClick={() => { setUp(d); setFile(''); setExp(''); }}>{d.status === 'missing' ? 'Upload' : 'Renew'}</button>}</div>); })}</List>
        <div className="xs muted" style={{ textAlign: 'center' }}>Tap a status to see the file we have. Documents are stored encrypted and only used for verification.</div>
      </div>
      {up && <Sheet close={() => setUp(null)} label={`Upload ${up.name}`}>
        <h2 className="d" style={{ marginBottom: 4 }}>{up.status === 'missing' ? 'Upload' : 'Renew'} {up.name.toLowerCase()}</h2><p className="muted sm" style={{ marginBottom: 14 }}>A clear photo or PDF, all four corners visible.</p>
        <label className="card row" style={{ padding: 16, gap: 12, cursor: 'pointer', marginBottom: 12, boxShadow: 'inset 0 0 0 1.5px var(--line)' }}><div className="ico-tile"><Ic n="upload" s={19} /></div><div className="grow"><b className="sm">{file || 'Choose a photo or PDF'}</b><div className="xs muted">JPG, PNG or PDF · up to 8 MB</div></div><input type="file" accept="image/*,application/pdf" style={{ display: 'none' }} onChange={e => setFile(e.target.files?.[0]?.name || '')} aria-label="Choose file" /></label>
        {needExp(up) && <Field label="New expiry date"><TextInput type="date" min={today} value={exp} onChange={e => setExp(e.target.value)} aria-label="Expiry date" /></Field>}
        <button type="button" className="btn" onClick={submit}>Submit for review</button></Sheet>}
    </Page>
  );
}
