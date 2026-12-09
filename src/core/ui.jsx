import { CallBtn } from '../apps/callui';
import { PwaBar } from './pwaui';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNow } from './now';
import { createPortal } from 'react-dom';
import { Ic } from './icons';
import { Art, Avatar } from './art';
import { fileToDataUrl } from './img';
import { useFont } from './themes';
import { startRecording, canRecord, clock, VOICE_MAX_S } from './voicenote';
import { useNav } from './nav';
import { toast, ToastHost } from './toast';
import { Announcer, AccessLinks, useAccess } from './access';
import { A, useStore } from '../store';
import { startTranslator } from './i18n';
import { naira, ago, fmtDate } from './format';
import { docState, daysLeft } from './attention';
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
  <div className={"segc" + (options.length > 4 ? " wrap" : "")} role="group" style={style}>{options.map(o => { const v = o.v ?? o, l = o.label ?? o; return <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{o.icon && <Ic n={o.icon} s={16} />}{l}{o.count ? <span className="cnt">{o.count}</span> : null}</button>; })}</div>
);

/* Offer a text file to the viewer. Uses the artifact "downloads" capability when present, else a normal browser download. */
export { noteExport } from './exporthook';
import { noteExport as __ne } from './exporthook';
export async function saveFile(filename, text, okMsg = 'File saved') {
  __ne(filename, text);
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


export const normAllergen = v => { const s = String(v).trim().replace(/\s+/g, ' '); return s ? s[0].toUpperCase() + s.slice(1) : ''; };
/* Allergen picker: the common list plus anything the person adds themselves. */
export function AllergenChips({ list, value, onToggle, onAdd, warn = true, small, hint = 'Not listed? Add your own' }) {
  const [txt, setTxt] = useState('');
  const names = [...list, ...value.filter(v => !list.includes(v))];
  const add = () => { const n = normAllergen(txt); if (!n) return; if (names.some(x => x.toLowerCase() === n.toLowerCase())) { const ex = names.find(x => x.toLowerCase() === n.toLowerCase()); if (!value.includes(ex)) onToggle(ex); } else onAdd(n); setTxt(''); };
  const st = small ? { height: 40, fontSize: 13, padding: '0 14px' } : undefined;
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: small ? 6 : 8 }}>{names.map(a => <Chip key={a} warn={warn} on={value.includes(a)} onClick={() => onToggle(a)} style={st}>{a}{!list.includes(a) && <span style={{ opacity: .7, fontWeight: 500 }}> · yours</span>}</Chip>)}</div>
      <div className="row" style={{ gap: 8 }}>
        <div className="grow"><TextInput value={txt} onChange={e => setTxt(e.target.value)} placeholder={hint} aria-label="Add another allergen" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></div>
        <button type="button" className="btn sec sm" onClick={add} disabled={!txt.trim()}><Ic n="plus" s={16} />Add</button>
      </div>
    </div>
  );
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
/* One box for a heading and what belongs to it: title, optional hint and action, then the content, all inside the same bordered card.
   flush removes the padding around list rows so their dividers run edge to edge. */
