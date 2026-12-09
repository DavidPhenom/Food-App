import React, { useEffect, useRef, useState } from 'react';
import * as ReactDOM from 'react-dom/client';
import './styles/app.css';
import './styles/tw.css';
import { A, useStore, srvHooks, storeReady } from './store';
import { NavProvider, useNav } from './core/nav';
import { Phone, Tabbar, Ic, toast } from './core/ui';
import { ShiftWatch } from './apps/courshifts';
import { AttentionWatcher, CustomerAlertWatcher } from './apps/attention';
import { RiderBeacon } from './core/beacon';
import { CallHost } from './apps/callui';
import { ThemeSheet, themeOf } from './core/themes';
import { APPS, NOTES, DEMO, loadApp } from './apps';
import { startPwa } from './core/pwa';
import { seedApi } from './core/config';
import { ScreenWatcher } from './core/access';
const AdminConsole = React.lazy(() => import('./apps/admin').then(m => ({ default: m.AdminConsole })));
import { Guard } from './apps/admin/ui';
import { AdminSignIn, isAdminPage } from './apps/adminlogin';
import { isProduction } from './core/config';
import { approve } from './core/biometric';
import { announce, registerVoice } from './core/access';
import { doVoice } from './apps/voiceaction';
import { TourHost } from './core/tour';
import { AlertCenter } from './core/voicealert';

seedApi();
startPwa();
srvHooks.error = m => { if (/payment password/i.test(String(m))) A.payPw.ask(); toast(m, 'error'); };
srvHooks.info = m => toast(m);
/* a payment needs a fingerprint or face: say so (for screen readers too), let the phone approve this exact request, then it is sent again */
registerVoice(doVoice);
srvHooks.bio = async (method, path, body, call) => { announce('Approve this payment with your fingerprint or face.', { urgent: true }); return approve(call, method, path, body); };

class Boundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { try { console.error(err); } catch (e) { /* */ } }
  render() {
    if (!this.state.err) return this.props.children;
    return (<div className="page"><div className="screen no-nav col" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 30 }}>
      <Ic n="alert" s={40} c="var(--danger)" /><h2 className="d" style={{ margin: '14px 0 6px' }}>Something went wrong</h2><p className="muted sm" style={{ marginBottom: 16 }}>This screen hit a problem. Your data is safe.</p>
      <button type="button" className="btn sm" onClick={() => { this.setState({ err: null }); this.props.onReset && this.props.onReset(); }}>Back to start</button></div></div>);
  }
}

function ThemeHost({ onClose }) { const [ready, setReady] = useState(false); useEffect(() => { setReady(true); }, []); return ready ? <ThemeSheet onClose={onClose} /> : null; }
let quotaShown = 0;
if (typeof window !== 'undefined') window.addEventListener('fv-storage', e => toast('Saved-data space is ' + Math.round(e.detail * 100) + '% full. Open Profile or Settings and tap Free up space.'));
if (typeof window !== 'undefined') window.addEventListener('fv-quota', () => { if (Date.now() - quotaShown > 30000) { quotaShown = Date.now(); toast('Browser storage is full, so recent changes may not survive a reload. Remove some photos or reset the demo.', 'error'); } });

