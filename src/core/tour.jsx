import React, { useState, useEffect } from 'react';
import { Ic } from './ui';
import { useStore } from '../store';
import { say, useAccess } from './access';

/* A quick tour that works as a navigation assistant: it points at the real buttons on the real screen, and "Show me" presses the button for you.
   target: 'tab:Label' (a bottom tab), 'text:Label' (a row or button with that label), or 'css:selector'. A step with no target on this screen is shown without a spotlight. */
const T = (target, title, text, act) => ({ target, title, text, act });
export const TOURS = {
  customer: [T('tab:Discover', 'Home', 'Dishes picked for you, with your allergies already checked. Tap Discover any time to come back here.', true), T('css:input', 'Search', 'Type a dish or a goal, or tap the mic and say what you want.'), T('tab:Hire', 'Hire a chef', 'Book a private chef who follows your food rules.', true), T('tab:Cart', 'Your cart', 'Check your dishes and the total here. You pay only after FoodVerse confirms the price.', true), T('tab:Orders', 'Your orders', 'Follow each step, see your rider, and reorder in one tap.', true), T('tab:Profile', 'Profile', 'Your wallet, addresses, allergies and settings.', true), T('text:Settings', 'Settings', 'Notifications, theme, text size and more.', true), T('text:Voice and accessibility', 'Voice alerts', 'Pick a male or female voice and how much it says. Also help for using the app without looking.')],
  restaurant: [T('tab:Orders', 'New orders', 'New orders arrive here with a sound and a voice. Accept, set the time, then tap Ready.', true), T('tab:Menu', 'Your menu', 'Switch dishes on or off, change prices and photos. Customers see it at once.', true), T('tab:Analytics', 'Analytics', 'Sales, busy hours and your best dishes.', true), T('tab:More', 'More', 'Riders, staff, money and the rest of your tools.', true), T('tab:Settings', 'Settings', 'Opening hours, notifications and your account.', true), T('text:Voice and accessibility', 'Voice alerts', 'Choose the voice for new orders and when a courier arrives at your kitchen.')],
  courier: [T('tab:Deliveries', 'Deliveries', 'Go online to see jobs your vehicle can carry. Tap I have arrived at the kitchen and at the door.', true), T('tab:Earnings', 'Earnings', 'What each job pays, including your vehicle pay.', true), T('tab:More', 'More', 'Shifts, documents and support.', true), T('tab:Profile', 'Profile', 'Your vehicle, bank account and settings.', true), T('text:Voice and accessibility', 'Voice alerts', 'Choose the voice that tells you about new delivery requests.')],
  chef: [T('tab:Requests', 'Requests', 'Private cooking requests arrive here. Read the terms, then accept or quote.', true), T('tab:Jobs', 'Jobs', 'Your accepted jobs and what is next.', true), T('tab:Earnings', 'Earnings', 'Payment is held safely and released when the job is done.', true), T('tab:More', 'More', 'Your calendar, documents and kitchen safety.', true), T('tab:Profile', 'Profile', 'Your details and settings.', true)],
  caterer: [T('tab:Home', 'Home', 'Enquiries and quotes arrive here.', true), T('tab:Events', 'Events', 'Your events, helpers and checklists.', true), T('tab:Insights', 'Insights', 'How your business is doing.', true), T('tab:More', 'More', 'Your team, helpers and tools.', true), T('tab:Profile', 'Profile', 'Your details and settings.', true)],
  partner: [T(null, 'Your fleet', 'Add riders, see who is on shift and how they are doing.'), T(null, 'Support riders', 'Approve, pause or replace riders when needed.')],
  crew: [T(null, 'Your events', 'See the events you are on and talk to the crew.'), T(null, 'Open slots', 'Switch on "Available for helper work" to be invited to slots.')],
};
const key = r => 'fv.tour.' + r;
const get = r => { try { return localStorage.getItem(key(r)) || ''; } catch (e) { return ''; } };
const put = (r, v) => { try { localStorage.setItem(key(r), v); } catch (e) { /* private mode */ } };
export const openTour = () => window.dispatchEvent(new Event('fv-tour'));

