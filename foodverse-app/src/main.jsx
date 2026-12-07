import React, { useEffect, useRef, useState } from 'react';
import * as ReactDOM from 'react-dom/client';
import './styles/app.css';
import './styles/tw.css';
import { A, useStore } from './store';
import { NavProvider, useNav } from './core/nav';
import { Phone, Tabbar, Ic, toast } from './core/ui';
import { APPS, NOTES, DEMO } from './apps';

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

function Stage({ app, role, dark, navRef }) {
  const nav = useNav(), s = useStore();
  navRef.current = nav;
  const Screen = app.screens[nav.screen] || (() => null);
  const badges = app.badges ? app.badges(s) : {};
  return (
    <Phone dark={dark} light={nav.light}>
      <Boundary key={nav.rev + nav.screen} onReset={() => nav.reset(app.root)}><Screen key={nav.screen + JSON.stringify(nav.params)} /></Boundary>
      {nav.tab && <Tabbar tabs={app.tabs} cur={nav.tab} go={id => nav.reset(id)} badges={badges} />}
    </Phone>
  );
}

const ROLE_LABEL = { customer: 'Customer', restaurant: 'Restaurant', courier: 'Courier', chef: 'Chef' };
let hadSession = false;

function Studio() {
  const s = useStore(), role = s.session.role, navRef = useRef(null), [dark, setDark] = useState(false);
  const key = role || 'auth', app = APPS[key];
  if (role) hadSession = true;
  const start = role ? app.root : (hadSession ? 'login' : 'splash');
  useEffect(() => { const t = setInterval(() => A.tick(), 1000); return () => clearInterval(t); }, []);
  const loginAs = r => { if (s.session.role === r) { setPanel(false); return; } setPanel(false); const x = A.login(DEMO[r], 'foodverse'); if (x.error) toast(x.error, 'error'); };
  const pending = s.applications.filter(a => a.status !== 'approved');
  const cur = navRef.current && navRef.current.screen;
  const note = (NOTES[key] || {})[cur] || [];
  const menu = (app.menu || []);
  const jump = ([id, , p]) => { if (navRef.current) navRef.current.reset(id, typeof p === 'function' ? p(s) : (p || {})); setPanel(false); };
  const [mob, setMob] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(max-width:720px)').matches), [panel, setPanel] = useState(false);
  useEffect(() => { const m = matchMedia('(max-width:720px)'), f = () => setMob(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force(x => x + 1), 600); return () => clearInterval(t); }, []);
  const label = (menu.find(m => m[0] === cur) || [])[1] || cur;
  return (
    <div className={'shell' + (mob ? ' mob' : '') + (mob && panel ? ' open' : '')}>
      {mob && <button type="button" className="demo-fab" onClick={() => setPanel(!panel)} aria-label={panel ? 'Back to the app' : 'Demo controls'}>{panel ? 'Back to app' : 'Demo'}</button>}
      <header className="topbar">
        <div className="logo"><i><Ic n="utensils" s={19} c="#C8F26B" w={2} /></i>FoodVerse <span style={{ fontWeight: 500, fontSize: 14, color: 'var(--page-ink2)' }}>working prototype</span></div>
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
        {pending.length > 0 && <div className="demo-card"><h3 style={{ margin: '0 0 8px' }}>Pending partner applications</h3>{pending.map(a => <div key={a.ref} className="row" style={{ justifyContent: 'space-between', gap: 8, padding: '6px 0', fontSize: 13 }}><span style={{ minWidth: 0 }}><b>{a.ref}</b> · {a.role}<br /><span style={{ color: 'var(--page-ink2)' }}>{a.business || a.name}</span></span><button type="button" className="chip-btn" onClick={() => { A.approveApplication(a.ref); toast(`Approved. ${a.email} can log in with password foodverse.`); }}>Approve</button></div>)}</div>}
        {menu.length > 0 && <><h3>Jump to a screen</h3><ol>{menu.map(m => <li key={m[0]}><button type="button" aria-current={cur === m[0]} onClick={() => jump(m)}>{m[1]}</button></li>)}</ol></>}
      </aside>
      <main className="stage"><NavProvider key={key} root={start} screens={app.screens} tabs={app.tabs}><Stage app={app} role={role} dark={dark || !!s.ui.dark} navRef={navRef} /></NavProvider></main>
      <aside className="notes" aria-live="polite"><h3>What's designed here</h3><h2 className="d">{label || ' '}</h2><ul>{note.map((n, i) => <li key={i} dangerouslySetInnerHTML={{ __html: n }} />)}{!note.length && <li>Use the app as a real user. Everything is wired to the same data.</li>}</ul></aside>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Studio />);