/* If the admin console draws nothing, say so on screen with the numbers needed to find out why, and offer a way out. */
let lastErr = '';
if (typeof window !== 'undefined') { window.addEventListener('error', e => { lastErr = String((e && (e.message || (e.error && e.error.message))) || '').slice(0, 200); }); window.addEventListener('unhandledrejection', e => { lastErr = String((e && e.reason && e.reason.message) || e.reason || '').slice(0, 200); }); }
function AdminHealth() {
  const [bad, setBad] = useState(null);
  useEffect(() => { const t = setTimeout(() => { const c = document.querySelector('.av-content'), a = document.querySelector('.adm'), txt = c ? c.innerText.trim() : '', ah = a ? Math.round(a.getBoundingClientRect().height) : 0, ch = c ? Math.round(c.getBoundingClientRect().height) : 0;
    if (!a || !c || txt.length < 15 || ah < 200 || ch < 40) { const d = q => { const e = document.querySelector(q); if (!e) return q + ' none'; const r = e.getBoundingClientRect(), k = getComputedStyle(e); return `${q} ${k.display}/${k.position} y${Math.round(r.top)} h${Math.round(r.height)} op${k.opacity} vis${k.visibility}`; };
      setBad({ w: window.innerWidth, h: window.innerHeight, shell: !!a, content: !!c, chars: txt.length, ah, ch, err: lastErr, more: ['.adm', '.av-side', '.av-main', '.av-top', '.av-content'].map(d).join(' | ') + ` | scrollY ${Math.round(window.scrollY)} docH ${document.documentElement.scrollHeight} dpr ${window.devicePixelRatio} ${(navigator.userAgent.match(/(iPhone|iPad|Android|Macintosh|Windows)[^;)]*/) || [''])[0]}` }); } }, 2500); return () => clearTimeout(t); }, []);
  if (!bad) return null;
  return (<div role="alert" style={{ position: 'fixed', left: 12, right: 12, bottom: 70, zIndex: 9999, background: '#fff', color: '#14211B', border: '2px solid #B42318', borderRadius: 14, padding: 14, fontSize: 14, boxShadow: '0 10px 30px rgba(0,0,0,.3)' }}>
    <b>The admin console did not draw properly.</b>
    <div style={{ fontSize: 12, margin: '6px 0', fontFamily: 'monospace', wordBreak: 'break-word' }}>window {bad.w}×{bad.h} · shell {String(bad.shell)} · content {String(bad.content)} · text {bad.chars} chars · height {bad.ah}px · content height {bad.ch}px{bad.err ? ' · last error: ' + bad.err : ''}<br />{bad.more}</div>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button type="button" onClick={() => window.location.reload()} style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #ccc', background: '#fff' }}>Reload</button>
      <button type="button" onClick={() => { A.reset(); window.location.reload(); }} style={{ padding: '8px 12px', borderRadius: 10, border: 0, background: '#B42318', color: '#fff' }}>Reset saved demo data</button></div>
  </div>);
}

function Stage({ app, role, dark, navRef, onScreen }) {
  const nav = useNav(), s = useStore(), th = themeOf(s);
  navRef.current = nav;
  if (typeof window !== 'undefined' && window.__FV_TEST__ === 1) { window.__fvnav = nav; window.__fvapps = APPS; }
  useEffect(() => { onScreen(nav.screen); }, [nav.screen]);
  const Screen = app.screens[nav.screen] || (() => null);
  const badges = app.badges ? app.badges(s) : {};
  return (
    <Phone dark={dark || th.dark} theme={th.id} light={nav.light}>
      <ScreenWatcher />
      <Boundary key={nav.rev + nav.screen} onReset={() => nav.reset(app.root)}><Screen key={nav.screen + JSON.stringify(nav.params)} /></Boundary>
      {['restaurant', 'courier', 'chef', 'caterer'].includes(role) && <AttentionWatcher role={role} />}
      {['customer', 'restaurant', 'courier', 'chef', 'caterer'].includes(role) && <AlertCenter role={role} />}
      {['customer', 'restaurant', 'courier'].includes(role) && <CallHost role={role} />}
      {role === 'courier' && s.courier.online && <RiderBeacon />}
      {role === 'courier' && <ShiftWatch />}
      {['customer', 'restaurant', 'courier', 'chef', 'caterer', 'partner'].includes(role) && <CustomerAlertWatcher role={role} />}
      {['customer', 'restaurant', 'courier', 'chef', 'caterer', 'partner', 'crew'].includes(role) && <TourHost role={role} hasTabs={!!nav.tab} />}
      {nav.tab && <Tabbar tabs={app.tabs.filter(t => !t.show || t.show(s))} cur={nav.tab} go={id => nav.reset(id)} badges={badges} />}
    </Phone>
  );
}

