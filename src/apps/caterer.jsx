import { MoreHub } from './morehub';
import EmergencyCard from './emergency';
import { CateringSetup } from './rcater';
import { MyWork, MyWorkRow } from './mywork';
import { MentorCard } from './crew';
import { Home, Slots } from './caterhome';
import { RunSheet, PaySheet, Debrief } from './cateringops';
import React, { useState } from 'react';
import StandingCard from './standing';
import { AppearanceRow, ThemeStrip } from '../core/themes';
import { useNow } from '../core/now';
import { useStore, A, myCaterings, catIdOf } from '../store';
import { Box, Note, Page, Pill, List, ListRow, Banner, Confirm, Avatar, Stars, Ic, useNav, naira, NotificationsScreen, HelpScreen, Bell } from '../core/ui';
import { catererOf } from '../data/catering';
import * as E from '../data/events';
import { K } from './caterkit';
import { CATERER_SCREENS } from './rcater';
import { JobInsights } from './insightsui';
import { EventDesk, EventWork } from './eventdesk';
import { KitchenHub, Safety, Pantry, Recipes, Waste, kitchenAs } from './chefkit';
import { srvOn, tokenOf, req, srvSync } from '../store/server';
import { BANKS_NG } from '../core/format';

/* The app for a caterer who is not a restaurant owner or chef. Same contract, escrow and ledger as every other caterer. */
const OPEN = ['requested', 'quoted'];
const NIP = { 'Access Bank': '044', 'Citibank Nigeria': '023', 'Ecobank Nigeria': '050', 'Fidelity Bank': '070', 'First Bank of Nigeria': '011', 'First City Monument Bank (FCMB)': '214', 'Globus Bank': '103', 'Guaranty Trust Bank (GTBank)': '058', 'Heritage Bank': '030', 'Keystone Bank': '082', 'Kuda Bank': '50211', 'Moniepoint MFB': '50515', 'OPay': '100004', 'PalmPay': '100033', 'Polaris Bank': '076', 'Providus Bank': '101', 'Stanbic IBTC Bank': '221', 'Standard Chartered Bank': '068', 'Sterling Bank': '232', 'Union Bank of Nigeria': '032', 'United Bank for Africa (UBA)': '033', 'Unity Bank': '215', 'Wema Bank': '035', 'Zenith Bank': '057' };
function CrewRow({ m }) {
  const [open, setOpen] = useState(false), [em, setEm] = useState(m.email || ''), [pw, setPw] = useState(''), [e, setE] = useState('');
  const st = useStore(), has = st.accounts.some(a => a.role === 'crew' && a.mid === m.id);
  const give = () => { const r = A.crew.invite(m.id, em, pw, m.head === true); if (r.error) return setE(r.error); setE(''); setPw(''); setOpen(false); };
  return (<div className="card col" style={{ padding: 12, gap: 8 }} data-testid={`crew-row-${m.id}`}>
    <div className="row" style={{ justifyContent: 'space-between' }}><div><b>{m.name}</b>{m.head ? <span className="pill gold" style={{ marginLeft: 6 }}>Head chef</span> : null}<div className="xs muted">{m.role}{m.contact ? ' · ' + m.contact : ''}{has ? ' · has a login' : ''}</div><div className="xs" data-testid={`crew-cert-${m.id}`} style={{ color: E.certValid(m) ? 'var(--ink2)' : 'var(--danger)', fontWeight: 600 }}>{E.certValid(m) ? 'Certificate valid to ' + m.certExpiry : m.certExpiry ? 'Certificate expired ' + m.certExpiry : 'No food-handler certificate on file'}</div></div><button type="button" className="btn sm" onClick={() => A.removeCatTeam(m.id)}>Remove</button></div>
    <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}><button type="button" className="link" data-testid={`crew-login-${m.id}`} onClick={() => setOpen(!open)}>{has ? 'Reset login' : 'Give a login'}</button><button type="button" className="link" data-testid={`crew-head-${m.id}`} onClick={() => A.crew.setHead(m.id, !m.head)}>{m.head ? 'Remove as head chef' : 'Make head chef'}</button></div>
    {open && <div className="col" style={{ gap: 6 }}><input className="input" aria-label="Login email" placeholder="Their email" value={em} onChange={x => setEm(x.target.value)} /><input className="input" type="password" aria-label="Password" placeholder="Password (8 or more characters)" value={pw} onChange={x => setPw(x.target.value)} />{e && <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{e}</div>}<button type="button" className="btn pri" data-testid={`crew-login-save-${m.id}`} onClick={give}>Save login</button><div className="xs muted">They sign in with this email and password and see only the events they are on.</div></div>}
  </div>);
}
function CatTeam() {
  const nav = useNav(), s = useStore(), [n, setN] = useState(''), [r, setR] = useState(''), [c, setC] = useState(''), [err, setErr] = useState(''), list = s.catTeam || [];
  const add = () => { const x = A.addCatTeam({ name: n, role: r, contact: c }); if (x.error) return setErr(x.error); setErr(''); setN(''); setR(''); setC(''); };
  return (<Page title="My team" sub="Cooks, servers and drivers who work your events" back><div className="pad col" style={{ gap: 12 }} data-testid="cat-team">
    <Banner kind="info">Helpers listed here are recorded in FoodVerse HR under your business, so their work and any incident can be traced to a named person.</Banner>
    <button type="button" className="card row between" data-testid="team-to-slots" style={{ padding: 12, textAlign: 'left' }} onClick={() => nav.go('cslots')}><span><b>Need more hands?</b><span className="xs muted" style={{ display: 'block' }}>Open a slot. Helpers who are available see it, and the first to accept fill it.</span></span><Ic n="right" s={17} c="var(--ink3)" /></button>
    {srvOn() && A.srv.url() && <div className="xs muted" data-testid="helper-server">When you give someone a login, tell them to open the app, tap Log in, and use this server address: <b style={{ wordBreak: 'break-all' }}>{A.srv.url()}</b></div>}
    <Box title="Your helpers" hint="People who work your events.">{list.length === 0 ? <div className="sm muted">No helpers listed yet.</div> : list.map(m => <CrewRow key={m.id} m={m} />)}</Box>
      <MentorCard />
    <Box title="Add a helper" hint="They are recorded in FoodVerse HR under your business."><div className="col" style={{ gap: 8 }}>
      <input className="input" aria-label="Name" placeholder="Name" value={n} onChange={e => setN(e.target.value)} /><input className="input" aria-label="Role" placeholder="Role (cook, server, driver)" value={r} onChange={e => setR(e.target.value)} /><input className="input" aria-label="Phone or email" placeholder="Phone or email (optional)" value={c} onChange={e => setC(e.target.value)} />
      {err && <div role="alert" className="xs" style={{ color: 'var(--danger)' }}>{err}</div>}<button type="button" className="btn pri" data-testid="cat-team-add" onClick={add}>Add to my team</button></div></Box></div></Page>);
}
function Wallet() {
  const nav = useNav(), s = useStore(), live = srvOn() && !!tokenOf('caterer'), [w, setW] = useState(null), [amt, setAmt] = useState(''), [acct, setAcct] = useState(''), [bank, setBank] = useState('058'), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const load = () => { if (live) req('GET', '/wallet', null, 'caterer').then(setW).catch(e => setErr(e.message)); };
  React.useEffect(load, [live, s.catAcct && s.catAcct.balance]);
  const a = s.catAcct || { balance: 0, earned: 0, payouts: [], ledger: [] }, avail = live ? (w ? w.available : 0) : a.balance, hold = live && w ? (w.pending || 0) : 0;
  const go = async () => {
    setErr(''); setMsg('');
    if (live) { try { await req('POST', '/wallet/withdraw', { amount: Math.round(+amt), accountNumber: acct, bankCode: bank }, 'caterer'); setMsg('Withdrawal sent for processing.'); setAmt(''); load(); } catch (e) { setErr(e.message); } return; }
    const r = A.withdrawCaterer(amt, acct); if (r.error) setErr(r.error); else { setMsg('Withdrawal sent for processing.'); setAmt(''); }
  };
  const hist = live ? ((w && (w.ledger || w.history)) || []) : (a.ledger || []);
  return (
    <Page title="Wallet" sub="Money released to you" back>
      <div className="pad col" style={{ gap: 14 }} data-testid="caterer-wallet">
        <div className="card" style={{ padding: 16 }}><div className="xs muted">Available to withdraw</div><div className="num" style={{ fontWeight: 800, fontSize: Math.max(18, Math.min(28, Math.floor(28 * 10 / Math.max(10, naira(avail).length)))), whiteSpace: 'nowrap' }}>{naira(avail)}</div>{hold > 0 && <div className="xs muted">{naira(hold)} still being processed</div>}<div className="xs muted" style={{ marginTop: 4 }}>{live ? 'From the live server. Events are paid into this wallet after the customer confirms service or the review window ends.' : 'Events are paid into this wallet after the customer confirms service or the review window ends.'}</div></div>
        <div className="card col" style={{ padding: 14, gap: 8 }}>
          <b>Withdraw</b>
          <label className="col" style={{ gap: 2 }}><span className="xs muted">Amount (₦1,000 or more)</span><input className="input num" inputMode="numeric" aria-label="Amount to withdraw" value={amt} onChange={e => setAmt(e.target.value.replace(/\D/g, '').slice(0, 9))} /></label>
          <label className="col" style={{ gap: 2 }}><span className="xs muted">Account number</span><input className="input num" inputMode="numeric" aria-label="Account number" value={acct} onChange={e => setAcct(e.target.value.replace(/\D/g, '').slice(0, 10))} /></label>
          {live && <label className="col" style={{ gap: 2 }}><span className="xs muted">Bank</span><select className="input" aria-label="Bank" value={bank} onChange={e => setBank(e.target.value)}>{BANKS_NG.map(b => <option key={b} value={NIP[b] || '000'}>{b}</option>)}</select></label>}
          {err && <div role="alert" className="xs" style={{ color: 'var(--danger)', fontWeight: 600 }}>{err}</div>}{msg && <div role="status" className="xs" style={{ color: 'var(--ok)', fontWeight: 600 }}>{msg}</div>}
          <button type="button" className="btn" data-testid="cat-withdraw" disabled={!amt || acct.length !== 10} onClick={go}>Withdraw</button>
          <div className="xs muted">Payouts go to a bank account through the payment provider once it is connected. Until then the app records the request and its status.</div>
        </div>
        {!live && (a.payouts || []).length > 0 && <List>{a.payouts.map(p => <ListRow key={p.id} icon="wallet" title={naira(p.amount)} sub={`${p.acct} · ${p.status}`} chevron={false} />)}</List>}
        {hist.length > 0 && <div className="card col" style={{ padding: 14, gap: 6 }}><b>Released to you</b>{hist.slice(0, 20).map((x, i) => <div key={i} className="row between sm"><span className="muted">{x.id || x.ref || x.why || 'Event'}</span><b className="num">{naira(x.amount)}</b></div>)}</div>}
      </div>
    </Page>
  );
}
function Profile() {
  const nav = useNav(), s = useStore(), c = catererOf(catIdOf(s)) || catererOf('bellfield'), [out, setOut] = useState(false);
  return (
    <Page title="Profile">
      <div className="pad col" style={{ gap: 14 }}>
        <ThemeStrip />
        <div className="card row" style={{ padding: 16, gap: 14 }}><Avatar init={c.init} hue={c.hue} s={60} /><div className="grow"><b style={{ fontSize: 17 }}>{c.name}</b><div className="xs muted">{c.tagline}</div><div className="row" style={{ gap: 6, marginTop: 4 }}><Stars v={c.rating} s={12} /><span className="xs muted">{c.rating} · {c.events} events</span></div></div></div>
        <div className="card col" style={{ padding: 16, gap: 10 }}><b style={{ fontSize: 17 }}>Your catering terms</b><CateringSetup sv={{ catSetup: ((s.extraCaterers || []).find(e => e.id === catIdOf(s)) || {}).setup }} /></div>
        <EmergencyCard />
        <List>
          <ListRow icon="pin" title="Kitchen address" sub={c.kitchen.where} chevron={false} />
          <ListRow icon="users" title="Guests you take" sub={`${c.minGuests} to ${c.maxGuests} · ${c.leadDays} days notice`} chevron={false} />
          <ListRow icon="user" title="My team" sub="Helpers who work your events" onClick={() => nav.go('cteam')} />
          <ListRow icon="wallet" title="Wallet and payouts" sub="Released money and withdrawals" onClick={() => nav.go('cwallet')} />
          <ListRow icon="leaf" title="Allergen declaration" sub={c.kitchen.freeFrom.length ? `Free from ${c.kitchen.freeFrom.join(', ').toLowerCase()}` : 'No free-from claims'} chevron={false} />
        </List>
        <List>
          <AppearanceRow />
          <ListRow icon="bell" title="Notifications" onClick={() => nav.go('cnotifs')} />
          <ListRow icon="help" title="Help and support" onClick={() => nav.go('chelp')} />
        </List>
        <List><ListRow icon="out" title="Sign out" danger onClick={() => setOut(true)} chevron={false} /></List>
        <Note>Your listing details are set by FoodVerse during verification. Ask support to change them.</Note>
      </div>
      {out && <Confirm title="Sign out?" text="You can sign back in any time." confirm="Sign out" onConfirm={() => A.logout()} onClose={() => setOut(false)} />}
    </Page>
  );
}
function More() {
  return <MoreHub title="More" intro="Tools that help you run events. Your terms, kitchen address, team, wallet and allergen declaration are in Profile." groups={[
    { h: 'Run events', rows: [
      { id: 'desk', icon: 'cal', title: 'Event desk', sub: 'Readiness, staff, costs', to: 'cdesk' },
      { id: 'slots', icon: 'users', title: 'Helper slots', sub: 'Find and book helpers', to: 'cslots' },
      { id: 'debrief', icon: 'pen', title: 'Debrief', sub: 'Lessons for next time', to: 'cdebrief' },
    ] },
    { h: 'Kitchen', rows: [
      { id: 'kit', icon: 'leaf', title: 'My kitchen', sub: 'Safety, pantry, recipes', to: 'ckitchen' },
    ] },
    { h: 'Stay on top', rows: [
      { id: 'mywork', node: nav => <MyWorkRow nav={nav} /> },
    ] },
  ]} />;
}
export const CATERER = {
  root: 'chome',
  tabs: [
    { id: 'home', label: 'Home', ic: 'home', to: 'chome', roots: ['chome'] },
    { id: 'events', label: 'Events', ic: 'contract', to: 'events', roots: ['events'] },
    { id: 'insights', label: 'Insights', ic: 'chart', to: 'cins', roots: ['cins'] },
    { id: 'more', label: 'More', ic: 'more', to: 'catmore', roots: ['catmore', 'cdesk', 'cslots', 'cdebrief', 'ckitchen', 'csafety', 'cpantry', 'crecipes', 'cwaste', 'mywork'] },
    { id: 'profile', label: 'Profile', ic: 'user', to: 'cprof', roots: ['cprof'] },
  ],
  badges: s => ({ events: myCaterings(s).filter(b => OPEN.includes(b.status)).length || null }),
  screens: {
    chome: Home, catmore: More, ...CATERER_SCREENS, cins: () => { const s = useStore(); return <JobInsights kind="caterer" who={catIdOf(s)} />; }, cprof: Profile, mywork: MyWork, cwallet: Wallet, cteam: CatTeam, cslots: Slots, crun: RunSheet, cpay: PaySheet, cdebrief: Debrief, cdesk: EventDesk, cevent: EventWork,
    ckitchen: kitchenAs(catIdOf, KitchenHub), csafety: kitchenAs(catIdOf, Safety), cpantry: kitchenAs(catIdOf, Pantry), crecipes: kitchenAs(catIdOf, Recipes), cwaste: kitchenAs(catIdOf, Waste),
    notifications: () => <NotificationsScreen role="caterer" />, cnotifs: () => <NotificationsScreen role="caterer" />, chelp: () => <HelpScreen role="caterer" />, help: () => <HelpScreen role="caterer" />,
  },
  menu: [['chome', 'Home'], ['events', 'Events'], ['enquiry', 'Enquiry and rules', s => ({ catering: (myCaterings(s).find(b => OPEN.includes(b.status) || ['confirmed', 'menu_sub', 'ready', 'serving'].includes(b.status)) || myCaterings(s)[0] || {}).id })], ['cins', 'Insights'], ['cdesk', 'Event desk'], ['cslots', 'Helper slots'], ['crun', 'Run sheet'], ['cpay', 'Helper pay'], ['cdebrief', 'Debrief'], ['cevent', 'Event workspace', s => ({ catering: (myCaterings(s).find(b => OPEN.includes(b.status) || ['confirmed', 'menu_sub', 'ready', 'serving'].includes(b.status)) || myCaterings(s)[0] || {}).id })], ['ckitchen', 'My kitchen'], ['csafety', 'Food safety records'], ['cpantry', 'Pantry'], ['crecipes', 'Recipes and costs'], ['cwaste', 'Waste log'], ['cwallet', 'Wallet'], ['cteam', 'My team'], ['cprof', 'Profile']],
};
export const CATERER_NOTES = {
  chome: ['An independent caterer does not need a restaurant or a chef account. Same contract, escrow and ledger as every other caterer.'],
  events: ['Enquiries, upcoming and finished events.'],
  enquiry: ['The caterer must tick every MUST FOLLOW rule before accepting. That signature goes on the tamper-evident log.'],
  cins: ['Light numbers from the caterer\'s own contracts: acceptance, reply time, money released, event types, repeat customers.'],
  cdesk: ['Upcoming events with a readiness checklist. Clash warnings use only limits the caterer enters; nothing blocks an event.', 'Money tab uses only the costs the caterer adds.'],
  cevent: ['Checklist, staff from My team, and costs against what the caterer receives. Private to the caterer.'],
  ckitchen: ['The same private kitchen records as the chef app: food safety, pantry, recipes with costs, waste. No safety limits are supplied.'],
  crun: ['Event-day timeline worked back from when service starts, using minutes the caterer enters. Tick steps off and give each one an owner.'],
  cpay: ['Hours and rate per helper, paid or not, and a one-tap add to the event costs. A private record: FoodVerse pays no one.'],
  cdebrief: ['A few lines after each event, and the lessons from earlier events of the same kind.'],
  cslots: ['The caterer opens a slot for N helpers and invites N or more people who switched on Available for helper work. Must-have people hold a seat. First to accept fill the rest, then the slot closes by itself. Needs the live server.'],
  cwallet: ['Released money lands here; withdrawals need an account number. On the live server this is the server wallet.'],
  cprof: ['Listing details are set during verification.'],
};
