import React, { useMemo, useState, useEffect, useRef } from 'react';
import Refunds from './refunds';
import TrustDesk from './trust';
import Moderation from './moderation';
import Comp from './comp';
import Zones from './zones';
import Welfare from './welfare';
import CourierOps from './courierops';
import Grades from './grades';
import Csrm from './csrm';
import Kpis from './kpis';
import Rewards from './rewards';
import LastCallAdmin from './lastcall';
import AutoOffer from './autooffer';
import Shifts from './shifts';
import DispatchPlaces from './dispatchplaces';
import { AdminFleets } from '../fleetui';
import MenuMod from './menumod';
import InfoReg from './register';
import Security from './security';
import RecBooks from './recbooks';
import { Profiles, CommLog } from './profiles';
import { RiderLive } from './riderlive';
import { Checks } from './checks';
import Ledger from './ledger';
import RestOps from './restops';
import Pricing from './pricing';
import { useStore, A, getState } from '../../store';
import { FONTS, useFont } from '../../core/themes';
import { Ic, toast } from '../../core/ui';
import { ToastHost } from '../../core/toast';
import { AdminCtx, Badge, Guard } from './ui';
import * as D from './data';
import { TxDrawer, OrderDrawer, ContractDrawer, PartyDrawer, AppDrawer } from './drawers';
import { Overview, Transactions, Approvals, Disputes, Monitor, Orders, Bookings, People, Payouts, Reports, Team } from './pages';
import { Governance } from './gov';
import { Exceptions } from './exceptions';
import { ServerPage } from './server';
import { ServiceAccountsPage } from './svcaccounts';
import { Assistant } from './assistant';
import { Messages } from './extra';
import { SupportDesk, deskRows } from './desk';
import { Meetings, MeetWatcher } from './meet';
import { TeamChat, Activity } from './team';
import { Partners, PartnerDrawer } from './partners';
import { Promos, Settings, Broadcast, Audit, Data } from './misc';
import { SimpleHome, WatchCard } from './simple';
import { Registers } from './registers';
import { Lab } from './lab';
import { Kitchen, Stock, Books } from './books';
import { HrConsole, AdminMyWork } from './hr';
import { seesNav, LOGIN } from '../../data/roles';
import { DocsDesk, LegalDesk, PrivacyDesk } from './docs';
import { AccountabilityCentre, AccessReview, CasesDesk } from './accountability';