export const Box = ({ title, hint, action, onAction, id, flush, children, style, testId }) => {
  const k = id || String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return (
    <section className="card box col" aria-labelledby={'bx-' + k} data-testid={testId || ('box-' + k)} style={style}>
      <div className={'box-h' + (flush ? ' flush' : '')}><div className="col" style={{ gap: 2, minWidth: 0 }}><h2 id={'bx-' + k} className="d box-t">{title}</h2>{hint && <div className="xs muted">{hint}</div>}</div>{action && <button type="button" className="link" onClick={onAction}>{action}</button>}</div>
      {flush ? <div className="box-flush">{children}</div> : <div className="box-b col">{children}</div>}
    </section>
  );
};
/* A short standalone note, kept in a soft box so it never floats on the page. */
export const Note = ({ children, style, ...r }) => <div className="note" style={style} {...r}>{children}</div>;
export const Section = ({ title, action, onAction, style, children }) => (
  <div className="sect" style={style}><h2 className="d">{title}</h2>{action && <button type="button" className="link" onClick={onAction}>{action}</button>}{children}</div>
);
export const Empty = ({ icon = 'box', title, text, action, onAction }) => (
  <div className="card empty-box col" style={{ alignItems: 'center', textAlign: 'center' }}>
    <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--info-bg)', display: 'grid', placeItems: 'center' }}><Ic n={icon} s={32} c="var(--brand2)" w={1.5} /></div>
    <h2 className="d" style={{ margin: '14px 0 4px', fontSize: 17 }}>{title}</h2>{text && <p className="muted sm" style={{ margin: action ? '0 0 14px' : 0 }}>{text}</p>}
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
  const m = { info: ['var(--info-bg)', 'var(--brand2)'], warn: ['var(--spice-bg)', 'var(--spice-t)'], danger: ['var(--danger-bg)', 'var(--danger-t)'], ok: ['var(--ok-bg)', 'var(--ok-t)'], gold: ['var(--gold-bg)', 'var(--gold-t)'] }[kind];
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
  <div className="row between ptop">
    <div className="row" style={{ gap: 12, minWidth: 0 }}>{back && <button type="button" className="iconbtn" onClick={back} aria-label="Go back"><Ic n="back" /></button>}<div style={{ minWidth: 0 }}><h2 className="d" style={{ color: 'var(--ink)' }}>{title}</h2>{sub && <div className="xs muted">{sub}</div>}</div></div>{right}
  </div>
);
/* A back button that stays on screen while the page scrolls (for pages with a picture header instead of a title bar). */
export const BackDock = ({ onClick, label = 'Go back' }) => <div className="backdock"><button type="button" className="iconbtn glass" aria-label={label} onClick={onClick}><Ic n="back" /></button></div>;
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
        {title == null && !flush && onBack && <BackDock onClick={onBack} />}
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
  const box = useRef(null);
  useEffect(() => { const k = e => e.key === 'Escape' && close(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [close]);
  /* The cursor moves into the sheet when it opens, stays inside while Tab is used, and goes back to the button that opened it. */
  useEffect(() => {
    const el = box.current; if (!el) return undefined; const prev = document.activeElement;
    if (!el.contains(document.activeElement)) { const h = el.querySelector('h1,h2,h3'); const t = h || el; t.setAttribute('tabindex', '-1'); try { t.focus({ preventScroll: true }); } catch (e) { /* not focusable */ } }
    const trap = e => { if (e.key !== 'Tab') return; const f = [...el.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(n => n.offsetParent !== null); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } };
    el.addEventListener('keydown', trap);
    return () => { el.removeEventListener('keydown', trap); try { if (prev && prev !== document.body && document.contains(prev) && prev.focus) prev.focus({ preventScroll: true }); } catch (e) { /* the button is gone */ } };
  }, []);
  /* Rendered inside the phone frame, not inside the scrolling page, so it always opens where the user is looking. */
  const node = (<><div className="scrim" onClick={close} /><div ref={box} className={'sheet' + (tall ? ' tall' : '')} role="dialog" aria-modal="true" aria-label={label}><div className="grab" />{children}</div></>);
  const host = typeof document !== 'undefined' ? document.querySelector('.phone') : null;
  return host ? createPortal(node, host) : node;
};
export const Confirm = ({ title, text, confirm = 'Confirm', cancel = 'Not now', danger, onConfirm, onClose, children }) => (
  <Sheet close={onClose} label={title}>
    <h2 className="d" style={{ marginBottom: 6 }}>{title}</h2>{text && <p className="muted" style={{ marginBottom: 14, lineHeight: 1.45 }}>{text}</p>}{children}
    <div className="col" style={{ gap: 8, marginTop: 14 }}><button type="button" className={'btn' + (danger ? ' danger' : '')} onClick={() => { onConfirm(); }}>{confirm}</button><button type="button" className="btn ghost" onClick={onClose}>{cancel}</button></div>
  </Sheet>
);
export const Phone = ({ dark, children, light, theme = 'garden' }) => {
  useFont(); const ref = useRef(), ui = useStore().ui, lang = ui.lang || 'en', text = ui.text || 'normal'; const acc = useAccess();
  useEffect(() => { try { const c = { garden: '#0B6B47', night: '#0C1511', contrast: '#000000', sunrise: '#B93A0A', ocean: '#0E7490', berry: '#6D28D9' }[theme] || '#0B6B47'; let m = document.querySelector('meta[name=theme-color]'); if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); } m.content = c; } catch (e) { /* */ } }, [theme]);
  useEffect(() => { if (!ref.current) return; const t = startTranslator(ref.current, () => lang); return () => t.stop(); }, [lang]);
  return (
  <div className="phone" ref={ref} data-dark={dark ? 1 : 0} data-theme={theme} data-text={text} data-access={acc.sr ? 'on' : 'off'}>
    <AccessLinks />
    <div className={'status' + (light ? ' on-img' : '')}><span>9:41</span><span style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
      <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx=".8" /><rect x="4.5" y="4.5" width="3" height="6.5" rx=".8" /><rect x="9" y="2" width="3" height="9" rx=".8" /><rect x="13.5" y="0" width="3" height="11" rx=".8" /></svg>
      <svg width="24" height="12" viewBox="0 0 24 12" fill="none" stroke="currentColor"><rect x=".5" y=".5" width="20" height="11" rx="3.3" opacity=".5" /><rect x="2" y="2" width="14" height="8" rx="2" fill="currentColor" stroke="none" /><rect x="22" y="4" width="1.6" height="4" rx=".8" fill="currentColor" stroke="none" opacity=".5" /></svg></span></div>
    {children}
    <ToastHost />
    <Announcer />
    <PayGate />
    <PwaBar />
  </div>
  );
};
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
export function ChatSheet({ thread, me, title, sub, onClose, quick = [], calls = [], top = null }) {
  useNow();
  const s = useStore(), msgs = s.msgs[thread] || [], [t, setT] = useState(''), ref = useRef(), [re, setRe] = useState(null), [hl, setHl] = useState(null), [rec, setRec] = useState(null), [secs, setSecs] = useState(0), [q, setQ] = useState(''), [find, setFind] = useState(false);
  const mkey = (m, i) => m.id || 'i' + i;
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [msgs.length]);
  useEffect(() => { if (!rec) return; setSecs(0); const iv = setInterval(() => { const e = rec.elapsed(); setSecs(e); if (e >= VOICE_MAX_S) finish(true); }, 250); return () => clearInterval(iv); }, [rec]); // eslint-disable-line
  useEffect(() => () => { if (rec) rec.cancel(); }, []); // eslint-disable-line
  const send = (text) => { const v = (text ?? t).trim(); if (!v) return; const r = A.send(thread, me, v, { reply: re ? re.id : undefined }); if (r && r.error) return toast(r.error, 'error'); setT(''); setRe(null); };
  const begin = async () => { try { setRec(await startRecording()); } catch (e) { toast(e.message, 'error'); } };
  const finish = async keep => { const r = rec; if (!r) return; setRec(null); if (!keep) return r.cancel(); const v = await r.stop(); if (!v) return; const x = A.send(thread, me, '', { voice: v, reply: re ? re.id : undefined }); if (x && x.error) toast(x.error, 'error'); else setRe(null); };
  const jump = id => { const el = ref.current && ref.current.querySelector(`[data-mid="${id}"]`); if (!el) return toast('That message is no longer in this chat.'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setHl(id); setTimeout(() => setHl(h => (h === id ? null : h)), 1800); };
  const who = m => (m.from === me ? 'You' : m.from === 'system' ? 'FoodVerse' : m.from === 'customer' ? 'Customer' : m.from === 'restaurant' ? 'Restaurant' : m.from === 'courier' ? 'Courier' : m.from === 'chef' ? 'Chef' : String(m.from || ''));
  const needle = q.trim().toLowerCase(), hits = needle ? msgs.map((m, i) => ({ m, i })).filter(x => (x.m.text || '').toLowerCase().includes(needle)) : [];
  return (
    <Sheet close={onClose} tall label={`Chat with ${title}`}>
      <div className="row between" style={{ marginBottom: 10, gap: 8 }}><div style={{ minWidth: 0 }}><h2 className="d" style={{ fontSize: 19, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</h2>{sub && <div className="xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</div>}</div><div className="row" style={{ gap: 6, flexShrink: 0 }}><button type="button" className="iconbtn" onClick={() => { setFind(f => !f); setQ(''); }} aria-label="Search this chat" data-testid="chat-find"><Ic n="search" s={18} /></button><button type="button" className="iconbtn" onClick={onClose} aria-label="Close chat"><Ic n="x" s={18} /></button></div></div>
      {find && <div className="input" style={{ marginBottom: 8 }}><Ic n="search" s={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a message" aria-label="Find a message in this chat" autoFocus />{needle && <span className="xs muted" style={{ flexShrink: 0 }}>{hits.length ? `${hits.length} found` : 'None'}</span>}</div>}
      {find && hits.length > 0 && <div className="row" style={{ gap: 6, overflowX: 'auto', marginBottom: 8, paddingBottom: 2 }}>{hits.slice(-12).map(h => <button key={mkey(h.m, h.i)} type="button" className="pill" style={{ height: 30, maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => jump(mkey(h.m, h.i))}>{h.m.text.slice(0, 28)}</button>)}</div>}
      {calls.length > 0 && <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }} data-testid="call-row">{calls.map(c => <CallBtn key={c.to} order={c.order} to={c.to} label={c.label} role={me} disabled={c.disabled} why={c.why} />)}</div>}
      {top}
      <div ref={ref} className="col" style={{ flex: 1, overflow: 'auto', gap: 8, padding: '4px 0 8px' }} data-testid="chat-list">
        {!msgs.length && <div className="muted sm" style={{ textAlign: 'center', padding: '30px 20px' }}>No messages yet. Say hello.</div>}
        {msgs.map((m, i) => { const k = mkey(m, i), mine = m.from === me, sys = m.from === 'system'; return (<div key={k} data-mid={k} className="row" style={{ alignSelf: sys ? 'center' : mine ? 'flex-end' : 'flex-start', maxWidth: sys ? '94%' : '86%', gap: 4, alignItems: 'flex-end', flexDirection: mine ? 'row-reverse' : 'row' }}>
          <div style={{ minWidth: 0 }}>
            <div onDoubleClick={() => setRe({ id: m.id || k, from: m.from, text: m.text, voice: !!m.voice })} style={{ padding: '10px 13px', borderRadius: 18, borderBottomRightRadius: mine ? 5 : 18, borderBottomLeftRadius: mine ? 18 : 5, background: mine ? 'var(--btn)' : 'var(--surface)', color: mine ? 'var(--btn-ink)' : 'var(--ink)', boxShadow: hl === k ? '0 0 0 3px var(--brand2)' : 'var(--e1)', fontSize: 14.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.4, transition: 'box-shadow .3s' }}>
              {m.reply && <button type="button" onClick={() => jump(m.reply.id)} aria-label={`Go to the message you replied to, from ${who(m.reply)}`} data-testid="quote" style={{ display: 'block', width: '100%', textAlign: 'left', background: mine ? 'rgba(255,255,255,.16)' : 'var(--surface2)', color: 'inherit', border: 0, borderLeft: '3px solid var(--brand2)', borderRadius: 8, padding: '5px 8px', marginBottom: 6, fontSize: 12.5, lineHeight: 1.3, overflow: 'hidden' }}><b style={{ display: 'block' }}>{who(m.reply)}</b><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: .85 }}>{m.reply.voice ? 'Voice note' : m.reply.text}</span></button>}
              {m.voice ? <div data-testid="voice-note" style={{ minWidth: 190 }}><audio controls preload="metadata" src={m.voice.url} aria-label={`Voice note, ${clock(m.voice.dur)}`} style={{ width: '100%', maxWidth: 230, height: 36 }} /><div className="xs" style={{ opacity: .75, marginTop: 2 }}>Voice note · {clock(m.voice.dur)}</div></div> : m.text}
            </div>
            <div className="xs faint" style={{ marginTop: 2, textAlign: mine ? 'right' : 'left' }}>{ago(m.ts)}</div></div>
          <button type="button" className="iconbtn" aria-label={`Reply to this ${m.voice ? 'voice note' : 'message'}`} data-testid="reply-btn" onClick={() => setRe({ id: m.id || k, from: m.from, text: m.text, voice: !!m.voice })} style={{ width: 28, height: 28, minWidth: 28, flexShrink: 0, marginBottom: 18, opacity: .7 }}><Ic n="reply" s={14} /></button></div>); })}
      </div>
      {quick.length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>{quick.map(x => <button key={x} type="button" className="pill" style={{ height: 30, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onClick={() => send(x)}>{x}</button>)}</div>}
      {re && <div className="row" data-testid="reply-bar" style={{ gap: 8, alignItems: 'center', background: 'var(--surface2)', borderLeft: '3px solid var(--brand2)', borderRadius: 10, padding: '6px 10px', marginBottom: 8 }}><div style={{ minWidth: 0, flex: 1 }}><div className="xs" style={{ fontWeight: 700 }}>Replying to {who(re)}</div><div className="xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{re.voice ? 'Voice note' : re.text}</div></div><button type="button" className="iconbtn" aria-label="Cancel reply" onClick={() => setRe(null)} style={{ width: 30, height: 30 }}><Ic n="x" s={15} /></button></div>}
      {rec ? <div className="row" data-testid="rec-bar" style={{ gap: 8, alignItems: 'center' }}><button type="button" className="iconbtn" aria-label="Discard the recording" onClick={() => finish(false)} style={{ width: 48, height: 48 }}><Ic n="trash" s={19} /></button><div className="input grow" style={{ minHeight: 48, color: 'var(--spice)' }}><span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 10, background: 'var(--spice)', flexShrink: 0 }} /><b>Recording {clock(secs)}</b><span className="xs muted" style={{ marginLeft: 'auto' }}>max {clock(VOICE_MAX_S)}</span></div><button type="button" className="iconbtn" style={{ background: 'var(--btn)', color: 'var(--btn-ink)', width: 48, height: 48 }} aria-label="Send the voice note" onClick={() => finish(true)} data-testid="rec-send"><Ic n="send" s={19} /></button></div> :
      <form className="row" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); send(); }}>
        <div className="input grow" style={{ height: 'auto', minHeight: 48, padding: '10px 14px', alignItems: 'flex-end' }}><textarea rows={1} value={t} onChange={e => { setT(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(110, e.target.scrollHeight) + 'px'; }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} placeholder="Write a message" aria-label="Message" maxLength={4000} style={{ width: '100%' }} /></div>
        {t.trim() ? <button type="submit" className="iconbtn" style={{ background: 'var(--btn)', color: 'var(--btn-ink)', width: 48, height: 48 }} aria-label="Send"><Ic n="send" s={19} /></button>
          : <button type="button" className="iconbtn" style={{ background: 'var(--btn)', color: 'var(--btn-ink)', width: 48, height: 48, opacity: canRecord() ? 1 : .5 }} aria-label="Record a voice note" data-testid="mic" onClick={() => (canRecord() ? begin() : toast('Voice notes are not supported on this device or browser.', 'error'))}><Ic n="mic" s={19} /></button>}
      </form>}
    </Sheet>
  );
}

/* bell with a count of unread notifications */
export function Bell({ role, to = 'notifications' }) {
  const s = useStore(), nav = useNav(), n = (s.notifs[role] || []).filter(x => !x.read).length;
  return (<button type="button" className="iconbtn bellbtn" aria-label={n ? `Notifications, ${n} unread` : 'Notifications'} onClick={() => nav.go(to)}><Ic n="bell" />{n > 0 && <span className="bellcount" aria-hidden="true">{n > 99 ? '99+' : n}</span>}</button>);
}

/* ---------- shared screens used by every role ---------- */
function CsatRow({ id }) {
  const s = useStore(), t = (s.admin.tickets || []).find(x => x.id === id), [h, setH] = useState(0);
  if (!t) return null; if (t.csat) return <div className="xs muted" style={{ paddingLeft: 4 }}>Thanks for rating us {'★'.repeat(t.csat.stars)}</div>;
  return (<div className="row" style={{ gap: 4, paddingLeft: 4, alignItems: 'center' }} role="group" aria-label="Rate our support"><span className="xs muted">How did we do?</span>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" aria-label={n + ' star' + (n > 1 ? 's' : '')} style={{ fontSize: 22, lineHeight: 1, color: n <= h ? 'var(--gold, #E0A100)' : 'var(--ink3)', background: 'none', border: 0 }} onMouseEnter={() => setH(n)} onMouseLeave={() => setH(0)} onClick={() => { const r = A.desk.csat(id, n, ''); if (r && r.error) toast(r.error, 'error'); else toast('Thank you'); }}>{n <= h ? '★' : '☆'}</button>)}</div>);
}
export function NotificationsScreen({ role }) {
  useNow();
  const s = useStore(), nav = useNav(), list = [...(s.notifs[role] || [])].sort((a, b) => b.ts - a.ts);
  const open = n => { A.markRead(role, n.id); if (n.screen) nav.go(n.screen, n.params || {}); };
  const unread = list.filter(n => !n.read).length, [rp, setRp] = useState(null), [rt, setRt] = useState('');
  return (
    <Page title="Notifications" back right={unread ? <button type="button" className="link" onClick={() => { A.markAllRead(role); toast('All caught up'); }}>Mark all read</button> : null}>
      {!list.length ? <Empty icon="bell" title="Nothing yet" text="Order updates, safety alerts and offers will show up here." /> :
        <div className="pad col" style={{ gap: 10 }}>{list.map(n => (
          <div key={n.id} className="col" style={{ gap: 6 }}><button type="button" className="card row" onClick={() => open(n)} style={{ padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start', boxShadow: n.read ? 'var(--e1)' : 'inset 0 0 0 1.5px var(--brand2),var(--e1)' }}>
            <div className="ico-tile" style={n.read ? undefined : { background: 'var(--btn)', color: 'var(--btn-ink)' }}><Ic n={n.icon || 'bell'} s={19} /></div>
            <div className="grow"><div className="row between" style={{ alignItems: 'flex-start' }}><b style={{ fontSize: 15 }}>{n.title}</b>{!n.read && <Dot c="var(--spice)" />}</div><div className="sm muted" style={{ margin: '2px 0 4px', lineHeight: 1.4 }}>{n.body}</div><div className="xs faint">{ago(n.ts)}{n.noReply ? ' · From FoodVerse, no reply needed' : ''}</div></div>
          </button>{n.csat && <CsatRow id={n.csat} />}{n.url && <div className="row" style={{ paddingLeft: 4 }}><a className="link" href={n.url} target="_blank" rel="noopener noreferrer" onClick={() => A.markRead(role, n.id)}>Join the meeting</a></div>}{n.thread && !n.noReply && <div className="row" style={{ gap: 8, alignItems: 'center', paddingLeft: 4 }}><button type="button" className="link" onClick={() => { setRp(n); setRt(''); }}>Reply to {n.from || 'FoodVerse support'}</button>{(s.admin.msgs || []).filter(m => m.thread === n.thread && m.dir === 'in').slice(-1).map(m => <span key={m.id} className="xs muted">You replied: {m.text.slice(0, 40)}{m.text.length > 40 ? '…' : ''}</span>)}</div>}</div>))}</div>}
    {rp && <Sheet title={'Reply to ' + (rp.from || 'FoodVerse support')} onClose={() => setRp(null)}><div className="col" style={{ gap: 10 }}><div className="sm muted">{rp.body}</div><textarea className="input" rows={4} value={rt} onChange={e => setRt(e.target.value)} placeholder="Write your reply" aria-label="Your reply" style={{ width: '100%', borderRadius: 14, padding: 12 }} /><button type="button" className="btn" disabled={!rt.trim()} onClick={() => { const r = A.replySupport(role, rp.thread, rt); if (r && r.error) return toast(r.error, 'error'); toast('Reply sent'); setRp(null); }}>Send reply</button></div></Sheet>}
    </Page>
  );
}

function MyRequests({ role }) {
  useNow();
  const s = useStore(), [cur, setCur] = useState(null), [txt, setTxt] = useState(''), mine = (s.admin.tickets || []).filter(t => t.role === role).slice(0, 8);
  if (!mine.length) return null;
  const nm = { open: 'We are on it', waiting: 'Waiting for your reply', solved: 'Solved' };
  return (<div className="col" style={{ gap: 8 }}><h2 className="d" style={{ fontSize: 17 }}>Your requests</h2>
    <List>{mine.map(t => { const th = (s.admin.msgs || []).filter(m => m.thread === 'T:' + t.id); return (<div key={t.id}><button type="button" className="listrow" aria-expanded={cur === t.id} onClick={() => { setCur(cur === t.id ? null : t.id); setTxt(''); }}><div className="grow"><b>{t.topic}</b><div className="xs muted">{t.id} · {nm[t.status]}</div></div><Ic n={cur === t.id ? 'up' : 'down'} s={18} c="var(--ink3)" /></button>
      {cur === t.id && <div className="col" style={{ padding: '0 16px 16px', gap: 8 }}>{th.map(m => <div key={m.id} className="sm" style={{ background: m.dir === 'in' ? 'var(--surface2)' : 'transparent', borderRadius: 12, padding: m.dir === 'in' ? 10 : 0 }}><b>{m.dir === 'in' ? 'You' : 'FoodVerse support'}</b> <span className="xs muted">{ago(m.ts)}</span><div style={{ whiteSpace: 'pre-wrap', marginTop: 2 }}>{m.text}</div></div>)}
        <textarea className="ta" value={txt} onChange={e => setTxt(e.target.value)} placeholder={t.status === 'solved' ? 'Not solved? Tell us what is still wrong' : 'Add to this request'} aria-label="Add to this request" />
        <button type="button" className="btn sm" disabled={!txt.trim()} onClick={() => { const r = A.replySupport(role, 'T:' + t.id, txt); if (r && r.error) return toast(r.error, 'error'); setTxt(''); toast('Sent. We have reopened it.'); }}>Send</button></div>}</div>); })}</List></div>);
}

export function HelpScreen({ role }) {
  const st = useStore(), faqs = [...(FAQS[role] || []), ...((st.admin.kb || []).filter(a => a.published).map(a => [a.title, a.body]))], [open, setOpen] = useState(0), [topic, setTopic] = useState(null), [text, setText] = useState(''), [done, setDone] = useState(null);
  const topics = { customer: ['Order problem', 'Payment', 'Allergy or safety', 'Chef booking', 'Something else'], restaurant: ['Orders', 'Menu and AI search', 'Payouts', 'Something else'], courier: ['A delivery', 'Payouts', 'Documents', 'Safety', 'Something else'], chef: ['A booking', 'Contract rules', 'Payouts', 'Safety', 'Something else'] }[role] || ['Something else'];
  const send = () => { if (!topic) return toast('Pick a topic first', 'error'); if (text.trim().length < 10) return toast('Add a few more details so we can help', 'error'); setDone(A.ticket(role, topic, text.trim())); };
  return (
    <Page title="Help and support" back>
      <div className="pad col" style={{ gap: 14 }}>
        <Banner kind="danger" icon="phone"><b>Allergic reaction or emergency?</b> Call <a href="tel:112" onClick={() => toast("Dial 112 on your phone if nothing opens")} style={{ textDecoration: 'underline' }}>112</a> or go to the nearest hospital first. Report to us afterwards.</Banner>
        <List>{faqs.map(([q, a], i) => (
          <div key={q}><button type="button" className="listrow" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}><div className="grow" style={{ fontWeight: 600 }}>{q}</div><Ic n={open === i ? 'up' : 'down'} s={18} c="var(--ink3)" /></button>{open === i && <div className="sm muted" style={{ padding: '0 16px 16px', lineHeight: 1.5 }}>{a}</div>}</div>))}</List>
        <MyRequests role={role} />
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
export function WithdrawSheet({ role, bal, bank, onClose, start = '' }) {
  const cfg = PAY_CFG[role], [v, setV] = useState(start ? String(start) : ''), [err, setErr] = useState(''), amt = Number(v) || 0;
  const [busy, setBusy] = useState(false), go = async () => { setBusy(true); const r = await cfg.withdraw(amt); setBusy(false); if (r.error) return setErr(r.error); toast(`${naira(amt)} on its way to ${bank.bank}`); onClose(); };
  return (
    <Sheet close={onClose} label="Withdraw">
      <h2 className="d">Withdraw</h2><div className="muted sm" style={{ margin: '2px 0 14px' }}>Available <b className="num" style={{ color: 'var(--ink)' }}>{naira(bal)}</b></div>
      <Field label="Amount" error={err}><TextInput inputMode="numeric" value={v} onChange={e => { setErr(''); setV(e.target.value.replace(/\D/g, '')); }} placeholder="0" icon="wallet" aria-label="Amount" autoFocus /></Field>
      <div className="row" style={{ gap: 8, marginBottom: 14 }}>{[5000, 10000].filter(x => x <= bal).map(x => <button type="button" key={x} className="pill" style={{ height: 32 }} onClick={() => setV(String(x))}>{naira(x)}</button>)}<button type="button" className="pill" style={{ height: 32 }} onClick={() => setV(String(bal))}>All</button></div>
      <div className="tonal col" style={{ padding: 14, gap: 6, marginBottom: 14 }}><div className="row between sm"><span className="muted">To</span><b>{bank.bank} {maskAcct(bank.acct)}</b></div><div className="row between sm"><span className="muted">Fee</span><b className="num">{naira(50)}</b></div><div className="row between sm"><span className="muted">You receive</span><b className="num">{naira(Math.max(0, amt - 50))}</b></div></div>
      <button type="button" className="btn" onClick={go} disabled={!amt || busy}>{busy ? 'Sending…' : 'Withdraw ' + (amt ? naira(amt) : '')}</button>
    </Sheet>
  );
}
export function PayoutsScreen({ role, back = true }) {
  useNow();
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
        <Box title="History" flush>
        {!hist.length ? <div className="muted sm" style={{ textAlign: 'center', padding: 16 }}>No payouts yet.</div> : <List>{hist.map(p => <div key={p.id} className="listrow"><div className="ico-tile" style={p.status === 'Paid' ? { background: 'var(--ok-bg)', color: 'var(--ok)' } : p.status === 'Failed' ? { background: 'var(--danger-bg, #fde8e6)', color: 'var(--danger)' } : { background: 'var(--gold-bg)', color: 'var(--gold)' }}><Ic n={p.status === 'Paid' ? 'check' : p.status === 'Failed' ? 'alert' : 'clock'} s={18} w={2.4} /></div><div className="grow"><b className="num sm">{naira(p.amount)}</b><div className="xs muted">{p.id} · {ago(p.ts)}</div>{p.status === 'Failed' && <div className="xs" role="status">The bank did not accept this transfer.{p.returned ? ' The money is back in your balance.' : ''} Check your account details{p.id === (hist.find(x => x.status === 'Failed') || {}).id && hist[0].id === p.id && bal >= 1000 ? <>, then <button type="button" className="link" onClick={() => setWd(p.amount > bal ? bal : p.amount)}>withdraw again</button></> : ''}.</div>}</div><Pill kind={p.status === 'Paid' ? 'ok' : p.status === 'Failed' ? 'danger' : 'gold'}>{p.status}</Pill></div>)}</List>}
        </Box>
      </div>
      {wd && <WithdrawSheet role={role} bal={bal} bank={bank} start={typeof wd === 'number' ? wd : ''} onClose={() => setWd(false)} />}
      {bk && <BankSheet role={role} bank={bank} onClose={() => setBk(false)} />}
    </Page>
  );
}

const DOC_STATUS = { verified: ['ok', 'Verified', 'check'], expiring: ['gold', 'Expiring soon', 'clock'], review: ['gold', 'In review', 'clock'], expired: ['danger', 'Expired', 'alert'], missing: ['danger', 'Missing', 'alert'] };
export function DocumentsScreen({ role }) {
  const s = useStore(), docs = role === 'courier' ? s.courier.docs : role === 'restaurant' ? s.rest.docs : s.chefAcct.docs, kind = role === 'courier' ? 'courier' : role === 'restaurant' ? 'restaurant' : 'chef', [up, setUp] = useState(null), [file, setFile] = useState(''), [fobj, setFobj] = useState(null), [exp, setExp] = useState('');
  const today = new Date().toISOString().slice(0, 10);
  const needExp = d => d.exp !== null && d.id !== 'nin' && d.id !== 'id';
  const stOf = d => docState(d);
  const submit = () => { if (!file) return toast('Choose a file first', 'error'); if (needExp(up) && (!exp || exp <= today)) return toast('Enter an expiry date in the future', 'error'); const done = data => { A.uploadDoc(kind, up.id, exp || undefined, { name: fobj.name, kb: Math.max(1, fobj.size / 1024 | 0), type: fobj.type, data }); }; if (/^image\//.test(fobj.type)) fileToDataUrl(fobj, 1100, 0.7).then(done).catch(() => done(null)); else if (fobj.size < 1200000) { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => done(null); r.readAsDataURL(fobj); } else done(null); toast('Uploaded. Review takes up to 2 business days.'); setUp(null); setFile(''); setExp(''); };
  return (
    <Page title="Documents" back sub="Keep these valid to keep working">
      <div className="pad col" style={{ gap: 12 }}>
        {docs.some(d => stOf(d) === 'expired') && <Banner kind="danger" icon="alert">A document has expired. Renew it now: requests and listings can be paused.</Banner>}
        {!docs.some(d => stOf(d) === 'expired') && docs.some(d => stOf(d) === 'expiring') && <Banner kind="gold">A document is close to expiring. Renew it before it lapses.</Banner>}
        <List>{docs.map(d => { const [k, l, ic] = DOC_STATUS[stOf(d)] || DOC_STATUS.missing, dl = daysLeft(d.exp); return (
          <div key={d.id} className="listrow"><div className="ico-tile"><Ic n="file" s={19} /></div><div className="grow"><b className="sm">{d.name}</b><div className="xs" style={{ color: k === 'danger' ? 'var(--danger)' : k === 'gold' && stOf(d) === 'expiring' ? 'var(--gold)' : 'var(--ink3)', fontWeight: stOf(d) === 'expired' || stOf(d) === 'expiring' ? 700 : 400 }}>{d.exp ? 'Valid to ' + fmtDate(d.exp) + (dl !== null && dl <= 30 ? (dl < 0 ? ` · expired ${-dl} day${dl === -1 ? '' : 's'} ago` : ` · ${dl} day${dl === 1 ? '' : 's'} left`) : '') : 'No expiry'}</div></div><Pill kind={k} icon={ic}>{l}</Pill>
            {(stOf(d) === 'expiring' || stOf(d) === 'expired' || stOf(d) === 'missing') && <button type="button" className="link xs" onClick={() => { setUp(d); setFile(''); setExp(''); }}>{d.status === 'missing' ? 'Upload' : 'Renew'}</button>}</div>); })}</List>
        <Note>Tap a status to see the file we have. Documents are stored encrypted and only used for verification.</Note>
      </div>
      {up && <Sheet close={() => setUp(null)} label={`Upload ${up.name}`}>
        <h2 className="d" style={{ marginBottom: 4 }}>{up.status === 'missing' ? 'Upload' : 'Renew'} {up.name.toLowerCase()}</h2><p className="muted sm" style={{ marginBottom: 14 }}>A clear photo or PDF, all four corners visible.</p>
        <label className="card row" style={{ padding: 16, gap: 12, cursor: 'pointer', marginBottom: 12, boxShadow: 'inset 0 0 0 1.5px var(--line)', position: 'relative', overflow: 'hidden' }}><div className="ico-tile"><Ic n="upload" s={19} /></div><div className="grow"><b className="sm">{file || 'Choose a photo or PDF'}</b><div className="xs muted">JPG, PNG or PDF · up to 8 MB</div></div><input type="file" accept="image/*,application/pdf,.pdf,.jpg,.jpeg,.png" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', fontSize: 0 }} onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; setFile(f ? f.name : ''); setFobj(f || null); }} aria-label="Choose file" /></label>
        {needExp(up) && <Field label="New expiry date"><DateInput min={today} value={exp} onChange={setExp} label="Expiry date" /></Field>}
        <button type="button" className="btn" onClick={submit}>Submit for review</button></Sheet>}
    </Page>
  );
}

/* Day / month / year selects: same order everywhere, no browser-locale surprises. value and onChange use ISO (yyyy-mm-dd). */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function DateInput({ value, onChange, min, label = 'Date', years = 3, off, snap }) {
  const pad = n => String(n).padStart(2, '0');
  const t = new Date(), base = value && /^\d{4}-\d\d-\d\d$/.test(value) ? value : '';
  const [y, m, d] = base ? base.split('-').map(Number) : [0, 0, 0];
  const y0 = t.getFullYear(), dim = y && m ? new Date(y, m, 0).getDate() : 31;
  const emit = (ny, nm, nd) => {
    if (!ny || !nm || !nd) return onChange('');
    const cap = Math.min(nd, new Date(ny, nm, 0).getDate());
    let v = `${ny}-${pad(nm)}-${pad(cap)}`;
    if (min && v < min) v = min;
    if (off && off(v)) v = (snap && snap(v)) || v;
    onChange(v);
  };
  const cls = 'input';
  const sel = { padding: '0 10px', appearance: 'auto' };
  return (
    <div className="row" style={{ gap: 8 }} role="group" aria-label={label}>
      <select className={cls} style={{ ...sel, flex: '0 0 74px' }} value={d || ''} onChange={e => emit(y || y0, m || t.getMonth() + 1, +e.target.value)} aria-label={label + ' day'}>
        <option value="" disabled>Day</option>{Array.from({ length: dim }, (_, i) => { const iso = y && m ? `${y}-${pad(m)}-${pad(i + 1)}` : '', no = off && iso && (off(iso) || (min && iso < min)); return <option key={i + 1} value={i + 1} disabled={!!no}>{i + 1}{off && iso && off(iso) ? ' (off)' : ''}</option>; })}
      </select>
      <select className={cls} style={{ ...sel, flex: 1 }} value={m || ''} onChange={e => emit(y || y0, +e.target.value, d || 1)} aria-label={label + ' month'}>
        <option value="" disabled>Month</option>{MON.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
      </select>
      <select className={cls} style={{ ...sel, flex: '0 0 88px' }} value={y || ''} onChange={e => emit(+e.target.value, m || 1, d || 1)} aria-label={label + ' year'}>
        <option value="" disabled>Year</option>{Array.from({ length: years + 1 }, (_, i) => <option key={y0 + i} value={y0 + i}>{y0 + i}</option>)}
      </select>
    </div>
  );
}

/* A small tap-to-open information card. */
export function InfoDrop({ title, icon = 'help', children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <button type="button" className="row between" aria-expanded={open} onClick={() => setOpen(!open)} style={{ width: '100%', padding: '12px 14px', textAlign: 'left', gap: 10 }}>
        <span className="row" style={{ gap: 10 }}><span className="ico-tile" style={{ width: 32, height: 32 }}><Ic n={icon} s={16} w={2.2} /></span><b className="sm">{title}</b></span>
        <Ic n={open ? 'up' : 'down'} s={18} c="var(--ink3)" />
      </button>
      {open && <div className="sm" style={{ padding: '0 14px 14px', lineHeight: 1.5, color: 'var(--ink2)' }}>{children}</div>}
    </div>
  );
}

/* Searchable picker. Choose from the list, or type a name that is not listed. */
export function SearchPick({ value, onChange, options, label = 'Choose', placeholder = 'Search', error }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState('');
  const list = options.filter(o => o.toLowerCase().includes(q.trim().toLowerCase())), exact = options.some(o => o.toLowerCase() === q.trim().toLowerCase());
  const pick = v => { onChange(v); setOpen(false); setQ(''); };
  return (
    <div>
      <button type="button" className="input" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)} style={{ justifyContent: 'space-between', width: '100%', textAlign: 'left', ...(error ? { boxShadow: 'inset 0 0 0 2px var(--danger)' } : null) }}><span style={{ color: value ? 'var(--ink)' : 'var(--ink3)' }}>{value || label}</span><Ic n={open ? 'up' : 'down'} s={18} c="var(--ink3)" /></button>
      {open && <div className="card" style={{ padding: 8, marginTop: 6, boxShadow: 'var(--e2)' }}>
        <TextInput icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoFocus />
        <div role="listbox" style={{ maxHeight: 190, overflow: 'auto', marginTop: 6 }}>
          {list.map(o => <button key={o} type="button" role="option" aria-selected={o === value} className="row between" style={{ width: '100%', padding: '10px 8px', textAlign: 'left' }} onClick={() => pick(o)}><span className="sm">{o}</span>{o === value && <Ic n="check" s={16} w={2.6} c="var(--brand2)" />}</button>)}
          {!list.length && <div className="xs muted" style={{ padding: 8 }}>No bank matches "{q}".</div>}
          {q.trim().length > 1 && !exact && <button type="button" className="row" style={{ width: '100%', padding: '10px 8px', gap: 8, textAlign: 'left', color: 'var(--brand2)', fontWeight: 600 }} onClick={() => pick(q.trim())}><Ic n="plus" s={16} w={2.4} />Use "{q.trim()}" (not listed)</button>}
        </div>
      </div>}
    </div>
  );
}

/* Highlights exactly what a proposal changes, so the person receiving it can find it at a glance. */
export const ChangeRow = ({ label, from, to }) => {
  const up = typeof from === 'number' && typeof to === 'number' ? to > from : null;
  return (
    <div className="chg" role="group" aria-label={`Changed: ${label}`}>
      <span className="chg-tag">CHANGED</span>
      <div className="row between" style={{ gap: 10, alignItems: 'center' }}>
        <span style={{ fontWeight: 600 }}>{label}</span>
        <span className="row" style={{ gap: 8 }}><s className="chg-old num">{typeof from === 'number' ? naira(from) : from}</s><Ic n="next" s={14} c="var(--ink3)" /><b className="chg-new num">{typeof to === 'number' ? naira(to) : to}</b>{up !== null && <span className="xs" style={{ fontWeight: 700, color: up ? 'var(--danger)' : 'var(--ok)' }}>{up ? '+' : '−'}{naira(Math.abs(to - from))}</span>}</span>
      </div>
    </div>
  );
};
export const ChangeNote = ({ title = 'Change requested', children }) => (
  <div className="chg" role="note" style={{ margin: 0 }}><span className="chg-tag">{title.toUpperCase()}</span><div className="sm" style={{ marginTop: 2 }}>{children}</div></div>
);

/* Asks for the payment password when a payment is blocked because one is set. Lives inside the phone so it shows over any screen. */
export function PayGate() {
  const ui = useStore().ui, [v, setV] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  if (!ui.payAsk) return null;
  const go = async e => { e && e.preventDefault(); setBusy(true); const r = await A.payPw.verify(v); setBusy(false); if (r.error) return setErr(r.error); setV(''); setErr(''); toast('Payment password accepted. Tap again to continue.'); };
  return (<Sheet close={() => { setV(''); setErr(''); A.payPw.close(); }} label="Payment password"><form onSubmit={go} className="col" style={{ gap: 12 }} data-testid="paygate">
    <h3 style={{ margin: 0 }}>Enter your payment password</h3><div className="sm muted">This is the extra password you set for payments. It is different from the one you use to sign in.</div>
    <input className="input" type="password" autoComplete="off" autoFocus placeholder="Payment password" aria-label="Payment password" value={v} onChange={e => { setV(e.target.value); setErr(''); }} data-testid="paygate-input" />
    {err && <div className="sm" role="alert" style={{ color: 'var(--danger, #c0392b)' }}>{err}</div>}
    <button type="submit" className="btn" disabled={!v || busy}>Confirm</button><button type="button" className="link xs" onClick={() => { setV(''); setErr(''); A.payPw.close(); }}>Cancel</button></form></Sheet>);
}