const phoneEl = () => document.querySelector('.phone') || document.body;
function findTarget(spec) {
  if (!spec) return null; const root = phoneEl(), [kind, ...rest] = spec.split(':'), q = rest.join(':');
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
  if (kind === 'css') return [...root.querySelectorAll(q)].find(vis) || null;
  if (kind === 'tab') return [...root.querySelectorAll('.tabbar button')].find(b => b.textContent.trim().toLowerCase().startsWith(q.toLowerCase())) || null;
  if (kind === 'text') { const hits = [...root.querySelectorAll('button, [role=button], a')].filter(el => vis(el) && el.textContent.trim().toLowerCase().includes(q.toLowerCase())); return hits.sort((a, b) => a.textContent.length - b.textContent.length)[0] || null; }
  return null;
}
export function TourSheet({ role, onClose }) {
  const steps = TOURS[role] || TOURS.customer, [i, setI] = useState(0), last = i === steps.length - 1, acc = useAccess(), st = steps[i];
  const [box, setBox] = useState(null), [tick, setTick] = useState(0);
  useEffect(() => { if (acc.sr || acc.speak) say(`Step ${i + 1} of ${steps.length}. ${st.title}. ${st.text}`); }, [i]);   // eslint-disable-line
  useEffect(() => {   // follow the target while screens change and the page scrolls
    const measure = () => { const el = findTarget(st.target), root = phoneEl().getBoundingClientRect(); if (!el) return setBox(null); try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* old browser */ } const r = el.getBoundingClientRect(); setBox({ x: r.left - root.left, y: r.top - root.top, w: r.width, h: r.height, W: root.width, H: root.height }); };
    measure(); const t = setInterval(measure, 250); return () => clearInterval(t);
  }, [i, tick]);   // eslint-disable-line
  const press = () => { const el = findTarget(st.target); if (el) el.click(); setTimeout(() => { setTick(x => x + 1); last ? onClose(true) : setI(i + 1); }, 700); };
  const below = !box || box.y < box.H * 0.5, pad = 6, tipTop = box ? (below ? Math.min(box.y + box.h + 14, box.H - 210) : Math.max(box.y - 200, 8)) : null;
  return (<div role="dialog" aria-modal="true" aria-label="Quick tour" data-testid="tour-sheet" style={{ position: 'absolute', inset: 0, zIndex: 70 }}>
    <div style={{ position: 'absolute', inset: 0 }} onClick={e => e.stopPropagation()} />
    {box ? <div data-testid="tour-spot" aria-hidden="true" style={{ position: 'absolute', left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2, borderRadius: 16, boxShadow: '0 0 0 2000px rgba(8,16,12,.62)', border: '2px solid var(--brand2, #1f9d55)', pointerEvents: 'none', transition: 'all .25s ease' }} /> : <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'rgba(8,16,12,.62)', pointerEvents: 'none' }} />}
    <div className="card col" style={{ position: 'absolute', left: 12, right: 12, ...(tipTop == null ? { top: '28%' } : { top: tipTop }), gap: 8, padding: 14, boxShadow: '0 10px 30px rgba(0,0,0,.3)' }}>
      <div className="row" style={{ gap: 4 }} aria-hidden="true">{steps.map((_, k) => <i key={k} style={{ flex: 1, height: 4, borderRadius: 2, background: k <= i ? 'var(--brand2)' : 'var(--line)' }} />)}</div>
      <div className="xs muted">Step {i + 1} of {steps.length}</div>
      <b className="d" style={{ fontSize: 17 }}>{st.title}</b>
      <div className="sm" style={{ lineHeight: 1.4 }}>{st.text}</div>
      <div className="row" style={{ gap: 8, marginTop: 4 }}>
        {i > 0 && <button type="button" className="btn sec sm" style={{ width: 'auto' }} data-testid="tour-back" onClick={() => setI(i - 1)}>Back</button>}
        {st.act && box && <button type="button" className="btn sm grow" data-testid="tour-show" onClick={press}>Show me</button>}
        <button type="button" className={'btn sm ' + (st.act && box ? 'sec' : 'grow')} style={st.act && box ? { width: 'auto' } : undefined} data-testid="tour-next" onClick={() => (last ? onClose(true) : setI(i + 1))}>{last ? 'Done' : 'Next'}</button>
      </div>
      <button type="button" className="link xs" style={{ alignSelf: 'center' }} data-testid="tour-skip" onClick={() => onClose(false)}>Skip the tour</button>
      <div className="xs faint" style={{ textAlign: 'center' }}>Open it again any time: Settings, Quick tour.</div>
    </div></div>);
}

/* mounted once per signed-in app: the first-time invite, and the listener for "Quick tour" */
export function TourHost({ role, hasTabs }) {
  const s = useStore(), [open, setOpen] = useState(false), [invite, setInvite] = useState(false);
  useEffect(() => { const h = () => { setInvite(false); setOpen(true); }; window.addEventListener('fv-tour', h); return () => window.removeEventListener('fv-tour', h); }, []);
  useEffect(() => { if (!TOURS[role] || get(role) || (s.session && s.session.guest)) return undefined; const t = setTimeout(() => setInvite(true), 2500), t2 = setTimeout(() => { setInvite(false); put(role, 'skip'); }, 12500); return () => { clearTimeout(t); clearTimeout(t2); } }, [role]);
  const close = done => { setOpen(false); put(role, done === true ? 'done' : 'skip'); };
  return (<>
    {invite && !open && hasTabs && <div role="region" aria-label="Quick tour" data-testid="tour-invite" style={{ position: 'absolute', left: 12, right: 12, bottom: hasTabs ? 78 : 16, zIndex: 40, background: 'var(--card, #fff)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 14, padding: '8px 10px 8px 14px', display: 'flex', alignItems: 'center', gap: 8, boxShadow: '0 6px 20px rgba(0,0,0,.15)' }}>
      <Ic n="spark" s={18} /><span className="sm grow" style={{ lineHeight: 1.2 }}>New here? Quick tour.</span>
      <button type="button" className="btn sm" style={{ width: 'auto', height: 34 }} data-testid="tour-start" onClick={() => { setInvite(false); setOpen(true); }}>Show me</button>
      <button type="button" className="btn ghost sm" style={{ width: 34, height: 34, padding: 0, flex: 'none' }} data-testid="tour-no" aria-label="No thanks, close the tour invite" onClick={() => { setInvite(false); put(role, 'skip'); }}><Ic n="x" s={16} /></button>
    </div>}
    {open && <TourSheet role={role} onClose={close} />}
  </>);
}