const NAV = [
  ['Operate', [['overview', 'Overview', 'chart'], ['mywork', 'My work', 'user'], ['security', 'Account security', 'shield'], ['exceptions', 'Exception centre', 'alert'], ['monitor', 'Live monitor', 'bolt'], ['riderlive', 'Rider locations', 'bike'], ['approvals', 'Approvals', 'shield'], ['disputes', 'Disputes', 'scale'], ['cases', 'Cases', 'help'], ['menumod', 'Menu moderation', 'help'], ['welfare', 'Courier welfare', 'users'], ['courierops', 'Courier operations', 'bike'], ['places', 'Dispatch places', 'pin'], ['autooffer', 'Auto-dispatch', 'bolt'], ['shifts', 'Reserved shifts', 'clock'], ['grades', 'Grades and probation', 'chart'], ['fleets', 'Fleet services', 'bike'], ['zones', 'Delivery zones', 'bolt'], ['comp', 'Compensation and targets', 'wallet'], ['trustdesk', 'Fraud and trust', 'shield'], ['moderation', 'Review moderation', 'help'], ['gov', 'Governance', 'key'], ['inforeg', 'Information register', 'key'], ['recbooks', 'Record books', 'key'], ['profiles', 'Performance profiles', 'chart'], ['commlog', 'Communication log', 'send'], ['ledger', 'Ledger', 'wallet'], ['restops', 'Restaurant profiles', 'utensils'], ['kpis', 'Business KPIs', 'chart'], ['rewards', 'Rewards and loyalty', 'star'], ['lastcall', 'Last Call bags', 'bag'], ['csrm', 'Service command centre', 'msg'], ['desk', 'Support desk', 'help'], ['messages', 'Messages', 'msg'], ['chat', 'Team chat', 'users'], ['meet', 'Meetings', 'phone'], ['activity', 'Team activity', 'trend'], ['assist', 'Assistant', 'spark']]],
  ['Money', [['tx', 'Transactions', 'wallet'], ['refunds', 'Refunds', 'wallet'], ['pricing', 'Pricing governance', 'scale'], ['payouts', 'Payouts', 'bank'], ['reports', 'Reports', 'trend'], ['books', 'Profit and tax', 'wallet']]],
  ['Marketplace', [['people', 'People', 'users'], ['hr', 'HR and staff', 'users'], ['orders', 'Food orders', 'bag'], ['kitchen', 'Kitchen board', 'utensils'], ['stock', 'Stock and recipes', 'box'], ['chef', 'Chef bookings', 'chef'], ['cater', 'Catering', 'cal'], ['partners', 'Partners', 'store']]],
  ['Platform', [['promos', 'Promotions', 'tag'], ['broadcast', 'Notices', 'bell'], ['settings', 'Fees and settings', 'sliders'], ['team', 'Admin team', 'key'], ['server', 'Live server', 'box'], ['svcaccounts', 'Service accounts', 'key'], ['audit', 'Audit log', 'history'], ['data', 'Data', 'box']]],
  ['Governance', [['accountability', 'Accountability centre', 'history'], ['checks', 'Safety and fraud checks', 'shield'], ['access', 'Access review', 'key'], ['docs', 'Verification centre', 'shield'], ['legal', 'Legal and agreements', 'scale'], ['privacy', 'Data protection', 'key'], ['registers', 'Registers', 'scale'], ['lab', 'Analytics lab', 'trend']]],
];
/* The simple view: what every admin sees after signing in. Advanced adds every other module. */
const SIMPLE = [['overview', 'Home', 'chart'], ['mywork', 'My work', 'user'], ['security', 'Account security', 'shield'], ['exceptions', 'Needs attention', 'alert'], ['orders', 'Food orders', 'bag'], ['approvals', 'Approvals', 'shield'], ['people', 'People', 'users'], ['desk', 'Support', 'help'], ['payouts', 'Payouts', 'bank'], ['broadcast', 'Notices', 'bell']];
const idleFor = role => LOGIN(role).idleMin * 60e3;
const SIMPLE_KEYS = new Set(SIMPLE.map(n => n[0]));
const modeKey = e => 'fv.admMode.' + (e || 'admin');
/* words people use that are not in a page name, so "leave", "payroll" or "hash" still find the right page */
const KEYWORDS = { hr: 'leave time off payroll roster hiring training grievance staff attendance policies', recbooks: 'record books inspections food safety records settlements chargebacks vehicles equipment evidence measure', registers: 'registers verification risk privacy backups suppliers investigations', gov: 'governance approvals appeals emergency access two person', approvals: 'approve partner applications documents high value', cases: 'case complaint evidence order people contact', exceptions: 'problems claim snooze exception', meet: 'meetings tools zoom teams google meet minutes', stock: 'stock recipes ingredients suppliers movements', promos: 'promotions promo codes campaigns offers discount', trustdesk: 'fraud safety checks confirm dismiss', riderlive: 'rider location track map', shifts: 'reserved shifts courier tracking speed watch', audit: 'audit log hash seal', tx: 'transactions payments ledger', refunds: 'refund money back', settings: 'fees settings commission', team: 'admin team roles invite', data: 'export backup restore', orders: 'food orders', chef: 'chef bookings contract hash', cater: 'catering events' };
const TITLES = Object.fromEntries(NAV.flatMap(g => g[1]).map(n => [n[0], n[1]]));
const SUB = { svcaccounts: 'Email, text messages, BVN/NIN, face check, phone push, extra servers and websites: paste, switch on or off, remove. Super admin only', lastcall: 'Surplus-food bags restaurants sell at the end of the day: every bag, every reservation, the money, and the audit trail', shifts: 'Busy-hour slots couriers book: locked time, guaranteed pay, new jobs paused before the start', autooffer: 'Offers each waiting order to one rider at a time, best merit first, with a timer; passes it on if the rider refuses or does not answer', places: 'Places from largest to smallest, and where each restaurant and rider is, so waiting orders go to riders in the same smallest place first and widen step by step', rewards: 'The loyalty-points scheme: switched off until you turn it on, what a point earns and is worth, tiers, expiry, and every customer’s points', kpis: 'Key figures for the platform, restaurants, chefs, caterers, fleet companies and support, each beside its target', csrm: 'Customer service in one place: what is open, what is going wrong before customers write, one customer at a time, the right outcome for each case, and the automation limits', grades: 'A points score for every courier, restaurant, chef, caterer and fleet, how it was worked out, strikes, and who is on probation', courierops: 'How deliveries are going: slowest-delivery time, on-time and failure rates, who is free, what each rider earned, and who to offer waiting orders to', fleets: 'Companies whose riders work under them: roster, rider IDs, standing and every delivery, so each one can be traced', checks: 'Find who ate a recalled dish, and spot unusual order patterns early. These are signals to review, not proof', riderlive: 'Where riders on shift are, for safety. Needs a reason, is audited, and the rider can see it', profiles: 'How restaurants, couriers and customers are doing, worked out from orders, with the method shown', commlog: 'Every notice the app sent: who, why, and whether it was a service message or marketing', recbooks: 'Signed registers: inspections, compliance, settlements, chargebacks, vehicle checks, equipment, responsibilities, data sharing, partner results, security incidents', security: 'Turn on a 6-digit authenticator code for your sign-in, and see who else has it on', ledger: 'Balanced double-entry journals built from delivered orders and paid refunds, with a check that debits equal credits', restops: 'Profile, branches, kitchen capacity, commercial terms and menu detail for each restaurant, with every change signed', inforeg: 'Every piece of information the platform should capture: why, who owns it, how sensitive it is, and whether this app captures it yet', pricing: 'Fee and commission changes: checked against a guardrail, previewed, and approved by a second admin', menumod: 'Dishes that look wrong: flag, take off sale with a reason, and put back by a different person', welfare: 'Accidents, threats, breakdowns and unsafe roads reported by or about couriers, and that someone checked in', zones: 'Where we deliver and the delivery fee in each zone. Pausing is immediate; new zones and fee changes need a second admin', comp: 'A fixed list of goodwill offers with limits, and how fast each kind of case should be closed', moderation: 'Reported reviews: keep or hide with a reason, and appeals from the business', trustdesk: 'Concerns about people and businesses; trust staff recommend, a different admin decides', refunds: 'Refunds on delivered orders: ask, approve and pay out by three different people, with daily money checks', cases: 'One record for each complaint, with every team\u2019s step on it', accountability: 'Who did what, why, who approved it, and whether it was reversed', access: 'Who can sign in, what each role can do, and ending access', docs: 'Documents and checks for customers, couriers, restaurants, chefs, caterers and partners, and who is ready to operate', legal: 'Agreements and their versions, policies, obligations and worker status', privacy: 'Data requests, consent, retention, data incidents, vendors and processing records', mywork: 'Clock in, time off, payslips, training and policies', hr: 'People records, leave, attendance, payroll, hiring, training and performance for staff, restaurant teams, couriers and chefs', kitchen: 'Every live food order by stage, and how long it has waited', stock: 'Ingredients, recipes, what each dish costs, and stock that comes off when orders are delivered', books: 'Profit and loss, expenses, tax settings and filings', lab: 'Trends, unusual days, weekday patterns and a simple 7-day outlook from your orders', registers: 'Verification, settlements, risk, privacy, policies, backups and more, each with its own rules', meet: 'Calls on the FoodVerse room, Google Meet, Microsoft Teams or Zoom, with every action signed', desk: 'Help requests from every app, who is working them and how long they have waited', overview: 'The state of the marketplace right now', exceptions: 'Every problem that needs a person, with an owner and a deadline', monitor: 'Orders, couriers and alerts as they happen', approvals: 'Applications, documents and anything waiting on you', partners: 'Suppliers, creators and franchises', assist: 'Ask about anything in the console', messages: 'Everything sent to people, and everything they replied', chat: 'Chat, push and calls between admins', activity: 'Workload, hand-overs, snoozes and decisions for each admin', server: 'The real contracts, escrow and money ledger', gov: 'Two-person approvals, appeals and food-safety incidents', disputes: 'Evidence, decisions and frozen funds', tx: 'Every movement of money and who was involved', payouts: 'Withdrawals and payout controls', reports: 'Revenue, mix and quality', people: 'Customers, restaurants, chefs, caterers and couriers', orders: 'All food orders', chef: 'Hire a Chef contracts', cater: 'Catering contracts', promos: 'Discount codes', broadcast: 'Notices to users', settings: 'Fees, deposits and thresholds', team: 'Admins and their permissions', audit: 'Every admin action', data: 'Export and reset' };