const ROLE_LABEL = { customer: 'Customer', restaurant: 'Restaurant', courier: 'Courier', chef: 'Chef', caterer: 'Caterer', crew: 'Crew', partner: 'Partner', admin: 'Admin' };
let hadSession = false;

function LoadingApp({ what }) { return <div role="status" aria-live="polite" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', color: 'var(--page-ink2, #55655D)', font: '500 15px system-ui' }}>Opening {what}…</div>; }
function LoadFailed({ onRetry }) { return <div role="alert" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', textAlign: 'center', padding: 24 }}><div><p style={{ marginBottom: 12 }}>This part could not be downloaded. Check your connection.</p><button type="button" className="btn sm" onClick={onRetry}>Try again</button></div></div>; }
/* waits for the role's app to download the first time it is opened, then hands over */
function Studio() {
  const role = useStore().session.role, key = role || 'auth', [, bump] = useState(0), [bad, setBad] = useState(0), app = APPS[key];
  useEffect(() => { if (!app) loadApp(key).then(() => bump(x => x + 1)).catch(() => setBad(-1)); }, [key, app, bad]);
  useEffect(() => { const idle = window.requestIdleCallback || (f => setTimeout(f, 1500)); const h = idle(() => { loadApp('customer').catch(() => {}); }); return () => { (window.cancelIdleCallback || clearTimeout)(h); }; }, []);
  if (!app) return bad === -1 ? <LoadFailed onRetry={() => setBad(1)} /> : <LoadingApp what="the app" />;
  return <StudioInner />;
}
function StudioInner() {
  const [cur, setCur] = useState(null), [wantAdmin] = useState(isAdminPage);
  const s = useStore(), role = s.session.role, navRef = useRef(null), [dark, setDark] = useState(false), [themeOpen, setThemeOpen] = useState(false);
  const key = role || 'auth', app = APPS[key];
  if (role && !s.session.guest) hadSession = true;
  const start = role ? app.root : (hadSession ? 'login' : 'onb1');
  useEffect(() => { const t = setInterval(() => A.tick(), 1000); return () => clearInterval(t); }, []);
  const loginAs = r => { if (s.session.role === r) { setPanel(false); return; } setPanel(false); const x = A.login(DEMO[r], 'foodverse'); if (x.error) toast(x.error, 'error'); };
  const pending = s.applications.filter(a => a.status !== 'approved');
  const note = (NOTES[key] || {})[cur] || [];
  const menu = (app.menu || []);
  const jump = ([id, , p]) => { if (navRef.current) navRef.current.reset(id, typeof p === 'function' ? p(s) : (p || {})); setPanel(false); };
  const [mob, setMob] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(max-width:720px)').matches), [panel, setPanel] = useState(false);
  useEffect(() => { const m = matchMedia('(max-width:720px)'), f = () => setMob(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  const label = (menu.find(m => m[0] === cur) || [])[1] || cur;
  if (wantAdmin && role !== 'admin') return <AdminSignIn />;
  if (role === 'admin') {
    return (<><Guard onReset={() => A.reset()}><React.Suspense fallback={<LoadingApp what="the admin console" />}><AdminConsole dark={dark || !!s.ui.dark} /></React.Suspense></Guard><AdminHealth />
      {!isProduction() && <div className="adm-demo" role="group" aria-label="Open as">{Object.keys(ROLE_LABEL).map(r => <button key={r} type="button" aria-pressed={role === r} onClick={() => loginAs(r)}>{ROLE_LABEL[r]}</button>)}<button type="button" onClick={() => setDark(!dark)} aria-pressed={dark} aria-label="Toggle dark mode"><Ic n={dark ? 'sun' : 'moon'} s={14} /></button></div>}</>);
  }
  return (
    <div className={'shell' + (mob ? ' mob' : '') + (mob && panel ? ' open' : '') + (isProduction() ? ' prod' : '')}>
      {mob && !isProduction() && <button type="button" className="demo-fab" onClick={() => setPanel(!panel)} aria-label={panel ? 'Back to the app' : 'Demo controls'}>{panel ? 'Back to app' : 'Switch app'}</button>}
      <header className="topbar">
        <div className="logo"><i><Ic n="utensils" s={19} c="#fff" w={2} /></i>FoodVerse <span style={{ fontWeight: 500, fontSize: 14, color: 'var(--page-ink2)' }}>working prototype</span></div>
        <div className="seg" role="group" aria-label="Open as">{Object.keys(ROLE_LABEL).map(r => <button key={r} type="button" aria-pressed={role === r} onClick={() => loginAs(r)}>{ROLE_LABEL[r]}</button>)}</div>
        <div className="tools"><button type="button" className="chip-btn" onClick={() => setDark(!dark)} aria-pressed={dark}><Ic n={dark ? 'sun' : 'moon'} s={14} style={{ display: 'inline', verticalAlign: -2, marginRight: 6 }} />{dark ? 'Light app' : 'Dark app'}</button></div>
      </header>
      <aside className="side">
        <div className="demo-card">
          <h3 style={{ margin: '0 0 8px' }}>Demo controls</h3>
          <label className="sw"><input type="checkbox" checked={!!s.auto} onChange={e => { A.setAuto(e.target.checked); toast(e.target.checked ? 'Auto-play on. Other roles respond for you.' : 'Auto-play off'); }} /><span><b style={{ color: 'var(--page-ink)' }}>Auto-play other roles</b><br />Whichever role you are not playing answers for itself, so one person can watch a whole order, booking or event. Switch it off to do every step yourself.</span></label>
          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}><button type="button" className="chip-btn" onClick={() => { A.logout(); }}>Sign out</button><button type="button" className="chip-btn" onClick={() => { A.reset(); toast('Demo data reset'); }}>Reset data</button></div>
          <small>Demo password for every account: <b>foodverse</b></small>
        </div>
        {pending.length > 0 && <div className="demo-card"><h3 style={{ margin: '0 0 8px' }}>Pending partner applications</h3>{pending.map(a => <div key={a.ref} className="row" style={{ justifyContent: 'space-between', gap: 8, padding: '6px 0', fontSize: 13 }}><span style={{ minWidth: 0 }}><b>{a.ref}</b> · {a.role}<br /><span style={{ color: 'var(--page-ink2)' }}>{a.business || a.name}</span></span><button type="button" className="chip-btn" onClick={() => { A.approveApplication(a.ref); toast(`Approved. ${a.email} now chooses a password from the approval email.`); }}>Approve</button></div>)}</div>}
        {menu.length > 0 && <><h3>Jump to a screen</h3><ol>{menu.map(m => <li key={m[0]}><button type="button" aria-current={cur === m[0]} onClick={() => jump(m)}>{m[1]}</button></li>)}</ol></>}
      </aside>
      {themeOpen && <ThemeHost onClose={() => setThemeOpen(false)} />}
      <main className="stage"><NavProvider key={key} root={start} screens={app.screens} tabs={app.tabs}><Stage app={app} role={role} dark={dark || !!s.ui.dark} navRef={navRef} onScreen={setCur} /></NavProvider></main>
      <aside className="notes" aria-live="polite"><h3>What's designed here</h3><h2 className="d">{label || ' '}</h2><ul>{note.map((n, i) => <li key={i} dangerouslySetInnerHTML={{ __html: n }} />)}{!note.length && <li>Use the app as a real user. Everything is wired to the same data.</li>}</ul></aside>
    </div>
  );
}

/* wait for the saved copy to be read from IndexedDB, but never longer than 2 seconds, so a slow or blocked database cannot leave a blank page */
Promise.race([storeReady, new Promise(r => setTimeout(r, 2000))]).catch(() => {}).then(() => ReactDOM.createRoot(document.getElementById('root')).render(<Studio />));