export function AdminConsole({ dark }) {
  const fontNow = useFont(), s = useStore(), [mode, setModeS] = useState(() => { try { return sessionStorage.getItem(modeKey(getState().session.email)) === 'adv' ? 'adv' : 'simple'; } catch (e) { return 'simple'; } }), [sec, setSec] = useState('overview'), [menu, setMenu] = useState(false), [stack, setStack] = useState([]), [q, setQ] = useState(''), [focus, setFocus] = useState(false);
  const safe = (f, d) => { try { return f(); } catch (e) { return d; } };
  const roleKey = D.adminRoleOf(s), vis = k => seesNav(roleKey, k), NAVV = NAV.map(([g, it]) => [g, it.filter(x => vis(x[0]))]).filter(g => g[1].length), SIMPV = SIMPLE.filter(x => vis(x[0]));
  const q0 = useMemo(() => safe(() => D.queues(s), { apps: [], docs: [], disputes: [], big: [], flagged: [], payouts: [], total: 0 }), [s]), mon = useMemo(() => safe(() => D.monitor(s), { alerts: [] }), [s]);
  const setMode = m => { setModeS(m); if (m === 'simple' && !SIMPLE_KEYS.has(sec)) setSec('overview'); try { sessionStorage.setItem(modeKey(s.session.email), m); } catch (e) { /* private window */ } };
  const ctx = useMemo(() => ({ s, go: k => { if (!seesNav(D.adminRoleOf(getState()), k)) { toast('Your role does not include that section.', 'error'); return; } if (mode === 'simple' && !SIMPLE_KEYS.has(k)) { setMode('adv'); toast('Switched to Advanced view to open ' + (TITLES[k] || k)); } setSec(k); setMenu(false); setStack([]); }, mode, open: (type, id) => setStack(st => [...st, { type, id }]), can: p => D.can(s, p) }), [s, mode]);
  const hits = useMemo(() => safe(() => D.search(s, q), []), [s, q]);
  const pageHits = useMemo(() => { const t = q.trim().toLowerCase(); if (!t) return []; const parts = t.split(/\s+/); return NAV.flatMap(g => g[1].map(n => ({ k: n[0], title: n[1], group: g[0] }))).filter(n => seesNav(D.adminRoleOf(getState()), n.k)).map(n => { const hay = (n.title + ' ' + n.group + ' ' + (KEYWORDS[n.k] || '') + ' ' + (SUB[n.k] || '')).toLowerCase(), name = n.title.toLowerCase(); const score = name === t ? 100 : name.startsWith(t) ? 80 : name.includes(t) ? 60 : parts.every(w => hay.includes(w)) ? 30 : 0; return { ...n, score }; }).filter(n => n.score).sort((a, b) => b.score - a.score).slice(0, 6); }, [q, s]);
  const excN = useMemo(() => safe(() => D.exceptions(s).filter(x => !x.snoozed && x.sev !== 'low').length, 0), [s]);
  const badge = { hr: (s.hr && s.hr.leave || []).filter(l => l.status === 'pending').length, exceptions: excN, approvals: q0.total - q0.disputes.length, disputes: q0.disputes.length, gov: s.admin.approvals.filter(x => x.status === 'pending' && x.by !== s.session.email).length + s.admin.appeals.filter(x => x.status === 'open').length + s.admin.incidents.filter(x => x.status === 'open').length, monitor: mon.alerts.filter(a => a.sev === 'high').length, messages: (s.admin.msgs || []).filter(m => m.dir === 'in' && !m.seen && !/^T:/.test(m.thread)).length, desk: (s.admin.tickets || []).filter(t => t.status === 'open').length };
  /* idle sign-out: after 15 quiet minutes the console signs out; a notice appears at 14 so work is not lost */
  const [idleWarn, setIdleWarn] = useState(false);
  useEffect(() => {
    let warn, out; const arm = () => { clearTimeout(warn); clearTimeout(out); setIdleWarn(false); warn = setTimeout(() => setIdleWarn(true), idleFor(D.adminRoleOf(getState())) - 60e3); out = setTimeout(() => { A.adm.log('Session expired', s.session.email || 'admin', 'Signed out after 15 minutes of inactivity'); A.logout(); toast('Signed out after 15 minutes of inactivity'); }, idleFor(D.adminRoleOf(getState()))); };
    const evs = ['pointerdown', 'keydown', 'scroll']; evs.forEach(e => window.addEventListener(e, arm, { passive: true })); arm();
    return () => { evs.forEach(e => window.removeEventListener(e, arm)); clearTimeout(warn); clearTimeout(out); };
  }, []); // eslint-disable-line
  const top = stack[stack.length - 1], close = () => setStack(st => st.slice(0, -1));
  const me = (s.admin.team || []).find(m => m.email === s.session.email), role = (D.ROLE_PERMS[(me && me.role) || 'super'] || D.ROLE_PERMS.super).label;
  useEffect(() => { safe(() => D.exceptions(s).filter(x => x.needsEscalate).forEach(x => A.exc.escalate(x.key)), null); }, [s]);
  useEffect(() => { const k = e => { if (e.key === 'Escape') { const m = document.querySelector('.av-modal'); const no = m && [...m.querySelectorAll('button')].find(b => /^(cancel|close|no|not now|keep it)/i.test(b.textContent.trim())); if (no) no.click(); else if (stack.length) close(); else setQ(''); } if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); document.getElementById('av-gsearch')?.focus(); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  const page = { svcaccounts: <ServiceAccountsPage />, checks: <Checks s={s} />, overview: mode === 'simple' ? <SimpleHome /> : <><Overview /><div style={{ marginTop: 14 }}><WatchCard /></div></>, exceptions: <Exceptions />, cases: <CasesDesk />, refunds: <Refunds />, trustdesk: <TrustDesk />, moderation: <Moderation />, comp: <Comp />, places: <DispatchPlaces />, welfare: <Welfare />, courierops: <CourierOps />, grades: <Grades />, csrm: <Csrm />, kpis: <Kpis />, autooffer: <AutoOffer />, shifts: <Shifts />, rewards: <Rewards />, lastcall: <LastCallAdmin />, zones: <Zones />, fleets: <AdminFleets />, menumod: <MenuMod />, inforeg: <InfoReg />, recbooks: <RecBooks />, profiles: <Profiles s={s} />, commlog: <CommLog s={s} />, riderlive: <RiderLive s={s} />, security: <Security />, ledger: <Ledger />, restops: <RestOps />, pricing: <Pricing />, accountability: <AccountabilityCentre />, access: <AccessReview />, docs: <DocsDesk />, legal: <LegalDesk />, privacy: <PrivacyDesk />, monitor: <Monitor />, approvals: <Approvals />, disputes: <Disputes />, gov: <Governance />, server: <ServerPage />, assist: <Assistant />, desk: <SupportDesk />, messages: <Messages />, chat: <TeamChat />, meet: <Meetings />, activity: <Activity />, partners: <Partners />, tx: <Transactions />, payouts: <Payouts />, reports: <Reports />, people: <People />, orders: <Orders />, chef: <Bookings kind="chef" />, cater: <Bookings kind="catering" />, promos: <Promos s={s} />, broadcast: <Broadcast s={s} />, settings: <Settings s={s} />, team: <Team />, audit: <Audit s={s} />, data: <Data s={s} />, registers: <Registers />, lab: <Lab />, kitchen: <Kitchen />, stock: <Stock />, books: <Books />, hr: <HrConsole />, mywork: <AdminMyWork /> }[sec];
  return (<AdminCtx.Provider value={ctx}><MeetWatcher />
    <div className="adm" data-dark={dark ? '1' : '0'}>
      <ToastHost />
      <aside className={'av-side' + (menu ? ' open' : '')} aria-label="Admin navigation">
        <div className="av-brand"><i><Ic n="utensils" s={18} c="#C8F26B" w={2} /></i><div><b>FoodVerse</b><span>Admin console</span></div></div>
        <div className="av-mode" role="group" aria-label="Console view"><button type="button" aria-pressed={mode === 'simple'} onClick={() => setMode('simple')}>Simple</button><button type="button" aria-pressed={mode === 'adv'} onClick={() => setMode('adv')}>Advanced</button></div>
        <nav>{(mode === 'simple' ? [['Menu', SIMPV]] : NAVV).map(([g, items]) => <div key={g} className="grp"><h5>{g}</h5>{items.map(([k, l, ic]) => <button key={k} type="button" aria-current={sec === k ? 'page' : undefined} onClick={() => ctx.go(k)}><Ic n={ic} s={17} /><span>{l}</span>{badge[k] ? <em className={k === 'disputes' || k === 'monitor' || k === 'exceptions' ? 'red' : ''}>{badge[k]}</em> : null}</button>)}</div>)}</nav>
        <div className="av-me"><div className="av">{String(me && me.name ? me.name : 'FA').split(' ').map(x => x[0]).join('').slice(0, 2)}</div><div className="grow"><b>{me ? me.name : 'FoodVerse Admin'}</b><span>{role}</span></div><button type="button" onClick={() => A.logout()} aria-label="Sign out"><Ic n="out" s={17} /></button></div>
      </aside>
      {idleWarn && <div className="av-note amber" role="alert" style={{ position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 60 }}>You will be signed out in a minute because nothing has happened. <button type="button" className="av-btn sm" onClick={() => window.dispatchEvent(new Event('pointerdown'))}>Stay signed in</button></div>}
      {menu && <div className="av-navscrim" onClick={() => setMenu(false)} />}
      <main className="av-main">
        <header className="av-top"><button type="button" className="av-burger" onClick={() => setMenu(!menu)} aria-label="Menu"><Ic n="menu" s={20} /></button>
          <div><h1>{sec === 'overview' && mode === 'simple' ? 'Home' : TITLES[sec]}</h1><p>{sec === 'overview' && mode === 'simple' ? 'What needs you today' : SUB[sec]}</p></div>
          <label className="xs" style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>Font<select className="av-select" data-testid="admin-font" aria-label="Font" value={fontNow} onChange={e => A.ui({ font: e.target.value })}>{FONTS.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <div className="av-gs"><label className="av-search"><Ic n="search" s={16} /><input id="av-gsearch" value={q} onChange={e => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} placeholder="Search pages, people, orders   /" aria-label="Search pages and records" onKeyDown={e => { if (e.key === 'Enter' && pageHits[0] && q.trim().length) { ctx.go(pageHits[0].k); setQ(''); e.target.blur(); } }} /></label>
            {focus && q.trim().length >= 1 && <ul className="av-hits" role="listbox" data-testid="gsearch-hits">{pageHits.length > 0 && <li className="av-hits-h" aria-hidden="true">Go to a page</li>}{pageHits.map(n => <li key={'p' + n.k}><button type="button" role="option" data-testid="gsearch-page" onMouseDown={e => e.preventDefault()} onClick={() => { setQ(''); ctx.go(n.k); }}><b>{n.title}</b><span>{n.group}</span></button></li>)}{hits.length > 0 && <li className="av-hits-h" aria-hidden="true">People, orders and contracts</li>}{!hits.length && !pageHits.length && <li className="none">No results</li>}{hits.map(h => <li key={h.type + h.id}><button type="button" role="option" onMouseDown={e => e.preventDefault()} onClick={() => { setQ(''); setStack([{ type: h.type, id: h.id }]); }}><b>{h.title}</b><span>{h.sub}</span></button></li>)}</ul>}</div>
          {badge.disputes > 0 && <button type="button" className="av-alert" onClick={() => ctx.go('disputes')}><Ic n="alert" s={15} />{badge.disputes} dispute{badge.disputes > 1 ? 's' : ''}</button>}
        </header>
        <div className="av-content" key={sec}><Guard key={sec} onBack={() => ctx.go('overview')} onReset={() => A.reset()}>{page}</Guard></div>
      </main>
      {top && top.type === 'tx' && <Guard key={top.id} onBack={close}><TxDrawer id={top.id} onClose={close} /></Guard>}
      {top && top.type === 'order' && <Guard key={top.id} onBack={close}><OrderDrawer id={top.id} onClose={close} /></Guard>}
      {top && top.type === 'contract' && <Guard key={top.id} onBack={close}><ContractDrawer key={top.id} id={top.id} onClose={close} /></Guard>}
      {top && top.type === 'party' && <Guard key={top.id} onBack={close}><PartyDrawer key={top.id} id={top.id} onClose={close} /></Guard>}
      {top && top.type === 'partner' && <Guard key={top.id} onBack={close}><PartnerDrawer key={top.id} id={top.id} onClose={close} /></Guard>}
      {top && top.type === 'app' && <Guard key={top.id} onBack={close}><AppDrawer key={top.id} id={top.id} onClose={close} /></Guard>}
    </div>
  </AdminCtx.Provider>);
}
export default AdminConsole;
